"use client";

/**
 * Full-screen viewer, set like a printed page: the picture on paper with a
 * margin, its details beside it (below on phones).
 *
 * - ← / → and on-screen arrows move through the list; swipe on touch.
 * - Photos show the small copy at once, then the full-size one over it.
 * - Videos play from the original file with native controls.
 * - Edit and delete appear only for the person who added the memory.
 * - Near the end of a loaded list, the next page is requested.
 * - Text appears in the reader's language when a translation exists, with a
 *   way back to the author's original.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { InkDot } from "@/components/brand/partner-ink";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { authorOf, formatDay, memoryDay, memoryText } from "../client/format";
import { albumPath } from "../paths";
import type { AlbumView, MemberName, MemoryView } from "../types";
import { MemoryDeleteDialog, MemoryEditDialog } from "./memory-dialogs";
import { useMemoryLabel } from "./memory-tile";

export type ViewerProps = {
  items: readonly MemoryView[];
  index: number | null;
  onIndexChange: (index: number | null) => void;
  members: readonly MemberName[];
  albums: readonly AlbumView[];
  hasMore: boolean;
  onNearEnd: () => void;
  onRenew: (id: string) => void;
  /** A translation into the reader's language is being prepared. */
  isTranslating?: (memory: MemoryView) => boolean;
  onSaved: (memory: MemoryView) => void;
  onDeleted: (id: string) => void;
  /** On an album page: offer "Remove from this album" (both members may). */
  albumAction?: { label: string; run: (memory: MemoryView) => void };
};

