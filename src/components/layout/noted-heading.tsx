"use client";

/**
 * A heading that keeps its description to itself: tapping the title shows
 * the line about it, tapping again puts it away. A small chevron says so.
 */
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function NotedHeading({
  as: Heading,
  id,
  className,
  note,
  noteClassName,
  noteStyle,
  children,
}: {
  as: "h1" | "h2";
  id?: string;
  className?: string;
  note: ReactNode;
  noteClassName?: string;
  noteStyle?: CSSProperties;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const noteId = useId();
  return (
    <div className="relative z-10 col-span-full">
      <Heading id={id} className={className}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? noteId : undefined}
          onClick={() => setOpen(!open)}
          // A button doesn't take the heading's lettering by itself.
          className="flex min-h-11 max-w-full cursor-pointer items-center gap-3 rounded-control text-left [font:inherit] [letter-spacing:inherit] [text-transform:inherit]"
        >
          {children}
          <ChevronDown
            aria-hidden
            strokeWidth={1.4}
            className={cn("size-5 shrink-0 text-ink-faint transition-transform duration-200 ease-out-soft", open && "rotate-180")}
          />
        </button>
      </Heading>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={noteId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: duration.slow, ease: ease.outSoft }}
            className="overflow-hidden"
          >
            <p className={cn("pt-3 text-ink-soft", noteClassName)} style={noteStyle}>
              <span className="block max-w-measure">{note}</span>
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
