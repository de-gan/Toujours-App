"use client";

/**
 * The surprise moment: a sealed item that opens on request. The seal lifts
 * and turns away, then the content rises into place. Under reduced motion
 * it simply cross-fades.
 *
 * Opening is the user's action — never automatic. Whether something *may*
 * be opened (reveal_at / unlock_at) is decided by the server and RLS; this
 * component only stages the moment.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Seal } from "@/components/brand/seal";
import { Button } from "@/components/ui/button";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function Unveil({
  title,
  sealedLabel,
  openLabel,
  children,
  onOpen,
  className,
}: {
  title: ReactNode;
  /** e.g. "Sealed" or "Sealed until 24 December". */
  sealedLabel: ReactNode;
  openLabel: string;
  children: ReactNode;
  onOpen?: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  return (
    <div className={cn("relative min-h-72", className)} aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        {open ? (
          <motion.div
            key="content"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 28, clipPath: "inset(18% 0% 0% 0%)" }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, clipPath: "inset(0% 0% 0% 0%)" }}
            transition={{ duration: duration.reveal, ease: ease.outSoft }}
          >
            {children}
          </motion.div>
        ) : (
          <motion.div
            key="sealed"
            className="flex flex-col items-start gap-6"
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: duration.slow, ease: ease.inOutSoft }}
          >
            <motion.div
              exit={reduce ? undefined : { scale: 1.12, rotate: -14, opacity: 0 }}
              transition={{ duration: duration.slow, ease: ease.inOutSoft }}
            >
              <Seal size={88} />
            </motion.div>
            <div className="flex flex-col gap-2">
              <h3 className="type-heading text-ink">{title}</h3>
              <p className="type-label text-gold-text">{sealedLabel}</p>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(true);
                onOpen?.();
              }}
            >
              {openLabel}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
