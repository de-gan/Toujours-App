/**
 * Sends files straight from the browser to the member's own Storage folder,
 * as the signed-in user. Storage policies decide: the path must be
 * `{space}/{own user id}/…` in a space they belong to. Nothing here is
 * trusted by the server, which re-checks each object before saving it.
 *
 * Uses XMLHttpRequest (rather than supabase-js) only to report progress.
 */
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import { MEDIA_BUCKET, derivativePath, extensionFor, type DerivativeVariant } from "../constants";
import type { PreparedFile } from "./prepare";

export class UploadError extends Error {
  constructor(public readonly status: number) {
    super(`upload failed (${status})`);
  }
}

export async function uploadObject(
  path: string,
  body: Blob,
  contentType: string,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const { url, publishableKey } = requireSupabaseEnv();
  const { data } = await getSupabaseBrowserClient().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new UploadError(401);

  if (signal?.aborted) throw new UploadError(-1);

  const encoded = path.split("/").map(encodeURIComponent).join("/");
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${url}/storage/v1/object/${MEDIA_BUCKET}/${encoded}`);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", publishableKey);
    xhr.setRequestHeader("content-type", contentType);
    xhr.setRequestHeader("x-upsert", "false");
    // Objects never change (new uploads get new names), so they cache well.
    xhr.setRequestHeader("cache-control", "max-age=31536000");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new UploadError(xhr.status)));
    xhr.onerror = () => reject(new UploadError(0));
    xhr.onabort = () => reject(new UploadError(-1));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

/** Best-effort removal of objects from an upload that didn't complete. */
export async function removeObjects(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await getSupabaseBrowserClient().storage.from(MEDIA_BUCKET).remove(paths);
  } catch {
    // The server sweep removes anything left behind after a day.
  }
}

/** A photo uploaded with its small copies, ready for the server to verify and record. */
export type UploadedPhoto = {
  path: string;
  derivatives: Partial<Record<DerivativeVariant, "webp" | "jpg">>;
  metadata: { width?: number; height?: number };
};

/**
 * Uploads a prepared photo and its thumb and display copies to
 * `{space}/{user}/{random}.{ext}`. On failure nothing is left behind and the
 * error says whether the file was too large.
 */
export async function uploadPhoto(
  spaceId: string,
  userId: string,
  file: PreparedFile,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<{ ok: true; photo: UploadedPhoto } | { ok: false; error: "fileTooLarge" | "network" }> {
  const path = `${spaceId}/${userId}/${crypto.randomUUID()}.${extensionFor(file.mime)}`;
  const uploaded: string[] = [];
  const derivatives: UploadedPhoto["derivatives"] = {};
  try {
    await uploadObject(path, file.file, file.mime, (f) => onProgress?.(f * 0.8), signal);
    uploaded.push(path);
    for (const variant of ["thumb", "display"] as const) {
      const copy = file.derivatives[variant];
      if (!copy) continue;
      const copyPath = derivativePath(path, variant, copy.ext);
      await uploadObject(copyPath, copy.blob, copy.blob.type || `image/${copy.ext === "jpg" ? "jpeg" : "webp"}`, undefined, signal);
      uploaded.push(copyPath);
      derivatives[variant] = copy.ext;
    }
  } catch (error) {
    await removeObjects(uploaded);
    return { ok: false, error: error instanceof UploadError && error.status === 413 ? "fileTooLarge" : "network" };
  }
  onProgress?.(0.9);
  return { ok: true, photo: { path, derivatives, metadata: { width: file.width, height: file.height } } };
}
