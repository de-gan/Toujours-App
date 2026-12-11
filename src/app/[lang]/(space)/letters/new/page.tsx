import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { LetterComposer } from "@/features/letters/components/letter-composer";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.letters.composer.newTitle };
}

async function NewLetterPageContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [people, timeZone] = await Promise.all([getSpacePeople(supabase, member), viewerTimeZone(supabase, member)]);

  return (
    <>
      <PageHeader title={t.letters.composer.newTitle} />
      <Section>
        {people.partner ? (
          <LetterComposer initial={null} people={people} timeZone={timeZone} />
        ) : (
          <EmptyState title={t.letters.errors.noPartner} />
        )}
      </Section>
    </>
  );
}

export default function NewLetterPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <NewLetterPageContent />
    </Suspense>
  );
}
