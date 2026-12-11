import type { ReactNode } from "react";
import { Byline, type PartnerInk } from "@/components/brand/partner-ink";
import { cn } from "@/lib/utils";
import { parseLetter, type Inline } from "../markup";

/**
 * A letter's words, set for reading: Newsreader at letter size, ~65
 * characters a line, a drop cap on the first paragraph, quotations indented
 * in italic, and the signature in the author's ink.
 *
 * The body is parsed from the controlled marks (markup.ts) into elements;
 * nothing the author typed is ever rendered as HTML.
 */
function Run({ part }: { part: Inline }) {
  if (part.bold) return <strong className="font-semibold">{part.text}</strong>;
  if (part.italic) return <em>{part.text}</em>;
  return <>{part.text}</>;
}

function Lines({ lines }: { lines: Inline[][] }) {
  return lines.map((line, i) => (
    <span key={i}>
      {i > 0 ? <br /> : null}
      {line.map((part, j) => (
        <Run key={j} part={part} />
      ))}
    </span>
  ));
}

export function LetterText({
  body,
  lang,
  signature,
  ink,
  dropCap = true,
  className,
}: {
  body: string;
  /** Language of the words themselves, which may differ from the interface. */
  lang?: string;
  signature?: ReactNode;
  ink?: PartnerInk;
  dropCap?: boolean;
  className?: string;
}) {
  const blocks = parseLetter(body);
  const firstParagraph = blocks.findIndex((block) => block.kind === "paragraph");
  return (
    <div lang={lang} className={cn("flex max-w-measure flex-col gap-5 type-letter text-ink", className)}>
      {blocks.map((block, i) =>
        block.kind === "quote" ? (
          <blockquote key={i} className="border-l border-stone pl-5 text-ink-soft italic">
            <Lines lines={block.lines} />
          </blockquote>
        ) : (
          <p key={i} className={cn(i === firstParagraph && dropCap && "drop-cap")}>
            <Lines lines={block.lines} />
          </p>
        ),
      )}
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
