import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MediaImage } from "./media-image";
import { VideoPreview } from "./video-preview";
import type { MediaSource, Ratio } from "./types";

/**
 * One photograph given a whole spread: large and asymmetric, with its words
 * set beside it in the remaining columns, the way a magazine opens a story.
 *
 * Mobile: the photograph runs edge to edge (bleeds past the gutters), the
 * text follows below. Desktop: image across 8 columns, text in 3, aligned to
 * the image's foot. `side` mirrors the composition.
 */
export function EditorialFeature({
  media,
  title,
  body,
  meta,
  side = "left",
  ratio = "landscape",
  priority,
}: {
  media: MediaSource;
  title?: ReactNode;
  body?: ReactNode;
  /** Small line above the title: a date, a place. */
  meta?: ReactNode;
  side?: "left" | "right";
  ratio?: Ratio;
  priority?: boolean;
}) {
  const imageLeft = side === "left";
  const sizes = "(min-width: 1024px) 66vw, (min-width: 768px) 83vw, 100vw";
  return (
    <article className="grid-editorial gap-y-6 lg:items-end">
      <div
        className={cn(
          "col-span-full -mx-gutter md:mx-0 md:col-span-5 lg:col-span-8 lg:row-start-1",
          imageLeft ? "lg:col-start-1" : "lg:col-start-5",
        )}
      >
        {media.kind === "video" ? (
          <VideoPreview media={media} ratio={ratio} priority={priority} sizes={sizes} className="[&>div]:rounded-none md:[&>div]:rounded-media" />
        ) : (
          <MediaImage media={media} ratio={ratio} priority={priority} sizes={sizes} className="rounded-none md:rounded-media" />
        )}
      </div>
      {title || body || meta ? (
        <div
          className={cn(
            "col-span-full flex flex-col gap-3 md:col-span-4 lg:col-span-3 lg:row-start-1 lg:pb-2",
            imageLeft ? "lg:col-start-10" : "lg:col-start-1",
          )}
        >
          {meta ? <p className="type-label text-gold-text numerals-tabular">{meta}</p> : null}
          {title ? <h3 className="type-heading text-ink">{title}</h3> : null}
          {body ? <p className="text-ink-soft">{body}</p> : null}
        </div>
      ) : null}
    </article>
  );
}
