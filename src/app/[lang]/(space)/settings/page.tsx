import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { LocaleSwitch } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { SkeletonText } from "@/components/ui/skeleton";
import { AccountSummary } from "@/features/auth/components/account-summary";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.settings };
}

/**
 * Account (who is signed in, sign out) and language. Switching language also
 * saves it to the person's own profile (profiles.preferred_language), which
 * is used when they sign in and to prepare translations for them.
 */
export default async function SettingsPage() {
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.nav.settings} standfirst={t.pages.settingsIntro} />
      <Section aria-labelledby="settings-account" className="grid-editorial gap-y-3">
        <h2 id="settings-account" className="col-span-full type-heading lg:col-span-4">
          {t.auth.account}
        </h2>
        <div className="col-span-full lg:col-span-6 lg:col-start-6">
          <Suspense fallback={<SkeletonText lines={2} className="max-w-measure" />}>
            <AccountSummary />
          </Suspense>
        </div>
      </Section>
      <Section aria-labelledby="settings-language" className="grid-editorial gap-y-3">
        <h2 id="settings-language" className="col-span-full type-heading lg:col-span-4">
          {t.common.language}
        </h2>
        <div className="col-span-full flex flex-col gap-2 lg:col-span-6 lg:col-start-6">
          <p className="max-w-measure text-small text-ink-soft">{t.settings.languageHint}</p>
          <LocaleSwitch className="self-start" />
        </div>
      </Section>
      <Section>
        <EmptyState title={t.common.notBuiltTitle} body={t.common.notBuiltBody} />
      </Section>
    </>
  );
}
