import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { CollectionExperience } from "@/features/world/components/collection/collection-experience";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { loadWorldCatalog } from "@/features/world/server/catalog";
import { loadWorldState } from "@/features/world/server/state";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { w } = await getWorldI18n();
  return { title: w.collection.title };
}

async function CollectionContent() {
  const { locale, t, w } = await getWorldI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [state, catalog, people] = await Promise.all([
    loadWorldState(supabase),
    loadWorldCatalog(supabase),
    getSpacePeople(supabase, member),
  ]);

  if (!state.ok) {
    return <EmptyState className="mt-intro" title={w.collection.title} body={w.errors[state.error]} />;
  }

  const person = (p: { id: string; name: string | null; ink: 1 | 2 }, fallback: string) => ({
    id: p.id,
    name: p.name ?? fallback,
    ink: p.ink,
  });

  return (
    <WorldI18nProvider dictionary={w}>
      <CollectionExperience
        initial={state.data}
        catalog={catalog}
        me={person(people.me, t.together.you)}
        partner={people.partner ? person(people.partner, w.garden.partner) : null}
        spaceId={member.spaceId}
      />
    </WorldI18nProvider>
  );
}

function CollectionLoading() {
  return (
    <div role="status" className="flex flex-col gap-8">
      <Skeleton className="h-12 w-64 rounded-full" />
      <Skeleton className="h-16 w-72" />
      <div className="grid gap-6 lg:grid-cols-3 lg:gap-8">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[28rem] rounded-media" />
        ))}
      </div>
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function CollectionPage() {
  return (
    <Suspense fallback={<CollectionLoading />}>
      <CollectionContent />
    </Suspense>
  );
}
