"use client";

/** The numbered colours along the bottom: each shows what is left of it, then a tick. */
import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { ColoringStore } from "../client/store";
import { useColoring } from "../client/use-coloring";

/** Dark or light lettering, whichever reads on the colour. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#1f1c19" : "#fffdf8";
}

export function Palette({ store, hint }: { store: ColoringStore; hint: { color: number; at: number } | null }) {
  const { t, locale } = useI18n();
  const chosen = useColoring(store, (s) => s.color);
  const left = useColoring(store, (s) => s.left);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = strip.current;
    const button = chosen === null ? null : element?.querySelector<HTMLElement>(`[data-color="${chosen}"]`);
    if (!element || !button) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({ left: button.offsetLeft - (element.clientWidth - button.offsetWidth) / 2, behavior: smooth ? "smooth" : "auto" });
  }, [chosen]);

  return (
    <div
      ref={strip}
      role="group"
      aria-label={t.coloring.palette.label}
      className="relative flex [scrollbar-width:none] gap-1.5 overflow-x-auto overscroll-x-contain px-4 py-2.5 [&::-webkit-scrollbar]:hidden"
    >
      {/* Centred while they fit, scrolling once they don't. */}
      <span aria-hidden className="m-auto" />
      {store.page.palette.map((hex, color) => {
        const areas = store.page.regions.filter((region) => region.c === color).length;
        const done = left[color] === 0;
        const share = Math.round((100 * (areas - left[color])) / areas);
        return (
          <button
            key={color}
            type="button"
            data-color={color}
            aria-pressed={chosen === color}
            disabled={done}
            aria-label={
              done
                ? interpolate(t.coloring.palette.done, { number: color + 1 })
                : interpolate(t.coloring.palette.color, { number: color + 1, left: plural(t.coloring.areasLeft, left[color], locale) })
            }
            onClick={() => store.choose(color)}
            className={cn(
              "grid size-[3.25rem] shrink-0 cursor-pointer place-items-center rounded-full transition-[scale,opacity] duration-200 ease-out-soft disabled:cursor-default",
              done && "opacity-45",
              chosen !== color && !done && "scale-[0.88]",
            )}
            style={{
              // How far this colour has come, as a ring around it.
              background: chosen === color || (share > 0 && !done) ? `conic-gradient(var(--color-brand) ${share}%, color-mix(in srgb, var(--color-ink) 30%, transparent) 0)` : undefined,
            }}
          >
            <span
              // Restarts the nudge each time a tap needed this colour instead.
              key={hint?.color === color ? hint.at : 0}
              className={cn(
                "grid size-[2.75rem] place-items-center rounded-full text-small font-semibold shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] numerals-tabular",
                hint?.color === color && "animate-[tj-rise-in_0.4s_var(--ease-out-soft)]",
              )}
              style={{ backgroundColor: hex, color: inkOn(hex), outline: chosen === color ? "2px solid var(--color-paper)" : undefined }}
            >
              {done ? <Check aria-hidden strokeWidth={2.2} className="size-5" /> : color + 1}
            </span>
          </button>
        );
      })}
      <span aria-hidden className="m-auto" />
    </div>
  );
}
