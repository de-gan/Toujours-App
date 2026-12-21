"use client";

/**
 * The world's four sections, as small tabs over the scene: the garden, the
 * constellation, the map and the collection. On a phone only the current
 * tab shows its name; the others keep theirs for screen readers.
 */
import Link from "next/link";
import { BookOpen, Map, Sparkles, Sprout } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";
import type { WorldDictionary } from "../../i18n/en";

export type WorldSection = "garden" | "sky" | "explore" | "collection";

const SECTIONS: { key: WorldSection; path: string; icon: typeof Sprout }[] = [
  { key: "garden", path: "/world", icon: Sprout },
  { key: "sky", path: "/world/sky", icon: Sparkles },
  { key: "explore", path: "/world/explore", icon: Map },
  { key: "collection", path: "/world/collection", icon: BookOpen },
];

export function WorldNav({
  current,
  w,
  locale,
  tone = "day",
  className,
}: {
  current: WorldSection;
  w: WorldDictionary;
  locale: Locale;
  tone?: "day" | "night";
  className?: string;
}) {
  return (
    <nav
      aria-label={w.nav.label}
      className={cn(
        "pointer-events-auto flex gap-1 rounded-full p-1 shadow-[0_6px_20px_rgb(20_24_40/0.18)] backdrop-blur-sm",
        tone === "day" ? "bg-paper/92" : "bg-[#141b36]/82 ring-1 ring-[#a6b7d9]/18",
        className,
      )}
    >
      {SECTIONS.map(({ key, path, icon: Icon }) => {
        const active = key === current;
        return (
          <Link
            key={key}
            href={`/${locale}${path}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-small sm:px-3.5 font-medium transition-colors duration-200",
              tone === "day"
                ? active
                  ? "bg-[#526d58] text-[#f3eedf]"
                  : "text-ink-soft hover:bg-ivory hover:text-ink"
                : active
                  ? "bg-[#d8bb76] text-[#1a2142]"
                  : "text-[#c9d3ea] hover:bg-[#2a3563] hover:text-[#f1ecdc]",
            )}
          >
            <Icon aria-hidden className="size-4" strokeWidth={1.7} />
            <span className={cn(!active && "sr-only sm:not-sr-only")}>{w.nav[key]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
