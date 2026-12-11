import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Section } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { LetterComposer } from "@/features/letters/components/letter-composer";
import { letterIdSchema } from "@/features/letters/schemas";
import { getLetter, viewerTimeZone } from "@/features/letters/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.letters.composer.editTitle };
}

/** Only the author edits a letter; anyone else gets a 404 (RLS enforces the write too). */
async function EditLetterPageContent({ params }: PageProps<"/[lang]/letters/[letterId]/edit">) {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const { letterId } = await params;
  if (!letterIdSchema.safeParse(letterId).success) notFound();

  const supabase = await createSupabaseServerClient();
  const [lookup, people, timeZone] = await Promise.all([
    getLetter(supabase, member, letterId),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
  ]);
  if (lookup?.kind !== "detail" || !lookup.letter.mine) notFound();

  return (
    <>
      <PageHeader title={t.letters.composer.editTitle} />
      <Section>
        <LetterComposer initial={lookup.letter} people={people} timeZone={timeZone} />
      </Section>
    </>
  );
}

export default function EditLetterPage(props: PageProps<"/[lang]/letters/[letterId]/edit">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <EditLetterPageContent {...props} />
    </Suspense>
  );
}
