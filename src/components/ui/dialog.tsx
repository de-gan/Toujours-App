"use client";

/**
 * Dialog built on Radix (focus trap, scroll lock, Escape, aria wiring) with
 * Toujours styling and Motion transitions.
 *
 * - Phones: a bottom sheet that slides up, within thumb reach.
 * - From sm (640px): a centred paper panel that fades and settles.
 *
 * Usage:
 *   <Dialog open={open} onOpenChange={setOpen}>
 *     <DialogTrigger asChild><Button>…</Button></DialogTrigger>
 *     <DialogContent title="…" description="…">…actions…</DialogContent>
 *   </Dialog>
 * `open`/`onOpenChange` must be controlled so exit animations can run.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, use, useSyncExternalStore, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

const OpenContext = createContext(false);

export function Dialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <OpenContext value={open}>{children}</OpenContext>
    </DialogPrimitive.Root>
  );
}

export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const desktopQuery = "(min-width: 40rem)";

function useIsDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(desktopQuery);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(desktopQuery).matches,
    () => true,
  );
}

export function DialogContent({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const open = use(OpenContext);
  const isDesktop = useIsDesktop();
  const reduce = useReducedMotion();
  const { t } = useI18n();

  const panelMotion = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : isDesktop
      ? {
          initial: { opacity: 0, y: 12, scale: 0.985 },
          animate: { opacity: 1, y: 0, scale: 1 },
          exit: { opacity: 0, y: 8, scale: 0.99 },
        }
      : { initial: { y: "100%" }, animate: { y: 0 }, exit: { y: "100%" } };

  return (
    <AnimatePresence>
      {open ? (
        <DialogPrimitive.Portal forceMount>
          <DialogPrimitive.Overlay asChild forceMount>
            <motion.div
              className="fixed inset-0 z-50 bg-wine/40 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.slow, ease: ease.outSoft }}
            />
          </DialogPrimitive.Overlay>
          <DialogPrimitive.Content asChild forceMount {...(description ? {} : { "aria-describedby": undefined })}>
            <motion.div
              {...panelMotion}
              transition={{ duration: duration.slow, ease: ease.outSoft }}
              className={cn(
                "fixed z-50 flex flex-col gap-6 bg-paper text-ink shadow-float outline-none",
                // Mobile: bottom sheet
                "inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-sheet px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]",
                // Desktop: centred panel
                "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(34rem,calc(100vw-3rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-media sm:p-10",
                className,
              )}
            >
              <div aria-hidden className="mx-auto h-1 w-10 rounded-full bg-stone sm:hidden" />
              <div className="flex items-start justify-between gap-6">
                <div className="flex flex-col gap-3">
                  <DialogPrimitive.Title className="type-heading">{title}</DialogPrimitive.Title>
                  {description ? (
                    <DialogPrimitive.Description className="max-w-measure text-ink-soft">
                      {description}
                    </DialogPrimitive.Description>
                  ) : null}
                </div>
                <DialogPrimitive.Close
                  aria-label={t.common.close}
                  className="-mt-1 -mr-3 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors duration-200 hover:bg-ivory hover:text-ink"
                >
                  <X aria-hidden strokeWidth={1.5} className="size-5" />
                </DialogPrimitive.Close>
              </div>
              {children}
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      ) : null}
    </AnimatePresence>
  );
}

/** Action row: stacked full-width on phones (primary first), inline on desktop. */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">{children}</div>;
}
