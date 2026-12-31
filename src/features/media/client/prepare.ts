/**
 * Prepares a chosen file in the browser: checks type and size, measures it,
 * and draws the smaller copies the gallery loads instead of the original.
 *
 *   photo / drawing   thumb (720px) + display (2048px), unless already small
 *   GIF               no copies, so the animation is kept
 *   video             thumb + poster from a frame near the start
 *
 * Copies are re-encoded pixels, so they carry no EXIF (no GPS). A photo's
 * original is kept as the archive copy, without where it was taken
 * (strip-location.ts). Videos are kept as they are.
 */
import {
  DERIVATIVE_SIZES,
  IMAGE_TYPES,
  VIDEO_TYPES,
  isAudioMime,
  isImageMime,
  isVideoMime,
  maxBytesFor,
  type DerivativeExt,
  type AudioMime,
  type DerivativeVariant,
  type ImageMime,
  type VideoMime,
} from "../constants";
import { stripLocation } from "./strip-location";

export type Derivative = { blob: Blob; ext: DerivativeExt };

export type PreparedFile = {
  file: File;
  mime: ImageMime | VideoMime;
  isVideo: boolean;
  width?: number;
  height?: number;
  duration?: number;
  derivatives: Partial<Record<DerivativeVariant, Derivative>>;
  /** Object URL for the preview in the upload list. Revoke when done. */
  previewUrl: string;
};

export type PrepareError = "unsupportedType" | "fileTooLarge" | "unreadable";

const EXTENSION_MIME: Record<string, ImageMime | VideoMime> = Object.fromEntries([
  ...Object.entries(IMAGE_TYPES).map(([mime, ext]) => [ext, mime]),
  ...Object.entries(VIDEO_TYPES).map(([mime, ext]) => [ext, mime]),
  ["jpeg", "image/jpeg"],
  ["m4v", "video/mp4"],
]) as Record<string, ImageMime | VideoMime>;

/** Some browsers leave `type` empty for HEIC; fall back to the extension. */
export function detectMime(file: File): ImageMime | VideoMime | null {
  const type = file.type.toLowerCase();
  if (isImageMime(type) || isVideoMime(type)) return type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_MIME[ext] ?? null;
}

function fit(width: number, height: number, longest: number) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** WebP where the browser can encode it (Safari can't), JPEG otherwise. */
async function encode(source: CanvasImageSource, width: number, height: number, longest: number): Promise<Derivative | null> {
  const size = fit(width, height, longest);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, size.width, size.height);

  const webp = await toBlob(canvas, "image/webp", 0.82);
  if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp" };
  const jpeg = await toBlob(canvas, "image/jpeg", 0.85);
  return jpeg ? { blob: jpeg, ext: "jpg" } : null;
}

async function prepareImage(file: File, mime: ImageMime): Promise<PreparedFile | PrepareError> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // e.g. HEIC outside Safari: we couldn't show it in the gallery either.
    return "unreadable";
  }
  let kept: File;
  try {
    const bytes = stripLocation(new Uint8Array(await file.arrayBuffer()));
    kept = new File([bytes], file.name, { type: file.type, lastModified: file.lastModified });
  } catch {
    bitmap.close();
    return "unreadable";
  }
  const { width, height } = bitmap;
  const derivatives: PreparedFile["derivatives"] = {};

  if (mime !== "image/gif") {
    const thumb = await encode(bitmap, width, height, DERIVATIVE_SIZES.thumb);
    if (thumb) derivatives.thumb = thumb;
    const alreadyLight =
      Math.max(width, height) <= DERIVATIVE_SIZES.display &&
      file.size < 2 * 1024 * 1024 &&
      (mime === "image/jpeg" || mime === "image/webp" || mime === "image/png");
    if (!alreadyLight) {
      const display = await encode(bitmap, width, height, DERIVATIVE_SIZES.display);
      if (display) derivatives.display = display;
    }
  }
  bitmap.close();

  const previewUrl = URL.createObjectURL(derivatives.thumb?.blob ?? kept);
  return { file: kept, mime, isVideo: false, width, height, derivatives, previewUrl };
}

function once(target: HTMLVideoElement, event: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => done(false), timeoutMs);
    const onEvent = () => done(true);
    const onError = () => done(false);
    function done(value: boolean) {
      window.clearTimeout(timer);
      target.removeEventListener(event, onEvent);
      target.removeEventListener("error", onError);
      resolve(value);
    }
    target.addEventListener(event, onEvent, { once: true });
    target.addEventListener("error", onError, { once: true });
  });
}

