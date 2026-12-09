import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The two partner inks. Each participant writes in one ink (Sage or Clay).
 * Ink marks authorship only: neither ink is the brand colour, so neither
 * person reads as the "primary" one.
 *
 * Assignment is not stored yet: see docs/FRONTEND_ARCHITECTURE.md
 * ("Open questions") for the proposed per-profile preference.
 */
export type PartnerInk = 1 | 2;

const inkText: Record<PartnerInk, string> = { 1: "text-ink-1", 2: "text-ink-2" };
const inkBg: Record<PartnerInk, string> = { 1: "bg-ink-1", 2: "bg-ink-2" };

/** A name or signature written in a partner's ink. */
export function Byline({
  ink,
  children,
  signature = false,
  className,
}: {
  ink: PartnerInk;
  children: ReactNode;
  /** Letter sign-off style: serif italic, larger. */
  signature?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        inkText[ink],
        signature ? "font-serif text-subheading italic" : "text-small font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A small mark in a partner's ink (mood entries, avatars without photos). */
export function InkDot({ ink, className }: { ink: PartnerInk; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 rounded-full", inkBg[ink], className)} />;
}
