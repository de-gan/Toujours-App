import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { PresentEditor } from "@/features/surprises/components/manage/present-editor";
import { idSchema } from "@/features/surprises/schemas";
import { loadPresentDraft } from "@/features/surprises/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.surprises.editor.pageTitle };
}

/** Preparing one present. Owner only; anything else is not found. */
async function PresentPageContent({ params }: PageProps<"/[lang]/surprises/manage/[presentId]">) {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  if (member.role !== "owner") notFound();
  const { presentId } = await params;
  if (!idSchema.safeParse(presentId).success) notFound();

  const supabase = await createSupabaseServerClient();
  const [draft, people, timeZone] = await Promise.all([
    loadPresentDraft(supabase, member, presentId),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
  ]);
  if (!draft) notFound();

  return (
    <>
      <PageHeader title={t.surprises.editor.pageTitle} />
      <div className="mt-10">
        <PresentEditor
          key={draft.present.id}
          present={draft.present}
          occasion={draft.occasion}
          spaceId={member.spaceId}
          userId={member.id}
          partnerName={people.partner?.name ?? t.surprises.partner}
          checkedAt={draft.checkedAt}
          timeZone={timeZone}
        />
      </div>
    </>
  );
}

export default function PresentPage(props: PageProps<"/[lang]/surprises/manage/[presentId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PresentPageContent {...props} />
    </Suspense>
  );
}
