import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Layout containers. Everything aligns to one left edge inside <main>;
 * containers only cap the width.
 *
 *   measure  34rem  letters, long prose (~65 characters of serif)
 *   content  46rem  single-column pages, forms
 *   wide     82rem  the editorial grid, galleries (the <main> default)
 */
const widths = {
  measure: "max-w-measure",
  content: "max-w-content",
  wide: "max-w-wide",
} as const;

export function Container({
  size = "content",
  className,
  ...props
}: ComponentProps<"div"> & { size?: keyof typeof widths }) {
  return <div className={cn(widths[size], className)} {...props} />;
}

/**
 * A page section, separated from the previous one by the section rhythm;
 * closer when it follows the page header (intro), or when it sits inside
 * another section (subsection).
 */
export function Section({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "mt-section first:mt-0 [section_&]:mt-subsection [section_&]:first:mt-0 [[data-page-header]+&]:mt-intro",
        className,
      )}
      {...props}
    />
  );
}

/** The 12/6/4-column editorial grid. Children place themselves with col-span/col-start. */
export function EditorialGrid({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("grid-editorial gap-y-10", className)} {...props} />;
}
