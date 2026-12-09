import { cn } from "@/lib/utils";

/**
 * The seal: a disc of burgundy wax with an italic "t".
 *
 * It means "kept closed": sealed letters, unrevealed surprises, and the app
 * icon. Use it only where something is sealed, never as decoration, and
 * never with a heart.
 *
 * The edge is irregular (deterministic, so server and client render the
 * same path) to read as pressed wax rather than a flat circle.
 */
function waxPath(radius: number, cx = 50, cy = 50): string {
  const steps = 144;
  const points: string[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = radius + 0.9 * Math.sin(a * 7 + 0.4) + 0.45 * Math.sin(a * 13 + 1.7) + 0.35 * Math.cos(a * 4);
    points.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
}

const OUTER = waxPath(46);

export function Seal({
  size = 56,
  label,
  className,
}: {
  size?: number;
  /** Accessible name when the seal conveys state on its own (e.g. "Sealed"). Omit if decorative. */
  label?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("shrink-0", className)}
    >
      <path d={OUTER} fill="var(--color-primary)" />
      <circle cx="50" cy="50" r="33" fill="none" stroke="var(--color-primary-hover)" strokeWidth="1.4" opacity="0.7" />
      <circle cx="50" cy="50" r="31" fill="none" stroke="var(--color-on-primary)" strokeWidth="0.6" opacity="0.18" />
      <text
        x="50"
        y="51"
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--color-on-primary)"
        fillOpacity="0.88"
        style={{ fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: 46, fontWeight: 400 }}
      >
        t
      </text>
    </svg>
  );
}