function Stage({ memory, label, onRenew }: { memory: MemoryView; label: string; onRenew: () => void }) {
  const [loaded, setLoaded] = useState<string | null>(null);

  if (memory.kind === "video") {
    return memory.urls.original ? (
      <video
        key={memory.urls.original}
        src={memory.urls.original}
        poster={memory.urls.poster}
        controls
        playsInline
        preload="metadata"
        aria-label={label}
        onError={onRenew}
        className="max-h-full max-w-full bg-plate"
      />
    ) : (
      <div role="img" aria-label={label} className="aspect-video w-full max-w-3xl bg-plate" />
    );
  }

  const display = memory.urls.display;
  if (!display) return <div role="img" aria-label={label} className="aspect-[4/3] w-full max-w-3xl bg-plate" />;

  // Both layers fill the stage and fit inside it, so the small copy holds the
  // place (at the right proportions) until the full-size one has loaded.
  const layer = "absolute inset-0 size-full object-contain";
  return (
    <div className="relative size-full">
      {memory.urls.thumb && loaded !== display ? (
        // eslint-disable-next-line @next/next/no-img-element -- private signed URL
        <img src={memory.urls.thumb} alt="" aria-hidden className={layer} />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- private signed URL */}
      <img
        key={display}
        src={display}
        alt={label}
        decoding="async"
        onLoad={() => setLoaded(display)}
        onError={onRenew}
        className={cn(layer, "transition-opacity duration-500", loaded === display ? "opacity-100" : "opacity-0")}
      />
    </div>
  );
}

/** "Translated from French · Show original", or a quiet note while one is prepared. */
function TranslationNote({
  translatedFrom,
  showingOriginal,
  translating,
  onToggle,
}: {
  translatedFrom: "en" | "fr" | null;
  showingOriginal: boolean;
  translating: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const copy = t.translation;
  if (translating) {
    return (
      <p role="status" className="text-small text-ink-soft">
        {copy.translating}
      </p>
    );
  }
  if (!translatedFrom && !showingOriginal) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-small text-ink-soft">
      {translatedFrom ? <span>{copy.translatedFrom[translatedFrom]}</span> : null}
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={showingOriginal}
        className="inline-flex min-h-11 cursor-pointer items-center underline decoration-line underline-offset-[6px] hover:text-ink hover:decoration-brand"
      >
        {showingOriginal ? copy.showTranslation : copy.showOriginal}
      </button>
    </p>
  );
}

export function MemoryViewer({
  items,
  index,
  onIndexChange,
  members,
  albums,
  hasMore,
  onNearEnd,
  onRenew,
  isTranslating,
  onSaved,
  onDeleted,
  albumAction,
}: ViewerProps) {
  const { locale, t } = useI18n();
  const labelOf = useMemoryLabel();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** The memory whose original text the reader asked to see. */
  const [originalOf, setOriginalOf] = useState<string | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const open = index !== null && index < items.length;
  const memory = open ? items[index] : null;
  const total = items.length;

  const go = (step: 1 | -1) => {
    if (index === null) return;
    const next = index + step;
    if (next >= 0 && next < total) onIndexChange(next);
  };

  // Ask for the next page before the end, and warm the neighbours' images.
  useEffect(() => {
    if (index === null) return;
    if (hasMore && index >= total - 3) onNearEnd();
    for (const neighbour of [items[index + 1], items[index - 1]]) {
      const src = neighbour?.kind === "video" ? neighbour.urls.poster : neighbour?.urls.display;
      if (src) new Image().src = src;
    }
  }, [index, items, total, hasMore, onNearEnd]);

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "touch") swipe.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(event.clientY - start.y) * 1.5) go(dx < 0 ? 1 : -1);
  };

  const author = memory ? authorOf(memory, members) : undefined;
  const authorName = memory?.mine ? t.memories.you : (author?.name ?? t.memories.partner);
  const text = memory ? memoryText(memory, locale, originalOf === memory.id) : null;
  const translatable = memory ? Boolean(memory.translations[locale]) && memory.sourceLocale !== locale : false;
  const translating = memory ? (isTranslating?.(memory) ?? false) : false;
  const memoryAlbums = memory ? albums.filter((album) => memory.albumIds.includes(album.id)) : [];
  const label = memory ? labelOf(memory) : "";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(value) => !value && onIndexChange(null)}>
      <AnimatePresence>
        {open && memory ? (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Content
              asChild
              forceMount
              aria-describedby={undefined}
              onKeyDown={(event) => {
                if (event.target instanceof HTMLElement && event.target.closest("video, input, textarea")) return;
                if (event.key === "ArrowRight") go(1);
                if (event.key === "ArrowLeft") go(-1);
              }}
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.base, ease: ease.outSoft }}
                className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper text-ink outline-none lg:flex-row lg:overflow-hidden"
              >
                <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>

                {/* Picture */}
                <div
                  className="relative flex h-[68dvh] shrink-0 touch-pan-y items-center justify-center px-3 pt-16 pb-4 sm:px-16 lg:h-auto lg:flex-1 lg:py-16"
                  onPointerDown={onPointerDown}
                  onPointerUp={onPointerUp}
                >
                  <div className="absolute inset-x-0 top-0 flex h-16 items-center justify-between px-3 sm:px-5">
                    <span className="type-label text-ink-soft numerals-tabular" aria-live="polite">
                      {interpolate(t.memories.viewer.position, { index: (index ?? 0) + 1, total })}
                    </span>
                    <DialogPrimitive.Close
                      aria-label={t.common.close}
                      className="grid size-11 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors duration-200 hover:bg-ivory hover:text-ink"
                    >
                      <X aria-hidden strokeWidth={1.5} className="size-5" />
                    </DialogPrimitive.Close>
                  </div>

                  <Stage key={memory.id} memory={memory} label={label} onRenew={() => onRenew(memory.id)} />

                  <button
                    type="button"
                    onClick={() => go(-1)}
                    disabled={index === 0}
                    aria-label={t.memories.viewer.previous}
                    className="absolute top-1/2 left-1 hidden size-12 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-ivory hover:text-ink disabled:invisible sm:grid lg:left-3"
                  >
                    <ChevronLeft aria-hidden strokeWidth={1.25} className="size-7" />
                  </button>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    disabled={index === total - 1}
                    aria-label={t.memories.viewer.next}
                    className="absolute top-1/2 right-1 hidden size-12 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors hover:bg-ivory hover:text-ink disabled:invisible sm:grid lg:right-3"
                  >
                    <ChevronRight aria-hidden strokeWidth={1.25} className="size-7" />
                  </button>
                </div>

                {/* Details */}
                <aside className="flex flex-col gap-6 border-line px-gutter pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] lg:w-[24rem] lg:shrink-0 lg:overflow-y-auto lg:border-l lg:px-10 lg:pt-24">
                  <div className="flex flex-col gap-3">
                    <time dateTime={memoryDay(memory)} className="type-label text-ink-soft first-letter:uppercase">
                      {formatDay(memoryDay(memory), locale, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </time>
                    {text?.title ? (
                      <h2 lang={text.lang} className="type-title text-[clamp(1.75rem,1.4rem+1vw,2.25rem)]">
                        {text.title}
                      </h2>
                    ) : null}
                    {text?.caption ? (
                      <p lang={text.lang} className="font-serif text-subheading leading-relaxed text-ink whitespace-pre-line">
                        {text.caption}
                      </p>
                    ) : null}
                    <TranslationNote
                      translatedFrom={text?.translatedFrom ?? null}
                      showingOriginal={originalOf === memory.id && translatable}
                      translating={translating}
                      onToggle={() => setOriginalOf((current) => (current === memory.id ? null : memory.id))}
                    />
                  </div>

                  <p className="flex items-center gap-2 text-small text-ink-soft">
                    {author ? <InkDot ink={author.ink} /> : null}
                    {interpolate(t.memories.addedBy, { name: authorName })}
                  </p>

                  {memoryAlbums.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      <h3 className="type-label text-ink-soft">{t.memories.viewer.inAlbums}</h3>
                      <ul className="flex flex-wrap gap-x-4 gap-y-1">
                        {memoryAlbums.map((album) => (
                          <li key={album.id}>
                            <Link
                              href={albumPath(locale, album.id)}
                              className="inline-flex min-h-11 items-center text-small text-ink underline decoration-line underline-offset-[6px] hover:decoration-brand"
                            >
                              {album.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-3 border-t border-line pt-6">
                    {memory.mine ? (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                          {t.memories.viewer.edit}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>
                          {t.memories.viewer.delete}
                        </Button>
                      </>
                    ) : null}
                    {albumAction ? (
                      <Button variant="secondary" size="sm" onClick={() => albumAction.run(memory)}>
                        {albumAction.label}
                      </Button>
                    ) : null}
                    {memory.urls.original ? (
                      <Button variant="quiet" size="sm" asChild>
                        <a href={memory.urls.original} target="_blank" rel="noreferrer">
                          {t.memories.viewer.original}
                          <ExternalLink aria-hidden strokeWidth={1.5} />
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </aside>
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>

      {memory?.mine ? (
        <>
          <MemoryEditDialog
            key={`edit-${memory.id}-${editing}`}
            memory={memory}
            albums={albums}
            open={editing}
            onOpenChange={setEditing}
            onSaved={onSaved}
          />
          <MemoryDeleteDialog
            memory={memory}
            open={deleting}
            onOpenChange={setDeleting}
            onDeleted={(id) => {
              if (index !== null && index >= total - 1) onIndexChange(total > 1 ? index - 1 : null);
              onDeleted(id);
            }}
          />
        </>
      ) : null}
    </DialogPrimitive.Root>
  );
}
