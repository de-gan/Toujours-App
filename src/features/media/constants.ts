/**
 * Upload and delivery rules shared by the browser (early feedback) and the
 * server (the check that counts). The bucket enforces its own MIME list and
 * 50 MiB ceiling as a last line.
 */

export const MEDIA_BUCKET = "relationship-media";

/** Kinds an uploaded file can be. */
export type MemoryMediaKind = "photo" | "video" | "drawing";
/** What the server accepts as an upload: the above, plus audio (for surprises only). */
export type UploadKind = MemoryMediaKind | "audio";

const MiB = 1024 * 1024;

export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
} as const;

export const VIDEO_TYPES = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
} as const;

/** The bucket's audio types (its allowed_mime_types), with their file extensions. */
export const AUDIO_TYPES = {
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/webm": "weba",
} as const;

export type ImageMime = keyof typeof IMAGE_TYPES;
export type VideoMime = keyof typeof VIDEO_TYPES;
export type AudioMime = keyof typeof AUDIO_TYPES;

export const MAX_IMAGE_BYTES = 25 * MiB;
export const MAX_VIDEO_BYTES = 50 * MiB; // the bucket's own limit
export const MAX_AUDIO_BYTES = 50 * MiB;
export const MAX_DERIVATIVE_BYTES = 5 * MiB;
export const MAX_FILES_PER_BATCH = 30;

export function isImageMime(value: string): value is ImageMime {
  return value in IMAGE_TYPES;
}

export function isVideoMime(value: string): value is VideoMime {
  return value in VIDEO_TYPES;
}

export function isAudioMime(value: string): value is AudioMime {
  return value in AUDIO_TYPES;
}

export function extensionFor(mime: ImageMime | VideoMime | AudioMime): string {
  if (isImageMime(mime)) return IMAGE_TYPES[mime];
  return isVideoMime(mime) ? VIDEO_TYPES[mime] : AUDIO_TYPES[mime];
}

export function maxBytesFor(mime: string): number {
  if (isAudioMime(mime)) return MAX_AUDIO_BYTES;
  return isVideoMime(mime) ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
}

/**
 * Derived copies live next to the original: `<original>.<variant>.<ext>`.
 * The Storage policy (migration 20261209120000) makes one readable exactly
 * when its original is.
 */
export type DerivativeVariant = "thumb" | "display" | "poster";
export type DerivativeExt = "webp" | "jpg";

export function derivativePath(original: string, variant: DerivativeVariant, ext: DerivativeExt): string {
  return `${original}.${variant}.${ext}`;
}

export const DERIVATIVE_SIZES: Record<DerivativeVariant, number> = {
  thumb: 720, // longest edge, grid and collage tiles
  display: 2048, // full-screen viewer
  poster: 1280, // video still
};

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ORIGINAL_EXT = "(jpg|png|webp|gif|heic|heif|mp4|mov|webm|mp3|m4a|aac|ogg|wav|weba)";

/** `{space}/{user}/{uuid}.{ext}`, the only original name the app creates. */
export const ORIGINAL_PATH = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.${ORIGINAL_EXT}$`);

/** Signed URLs live an hour; the client re-signs before or after they lapse. */
export const SIGNED_URL_TTL_SECONDS = 60 * 60;

/** Objects older than this with no media_assets row are treated as abandoned uploads. */
export const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;
