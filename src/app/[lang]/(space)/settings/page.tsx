import type { Metadata } from "next";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { LocaleSwitch } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.settings };
}

/**
 * Phase 1: only the language choice, which every layout needs.
 * Saving it to profiles.preferred_language arrives with auth (Phase 2).
 */
export default async function SettingsPage() {
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.nav.settings} standfirst={t.pages.settingsIntro} />
      <Section aria-labelledby="settings-language" className="grid-editorial gap-y-3">
        <h2 id="settings-language" className="col-span-full type-heading lg:col-span-4">
          {t.common.language}
        </h2>
        <div className="col-span-full lg:col-span-6 lg:col-start-6">
          <LocaleSwitch />
        </div>
      </Section>
      <Section>
        <EmptyState title={t.common.notBuiltTitle} body={t.common.notBuiltBody} />
      </Section>
    </>
  );
}
