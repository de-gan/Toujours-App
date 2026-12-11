"use client";

/**
 * The base of all photography: a frame with a fixed crop ratio, the image
 * cropped around its focal point, and honest states.
 *
 *   pending  no src yet (uploading, or awaiting a signed URL) → plain plate
 *   loading  src set, bytes in flight → breathing plate, image fades in
 *   error    failed to load → plate with a short explanation
 *
 * Uses <img> rather than next/image on purpose: sources are short-lived
 * signed URLs from a private bucket (see FRONTEND_ARCHITECTURE.md §9).
 */
import { ImageOff } from "lucide-react";
import { useCallback, useState, type CSSProperties } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { objectPosition, ratios, type MediaSource, type Ratio } from "./types";

export function MediaImage({
  media,
  ratio = "intrinsic",
  priority = false,
  sizes = "100vw",
  className,
  imageClassName,
  onError,
  fit = "cover",
}: {
  media: MediaSource;
  /** Crop ratio. "intrinsic" keeps the photo's own proportions when known. */
  ratio?: Ratio;
  /** Above-the-fold hero images: load eagerly with high priority. */
  priority?: boolean;
  sizes?: string;
  className?: string;
  /** Extra classes on the <img>, e.g. a hover scale inside a link. */
  imageClassName?: string;
  /** Called when the image fails, e.g. so an expired signed URL can be renewed. */
  onError?: () => void;
  /**
   * "cover" fills the frame (cropping if the frame's proportions differ);
   * "contain" shows the whole picture inside it, on paper once loaded.
   */
  fit?: "cover" | "contain";
}) {
  const { t } = useI18n();
  const src = media.kind === "video" ? media.posterSrc : media.src;
  // Tracked per URL, so a renewed URL starts loading afresh.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const status = src && src === failedSrc ? "error" : src && src === loadedSrc ? "loaded" : "loading";

  const fail = useCallback(() => {
    setFailedSrc(src ?? null);
    onError?.();
  }, [src, onError]);

  // Images served from cache may finish before hydration attaches onLoad.
  const imgRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img?.complete) return;
      if (img.naturalWidth > 0) setLoadedSrc(src ?? null);
      else fail();
    },
    [fail, src],
  );

  const aspectRatio =
    ratio === "intrinsic"
      ? media.width && media.height
        ? `${media.width} / ${media.height}`
        : ratios.landscape
      : ratios[ratio];

  const style: CSSProperties = { aspectRatio };

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-media",
        fit === "contain" && status === "loaded" ? "bg-transparent" : "bg-plate",
        className,
      )}
      style={style}
    >
      {src && status !== "error" ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed private URLs, see header
        <img
          ref={imgRef}
          src={src}
          alt={media.alt}
          width={media.width}
          height={media.height}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          onLoad={() => setLoadedSrc(src ?? null)}
          onError={fail}
          style={{ objectPosition: objectPosition(media.focalPoint) }}
          className={cn(
            "absolute inset-0 size-full transition-[opacity,transform] duration-700 ease-out-soft",
            fit === "contain" ? "object-contain" : "object-cover",
            status === "loaded" ? "opacity-100" : "opacity-0",
            imageClassName,
          )}
        />
      ) : null}

      {src && status === "loading" ? (
        <div aria-hidden className="absolute inset-0 animate-shimmer bg-plate motion-reduce:animate-none" />
      ) : null}

      {!src ? (
        <div role="img" aria-label={media.alt || t.media[media.kind]} className="absolute inset-0" />
      ) : null}

      {status === "error" ? (
        <div className="absolute inset-0 flex flex-col items-start justify-end gap-2 p-5 text-ink-soft">
          <ImageOff aria-hidden strokeWidth={1.3} className="size-5" />
          <p className="text-caption">{t.media.unavailable}</p>
        </div>
      ) : null}
    </div>
  );
}
