import type { ReactNode } from "react";
import { Ornament } from "@/components/brand/ornament";
import { Byline, type PartnerInk } from "@/components/brand/partner-ink";
import { Seal } from "@/components/brand/seal";
import { cn } from "@/lib/utils";

/**
 * An envelope: ivory paper, the flap drawn as two hairlines meeting at the
 * seal. Used for letters that are waiting to be opened, never as decoration.
 *
 * - sealed: wax seal on the flap (unopened, open-when, locked).
 * - plain:  no seal of its own (the reader animates one in its place).
 *
 * A pressed sprig rests in its lower corner, faint brass. Inside a link
 * (`group`) the seal turns a little under the pointer, as if to be lifted.
 */
export function Envelope({
  from,
  ink,
  title,
  status,
  variant = "sealed",
  sealLabel,
  size = "md",
  seal,
  flap,
  className,
}: {
  from: ReactNode;
  ink: PartnerInk;
  title: ReactNode;
  status?: ReactNode;
  variant?: "sealed" | "plain";
  /** Accessible name for the seal when it carries meaning (e.g. "Sealed"). */
  sealLabel?: string;
  size?: "md" | "lg";
  /** Replaces the wax seal (e.g. an animated one). */
  seal?: ReactNode;
  /** Replaces the flap drawing (e.g. an animated one). */
  flap?: ReactNode;
  className?: string;
}) {
  const sealed = variant === "sealed";
  return (
    <div
      className={cn(
        "relative isolate flex aspect-[7/4.6] w-full flex-col justify-end overflow-hidden rounded-media bg-ivory text-left shadow-[inset_0_0_0_1px_var(--color-line)]",
        size === "lg" ? "p-7 sm:p-10" : "p-5 sm:p-6",
        className,
      )}
    >
      {/* The flap: two hairlines from the top corners to the seal. */}
      {flap ?? (
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 -z-10 size-full">
          <polyline
            points="0,0 50,46 100,0"
            fill="var(--color-paper)"
            fillOpacity={0.55}
            stroke="var(--color-stone)"
            strokeWidth="0.6"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      <Ornament
        name="sprig"
        className={cn(
          "absolute -z-10 -rotate-12 text-gold opacity-35",
          size === "lg" ? "right-4 bottom-3 size-36 sm:size-44" : "right-2 bottom-1 size-24 sm:size-28",
        )}
      />
      {seal ??
        (sealed ? (
          <div className="absolute top-[46%] left-1/2 -translate-x-1/2 -translate-y-1/2 transition-[rotate,scale] duration-500 ease-out-soft group-hover:-rotate-12 group-hover:scale-105 motion-reduce:transition-none">
            <Seal size={size === "lg" ? 76 : 48} label={sealLabel} />
          </div>
        ) : null)}
      <div className="flex flex-col gap-1.5">
        <Byline ink={ink}>{from}</Byline>
        <p className={cn("text-ink", size === "lg" ? "type-heading" : "font-serif text-subheading")}>{title}</p>
        {status ? <p className="type-label text-gold-text numerals-tabular">{status}</p> : null}
      </div>
    </div>
  );
}
