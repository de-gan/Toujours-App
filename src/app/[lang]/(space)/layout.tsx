import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/layout/page-loading";
import { MemberGate } from "@/features/auth/components/member-gate";
import { PushPhone } from "@/features/push/components/push-phone";

/**
 * The shared space: every section a couple uses day to day.
 *
 * The frame (navigation) holds no private data and stays static. The page
 * content renders only after the member check, which reads the session
 * cookie, so it streams in behind a <Suspense> boundary.
 */
export default function SpaceLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <AppShell>
      <Suspense fallback={<PageLoading />}>
        <MemberGate>{children}</MemberGate>
      </Suspense>
      <PushPhone />
    </AppShell>
  );
}
