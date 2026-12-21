import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { HouseExperience } from "@/features/world/components/house/house-experience";
import { isRoomId } from "@/features/world/constants";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { loadWorldCatalog } from "@/features/world/server/catalog";
import { loadWorldState } from "@/features/world/server/state";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[lang]/world/house/[room]">): Promise<Metadata> {
  const { w } = await getWorldI18n();
  const { room } = await params;
  return { title: isRoomId(room) ? `${w.rooms[room].name} · ${w.house.title}` : w.house.title };
}

/** The same frame as the garden: between the navigation bars, panning sideways on phones. */
const frame =
  "-mx-gutter -mt-8 -mb-8 h-[calc(100dvh-4rem-env(safe-area-inset-top)-var(--spacing-nav)-env(safe-area-inset-bottom))] " +
  "lg:mx-0 lg:-mt-6 lg:-mb-section lg:h-[calc(100dvh-var(--spacing-masthead)-3rem)] lg:rounded-sheet";

/**
 * Inside the cottage, one room. The house comes with the world (one
 * snapshot, one store, the same live updates as the garden).
 */
async function HouseContent({ params }: PageProps<"/[lang]/world/house/[room]">) {
  const { locale, t, w } = await getWorldI18n();
  const member = await requireMember(locale);
  const { room } = await params;
  if (!isRoomId(room)) notFound();

  const supabase = await createSupabaseServerClient();
  const [state, catalog, people] = await Promise.all([loadWorldState(supabase), loadWorldCatalog(supabase), getSpacePeople(supabase, member)]);
  if (!state.ok) return <EmptyState className="mt-intro" title={w.house.title} body={w.errors[state.error]} />;

  const person = (p: { id: string; name: string | null; ink: 1 | 2 }, fallback: string) => ({ id: p.id, name: p.name ?? fallback, ink: p.ink });

  return (
    <WorldI18nProvider dictionary={w}>
      <h1 className="sr-only">
        {w.rooms[room].name} · {w.house.title}
      </h1>
      <HouseExperience
        key={room}
        initial={state.data}
        catalog={catalog}
        me={person(people.me, t.together.you)}
        partner={people.partner ? person(people.partner, w.garden.partner) : null}
        spaceId={member.spaceId}
        room={room}
        className={frame}
      />
    </WorldI18nProvider>
  );
}

async function HouseLoading() {
  const { w } = await getWorldI18n();
  return (
    <div role="status" className={`${frame} relative grid place-items-center overflow-hidden bg-[#3b3129]`}>
      <span className="sr-only">{w.house.loading}</span>
      <Skeleton className="h-[70%] w-[86%] rounded-[6px] opacity-25" />
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function HouseRoomPage(props: PageProps<"/[lang]/world/house/[room]">) {
  return (
    <Suspense fallback={<HouseLoading />}>
      <HouseContent {...props} />
    </Suspense>
  );
}
