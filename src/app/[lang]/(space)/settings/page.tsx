import type { Metadata } from "next";
import { Suspense } from "react";
import { LocaleSwitch } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { PushPermission } from "@/features/push/components/push-permission";
import { AccountForm } from "@/features/settings/components/account-form";
import { AppLockSetting } from "@/features/settings/components/app-lock-setting";
import { CitySetting } from "@/features/settings/components/city-setting";
import { DeleteAccount } from "@/features/settings/components/delete-account";
import { NotificationChoices } from "@/features/settings/components/notification-choices";
import { PasswordForm } from "@/features/settings/components/password-form";
import { SettingsGroup } from "@/features/settings/components/settings-group";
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

/**
 * Settings: first what is yours alone (name, language, theme,
 * notifications), then what the two of you share, then the password and
 * leaving. Everything is read as the member under RLS; the partner's
 * preferences are never read. Switching language also saves it to the
 * person's profile, used when they sign in.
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
      <SettingsGroup id="settings-you" title={ts.you}>
        <AccountForm account={settings.account} />
        <SignOutButton />
      </SettingsGroup>
      <SettingsGroup id="settings-city" title={t.together.distance.yourCity}>
        <CitySetting mine={distance.mine} partnerName={partnerName ?? t.together.someone} />
      </SettingsGroup>
      <SettingsGroup id="settings-language" title={t.common.language}>
        <p className="max-w-measure text-small text-ink-soft">{t.settings.languageHint}</p>
        <LocaleSwitch className="self-start" />
      </SettingsGroup>
      <SettingsGroup id="settings-appearance" title={ts.appearance}>
        <ThemeChoice theme={settings.theme} />
      </SettingsGroup>
      <SettingsGroup id="settings-notifications" title={ts.notifications}>
        <PushPermission />
        <NotificationChoices notifications={settings.notifications} reminderTime={settings.reminderTime} partnerName={partnerName} />
      </SettingsGroup>
      <SettingsGroup id="settings-space" title={ts.space}>
        <SpaceSettings space={settings.space} partnerName={partnerName} />
      </SettingsGroup>
      <AppLockSetting />
      <SettingsGroup id="settings-password" title={ts.password}>
        <PasswordForm email={settings.account.email} />
      </SettingsGroup>
      <SettingsGroup id="settings-leave" title={ts.leave}>
        <DeleteAccount
          made={settings.made}
          partnerName={partnerName}
          hasPartner={settings.partner !== null}
          isOwner={member.role === "owner"}
        />
      </SettingsGroup>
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
