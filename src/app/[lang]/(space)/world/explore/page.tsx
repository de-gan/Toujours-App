import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { requireMember } from "@/features/auth/session";
import { ExploreExperience } from "@/features/world/components/explore/explore-experience";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { loadWorldCatalog } from "@/features/world/server/catalog";
import { loadWorldState } from "@/features/world/server/state";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { w } = await getWorldI18n();
  return { title: w.explore.title };
}

async function ExploreContent() {
  const { locale, w } = await getWorldI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [state, catalog] = await Promise.all([loadWorldState(supabase), loadWorldCatalog(supabase)]);

  if (!state.ok) {
    return <EmptyState className="mt-intro" title={w.explore.title} body={w.errors[state.error]} />;
  }

  return (
    <WorldI18nProvider dictionary={w}>
      <ExploreExperience initial={state.data} catalog={catalog} spaceId={member.spaceId} />
    </WorldI18nProvider>
  );
}

function ExploreLoading() {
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
export default function ExplorePage() {
  return (
    <Suspense fallback={<ExploreLoading />}>
      <ExploreContent />
    </Suspense>
  );
}
