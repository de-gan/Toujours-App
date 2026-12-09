"use client";

/**
 * A video shown as its still frame, with a quiet play mark and duration.
 * Pass `onPlay` to make it a button; otherwise it's a picture inside
 * whatever link wraps it (e.g. a memory page).
 */
import { Play } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { MediaImage } from "./media-image";
import { formatDuration, type MediaSource, type Ratio } from "./types";

export function VideoPreview({
  media,
  ratio,
  priority,
  sizes,
  onPlay,
  className,
}: {
  media: MediaSource;
  ratio?: Ratio;
  priority?: boolean;
  sizes?: string;
  onPlay?: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  const overlay = (
    <>
      <span
        aria-hidden
        className="absolute top-1/2 left-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper/85 text-ink backdrop-blur-sm transition-transform duration-300 ease-out-soft group-hover:scale-105"
      >
        <Play strokeWidth={1.5} className="ml-0.5 size-5 fill-current" />
      </span>
      {media.durationSeconds !== undefined ? (
        <span className="absolute bottom-3 left-3 rounded-control bg-paper/85 px-2 py-1 text-label font-semibold text-ink numerals-tabular backdrop-blur-sm">
          {formatDuration(media.durationSeconds)}
        </span>
      ) : null}
    </>
  );

  const frame = <MediaImage media={media} ratio={ratio} priority={priority} sizes={sizes} />;

  if (onPlay) {
    return (
      <button
        type="button"
        onClick={onPlay}
        aria-label={media.alt ? `${t.media.play}: ${media.alt}` : t.media.play}
        className={cn("group relative block w-full cursor-pointer text-left", className)}
      >
        {frame}
        {overlay}
      </button>
    );
  }

  return (
    <div className={cn("group relative", className)}>
      {frame}
      {overlay}
    </div>
  );
}
