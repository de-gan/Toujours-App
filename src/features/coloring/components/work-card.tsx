/** One picture in a gallery: pale until it is finished, with how far it has come. */
import { Check, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function CardPicture({ src, alt, width, height, finished }: { src: string; alt: string; width: number; height: number; finished: boolean }) {
  return (
    <span className="block overflow-hidden rounded-media bg-[#fffdf8] shadow-[inset_0_0_0_1px_var(--color-line)]">
      {/* Our own drawing, or a small private one kept with the page: nothing to optimize. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        draggable={false}
        className={cn(
          "aspect-[3/4] h-auto w-full object-cover transition-[opacity,scale] duration-500 ease-out-soft group-hover:scale-[1.02]",
          finished ? "opacity-100" : "opacity-55 group-hover:opacity-75",
        )}
      />
    </span>
  );
}

export function CardCaption({ title, detail, share, finished, shared, finishedLabel, sharedLabel }: {
  title: string;
  detail: ReactNode;
  /** 0 to 1; null before it is started. */
  share: number | null;
  finished: boolean;
  shared: boolean;
  finishedLabel: string;
  sharedLabel: string;
}) {
  return (
    <span className="mt-3 flex flex-col gap-1">
      <span className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate font-serif text-[1.125rem] leading-snug text-ink">{title}</span>
        {shared ? <UsersRound aria-label={sharedLabel} role="img" strokeWidth={1.5} className="size-4 shrink-0 self-center text-sage-text" /> : null}
        {finished ? <Check aria-label={finishedLabel} role="img" strokeWidth={1.8} className="size-4 shrink-0 self-center text-brand" /> : null}
      </span>
      <span className="text-caption text-ink-soft numerals-tabular">{detail}</span>
      {share !== null && !finished ? (
        <span aria-hidden className="mt-1 block h-0.5 bg-stone">
          <span className="block h-full bg-brand" style={{ width: `${Math.max(3, share * 100)}%` }} />
        </span>
      ) : null}
    </span>
  );
}

export const galleryGrid = "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-10";

/** A place with no picture yet, exactly the size of one. */
export const cardPlaceholder =
  "flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 rounded-media bg-ivory shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors duration-200 group-hover:bg-linen";
