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
import { MEDIA_BUCKET } from "../constants";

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
