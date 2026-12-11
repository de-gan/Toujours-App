import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { PageHeader } from "@/components/layout/page-header";
import { Section } from "@/components/layout/container";
import { requireMember } from "@/features/auth/session";
import { UploadComposer } from "@/features/memories/components/upload-composer";
import { idSchema } from "@/features/memories/schemas";
import { listAlbums } from "@/features/memories/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.memories.upload.title };
}

async function NewMemoriesPageContent({ searchParams }: PageProps<"/[lang]/memories/new">) {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const albums = await listAlbums(supabase, member);
  const { album } = await searchParams;
  const albumId =
    typeof album === "string" && idSchema.safeParse(album).success && albums.some((entry) => entry.id === album)
      ? album
      : null;

  return (
    <>
      <PageHeader title={t.memories.upload.title} standfirst={t.memories.upload.intro} />
      <Section className="max-w-content">
        <UploadComposer
          spaceId={member.spaceId}
          userId={member.id}
          albums={albums.map(({ id, title }) => ({ id, title }))}
          initialAlbumId={albumId}
        />
      </Section>
    </>
  );
}

/**
 * The boundary lives in the page, so it sits below any layout this page
 * shares with the one it was reached from: navigations show the fallback at
 * once instead of waiting for the session and data.
 */
export default function NewMemoriesPage(props: PageProps<"/[lang]/memories/new">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <NewMemoriesPageContent {...props} />
    </Suspense>
  );
}
