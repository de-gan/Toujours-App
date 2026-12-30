import type { Metadata } from "next";
import { Suspense } from "react";
import { Sparkle } from "@/components/brand/ornament";
import { Section } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { NoteJars } from "@/features/jar/components/note-jars";
import { loadJarSnapshot } from "@/features/jar/server/queries";
import { LettersIndex } from "@/features/letters/components/letters-index";
import type { LettersView } from "@/features/letters/paths";
import { listLetters, viewerTimeZone } from "@/features/letters/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.letters };
}

const VIEWS: readonly LettersView[] = ["received", "sent", "drafts"];

/**
 * Letters: the two note jars first, then letters for you, from you, drafts.
 * Read as the member under RLS; locked letters for the member arrive as
 * envelopes only (list_sealed_letters), and the member's own jar only as a
 * count and colours (jar_state).
 * Renders inside the (space) layout's member gate.
 */
async function LettersPageContent({ searchParams }: PageProps<"/[lang]/letters">) {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const { view } = await searchParams;
  const current = VIEWS.find((entry) => entry === view) ?? "received";

  const [letters, people, timeZone, jar] = await Promise.all([
    listLetters(supabase, member),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
    loadJarSnapshot(supabase, member),
  ]);

  return (
    <div className="rhythm-close">
      <PageHeader title={t.nav.letters} standfirst={t.pages.lettersIntro} foldStandfirst ornament="moon" />
      <NoteJars
        key={member.id}
        initial={jar}
        me={people.me}
        partner={people.partner}
        spaceId={member.spaceId}
        timeZone={timeZone}
      />
      <Section aria-labelledby="letters-title">
        <h2 id="letters-title" className="flex items-center gap-3 type-heading text-ink">
          <Sparkle className="size-[0.4em] text-gold" />
          {t.jar.lettersHeading}
        </h2>
        <LettersIndex letters={letters} view={current} people={people} timeZone={timeZone} />
      </Section>
    </div>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function LettersPage(props: PageProps<"/[lang]/letters">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <LettersPageContent {...props} />
    </Suspense>
  );
}
