/**
 * Media presentation types, shaped for real `media_assets` rows.
 *
 * `media_assets.media_type` is CHECK-constrained to photo | video | drawing.
 * `media_assets.metadata` is free-form jsonb (default '{}'). The frontend reads
 * the keys below if present and tolerates their absence: nothing in the
 * database changes. The upload flow (later phase) should write them.
 *
 *   width, height      intrinsic pixel size (for aspect ratio, no layout shift)
 *   duration           seconds (video)
 *   focal: { x, y }    0–1, the subject's position, used for cropping
 *   poster_path        storage path of a video's still frame
 *   thumb_path         storage path of the grid thumbnail
 *   display_path       storage path of the full-screen copy
 */
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";

export type MediaKind = "photo" | "video" | "drawing";

export type FocalPoint = { x: number; y: number };

export type MediaSource = {
  kind: MediaKind;
  /** Short-lived signed URL. Undefined while pending: a plate is shown. */
  src?: string;
  /** Video still (signed URL). */
  posterSrc?: string;
  /** Describe the photograph; empty string only if purely decorative. */
  alt: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  focalPoint?: FocalPoint;
};

const unit = z.number().min(0).max(1);

const metadataSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    duration: z.number().nonnegative(),
    focal: z.object({ x: unit, y: unit }),
    poster_path: z.string().min(1),
    thumb_path: z.string().min(1),
    display_path: z.string().min(1),
  })
  .partial();

export type MediaMetadata = z.infer<typeof metadataSchema>;

/** Read the known keys from `media_assets.metadata`, ignoring anything malformed. */
export function parseMediaMetadata(value: unknown): MediaMetadata {
  if (typeof value !== "object" || value === null) return {};
  const out: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(metadataSchema.shape)) {
    const parsed = schema.safeParse((value as Record<string, unknown>)[key]);
    if (parsed.success && parsed.data !== undefined) out[key] = parsed.data;
  }
  return out as MediaMetadata;
}

type MediaAssetRow = Database["public"]["Tables"]["media_assets"]["Row"];

function isMediaKind(value: string): value is MediaKind {
  return value === "photo" || value === "video" || value === "drawing";
}

/**
 * Build a presentation source from a row plus the signed URLs the server
 * created for it. Signing happens server-side, per request, for members only.
 */
export function mediaFromAsset(
  asset: Pick<MediaAssetRow, "media_type" | "metadata">,
  urls: { src?: string; posterSrc?: string },
  alt: string,
): MediaSource {
  const meta = parseMediaMetadata(asset.metadata);
  return {
    kind: isMediaKind(asset.media_type) ? asset.media_type : "photo",
    src: urls.src,
    posterSrc: urls.posterSrc,
    alt,
    width: meta.width,
    height: meta.height,
    durationSeconds: meta.duration,
    focalPoint: meta.focal,
  };
}

/** CSS object-position for a focal point; centre by default. */
export function objectPosition(focal?: FocalPoint): string {
  if (!focal) return "50% 50%";
  return `${Math.round(focal.x * 100)}% ${Math.round(focal.y * 100)}%`;
}

/** "1:24" / "12:05" — durations are language-neutral. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/** Crop ratios used across the system. Photographs are cropped, never stretched. */
export const ratios = {
  portrait: "4 / 5",
  tall: "2 / 3",
  square: "1 / 1",
  landscape: "4 / 3",
  wide: "3 / 2",
  panorama: "21 / 9",
} as const;

export type Ratio = keyof typeof ratios | "intrinsic";
