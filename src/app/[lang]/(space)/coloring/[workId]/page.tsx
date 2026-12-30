import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { ColoringScreen } from "@/features/coloring/components/coloring-screen";
import { workIdSchema } from "@/features/coloring/schemas";
import { loadWork } from "@/features/coloring/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.coloring.title };
}

/** One colouring, full screen. RLS decides: mine, or shared with me; anything else is a 404. */
async function WorkContent({ params }: PageProps<"/[lang]/coloring/[workId]">) {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const { workId } = await params;
  if (!workIdSchema.safeParse(workId).success) notFound();
  const supabase = await createSupabaseServerClient();
  const [work, people] = await Promise.all([loadWork(supabase, member, workId), getSpacePeople(supabase, member)]);
  if (!work) notFound();
  return (
    <ColoringScreen
      key={workId}
      work={work}
      spaceId={member.spaceId}
      userId={member.id}
      partner={people.partner ? (people.partner.name ?? t.together.someone) : null}
    />
  );
}

export default function WorkPage(props: PageProps<"/[lang]/coloring/[workId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <WorkContent {...props} />
    </Suspense>
  );
}
