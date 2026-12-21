import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { GroveBackdrop, GroveForeground, GroveNightLights } from "@/features/world/art/heartwood/backdrop";
import { MeadowSky } from "@/features/world/art/sky";
import styles from "@/features/world/art/world.module.css";
import { GroveExperience } from "@/features/world/components/grove/grove-experience";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { loadWorldState } from "@/features/world/server/state";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { w } = await getWorldI18n();
  return { title: w.locations.grove.name };
}

/** The Grove fills the space between the navigation bars, like the Meadow (world/page.tsx). */
const frame =
  "-mx-gutter -mt-8 -mb-8 h-[calc(100dvh-4rem-env(safe-area-inset-top)-var(--spacing-nav)-env(safe-area-inset-bottom))] " +
  "lg:mx-0 lg:-mt-6 lg:-mb-section lg:h-[calc(100dvh-var(--spacing-masthead)-3rem)] lg:rounded-sheet";

async function GroveContent() {
  const { locale, t, w } = await getWorldI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [state, people, visited] = await Promise.all([
    loadWorldState(supabase),
    getSpacePeople(supabase, member),
    // Have you done anything here yet? Until you have, the Grove welcomes you (F-2). Read under RLS.
    supabase
      .from("world_events")
      .select("id")
      .eq("space_id", member.spaceId)
      .eq("actor_id", member.id)
      .in("kind", ["heartwood_lit", "grove_moment", "grove_secret"])
      .limit(1),
  ]);

  if (!state.ok) {
    return <EmptyState className="mt-intro" title={w.locations.grove.name} body={w.errors[state.error]} />;
  }

  const person = (p: { id: string; name: string | null; ink: 1 | 2 }, fallback: string) => ({ id: p.id, name: p.name ?? fallback, ink: p.ink });

  return (
    <WorldI18nProvider dictionary={w}>
      <h1 className="sr-only">{w.locations.grove.name}</h1>
      <GroveExperience
        initial={state.data}
        me={person(people.me, t.together.you)}
        partner={people.partner ? person(people.partner, w.garden.partner) : null}
        spaceId={member.spaceId}
        sky={<MeadowSky />}
        backdrop={<GroveBackdrop className={styles.fill} />}
        foreground={<GroveForeground className={styles.fill} />}
        nightLights={<GroveNightLights className={styles.fill} />}
        className={frame}
        // On a failed read, don't welcome again.
        welcome={!visited.error && visited.data.length === 0}
      />
    </WorldI18nProvider>
  );
}

async function GroveLoading() {
  const { w } = await getWorldI18n();
  return (
    <div role="status" className={`${frame} relative grid place-items-center overflow-hidden bg-[#6f8a5f]`}>
      <span className="sr-only">{w.garden.history.loading}</span>
      <Skeleton className="h-[70%] w-[86%] rounded-[6px] opacity-30" />
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function GrovePage() {
  return (
    <Suspense fallback={<GroveLoading />}>
      <GroveContent />
    </Suspense>
  );
}
