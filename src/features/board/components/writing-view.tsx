"use client";

/**
 * Writing on a phone. The keyboard takes half the screen, so while a text, a
 * note or a caption is being written the toolbars step aside, the camera
 * brings it into the part still in sight (and keeps it there as it grows),
 * and one button ends the writing. The view then returns to where it was.
 */
import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { useUi } from "../client/store";
import { bounds } from "../geometry";
import { useBoard } from "./context";

/** Tailwind's `sm`: the same line the toolbars use to dock. */
const PHONE = "(width < 40rem)";
/** Lettering is never shown smaller than this while it is written (px on screen). */
const READABLE = 16;

export function WritingView() {
  const { t } = useI18n();
  const { editor } = useBoard();
  const { store, camera } = editor;
  const { editingId } = useUi(store);
  const anchor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const board = anchor.current?.parentElement;
    if (!editingId || !board || !window.matchMedia(PHONE).matches) return;
    const before = camera.view;
    const viewport = window.visualViewport;

    const place = () => {
      const item = store.get(editingId);
      if (!item) return;
      const rect = board.getBoundingClientRect();
      const seenTop = viewport?.offsetTop ?? 0;
      const seenBottom = seenTop + (viewport?.height ?? window.innerHeight);
      const top = Math.max(0, seenTop - rect.top);
      const bottom = Math.min(rect.height, seenBottom - rect.top);
      if (bottom - top < 40) return;
      const size = "size" in item.content ? item.content.size : READABLE;
      camera.bringIntoView(bounds(item), { top, bottom }, READABLE / size);
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(board);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    // The box grows with the writing.
    const unsubscribe = store.subscribe(`item:${editingId}`, place);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
      unsubscribe();
      camera.show(before);
    };
  }, [editingId, store, camera]);

  return (
    <div ref={anchor} className="pointer-events-none absolute top-2 right-2 sm:hidden">
      {editingId ? (
        <button
          type="button"
          // Keep the focus until the click: losing it saves the writing and removes this button.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
          className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-sheet bg-paper/95 px-4 text-small font-semibold text-ink shadow-float ring-1 ring-line"
        >
          <Check aria-hidden className="size-4" strokeWidth={1.7} />
          {t.board.item.done}
        </button>
      ) : null}
    </div>
  );
}
