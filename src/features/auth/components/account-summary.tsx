import { getI18n } from "@/i18n/server";
import { interpolate } from "@/i18n/format";
import { getCurrentMember } from "../session";
import { SignOutButton } from "./sign-out-button";

/**
 * Who is signed in on this device, and the way out. Reads the session, so
 * render inside <Suspense>.
 */
export async function AccountSummary() {
  const [{ t }, member] = await Promise.all([getI18n(), getCurrentMember()]);
  if (!member) return null; // the layout's gate has already redirected

  return (
    <div className="flex flex-col items-start gap-5">
      <div className="flex flex-col gap-1">
        {member.displayName ? <p className="type-heading text-ink">{member.displayName}</p> : null}
        {member.email ? (
          <p className="text-small text-ink-soft break-all">{interpolate(t.auth.signedInAs, { email: member.email })}</p>
        ) : null}
        <p className="type-label text-ink-soft">{t.auth.role[member.role]}</p>
      </div>
      <SignOutButton />
    </div>
  );
}
