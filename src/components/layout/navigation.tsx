"use client";

/**
 * Primary navigation. Six sections (the sixth, Our world: decision W-1); Settings deliberately sits outside the
 * primary set (CLAUDE.md §3).
 *
 * Desktop (lg+) — a publication masthead: wordmark left, the five sections
 * centred in Manrope with a burgundy rule that glides to the current one,
 * the date and settings right. Transparent at the top of the page; settles
 * onto paper with a hairline once the page scrolls.
 *
 * Mobile — a quiet top bar (wordmark, settings) and a tab bar in the thumb
 * zone: icon + label, a short burgundy marker gliding above the current tab.
 *
 * The URL is read inside <Suspense> (Cache Components): on routes with
 * dynamic params it isn't known while prerendering, so the static shell has
 * the same navigation without the current-section marker, filled in at runtime.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUserRound, Gift, House, Infinity as InfinityIcon, Mail, Palette, Sprout } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { Suspense, useState, useSyncExternalStore, type ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { savePreferredLanguage } from "@/features/auth/preferences";
import { switchLocalePath, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import { springSoft } from "@/lib/motion";
import { cn } from "@/lib/utils";

type SectionKey = "home" | "coloring" | "letters" | "together" | "surprises" | "world";

/** `nativeHidden`: left out of the iOS app (lib/native/platform.ts, `surprises`). */
const sections: ReadonlyArray<{ key: SectionKey; path: string; icon: LucideIcon; nativeHidden?: true }> = [
  { key: "home", path: "", icon: House },
  { key: "together", path: "/together", icon: InfinityIcon },
  { key: "letters", path: "/letters", icon: Mail },
  { key: "coloring", path: "/coloring", icon: Palette },
  { key: "world", path: "/world", icon: Sprout },
  { key: "surprises", path: "/surprises", icon: Gift, nativeHidden: true },
];

function href(locale: Locale, path: string) {
  return `/${locale}${path}`;
}

type Pathname = string | null;

function useIsCurrent(pathname: Pathname) {
  const { locale } = useI18n();
  return (path: string) => {
    if (pathname === null) return false;
    const target = href(locale, path);
    return path === "" ? pathname === target : pathname === target || pathname.startsWith(`${target}/`);
  };
}

function ReadPathname({ children }: { children: (pathname: string) => ReactNode }) {
  return children(usePathname());
}

/** Renders `view` with the pathname, or with null in the prerendered shell. */
function WithPathname({ view }: { view: (pathname: Pathname) => ReactNode }) {
  return (
    <Suspense fallback={view(null)}>
      <ReadPathname>{view}</ReadPathname>
    </Suspense>
  );
}

/* ------------------------------------------------------------- Desktop */

export function Masthead() {
  return <WithPathname view={(pathname) => <MastheadView pathname={pathname} />} />;
}

