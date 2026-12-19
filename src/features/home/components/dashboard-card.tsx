import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { ornamentBackdrop, tintedSurface } from "@/components/brand/character";
import { Sparkle } from "@/components/brand/ornament";
import { cn } from "@/lib/utils";

/**
 * The surfaces of the Home dashboard: paper cards that lift a little under
 * the pointer. A card that leads somewhere is one link stretched over it
 * (its name says where), with a small arrow as the cue; nothing inside it is
 * interactive, so the whole card is one target.
 *
 * Cards sit in widgets of three sizes, so spacing follows the widget's width
 * (container units: 1rem in a small widget on a phone, 2rem in a wide one),
 * not the screen's. `--card-pad` is shared with the corner arrows.
 *
 * Inside a Home widget a card takes on the widget's character (set by
 * WidgetFrame): its surface is faintly tinted with --tone, and its ornament
 * (--ornament, a mask) sits in the lower corner behind the content, turning
 * a little under the pointer. Elsewhere those variables are unset, the
 * pseudo-element has no content and the surface is plain ivory.
 */

export const cardSurface = `relative flex flex-col gap-5 rounded-media ${tintedSurface} [--card-pad:clamp(1rem,6cqi,2rem)] p-(--card-pad) shadow-[0_1px_2px_rgb(60_40_30/0.06),0_16px_34px_-26px_rgb(60_40_30/0.45)] ${ornamentBackdrop}`;

const lift =
  "transition-[box-shadow,translate] duration-300 ease-out-soft hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgb(60_40_30/0.08),0_22px_44px_-24px_rgb(60_40_30/0.5)] motion-reduce:hover:translate-y-0";

/** The small label a card opens with, and its heading (each widget is a section of the page). */
export function CardTitle({ id, eyebrow, children }: { id: string; eyebrow?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 pr-8">
      {eyebrow ? <p className="type-label text-(--tone-ink,var(--color-ink-soft))">{eyebrow}</p> : null}
      <h2 id={id} className="flex items-baseline gap-2 font-serif text-subheading text-ink">
        <Sparkle className="size-[0.55em] -translate-y-[0.05em] self-center text-(--tone-ink,var(--color-brand))" />
        <span>{children}</span>
      </h2>
    </div>
  );
}

export function LinkCard({
  href,
  label,
  labelledBy,
  className,
  children,
}: {
  href: string;
  /** Where it leads, e.g. "Open Check in". */
  label: string;
  /** The card's heading, so the region is named by it. */
  labelledBy: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={labelledBy} className={cn(cardSurface, lift, "group", className)}>
      {children}
      <ArrowUpRight
        aria-hidden
        strokeWidth={1.5}
        className="absolute top-(--card-pad) right-(--card-pad) size-5 text-ink-soft transition-[color,translate] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink"
      />
      <Link
        href={href}
        aria-label={label}
        className="absolute inset-0 z-10 rounded-media focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      />
    </section>
  );
}

/** A small rounded status, e.g. "Waiting for Marrya". */
export function Pill({ tone = "quiet", children }: { tone?: "quiet" | "warm" | "done"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption",
        tone === "quiet" && "bg-paper text-ink-soft",
        tone === "warm" && "bg-[color-mix(in_oklab,var(--color-brand)_12%,transparent)] text-brand",
        tone === "done" && "bg-[color-mix(in_oklab,var(--color-gold)_18%,transparent)] text-gold-text",
      )}
    >
      {children}
    </span>
  );
}
