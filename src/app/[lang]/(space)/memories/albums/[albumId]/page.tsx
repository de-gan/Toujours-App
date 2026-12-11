import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { notFound } from "next/navigation";
import { requireMember } from "@/features/auth/session";
import { AlbumExperience } from "@/features/memories/components/album-experience";
import { idSchema } from "@/features/memories/schemas";
import { getAlbum, listAlbums, listMemberNames, listMemories } from "@/features/memories/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.memories.album.label };
}

async function AlbumPageContent({ params }: PageProps<"/[lang]/memories/albums/[albumId]">) {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const { albumId } = await params;
  if (!idSchema.safeParse(albumId).success) notFound();

  const supabase = await createSupabaseServerClient();
  const album = await getAlbum(supabase, member, albumId);
  if (!album) notFound(); // not in this member's space, or deleted

  const [initial, albums, members] = await Promise.all([
    listMemories(supabase, member, { order: "newest", offset: 0, albumId }),
    listAlbums(supabase, member),
    listMemberNames(supabase, member),
  ]);

  return <AlbumExperience album={album} initial={initial} albums={albums} members={members} />;
}

/**
 * The boundary lives in the page, so it sits below any layout this page
 * shares with the one it was reached from: navigations show the fallback at
 * once instead of waiting for the session and data.
 */
export default function AlbumPage(props: PageProps<"/[lang]/memories/albums/[albumId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <AlbumPageContent {...props} />
    </Suspense>
  );
}
