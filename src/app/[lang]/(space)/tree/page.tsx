import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { TreeLive } from "@/features/tree/components/tree-live";
import { loadTreeState } from "@/features/tree/server/state";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.tree.title };
}

/** The scene fills the space between the navigation bars, so the page itself never scrolls. */
const frame =
  "-mx-gutter -mt-8 -mb-8 h-[calc(100dvh-4rem-env(safe-area-inset-top)-var(--spacing-nav)-env(safe-area-inset-bottom))] " +
  "lg:mx-0 lg:-mt-6 lg:-mb-section lg:h-[calc(100dvh-var(--spacing-masthead)-3rem)] lg:rounded-sheet";

async function TreeContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [state, people] = await Promise.all([loadTreeState(supabase), getSpacePeople(supabase, member)]);
  if (!state.ok) return <EmptyState className="mt-intro" title={t.tree.title} body={t.tree.errors[state.error]} />;
  return (
    <>
      <h1 className="sr-only">{t.tree.title}</h1>
      <TreeLive
        initial={state.data}
        me={{ id: people.me.id, name: people.me.name ?? t.together.you }}
        partner={people.partner ? { id: people.partner.id, name: people.partner.name ?? t.together.someone } : null}
        spaceId={member.spaceId}
        className={frame}
      />
    </>
  );
}

async function TreeLoading() {
  const { t } = await getI18n();
  return (
    <div role="status" className={`${frame} relative overflow-hidden bg-ivory`}>
      <span className="sr-only">{t.tree.loading}</span>
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function TreePage() {
  return (
    <Suspense fallback={<TreeLoading />}>
      <TreeContent />
    </Suspense>
  );
}
