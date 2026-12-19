"use client";

/**
 * The garden's one panel: whatever is selected opens here. It doesn't hide
 * the garden behind an overlay, so watering, planting and finds can be
 * watched as they happen: a card on the right of the scene from sm up, a
 * sheet over the lower part on phones.
 *
 * It behaves as a non-modal dialog: focus moves into it when it opens,
 * Escape closes it, and focus returns to what opened it.
 */
import { X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function ScenePanel({
  title,
  eyebrow,
  onClose,
  error,
  children,
  art,
  tall,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  onClose: () => void;
  error?: string | null;
  children: ReactNode;
  art?: ReactNode;
  /** Room for a game board: most of the screen on phones. */
  tall?: boolean;
}) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const heading = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-modal={false}
      aria-labelledby={heading}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
      transition={{ duration: duration.base, ease: ease.outSoft }}
      className={cn(
        "absolute z-[3000] flex flex-col bg-paper/97 text-ink shadow-float outline-none backdrop-blur-sm",
        "inset-x-0 bottom-0 rounded-t-sheet",
        tall ? "max-h-[88%]" : "max-h-[62%]",
        "sm:inset-x-auto sm:top-20 sm:right-4 sm:bottom-auto sm:max-h-[calc(100%-6rem)] sm:w-[22.5rem] sm:rounded-media",
      )}
    >
      <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-stone sm:hidden" />
      <div className="flex items-start gap-4 px-5 pt-3 sm:px-6 sm:pt-5">
        {art ? <div className="-ml-1 size-16 shrink-0">{art}</div> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
          {eyebrow ? <p className="type-label text-ink-soft">{eyebrow}</p> : null}
          <h2 id={heading} className="font-serif text-[1.375rem] leading-tight text-balance">
            {title}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="-mt-1 -mr-3 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors duration-200 hover:bg-ivory hover:text-ink"
        >
          <X aria-hidden strokeWidth={1.5} className="size-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
        {error ? (
          <p role="alert" className="rounded-control bg-ivory px-3 py-2 text-small text-danger">
            {error}
          </p>
        ) : null}
        {children}
      </div>
    </motion.div>
  );
}

/** A label and its value, in a panel. */
export function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2 text-small last:border-b-0">
      <span className="text-ink-soft">{label}</span>
      <span className="text-right numerals-tabular">{children}</span>
    </div>
  );
}

/** A thin progress line. */
export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const ratio = max > 0 ? Math.min(1, value / max) : 1;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} className="h-1.5 w-full overflow-hidden rounded-full bg-stone">
      <div className="h-full rounded-full bg-[#526d58] transition-[width] duration-700 ease-out-soft" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}
