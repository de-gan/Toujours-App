import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { MeadowBackdrop, MeadowForeground, MeadowNightLights } from "@/features/world/art/backdrop";
import { MeadowSky, MoonAndStars } from "@/features/world/art/sky";
import styles from "@/features/world/art/world.module.css";
import { GardenExperience } from "@/features/world/components/garden/garden-experience";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { loadWorldCatalog } from "@/features/world/server/catalog";
import { loadWorldState } from "@/features/world/server/state";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { w } = await getWorldI18n();
  return { title: w.title };
}

/**
 * Our world: the Meadow, filling the space between the navigation bars
 * (top and tab bar on phones, the masthead on desktop) like the Canvas, so
 * the page itself doesn't scroll; on phones the scene pans sideways.
 */
const frame =
  "-mx-gutter -mt-8 -mb-8 h-[calc(100dvh-4rem-env(safe-area-inset-top)-var(--spacing-nav)-env(safe-area-inset-bottom))] " +
  "lg:mx-0 lg:-mt-6 lg:-mb-section lg:h-[calc(100dvh-var(--spacing-masthead)-3rem)] lg:rounded-sheet";

async function WorldContent() {
  const { locale, t, w } = await getWorldI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  // world_state() first: on the very first visit it creates the world.
  const [state, catalog, people] = await Promise.all([
    loadWorldState(supabase),
    loadWorldCatalog(supabase),
    getSpacePeople(supabase, member),
  ]);

  if (!state.ok) {
    return <EmptyState className="mt-intro" title={w.title} body={w.errors[state.error]} />;
  }

  const person = (p: { id: string; name: string | null; ink: 1 | 2 }, fallback: string) => ({
    id: p.id,
    name: p.name ?? fallback,
    ink: p.ink,
  });

  return (
    <WorldI18nProvider dictionary={w}>
      <h1 className="sr-only">{w.title}</h1>
      <GardenExperience
        initial={state.data}
        catalog={catalog}
        me={person(people.me, t.together.you)}
        partner={people.partner ? person(people.partner, w.garden.partner) : null}
        spaceId={member.spaceId}
        sky={<MeadowSky />}
        moonAndStars={<MoonAndStars />}
        backdrop={<MeadowBackdrop className={styles.fill} />}
        foreground={<MeadowForeground className={styles.fill} />}
        nightLights={<MeadowNightLights className={styles.fill} />}
        className={frame}
      />
    </WorldI18nProvider>
  );
}

async function WorldLoading() {
  const { w } = await getWorldI18n();
  return (
    <div role="status" className={`${frame} relative grid place-items-center overflow-hidden bg-[#a4b98e]`}>
      <span className="sr-only">{w.garden.history.loading}</span>
      <Skeleton className="h-[70%] w-[86%] rounded-[6px] opacity-40" />
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function WorldPage() {
  return (
    <Suspense fallback={<WorldLoading />}>
      <WorldContent />
    </Suspense>
  );
}
