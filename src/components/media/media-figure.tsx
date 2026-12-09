import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MediaImage } from "./media-image";
import { VideoPreview } from "./video-preview";
import type { MediaSource, Ratio } from "./types";

/**
 * A photograph with its caption, set like a gallery label: the caption in
 * italic serif, the date in small Manrope figures at the right.
 * Videos get the play mark and duration automatically.
 */
export function MediaFigure({
  media,
  caption,
  date,
  ratio,
  priority,
  sizes,
  className,
}: {
  media: MediaSource;
  caption?: ReactNode;
  /** Pre-formatted date (formatDate). */
  date?: ReactNode;
  ratio?: Ratio;
  priority?: boolean;
  sizes?: string;
  className?: string;
}) {
  const frame =
    media.kind === "video" ? (
      <VideoPreview media={media} ratio={ratio} priority={priority} sizes={sizes} />
    ) : (
      <MediaImage media={media} ratio={ratio} priority={priority} sizes={sizes} />
    );

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      {frame}
      {caption || date ? (
        <figcaption className="flex items-baseline justify-between gap-6">
          {caption ? <span className="font-serif text-body text-ink italic">{caption}</span> : <span />}
          {date ? <span className="shrink-0 text-caption text-ink-soft numerals-tabular">{date}</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
