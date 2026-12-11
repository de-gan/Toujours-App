"use client";

import { Play } from "lucide-react";
import { MediaImage } from "@/components/media/media-image";
import { formatDuration, type MediaSource, type Ratio } from "@/components/media/types";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { formatDay, memoryDay, memoryText } from "../client/format";
import type { MemoryView } from "../types";

/** What a screen reader hears for a memory: its title, caption, or kind and date. */
export function useMemoryLabel() {
  const { locale, t } = useI18n();
  return (memory: MemoryView) => {
    const shown = memoryText(memory, locale);
    const text = shown.title ?? shown.caption;
    if (text) return text;
    const date = formatDay(memoryDay(memory), locale, { day: "numeric", month: "long", year: "numeric" });
    return `${t.media[memory.kind]}, ${date}`;
  };
}

export function tileSource(memory: MemoryView, alt: string): MediaSource {
  return {
    kind: memory.kind,
    src: memory.urls.thumb,
    posterSrc: memory.urls.thumb,
    alt,
    width: memory.width,
    height: memory.height,
    durationSeconds: memory.duration,
  };
}

/**
 * A memory as a picture you can open, at its own proportions (never cropped
 * or zoomed). Loads the small copy only; the viewer fetches the full size.
 */
export function MemoryTile({
  memory,
  onOpen,
  onMediaError,
  ratio = "intrinsic",
  fit,
  sizes,
  className,
  frameClassName,
}: {
  memory: MemoryView;
  onOpen: () => void;
  onMediaError?: () => void;
  ratio?: Ratio;
  /** Defaults to "cover" when the frame has the picture's own proportions, "contain" otherwise. */
  fit?: "cover" | "contain";
  sizes?: string;
  className?: string;
  frameClassName?: string;
}) {
  const { t } = useI18n();
  const label = useMemoryLabel()(memory);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={interpolate(t.memories.open, { title: label })}
      className={cn("group relative block w-full cursor-zoom-in overflow-hidden rounded-media text-left", className)}
    >
      <MediaImage
        media={tileSource(memory, "")}
        ratio={ratio}
        sizes={sizes}
        onError={onMediaError}
        className={frameClassName}
        fit={fit ?? (memory.width && memory.height && ratio === "intrinsic" ? "cover" : "contain")}
        imageClassName="group-hover:opacity-90"
      />
      {memory.kind === "video" ? (
        <span
          aria-hidden
          className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-control bg-paper/85 px-2 py-1 text-label font-semibold text-ink numerals-tabular backdrop-blur-sm"
        >
          <Play strokeWidth={1.75} className="size-3 fill-current" />
          {memory.duration !== undefined ? formatDuration(memory.duration) : null}
        </span>
      ) : null}
    </button>
  );
}
