import "server-only";

/**
 * Registering and removing uploaded media, shared by every feature that
 * stores photos, videos or audio (memories, surprises). Runs as the member: the
 * Storage and media_assets policies decide what they may read, write or
 * delete; the checks here add what policies can't (size, type, signature).
 */
import { logError } from "@/lib/log";
import type { Member } from "@/features/auth/session";
import type { Json } from "@/lib/supabase/database.types";
import {
  MAX_DERIVATIVE_BYTES,
  MEDIA_BUCKET,
  ORIGINAL_PATH,
  derivativePath,
  maxBytesFor,
  type DerivativeVariant,
  type UploadKind,
} from "../constants";
import { assetPaths, mediaInUseElsewhere, mimeMatchesKind, verifySignature, type Supabase } from "./media";

export type UploadedObject = {
  /** The original's path, as the browser uploaded it. */
  path: string;
  kind: UploadKind;
  /** Which small copies the browser uploaded next to it, by extension. */
  derivatives: Partial<Record<DerivativeVariant, "webp" | "jpg" | null>>;
  /** Presentation hints measured in the browser (display only). */
  metadata: { width?: number; height?: number; duration?: number };
};

export type RegisterAssetError = "notAllowed" | "uploadMissing" | "invalidFile" | "fileTooLarge" | "failed";

export type RegisteredAsset = { id: string; storage_path: string; metadata: unknown; discard: () => Promise<void> };

/**
 * Verifies an upload (an app-named original in the member's own folder, of
 * the declared kind, within size, with a matching file signature), keeps the
 * valid small copies, and records it in media_assets. On any failure the
 * uploaded objects are removed. `hidden` media stays invisible to the
 * partner until the thing that holds it is revealed (is_media_revealed).
 */
export async function registerUploadedAsset(
  supabase: Supabase,
  member: Member,
  upload: UploadedObject,
  options: { visibility: "shared" | "hidden"; source: string },
): Promise<{ ok: true; asset: RegisteredAsset } | { ok: false; error: RegisterAssetError }> {
  const { path, kind, derivatives, metadata } = upload;

  const match = ORIGINAL_PATH.exec(path);
  if (!match || match[1] !== member.spaceId || match[2] !== member.id) return { ok: false, error: "notAllowed" };

  const storage = supabase.storage.from(MEDIA_BUCKET);
  const derivativePaths = (Object.entries(derivatives) as [DerivativeVariant, "webp" | "jpg" | null | undefined][])
    .filter(
      ([variant, ext]) =>
        ext && kind !== "audio" && (kind === "video" ? variant !== "display" : variant !== "poster"),
    )
    .map(([variant, ext]) => [variant, derivativePath(path, variant, ext!)] as const);
  const discard = async () => {
    await storage.remove([path, ...derivativePaths.map(([, p]) => p)]);
  };

  // What Storage actually holds, not what the browser said.
  const { data: info, error: infoError } = await storage.info(path);
  if (infoError || !info) {
    logError("memories.registerUploadedAsset", infoError);
    return { ok: false, error: "uploadMissing" };
  }
  const mime = (info.contentType ?? "").toLowerCase();
  const size = info.size ?? 0;
  if (!mimeMatchesKind(mime, kind)) {
    await discard();
    return { ok: false, error: "invalidFile" };
  }
  if (size <= 0 || size > maxBytesFor(mime)) {
    await discard();
    return { ok: false, error: "fileTooLarge" };
  }
  if (!(await verifySignature(supabase, path, mime))) {
    await discard();
    return { ok: false, error: "invalidFile" };
  }

  // Derivatives are optional (some formats can't be decoded in every browser).
  const recorded: Partial<Record<`${DerivativeVariant}_path`, string>> = {};
  for (const [variant, derivative] of derivativePaths) {
    const { data } = await storage.info(derivative);
    const type = (data?.contentType ?? "").toLowerCase();
    if (data && (type === "image/webp" || type === "image/jpeg") && (data.size ?? 0) <= MAX_DERIVATIVE_BYTES) {
      recorded[`${variant}_path`] = derivative;
    } else if (data) {
      await storage.remove([derivative]);
    }
  }

  const stored = { ...metadata, ...recorded, source: options.source } satisfies Record<string, Json | undefined>;
  const { data: asset, error } = await supabase
    .from("media_assets")
    .insert({
      space_id: member.spaceId,
      uploaded_by: member.id,
      storage_path: path,
      media_type: kind,
      mime_type: mime,
      file_size: size,
      visibility: options.visibility,
      metadata: stored,
    })
    .select("id, storage_path, metadata")
    .single();
  if (error || !asset) {
    logError("memories.registerUploadedAsset", error);
    await discard();
    return { ok: false, error: "failed" };
  }

  const remove = async () => {
    await supabase.from("media_assets").delete().eq("id", asset.id).eq("uploaded_by", member.id);
    await discard();
  };
  return { ok: true, asset: { ...asset, discard: remove } };
}

/**
 * Deletes a media row and its files once nothing else refers to it. Only the
 * uploader's own media is touched; keeping a file is the safe mistake.
 */
export async function removeMediaIfUnused(
  supabase: Supabase,
  member: Member,
  media: { id: string; storage_path: string; metadata: unknown; uploaded_by: string },
): Promise<void> {
  if (media.uploaded_by !== member.id || (await mediaInUseElsewhere(supabase, media.id))) return;
  const { data: removed } = await supabase
    .from("media_assets")
    .delete()
    .eq("id", media.id)
    .eq("uploaded_by", member.id)
    .select("id");
  if (removed && removed.length > 0) {
    await supabase.storage.from(MEDIA_BUCKET).remove(assetPaths(media));
  }
}

const UNUSED_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Removes the member's own media from one feature (`metadata.source`) that
 * nothing points to any more and that is more than a day old. A file taken
 * off something is never deleted straight away: an undo may bring it back,
 * or the partner may have removed it while it is the uploader's to delete.
 */
export async function sweepUnusedMedia(supabase: Supabase, member: Member, source: string): Promise<void> {
  const { data, error } = await supabase
    .from("media_assets")
    .select("id, storage_path, metadata, uploaded_by")
    .eq("space_id", member.spaceId)
    .eq("uploaded_by", member.id)
    .eq("metadata->>source", source)
    .lt("created_at", new Date(Date.now() - UNUSED_GRACE_MS).toISOString())
    .limit(50);
  if (error || !data) return;
  for (const media of data) {
    await removeMediaIfUnused(supabase, member, media);
  }
}
