import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { getI18n } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { coloringPath, createPath, creationsPath } from "../paths";

/** The book's title, and its three parts as links: each is a page of its own. */
export async function ColoringHeader({ current }: { current: "discover" | "creations" | "create" }) {
  const { locale, t } = await getI18n();
  const tabs = [
    { id: "discover", href: coloringPath(locale) },
    { id: "creations", href: creationsPath(locale) },
    { id: "create", href: createPath(locale) },
  ] as const;
  return (
    <>
      <PageHeader
        title={t.coloring.title}
        standfirst={t.coloring.standfirst}
        foldStandfirst
        // One long word: smaller on a phone, so the chevron after it fits.
        titleClassName="max-sm:text-[clamp(2.25rem,11.5vw,3rem)]"
        ornament="lotus"
        tone="rosewood"
      />
      <nav aria-label={t.coloring.tabs.label} className="mt-8 mb-8 border-b border-line lg:mt-10">
        <ul className="flex gap-5 sm:gap-9">
          {tabs.map(({ id, href }) => (
            <li key={id}>
              <Link
                href={href}
                aria-current={id === current ? "page" : undefined}
                className={cn(
                  "relative -mb-px inline-flex min-h-11 items-center whitespace-nowrap border-b text-small font-medium transition-colors duration-200",
                  id === current ? "border-brand text-ink" : "border-transparent text-ink-soft hover:text-ink",
                )}
              >
                {t.coloring.tabs[id]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
