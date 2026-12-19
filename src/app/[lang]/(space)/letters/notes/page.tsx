import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { NotesArchive } from "@/features/jar/components/notes-archive";
import type { NotesView } from "@/features/jar/paths";
import { loadJarSnapshot } from "@/features/jar/server/queries";
import { lettersPath } from "@/features/letters/paths";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.jar.notes.title };
}

const VIEWS: readonly NotesView[] = ["found", "left"];

/**
 * The notes kept from the jars: those found in mine (only once opened, RLS
 * hides the rest) and those I left in my partner's, with whether they've
 * been found. Renders inside the (space) layout's member gate.
 */
async function NotesPageContent({ searchParams }: PageProps<"/[lang]/letters/notes">) {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const { view } = await searchParams;
  const current = VIEWS.find((entry) => entry === view) ?? "found";

  const [snapshot, people, timeZone] = await Promise.all([
    loadJarSnapshot(supabase, member),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
  ]);

  return (
    <>
      <Link
        href={lettersPath(locale, "received")}
        className="inline-flex min-h-11 items-center gap-2 text-small font-medium text-ink-soft transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.5} />
        {t.jar.notes.back}
      </Link>
      <PageHeader title={t.jar.notes.title} standfirst={t.jar.notes.standfirst} className="mt-6" ornament="sprig" tone="sage" />
      <NotesArchive
        key={member.id}
        initial={snapshot}
        view={current}
        me={people.me}
        partner={people.partner}
        spaceId={member.spaceId}
        timeZone={timeZone}
      />
    </>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function NotesPage(props: PageProps<"/[lang]/letters/notes">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <NotesPageContent {...props} />
    </Suspense>
  );
}
