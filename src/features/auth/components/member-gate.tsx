import type { ReactNode } from "react";
import { getLocale } from "@/i18n/server";
import { requireMember } from "../session";

/**
 * Renders its children only for a member of a space. Signed-out visitors and
 * accounts without a space are redirected to sign-in. Render inside <Suspense>.
 *
 * This is the server-side check; the proxy's redirect is only a shortcut.
 * Data access is still enforced row by row by RLS.
 */
export async function MemberGate({ children }: { children: ReactNode }) {
  await requireMember(await getLocale());
  return children;
}
