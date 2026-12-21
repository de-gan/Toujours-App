import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { SkyExperience } from "@/features/world/components/sky/sky-experience";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { loadWorldState } from "@/features/world/server/state";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { w } = await getWorldI18n();
  return { title: w.sky.title };
}

/** The constellation fills the same frame as the garden: between the navigation bars, never scrolling. */
const frame =
  "-mx-gutter -mt-8 -mb-8 h-[calc(100dvh-4rem-env(safe-area-inset-top)-var(--spacing-nav)-env(safe-area-inset-bottom))] " +
  "lg:mx-0 lg:-mt-6 lg:-mb-section lg:h-[calc(100dvh-var(--spacing-masthead)-3rem)] lg:rounded-sheet";

async function SkyContent() {
  const { locale, t, w } = await getWorldI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [state, people] = await Promise.all([loadWorldState(supabase), getSpacePeople(supabase, member)]);

  if (!state.ok) {
    return <EmptyState className="mt-intro" title={w.sky.title} body={w.errors[state.error]} />;
  }

  const person = (p: { id: string; name: string | null; ink: 1 | 2 }, fallback: string) => ({
    id: p.id,
    name: p.name ?? fallback,
    ink: p.ink,
  });

  return (
    <WorldI18nProvider dictionary={w}>
      <h1 className="sr-only">{w.sky.title}</h1>
      <SkyExperience
        initial={state.data}
        me={person(people.me, t.together.you)}
        partner={people.partner ? person(people.partner, w.garden.partner) : null}
        spaceId={member.spaceId}
        className={frame}
      />
    </WorldI18nProvider>
  );
}

async function SkyLoading() {
  const { w } = await getWorldI18n();
  return (
    <div role="status" className={`${frame} relative grid place-items-center overflow-hidden bg-[#202b50] text-[#a6b7d9]`}>
      <span className="text-small">{w.sky.loading}</span>
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function SkyPage() {
  return (
    <Suspense fallback={<SkyLoading />}>
      <SkyContent />
    </Suspense>
  );
}
