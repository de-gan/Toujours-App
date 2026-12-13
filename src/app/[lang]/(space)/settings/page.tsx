import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Section } from "@/components/layout/container";
import { LocaleSwitch } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { AccountForm } from "@/features/settings/components/account-form";
import { CitySetting } from "@/features/settings/components/city-setting";
import { DeleteAccount } from "@/features/settings/components/delete-account";
import { NotificationChoices } from "@/features/settings/components/notification-choices";
import { PasswordForm } from "@/features/settings/components/password-form";
import { SpaceSettings } from "@/features/settings/components/space-settings";
import { ThemeChoice } from "@/features/settings/components/theme-choice";
import { loadSettings } from "@/features/settings/server/queries";
import { getDistance } from "@/features/together/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.settings };
}

/** A setting group: its heading on the left on wide screens, the controls on the right. */
function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Section aria-labelledby={id} className="grid-editorial gap-y-5">
      <h2 id={id} className="col-span-full type-heading lg:col-span-4">
        {title}
      </h2>
      <div className="col-span-full flex flex-col gap-6 lg:col-span-6 lg:col-start-6">{children}</div>
    </Section>
  );
}

/**
 * Settings: first what is yours alone (name, language, theme,
 * notifications), then what the two of you share, then the password and
 * leaving. Everything is read as the member under RLS; the partner's
 * preferences are never read. Switching language also saves it to the
 * person's profile, used when they sign in and to prepare translations.
 */
async function SettingsContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const people = await getSpacePeople(supabase, member);
  const [settings, distance] = await Promise.all([
    loadSettings(supabase, member, people),
    getDistance(supabase, member),
  ]);
  const ts = t.settings.sections;
  const partnerName = settings.partner?.name ?? null;

  return (
    <>
      <Group id="settings-you" title={ts.you}>
        <AccountForm account={settings.account} />
        <SignOutButton />
      </Group>
      <Group id="settings-city" title={t.together.distance.yourCity}>
        <CitySetting mine={distance.mine} partnerName={partnerName ?? t.together.someone} />
      </Group>
      <Group id="settings-language" title={t.common.language}>
        <p className="max-w-measure text-small text-ink-soft">{t.settings.languageHint}</p>
        <LocaleSwitch className="self-start" />
      </Group>
      <Group id="settings-appearance" title={ts.appearance}>
        <ThemeChoice theme={settings.theme} />
      </Group>
      <Group id="settings-notifications" title={ts.notifications}>
        <p className="max-w-measure text-small text-ink-soft">{t.settings.notifications.intro}</p>
        <NotificationChoices notifications={settings.notifications} partnerName={partnerName} />
      </Group>
      <Group id="settings-space" title={ts.space}>
        <SpaceSettings space={settings.space} partnerName={partnerName} />
      </Group>
      <Group id="settings-password" title={ts.password}>
        <PasswordForm email={settings.account.email} />
      </Group>
      <Group id="settings-leave" title={ts.leave}>
        <DeleteAccount
          made={settings.made}
          partnerName={partnerName}
          hasPartner={settings.partner !== null}
          isOwner={member.role === "owner"}
        />
      </Group>
    </>
  );
}

export default async function SettingsPage() {
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t.nav.settings} standfirst={t.pages.settingsIntro} />
      <Suspense fallback={<PageLoading />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}
