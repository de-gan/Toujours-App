import { cn } from "@/lib/utils";

/**
 * The Toujours wordmark: lowercase Newsreader italic — the handwriting of the
 * journal — set against the publication's upright capitals.
 * Text, not an image: crisp, themeable, accessible.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      translate="no"
      className={cn("font-serif text-[1.75rem] leading-none font-normal tracking-[-0.025em] text-ink italic", className)}
    >
      toujours
    </span>
  );
}

/** Wordmark with the tagline, for covers and empty first-run screens. */
export function Lockup({ tagline, className }: { tagline: string; className?: string }) {
  return (
    <span className={cn("inline-flex flex-col gap-1.5", className)}>
      <Wordmark className="text-[2.5rem]" />
      <span className="type-label text-ink-soft">{tagline}</span>
    </span>
  );
}
