import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { MediaFigure } from "./media-figure";
import type { MediaSource, Ratio } from "./types";

/**
 * An asymmetric photo arrangement: a repeating five-slot composition with
 * varied widths, offsets and crops, so a gallery reads as a laid-out page
 * rather than a grid of equal tiles.
 *
 *   lg (12 cols)          md (6 cols)        phone (4 cols)
 *   ███████ ·  ████       ████ ··            ████
 *   ███████ ·  ████       ·· ████            ██ ██
 *   · █████ ·  ██████     ██████             ████
 *     █████    ██████     …                  …
 *   ·· ██████████ ··
 *
 * Each slot sets its crop ratio; the focal point keeps the subject in frame.
 * Links/items are the caller's concern: pass `wrap` to put each figure in a <Link>.
 */
export type MosaicItem = {
  id: string;
  media: MediaSource;
  caption?: ReactNode;
  date?: ReactNode;
};

type Slot = { className: string; ratio: Ratio; sizes: string };

const slots: readonly Slot[] = [
  {
    className: "col-span-4 md:col-span-4 lg:col-span-7",
    ratio: "landscape",
    sizes: "(min-width: 1024px) 58vw, 100vw",
  },
  {
    className: "col-span-2 md:col-span-2 lg:col-span-4 lg:col-start-9 lg:mt-28",
    ratio: "portrait",
    sizes: "(min-width: 1024px) 33vw, 50vw",
  },
  {
    className: "col-span-2 md:col-span-3 md:col-start-2 lg:col-span-5 lg:col-start-2",
    ratio: "portrait",
    sizes: "(min-width: 1024px) 42vw, 50vw",
  },
  {
    className: "col-span-4 md:col-span-3 lg:col-span-5 lg:col-start-8 lg:mt-40",
    ratio: "wide",
    sizes: "(min-width: 1024px) 42vw, 100vw",
  },
  {
    className: "col-span-4 md:col-span-6 lg:col-span-10 lg:col-start-2",
    ratio: "panorama",
    sizes: "(min-width: 1024px) 83vw, 100vw",
  },
];

export function MediaMosaic({
  items,
  wrap,
  className,
}: {
  items: readonly MosaicItem[];
  /** Wrap each figure, e.g. in a link to the memory. */
  wrap?: (item: MosaicItem, figure: ReactNode) => ReactNode;
  className?: string;
}) {
  return (
    <ul className={cn("grid-editorial gap-y-12 lg:gap-y-20", className)}>
      {items.map((item, i) => {
        const slot = slots[i % slots.length];
        const figure = (
          <MediaFigure
            media={item.media}
            caption={item.caption}
            date={item.date}
            ratio={slot.ratio}
            sizes={slot.sizes}
            priority={i === 0}
          />
        );
        return (
          <li key={item.id} className={slot.className}>
            {wrap ? wrap(item, figure) : figure}
          </li>
        );
      })}
    </ul>
  );
}

/** Loading state that holds the mosaic's exact shape. */
export function MediaMosaicSkeleton({ count = 5 }: { count?: number }) {
  const aspect: Record<Ratio, string> = {
    portrait: "aspect-[4/5]",
    tall: "aspect-[2/3]",
    square: "aspect-square",
    landscape: "aspect-[4/3]",
    wide: "aspect-[3/2]",
    panorama: "aspect-[21/9]",
    intrinsic: "aspect-[4/3]",
  };
  return (
    <ul aria-hidden className="grid-editorial gap-y-12 lg:gap-y-20">
      {Array.from({ length: count }, (_, i) => {
        const slot = slots[i % slots.length];
        return (
          <li key={i} className={cn(slot.className, "flex flex-col gap-3")}>
            <Skeleton className={aspect[slot.ratio]} />
            <Skeleton className="h-3.5 w-2/5" />
          </li>
        );
      })}
    </ul>
  );
}
