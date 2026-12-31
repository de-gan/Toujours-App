import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { CreateFromPhoto } from "@/features/coloring/components/create-from-photo";
import { ColoringHeader } from "@/features/coloring/components/header";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.coloring.tabs.create };
}

async function CreateContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const { partner } = await getSpacePeople(await createSupabaseServerClient(), member);
  return (
    <>
      <ColoringHeader current="create" />
      <CreateFromPhoto spaceId={member.spaceId} userId={member.id} partner={partner ? (partner.name ?? t.together.someone) : null} />
    </>
  );
}

export default function CreatePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CreateContent />
    </Suspense>
  );
}
