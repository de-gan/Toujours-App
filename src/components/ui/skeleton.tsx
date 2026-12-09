import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Placeholder that reserves the final layout's space (no layout shift).
 * A slow breathing tone, never a sweeping shimmer; still under reduced motion.
 */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn("animate-shimmer rounded-media bg-plate motion-reduce:animate-none", className)}
      {...props}
    />
  );
}

/** Lines of text at the widths a paragraph naturally ends at. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  const widths = ["w-full", "w-11/12", "w-4/5", "w-2/3"];
  return (
    <div aria-hidden className={cn("flex flex-col gap-2.5", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn("h-3.5", i === lines - 1 ? "w-1/2" : widths[i % widths.length])} />
      ))}
    </div>
  );
}
