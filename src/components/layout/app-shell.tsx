import type { ReactNode } from "react";
import { Masthead, MobileTopBar, TabBar } from "./navigation";

/**
 * The frame around every section of the shared space: the masthead on
 * desktop, top bar + tab bar on mobile, and a single <main> landmark.
 * Content aligns to one left edge inside the wide container.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh overflow-x-clip">
      <Masthead />
      <MobileTopBar />
      {/* Behind the iPhone's clock and battery, so the page never scrolls under them. No height elsewhere. */}
      <div aria-hidden data-status-strip className="fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-paper" />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-wide px-gutter pt-8 pb-safe-nav outline-none lg:pt-12 lg:pb-section"
      >
        {children}
      </main>
      <TabBar />
    </div>
  );
}
