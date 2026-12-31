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
  return { title: t.coloring.title };
}

/** The colouring book: a place for a new one, then everything under way (RLS decides whose). */
async function ColoringContent() {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const works = await loadWorks(await createSupabaseServerClient(), member);
  return (
    <>
      <ColoringHeader current="going" />
      <Gallery view="going" works={works} spaceId={member.spaceId} />
    </>
  );
}

export default function ColoringPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ColoringContent />
    </Suspense>
  );
}
