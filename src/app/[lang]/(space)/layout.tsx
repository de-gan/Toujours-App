import { AppShell } from "@/components/layout/app-shell";

/**
 * The shared space: every section a couple uses day to day.
 *
 * Phase 1 renders the frame only. Phase 2 (auth) adds the session check
 * here through the data access layer, behind a <Suspense> boundary as
 * Cache Components requires. Access to data is enforced by RLS regardless.
 */
export default function SpaceLayout({ children }: LayoutProps<"/[lang]">) {
  return <AppShell>{children}</AppShell>;
}
