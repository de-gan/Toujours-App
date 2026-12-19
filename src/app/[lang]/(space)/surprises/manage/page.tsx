import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { Workshop } from "@/features/surprises/components/manage/workshop";
import { StartPreparing } from "@/features/surprises/components/start-preparing";
import { loadWorkshop } from "@/features/surprises/server/queries";
import { interpolate } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.surprises.workshop.title };
}

/**
 * The owner's workshop. Only the space owner may prepare surprises (RLS);
 * for the partner this page does not exist.
 */
async function ManagePageContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  if (member.role !== "owner") notFound();
  const supabase = await createSupabaseServerClient();
  const [workshop, people, timeZone] = await Promise.all([
    loadWorkshop(supabase, member),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
  ]);
  const partnerName = people.partner?.name ?? t.surprises.partner;

  return (
    <>
      <PageHeader
        title={t.surprises.workshop.title}
        standfirst={interpolate(t.surprises.workshop.standfirst, { name: partnerName })}
        ornament="sun"
        tone="gold"
      />
      {workshop.experience ? (
        <Workshop
          experience={workshop.experience}
          presents={workshop.presents}
          partnerName={partnerName}
          checkedAt={workshop.checkedAt}
          timeZone={timeZone}
        />
      ) : (
        <EmptyState
          className="mt-intro"
          title={t.surprises.empty.ownerTitle}
          body={interpolate(t.surprises.empty.ownerBody, { name: partnerName })}
          action={<StartPreparing occasion="christmas" />}
        />
      )}
    </>
  );
}

export default function ManagePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ManagePageContent />
    </Suspense>
  );
}
