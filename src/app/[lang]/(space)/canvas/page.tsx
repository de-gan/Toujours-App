import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { BoardExperience } from "@/features/board/components/board-experience";
import { loadBoard } from "@/features/board/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.memories };
}

/**
 * Canvas (formerly Memories): the shared bulletin board. It fills the space between the
 * navigation bars (top and tab bar on phones, the masthead on desktop),
 * cancelling <main>'s padding so the page itself never scrolls.
 */
const frame =
  "-mx-gutter -mt-8 -mb-8 h-[calc(100dvh-4rem-env(safe-area-inset-top)-var(--spacing-nav)-env(safe-area-inset-bottom))] " +
  "lg:mx-0 lg:-mt-14 lg:-mb-section lg:h-[calc(100dvh-var(--spacing-masthead)-3rem)] lg:rounded-sheet";

async function BoardContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [data, people] = await Promise.all([loadBoard(supabase, member), getSpacePeople(supabase, member)]);
  const person = (p: { id: string; name: string | null; ink: 1 | 2 }, fallback: string) => ({
    id: p.id,
    name: p.name ?? fallback,
    ink: p.ink,
  });
  return (
    <BoardExperience
      data={data}
      me={person(people.me, t.together.you)}
      partner={people.partner ? person(people.partner, t.together.someone) : null}
      className={frame}
    />
  );
}

async function BoardLoading() {
  const { t } = await getI18n();
  return (
    <div role="status" className={`${frame} relative grid place-items-center overflow-hidden bg-plate`}>
      <span className="sr-only">{t.board.loading}</span>
      <Skeleton className="h-[70%] w-[86%] rounded-[6px]" />
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function CanvasPage() {
  return (
    <Suspense fallback={<BoardLoading />}>
      <BoardContent />
    </Suspense>
  );
}