async function prepareVideo(file: File, mime: VideoMime): Promise<PreparedFile> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  const derivatives: PreparedFile["derivatives"] = {};
  let width: number | undefined;
  let height: number | undefined;
  let duration: number | undefined;

  // A video this browser can't decode still uploads; it just has no still.
  if (await once(video, "loadeddata", 15000)) {
    width = video.videoWidth || undefined;
    height = video.videoHeight || undefined;
    duration = Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : undefined;
    video.currentTime = Math.min(1, (video.duration || 0) * 0.1);
    if (width && height && (await once(video, "seeked", 8000))) {
      const poster = await encode(video, width, height, DERIVATIVE_SIZES.poster);
      const thumb = await encode(video, width, height, DERIVATIVE_SIZES.thumb);
      if (poster) derivatives.poster = poster;
      if (thumb) derivatives.thumb = thumb;
    }
  }
  video.removeAttribute("src");
  video.load();
  URL.revokeObjectURL(url);

  const previewUrl = derivatives.thumb ? URL.createObjectURL(derivatives.thumb.blob) : "";
  return { file, mime, isVideo: true, width, height, duration, derivatives, previewUrl };
}

export async function prepareFile(file: File): Promise<{ ok: true; value: PreparedFile } | { ok: false; error: PrepareError }> {
  const mime = detectMime(file);
  if (!mime) return { ok: false, error: "unsupportedType" };
  if (file.size === 0) return { ok: false, error: "unreadable" };
  if (file.size > maxBytesFor(mime)) return { ok: false, error: "fileTooLarge" };

  if (isVideoMime(mime)) return { ok: true, value: await prepareVideo(file, mime) };
  const result = await prepareImage(file, mime);
  return typeof result === "string" ? { ok: false, error: result } : { ok: true, value: result };
}

/** The date a file was last modified, as YYYY-MM-DD in local time (a default for "when"). */
export function fileDate(file: File): string {
  const date = new Date(file.lastModified || Date.now());
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/* ------------------------------------------------------------------ audio */

/** Some browsers name audio differently from the bucket's list; map them onto it. */
const AUDIO_ALIASES: Record<string, AudioMime> = {
  "audio/mp3": "audio/mpeg",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-aac": "audio/aac",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
};
const AUDIO_EXTENSIONS: Record<string, AudioMime> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  wav: "audio/wav",
  weba: "audio/webm",
};

export function detectAudioMime(file: File): AudioMime | null {
  const type = file.type.toLowerCase();
  if (isAudioMime(type)) return type;
  if (AUDIO_ALIASES[type]) return AUDIO_ALIASES[type];
  return AUDIO_EXTENSIONS[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}

export type PreparedAudio = {
  file: File;
  mime: AudioMime;
  /** Seconds, when the browser could read it. */
  duration?: number;
  /** A small waveform (0–1 per bar), drawn by the player; empty if the browser couldn't decode it. */
  peaks: number[];
  previewUrl: string;
};

/** Loudest sample in each of `bars` slices of the first channel, scaled so the loudest bar is 1. */
export function waveformPeaks(samples: Float32Array, bars: number): number[] {
  if (samples.length === 0 || bars <= 0) return [];
  const size = Math.max(1, Math.floor(samples.length / bars));
  const peaks: number[] = [];
  for (let bar = 0; bar < bars; bar++) {
    let max = 0;
    const end = Math.min(samples.length, (bar + 1) * size);
    for (let i = bar * size; i < end; i += 16) max = Math.max(max, Math.abs(samples[i]));
    peaks.push(max);
  }
  const loudest = Math.max(...peaks) || 1;
  return peaks.map((peak) => Math.round((peak / loudest) * 100) / 100);
}

export const WAVEFORM_BARS = 64;

/** Checks an audio file, reads its length and draws its waveform. */
export async function prepareAudio(
  file: File,
): Promise<{ ok: true; value: PreparedAudio } | { ok: false; error: PrepareError }> {
  const mime = detectAudioMime(file);
  if (!mime) return { ok: false, error: "unsupportedType" };
  if (file.size === 0) return { ok: false, error: "unreadable" };
  if (file.size > maxBytesFor(mime)) return { ok: false, error: "fileTooLarge" };

  let duration: number | undefined;
  let peaks: number[] = [];
  try {
    const context = new AudioContext();
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    duration = Math.round(buffer.duration * 10) / 10;
    peaks = waveformPeaks(buffer.getChannelData(0), WAVEFORM_BARS);
    void context.close();
  } catch {
    // Not decodable here: it may still play elsewhere; the player draws a quiet line instead.
  }
  return { ok: true, value: { file, mime, duration, peaks, previewUrl: URL.createObjectURL(file) } };
}
