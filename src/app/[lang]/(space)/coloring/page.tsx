import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { requireMember } from "@/features/auth/session";
import { Discover } from "@/features/coloring/components/discover";
import { ColoringHeader } from "@/features/coloring/components/header";
import { loadWorks } from "@/features/coloring/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.coloring.title };
}

/** The colouring book: the illustrations to choose from, and how far you are with each. */
async function DiscoverContent() {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const works = await loadWorks(await createSupabaseServerClient(), member);
  return (
    <>
      <ColoringHeader current="discover" />
      <Discover works={works} />
    </>
  );
}

export default function ColoringPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DiscoverContent />
    </Suspense>
  );
}