function MastheadView({ pathname }: { pathname: Pathname }) {
  const { locale, t } = useI18n();
  const isCurrent = useIsCurrent(pathname);
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 8));

  return (
    <header
      className={cn(
        "sticky top-0 z-40 hidden transition-[background-color,box-shadow] duration-300 ease-out-soft lg:block",
        scrolled ? "bg-paper/94 shadow-[0_1px_0_var(--color-line)] backdrop-blur-md" : "bg-transparent",
      )}
    >
      <div className="mx-auto grid h-masthead max-w-wide grid-cols-[1fr_auto_1fr] items-center px-gutter">
        <Link href={href(locale, "")} className="justify-self-start rounded-control">
          <Wordmark />
        </Link>

        <nav aria-label={t.nav.label}>
          <ul className="flex items-center gap-8 xl:gap-10">
            {sections.map(({ key, path, nativeHidden }) => {
              const current = isCurrent(path);
              return (
                <li key={key} data-native-hidden={nativeHidden}>
                  <Link
                    href={href(locale, path)}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "relative inline-flex min-h-11 items-center text-small font-medium tracking-[0.01em] transition-colors duration-200",
                      current ? "text-ink" : "text-ink-soft hover:text-ink",
                    )}
                  >
                    {t.nav[key]}
                    {current ? (
                      <motion.span
                        layoutId="masthead-marker"
                        transition={springSoft}
                        aria-hidden
                        className="absolute inset-x-0 bottom-2 h-px bg-brand"
                      />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-5 justify-self-end">
          <TodayDate className="text-caption text-ink-soft" />
          <LocaleToggle pathname={pathname} />
          <SettingsLink pathname={pathname} />
        </div>
      </div>
    </header>
  );
}

/* -------------------------------------------------------------- Mobile */

export function MobileTopBar() {
  return <WithPathname view={(pathname) => <MobileTopBarView pathname={pathname} />} />;
}

function MobileTopBarView({ pathname }: { pathname: Pathname }) {
  const { locale } = useI18n();
  return (
    <div className="flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between px-gutter pt-[env(safe-area-inset-top)] lg:hidden">
      <Link href={href(locale, "")} className="rounded-control">
        <Wordmark />
      </Link>
      <SettingsLink pathname={pathname} className="-mr-2.5" />
    </div>
  );
}

export function TabBar() {
  return <WithPathname view={(pathname) => <TabBarView pathname={pathname} />} />;
}

function TabBarView({ pathname }: { pathname: Pathname }) {
  const { locale, t } = useI18n();
  const isCurrent = useIsCurrent(pathname);

  return (
    <nav
      aria-label={t.nav.label}
      data-hidden-while-typing
      className="fixed inset-x-0 bottom-0 z-40 bg-paper/94 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--color-line)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid h-nav max-w-lg auto-cols-fr grid-flow-col">
        {sections.map(({ key, path, icon: Icon, nativeHidden }) => {
          const current = isCurrent(path);
          return (
            <li key={key} data-native-hidden={nativeHidden} className="relative flex">
              {current ? (
                <motion.span
                  layoutId="tab-marker"
                  transition={springSoft}
                  aria-hidden
                  className="absolute top-0 left-1/2 h-0.5 w-7 -translate-x-1/2 bg-brand"
                />
              ) : null}
              <Link
                href={href(locale, path)}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex flex-1 flex-col items-center justify-center gap-1.5 text-[0.75rem] leading-none font-medium transition-colors duration-200",
                  current ? "text-ink" : "text-ink-soft active:text-ink",
                )}
              >
                <Icon aria-hidden strokeWidth={current ? 1.6 : 1.3} className="size-[1.375rem]" />
                {t.nav[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* -------------------------------------------------------------- Shared */

function SettingsLink({ pathname, className }: { pathname: Pathname; className?: string }) {
  const { locale, t } = useI18n();
  const current = useIsCurrent(pathname)("/settings");
  return (
    <Link
      href={href(locale, "/settings")}
      aria-label={t.nav.settings}
      aria-current={current ? "page" : undefined}
      className={cn(
        "grid size-11 place-items-center rounded-full transition-colors duration-200 hover:bg-ivory",
        current ? "text-brand" : "text-ink-soft hover:text-ink",
        className,
      )}
    >
      <CircleUserRound aria-hidden strokeWidth={1.3} className="size-[1.375rem]" />
    </Link>
  );
}

/** Compact language switch for the masthead: the other language's code. */
function LocaleToggle({ pathname }: { pathname: Pathname }) {
  const { locale, t } = useI18n();
  const next: Locale = locale === "en" ? "fr" : "en";
  return (
    <Link
      href={pathname === null ? href(next, "") : switchLocalePath(pathname, next)}
      // Preloading the other language would make the proxy remember it as the one chosen.
      prefetch={false}
      hrefLang={next}
      lang={next}
      onClick={() => void savePreferredLanguage(next)}
      aria-label={t.common.switchTo}
      className="inline-flex min-h-11 min-w-11 items-center justify-center type-label text-ink-soft transition-colors duration-200 hover:text-ink"
    >
      {next.toUpperCase()}
    </Link>
  );
}

/**
 * Full language switch with a sentence label (Settings, style guide).
 * Both switches also save the choice to the signed-in person's own profile.
 */
export function LocaleSwitch({ className }: { className?: string }) {
  const pathname = usePathname();
  const { locale, t } = useI18n();
  const next: Locale = locale === "en" ? "fr" : "en";
  return (
    <Link
      href={switchLocalePath(pathname, next)}
      // Preloading the other language would make the proxy remember it as the one chosen.
      prefetch={false}
      hrefLang={next}
      lang={next}
      onClick={() => void savePreferredLanguage(next)}
      className={cn(
        "inline-flex min-h-11 items-center text-small font-medium text-ink underline decoration-line decoration-1 underline-offset-[6px] transition-colors duration-200 hover:decoration-brand",
        className,
      )}
    >
      {t.common.switchTo}
    </Link>
  );
}

const subscribeNever = () => () => {};

/**
 * Today's date in the reader's own time zone. Rendered on the client only
 * (the server can't know the zone); reserves its space until then.
 */
export function TodayDate({ className, style = "day" }: { className?: string; style?: "day" | "long" }) {
  const { locale } = useI18n();
  const now = useSyncExternalStore(
    subscribeNever,
    () => new Date().toDateString(),
    () => null,
  );
  return (
    <span className={cn("inline-block min-w-[9rem] text-right numerals-tabular", className)}>
      {now ? formatDate(new Date(now), locale, style) : " "}
    </span>
  );
}
