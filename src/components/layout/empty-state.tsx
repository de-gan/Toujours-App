import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Empty sections are an invitation to act: say what's missing and offer the
 * one action that fills it. Typography only: no illustration, no apology.
 */
export function EmptyState({
  title,
  body,
  action,
  className,
}: {
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex max-w-measure flex-col items-start gap-3", className)}>
      <h2 className="type-heading font-light text-ink italic">{title}</h2>
      {body ? <p className="text-ink-soft">{body}</p> : null}
      {action ? <div className="pt-4">{action}</div> : null}
    </div>
  );
}
