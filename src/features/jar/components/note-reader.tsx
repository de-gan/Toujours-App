"use client";

/**
 * Reading a note: the folded paper opens out over the page.
 *
 * The note keeps its paper colour (in both themes), with a faint crease
 * across the middle where it was folded. The original comes first; a
 * translation into the other language, made when it was written, is one
 * tap away. Closing folds it back: nothing is lost, it stays in the jar and
 * among the notes found.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Languages, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { PartnerInk } from "@/components/brand/partner-ink";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { JarNote } from "../types";
import { PAPER, PAPER_INK, PAPER_INK_SOFT } from "./paper";

const INK_COLOR: Record<PartnerInk, string> = { 1: "#56604d", 2: "#8a5d4b" };

export function NoteReader({
  note,
  open,
  onOpenChange,
  authorName,
  authorInk,
  recipientName,
  timeZone,
  onAnother,
}: {
  note: JarNote | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authorName: string;
  authorInk: PartnerInk;
  recipientName: string;
  timeZone: string | null;
  /** Offered when there's another note to take from the same jar. */
  onAnother?: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && note ? (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-wine/45 backdrop-blur-[3px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.slow, ease: ease.outSoft }}
              />
            </DialogPrimitive.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4 [perspective:1200px] sm:p-8">
              <DialogPrimitive.Content asChild forceMount aria-describedby={undefined}>
                <motion.article
                  key={note.id}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, rotateX: -70, scaleY: 0.35, y: 60 }}
                  animate={{ opacity: 1, rotateX: 0, scaleY: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, rotateX: 50, scaleY: 0.4, y: 40 }}
                  transition={{ duration: reduce ? duration.base : 0.6, ease: ease.outSoft }}
                  style={{ transformOrigin: "50% 100%", backgroundColor: PAPER[note.paper].fill, color: PAPER_INK }}
                  className="pointer-events-auto relative flex max-h-[min(44rem,calc(100dvh-2rem))] w-full max-w-[32rem] flex-col overflow-hidden rounded-[6px] shadow-[0_2px_4px_rgb(0_0_0/0.12),0_40px_80px_-30px_rgb(0_0_0/0.55)] outline-none"
                >
                  <NoteBody
                    note={note}
                    authorName={authorName}
                    authorInk={authorInk}
                    recipientName={recipientName}
                    timeZone={timeZone}
                    onAnother={onAnother}
                  />
                </motion.article>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

function NoteBody({
  note,
  authorName,
  authorInk,
  recipientName,
  timeZone,
  onAnother,
}: {
  note: JarNote;
  authorName: string;
  authorInk: PartnerInk;
  recipientName: string;
  timeZone: string | null;
  onAnother?: () => void;
}) {
  const { t, locale } = useI18n();
  const tj = t.jar;
  const reduce = useReducedMotion();
  const [translated, setTranslated] = useState(false);
  const translation = note.translation;
  const showing = translated && translation ? translation : { title: note.title, body: note.body };
  const lang = translated && translation ? translation.locale : (note.sourceLocale ?? undefined);
  const day = (iso: string) => formatDate(iso, locale, "long", timeZone ?? undefined);
  const shade = PAPER[note.paper].shade;

  return (
    <>
      {/* The crease where it was folded, and a soft fibre texture. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${shade} 12%, ${shade} 88%, transparent)` }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 mt-px h-3"
        style={{ background: "linear-gradient(rgb(255 255 255 / 0.18), transparent)" }}
      />

      <div className="relative flex items-start justify-between gap-4 px-7 pt-7 sm:px-10 sm:pt-9">
        <p className="flex flex-col gap-1">
          <span className="font-serif text-subheading italic" style={{ color: INK_COLOR[authorInk] }}>
            {interpolate(note.mine ? tj.reader.to : tj.reader.from, { name: note.mine ? recipientName : authorName })}
          </span>
          <span className="text-caption numerals-tabular" style={{ color: PAPER_INK_SOFT }}>
            {interpolate(tj.reader.written, { date: day(note.createdAt) })}
            {note.openedAt ? <> · {interpolate(tj.reader.found, { date: day(note.openedAt) })}</> : null}
          </span>
        </p>
        <DialogPrimitive.Close
          aria-label={t.common.close}
          className="-mt-2 -mr-3 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-200 hover:bg-black/5"
          style={{ color: PAPER_INK_SOFT }}
        >
          <X aria-hidden strokeWidth={1.5} className="size-5" />
        </DialogPrimitive.Close>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-7 py-6 sm:px-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={translated ? "translated" : "original"}
            initial={{ opacity: 0, y: reduce ? 0 : 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.base, ease: ease.outSoft }}
            lang={lang}
            className="flex flex-col gap-4"
          >
            <DialogPrimitive.Title
              className={cn("type-heading", !showing.title && "sr-only")}
            >
              {showing.title ?? interpolate(note.mine ? tj.reader.to : tj.reader.from, {
                name: note.mine ? recipientName : authorName,
              })}
            </DialogPrimitive.Title>
            <p className="font-serif text-[1.1875rem] leading-relaxed whitespace-pre-wrap break-words">{showing.body}</p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-3 border-t px-7 py-4 sm:px-10" style={{ borderColor: shade }}>
        {translation ? (
          <button
            type="button"
            aria-pressed={translated}
            onClick={() => setTranslated((value) => !value)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-small font-medium underline-offset-4 hover:underline"
            style={{ color: PAPER_INK_SOFT }}
          >
            <Languages aria-hidden strokeWidth={1.5} className="size-4" />
            {translated ? tj.reader.readOriginal : tj.reader.readIn[translation.locale]}
            {translated ? <span className="font-normal">· {tj.reader.translated}</span> : null}
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {onAnother ? (
            <button
              type="button"
              onClick={onAnother}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-3 text-small font-medium underline-offset-4 hover:underline"
              style={{ color: PAPER_INK_SOFT }}
            >
              {tj.reader.another}
            </button>
          ) : null}
          <DialogPrimitive.Close
            className="inline-flex h-11 cursor-pointer items-center rounded-control px-4 text-small font-semibold transition-colors duration-200 hover:bg-black/5"
            style={{ color: PAPER_INK, boxShadow: `inset 0 0 0 1px ${shade}` }}
          >
            {tj.reader.close}
          </DialogPrimitive.Close>
        </div>
      </div>
    </>
  );
}
