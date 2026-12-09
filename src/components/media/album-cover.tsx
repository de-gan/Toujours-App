import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MediaImage } from "./media-image";
import type { MediaSource } from "./types";

/**
 * An album as a book cover: a tall photograph, the title in serif beneath,
 * and a count. No card, no border: the photograph is the object.
 * `albums.cover_media_id` may be null, so the cover falls back to a plate.
 */
export function AlbumCover({
  href,
  title,
  count,
  cover,
  className,
}: {
  href: string;
  title: ReactNode;
  /** Pre-formatted, e.g. plural(t.media.items, n, locale). */
  count?: ReactNode;
  cover: MediaSource;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("group flex flex-col gap-4 rounded-media", className)}>
      <MediaImage
        media={cover}
        ratio="tall"
        sizes="(min-width: 1024px) 25vw, 50vw"
        imageClassName="group-hover:scale-[1.025]"
      />
      <span className="flex flex-col gap-1">
        <span className="type-heading text-[1.375rem] text-ink decoration-1 underline-offset-[5px] group-hover:underline">
          {title}
        </span>
        {count ? <span className="text-caption text-ink-soft numerals-tabular">{count}</span> : null}
      </span>
    </Link>
  );
}
