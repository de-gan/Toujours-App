import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { requireMember } from "@/features/auth/session";
import { MemoriesExperience } from "@/features/memories/components/memories-experience";
import { idSchema } from "@/features/memories/schemas";
import { countMemories, listAlbums, listMemberNames, listMemories } from "@/features/memories/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.memories };
}

/**
 * Memories: the timeline collage, albums and the gallery. Everything is read
 * as the member under RLS; media arrives as short-lived signed URLs.
 * Renders inside the (space) layout's <Suspense> and member gate.
 */
async function MemoriesPageContent({ searchParams }: PageProps<"/[lang]/memories">) {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const { album } = await searchParams;
  const requested = typeof album === "string" && idSchema.safeParse(album).success ? album : null;

  const [total, timeline, albums, members] = await Promise.all([
    countMemories(supabase, member),
    listMemories(supabase, member, { order: "oldest", offset: 0, albumId: null }),
    listAlbums(supabase, member),
    listMemberNames(supabase, member),
  ]);
  const albumId = requested && albums.some((entry) => entry.id === requested) ? requested : null;
  const gallery = await listMemories(supabase, member, { order: "newest", offset: 0, albumId });

  return (
    <MemoriesExperience
      total={total}
      timeline={timeline}
      gallery={gallery}
      galleryAlbumId={albumId}
      albums={albums}
      members={members}
    />
  );
}

/**
 * The boundary lives in the page, so it sits below any layout this page
 * shares with the one it was reached from: navigations show the fallback at
 * once instead of waiting for the session and data.
 */
export default function MemoriesPage(props: PageProps<"/[lang]/memories">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <MemoriesPageContent {...props} />
    </Suspense>
  );
}
