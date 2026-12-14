"use client";

/**
 * Opening a present: the scene dims, the theme plays its opening, and the
 * contents rise into view on paper. A Radix dialog underneath (focus trap,
 * Escape, scroll lock, labelled by the present's title). Reopening a present
 * already opened during this visit goes straight to its contents.
 *
 * The contents are fetched only now, while the opening plays (from
 * `source`: the server on the stage, the draft in the owner's preview), so
 * nothing inside a present (not its kind, not its photo) reaches the page
 * before it is opened.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Theme } from "../themes/types";
import type { PresentView } from "../types";
import { serverSource, type ContentsSource } from "../experiences/source";
import type { PresentContentsView } from "../experiences/types";
import { PresentExperience } from "../experiences/view/experience";
import { PlayButton } from "../experiences/view/shared";

export function PresentReveal({
  theme,
  present,
  skipOpening,
  onClose,
  source = serverSource,
}: {
  theme: Theme;
  present: PresentView | null;
  skipOpening: boolean;
  onClose: () => void;
  source?: ContentsSource;
}) {
  return (
    <DialogPrimitive.Root open={present !== null} onOpenChange={(open) => !open && onClose()}>
      <AnimatePresence>
        {present?.openable ? (
          <DialogPrimitive.Portal forceMount key={present.id}>
            <RevealBody theme={theme} present={present} skipOpening={skipOpening} source={source} />
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

type Loaded = { state: "loading" } | { state: "failed" } | { state: "ready"; contents: PresentContentsView };

function RevealBody({
  theme,
  present,
  skipOpening,
  source,
}: {
  theme: Theme;
  present: PresentView;
  skipOpening: boolean;
  source: ContentsSource;
}) {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [revealed, setRevealed] = useState(skipOpening);
  const reveal = useCallback(() => setRevealed(true), []);
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const { Opening } = theme;

  useEffect(() => {
    let live = true;
    source.load(present.id).then(
      (contents) => live && setLoaded(contents ? { state: "ready", contents } : { state: "failed" }),
      () => live && setLoaded({ state: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [source, present.id, attempt]);

  const checker = useMemo(() => (loaded.state === "ready" ? source.checker(loaded.contents) : null), [loaded, source]);
  const title = loaded.state === "ready" ? loaded.contents.title : (present.label ?? t.surprises.reveal.present);

  return (
    <>
      <DialogPrimitive.Overlay forceMount asChild>
        <motion.div
          className={cn("fixed inset-0 z-50", theme.overlayClassName)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.slow, ease: ease.outSoft }}
        />
      </DialogPrimitive.Overlay>
      <DialogPrimitive.Content
        forceMount
        aria-describedby={undefined}
        className="fixed inset-0 z-50 overflow-y-auto overscroll-contain outline-none"
      >
        <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
        <DialogPrimitive.Close
          className="fixed top-[max(1rem,env(safe-area-inset-top))] right-4 z-10 inline-flex size-11 items-center justify-center rounded-full bg-[#1a100a]/70 text-[#f6efe1] ring-1 ring-[#f6efe1]/25 transition-colors hover:bg-[#1a100a] focus-visible:ring-2 focus-visible:ring-[#ecd394] focus-visible:outline-none"
          aria-label={t.surprises.reveal.close}
        >
          <X className="size-5" strokeWidth={1.5} />
        </DialogPrimitive.Close>

        <div className="flex min-h-full flex-col items-center justify-center px-4 py-20 sm:px-6">
          {!revealed ? (
            <Opening wrapping={present.wrapping} onRevealed={reveal} />
          ) : (
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 48, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.reveal, ease: ease.outSoft }}
              className={cn("w-full max-w-2xl rounded-[3px] px-6 py-10 sm:px-12 sm:py-14", theme.paperClassName)}
            >
              {loaded.state === "ready" && checker ? (
                <PresentExperience contents={loaded.contents} checker={checker} />
              ) : loaded.state === "loading" ? (
                <p role="status" className="py-10 text-center font-serif text-[#6b5847] italic">
                  {t.surprises.reveal.loading}
                </p>
              ) : (
                <div role="alert" className="flex flex-col items-center gap-5 py-8 text-center">
                  <p className="font-serif text-[1.15rem] text-[#2a1b13]">{t.surprises.reveal.failed}</p>
                  <PlayButton
                    onClick={() => {
                      setLoaded({ state: "loading" });
                      setAttempt((value) => value + 1);
                    }}
                  >
                    {t.surprises.reveal.retry}
                  </PlayButton>
                </div>
              )}
              <div className="mt-10 flex justify-center">
                <DialogPrimitive.Close className="rounded-full px-5 py-3 font-serif text-[#6e1f2c] italic underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-[#6e1f2c] focus-visible:outline-none">
                  {t.surprises.reveal.back}
                </DialogPrimitive.Close>
              </div>
            </motion.div>
          )}
        </div>
      </DialogPrimitive.Content>
    </>
  );
}
