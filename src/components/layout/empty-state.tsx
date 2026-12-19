import type { ReactNode } from "react";
import { Ornament } from "@/components/brand/ornament";
import type { OrnamentName } from "@/components/brand/ornament-art";
import { cn } from "@/lib/utils";

/**
 * Empty sections are an invitation to act: say what's missing and offer the
 * one action that fills it. No apology. A small fine-line ornament (a sprig
 * by default) opens it in brass, decorative only; `ornament={null}` leaves
 * it out.
 */
export function EmptyState({
  title,
  body,
  action,
  ornament = "sprig",
  className,
}: {
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  ornament?: OrnamentName | null;
  className?: string;
}) {
  return (
    <div className={cn("flex max-w-measure flex-col items-start gap-3", className)}>
      {ornament ? <Ornament name={ornament} className="-mb-1 -ml-2 size-14 text-gold" /> : null}
      <h2 className="type-heading font-light text-ink italic">{title}</h2>
      {body ? <p className="text-ink-soft">{body}</p> : null}
      {action ? <div className="pt-4">{action}</div> : null}
    </div>
  );
}
