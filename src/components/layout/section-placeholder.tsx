import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { getI18n } from "@/i18n/server";

type SectionKey = "memories" | "letters" | "together" | "surprises";

/**
 * Temporary body for sections that later phases will build. Keeps routing,
 * navigation and the page frame testable without inventing content.
 */
export async function SectionPlaceholder({ section }: { section: SectionKey }) {
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.nav[section]} standfirst={t.pages[`${section}Intro`]} />
      <Section>
        <EmptyState title={t.common.notBuiltTitle} body={t.common.notBuiltBody} />
      </Section>
    </>
  );
}
