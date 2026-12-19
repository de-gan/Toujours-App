import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { ORNAMENTS, type OrnamentName } from "./ornament-art";

/**
 * A fine-line ornament (see ornament-art.ts), drawn in the current text
 * colour. Always decorative: hidden from assistive technology, never a
 * target. Size it with `className` (size-*); the stroke stays fine.
 */
export function Ornament({ name, className, style }: { name: OrnamentName; className?: string; style?: CSSProperties }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 120 120"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("pointer-events-none shrink-0", className)}
      style={style}
      // Static drawings authored in ornament-art.ts, never from data.
      dangerouslySetInnerHTML={{ __html: ORNAMENTS[name] }}
    />
  );
}

/** The ornaments' four-pointed star on its own: a small mark before a title. */
export function Sparkle({ className }: { className?: string }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 12 12" className={cn("pointer-events-none shrink-0", className)}>
      <path d="M6 0Q6 6 12 6Q6 6 6 12Q6 6 0 6Q6 6 6 0Z" fill="currentColor" />
    </svg>
  );
}
