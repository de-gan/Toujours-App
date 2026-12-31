import { Suspense, type ReactNode } from "react";
import { getLocale } from "@/i18n/server";
import { requireMember } from "../session";
import { CityKeeper } from "@/features/together/components/city-keeper";
import { WelcomeGate } from "@/features/welcome/components/welcome-gate";
import { WidgetKeeper } from "@/features/widgets/components/widget-keeper";
import { SessionGuard } from "./session-guard";

/**
 * Renders its children only for a member of a space. Signed-out visitors and
 * accounts without a space are redirected to sign-in. Render inside <Suspense>.
 *
 * This is the server-side check; the proxy's redirect is only a shortcut.
 * Data access is still enforced row by row by RLS. The SessionGuard reloads
 * the tab if the browser's session moves to another account meanwhile.
 */
export async function MemberGate({ children }: { children: ReactNode }) {
  const member = await requireMember(await getLocale());
  return (
    <>
      <SessionGuard userId={member.id} />
      <CityKeeper userId={member.id} />
      <WidgetKeeper userId={member.id} />
      <Suspense fallback={null}>
        <WelcomeGate />
      </Suspense>
      {children}
    </>
  );
}
