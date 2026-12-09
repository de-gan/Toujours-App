import type { ReactNode } from "react";
import { Byline, type PartnerInk } from "@/components/brand/partner-ink";
import { cn } from "@/lib/utils";

/**
 * Long-form text — letters above all. Newsreader at reading size, the
 * measure capped near 65 characters, old-style figures, a burgundy drop cap
 * on the first paragraph, and the signature in the author's ink.
 *
 * `paragraphs` is plain text split on blank lines by the caller; user
 * content is never rendered as HTML.
 */
export function LetterBody({
  paragraphs,
  signature,
  ink,
  dropCap = true,
  lang,
  className,
}: {
  paragraphs: readonly string[];
  signature?: ReactNode;
  ink?: PartnerInk;
  dropCap?: boolean;
  /** Language of the text itself (letters may be read in either locale). */
  lang?: string;
  className?: string;
}) {
  return (
    <div lang={lang} className={cn("flex max-w-measure flex-col gap-5 type-letter text-ink", className)}>
      {paragraphs.map((text, i) => (
        <p key={i} className={cn(i === 0 && dropCap && "drop-cap")}>
          {text}
        </p>
      ))}
      {signature && ink ? (
        <p className="pt-3">
          <Byline ink={ink} signature>
            {signature}
          </Byline>
        </p>
      ) : null}
    </div>
  );
}

/** A sentence given room: affirmations, a line from a letter. */
export function PullQuote({
  children,
  attribution,
  className,
}: {
  children: ReactNode;
  attribution?: ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn("flex max-w-[40rem] flex-col gap-5", className)}>
      <blockquote className="type-quote text-ink">
        <q>{children}</q>
      </blockquote>
      {attribution ? <figcaption className="type-label text-ink-soft">{attribution}</figcaption> : null}
    </figure>
  );
}
