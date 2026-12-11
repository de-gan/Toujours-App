import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Section } from "@/components/layout/container";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { LetterReader } from "@/features/letters/components/letter-reader";
import { letterIdSchema } from "@/features/letters/schemas";
import { getLetter, viewerTimeZone } from "@/features/letters/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.letters };
}

/**
 * One letter. RLS decides what arrives: the author gets everything; the
 * recipient gets the words only once the letter is published and unlocked,
 * and just the envelope while it is locked. Anyone else gets a 404.
 */
async function LetterPageContent({ params }: PageProps<"/[lang]/letters/[letterId]">) {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const { letterId } = await params;
  if (!letterIdSchema.safeParse(letterId).success) notFound();

  const supabase = await createSupabaseServerClient();
  const [lookup, people, timeZone] = await Promise.all([
    getLetter(supabase, member, letterId),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
  ]);
  if (!lookup) notFound();

  return (
    <Section>
      <LetterReader lookup={lookup} people={people} timeZone={timeZone} />
    </Section>
  );
}

export default function LetterPage(props: PageProps<"/[lang]/letters/[letterId]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <LetterPageContent {...props} />
    </Suspense>
  );
}
