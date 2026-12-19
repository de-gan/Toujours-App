import { Fragment, type ReactNode } from "react";
import { toneColors, type Tone } from "@/components/brand/character";
import { Ornament } from "@/components/brand/ornament";
import type { OrnamentName } from "@/components/brand/ornament-art";
import { cn } from "@/lib/utils";

/**
 * The opener of every section, set like a magazine spread: the title in
 * oversized hairline capitals, an italic standfirst beneath, and an optional
 * context line (a date, a count) above.
 *
 * Pass `title` as an array to break it into staggered lines:
 *   title={["The art", "of us"]}  →  THE ART
 *                                          OF US
 *                                          Every moment, kept.
 * Each line steps in by one indent; the standfirst aligns to the last line,
 * so title and italic share a single axis.
 *
 * A section may give its opener an ornament (in its tone, brand by
 * default): a large fine-line drawing in the header's lower right corner,
 * beside the standfirst, where long titles don't reach (behind the text on
 * a phone). Decorative only.
 */
const INDENT = "clamp(1.5rem, 9vw, 10rem)";

export function PageHeader({
  title,
  standfirst,
  context,
  contextClassName,
  actions,
  className,
  titleClassName,
  ornament,
  tone = "brand",
}: {
  title: string | readonly string[];
  standfirst?: ReactNode;
  context?: ReactNode;
  /** e.g. "lg:hidden" when the masthead already shows the same information. */
  contextClassName?: string;
  actions?: ReactNode;
  className?: string;
  /** e.g. a smaller size where the opener should stay compact. */
  titleClassName?: string;
  ornament?: OrnamentName;
  tone?: Tone;
}) {
  const lines = typeof title === "string" ? [title] : title;
  const lastIndent = `calc(${lines.length - 1} * ${INDENT})`;

  return (
    <header data-page-header className={cn("grid-editorial gap-y-6 lg:gap-y-8", ornament && "relative isolate", className)}>
      {ornament ? (
        <Ornament
          name={ornament}
          className="absolute right-0 -bottom-[clamp(0.5rem,2vw,1.5rem)] -z-10 size-[clamp(6rem,16vw,14rem)] opacity-30 sm:opacity-45"
          // Inline: the tone's colour comes from the raw palette.
          style={{ color: toneColors(tone).ink }}
        />
      ) : null}
      {context ? <div className={cn("col-span-full type-label text-ink-soft numerals-tabular", contextClassName)}>{context}</div> : null}

      <h1 className={cn("col-span-full type-masthead text-ink", titleClassName)}>
        {lines.map((line, i) => (
          <Fragment key={i}>
            {i > 0 ? " " : null}
            <span
              className="block"
              style={i > 0 ? { paddingInlineStart: `calc(${i} * ${INDENT})` } : undefined}
            >
              {line}
            </span>
          </Fragment>
        ))}
      </h1>

      {standfirst ? (
        <p className="col-span-full type-standfirst text-ink-soft" style={{ paddingInlineStart: lastIndent }}>
          <span className="block max-w-measure">{standfirst}</span>
        </p>
      ) : null}

      {actions ? (
        <div className="col-span-full flex flex-wrap gap-3" style={{ paddingInlineStart: lastIndent }}>
          {actions}
        </div>
      ) : null}
    </header>
  );
}
