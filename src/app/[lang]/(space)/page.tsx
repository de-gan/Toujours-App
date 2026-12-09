import type { Metadata } from "next";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { TodayDate } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.home };
}

/**
 * Home, Phase 1: the cover only. The countdown, affirmation, latest memories
 * and upcoming events arrive with real data (Phase 2+); nothing is invented here.
 */
export default async function HomePage() {
  const { t } = await getI18n();
  return (
    <>
      <PageHeader
        context={<TodayDate style="long" className="min-w-0 text-left" />}
        contextClassName="lg:hidden"
        title={t.meta.conceptLines}
        standfirst={t.meta.tagline}
      />
      <Section>
        <EmptyState title={t.common.notBuiltTitle} body={t.common.notBuiltBody} />
      </Section>
    </>
  );
}
