import { Fragment, type ReactNode } from "react";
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
 */
const INDENT = "clamp(1.5rem, 9vw, 10rem)";

export function PageHeader({
  title,
  standfirst,
  context,
  contextClassName,
  actions,
  className,
}: {
  title: string | readonly string[];
  standfirst?: ReactNode;
  context?: ReactNode;
  /** e.g. "lg:hidden" when the masthead already shows the same information. */
  contextClassName?: string;
  actions?: ReactNode;
  className?: string;
}) {
  const lines = typeof title === "string" ? [title] : title;
  const lastIndent = `calc(${lines.length - 1} * ${INDENT})`;

  return (
    <header data-page-header className={cn("grid-editorial gap-y-6 lg:gap-y-8", className)}>
      {context ? <div className={cn("col-span-full type-label text-ink-soft numerals-tabular", contextClassName)}>{context}</div> : null}

      <h1 className="col-span-full type-masthead text-ink">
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
