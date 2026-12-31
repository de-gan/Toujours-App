import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { requireMember } from "@/features/auth/session";
import { Gallery } from "@/features/coloring/components/gallery";
import { ColoringHeader } from "@/features/coloring/components/header";
import { loadWorks } from "@/features/coloring/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.coloring.tabs.finished };
}

/** What this person has finished, and what the two of them finished together (RLS decides). */
async function FinishedContent() {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const works = await loadWorks(await createSupabaseServerClient(), member);
  return (
    <>
      <ColoringHeader current="finished" />
      <Gallery view="finished" works={works} spaceId={member.spaceId} />
    </>
  );
}

export default function FinishedPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <FinishedContent />
    </Suspense>
  );
}
