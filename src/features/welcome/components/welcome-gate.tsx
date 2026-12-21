import { requireMember } from "@/features/auth/session";
import { getLocale } from "@/i18n/server";
import { needsWelcome } from "../server/queries";
import { WelcomeLetter } from "./welcome-letter";

/** The welcome letter, for a person who has not read it yet. Render inside <Suspense>. */
export async function WelcomeGate() {
  const member = await requireMember(await getLocale());
  if (!(await needsWelcome(member))) return null;
  return <WelcomeLetter name={member.displayName} />;
}
