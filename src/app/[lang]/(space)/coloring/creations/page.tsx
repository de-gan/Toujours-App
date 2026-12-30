import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { requireMember } from "@/features/auth/session";
import { Creations } from "@/features/coloring/components/creations";
import { ColoringHeader } from "@/features/coloring/components/header";
import { loadWorks } from "@/features/coloring/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.coloring.tabs.creations };
}

/** What this person has started and finished, and what the two of them share (RLS decides). */
async function CreationsContent() {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const works = await loadWorks(await createSupabaseServerClient(), member);
  return (
    <>
      <ColoringHeader current="creations" />
      <Creations works={works} spaceId={member.spaceId} />
    </>
  );
}

export default function CreationsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CreationsContent />
    </Suspense>
  );
}
