import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { ConnectionHistory } from "@/features/together/components/connection-history";
import { loadConnectionHistory } from "@/features/together/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.together.connection.historyTitle };
}

/** Earlier days of Daily Connection, as each of you may see them (connection_history()). */
async function ConnectionHistoryContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [days, { me, partner }] = await Promise.all([
    loadConnectionHistory(supabase),
    getSpacePeople(supabase, member),
  ]);
  const people = {
    me: { id: me.id, name: me.name ?? t.together.you, ink: me.ink },
    partner: partner ? { id: partner.id, name: partner.name ?? t.together.someone, ink: partner.ink } : null,
  };

  return (
    <>
      <Link
        href={`/${locale}/together#connection`}
        className="inline-flex min-h-11 items-center gap-2 text-small font-medium text-ink-soft transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.5} />
        {t.together.connection.back}
      </Link>
      <PageHeader
        title={t.together.connection.historyTitle}
        standfirst={t.together.connection.historyIntro}
        className="mt-6"
        ornament="infinity"
      />
      <div className="mt-intro">
        <ConnectionHistory key={member.id} initial={days} people={people} />
      </div>
    </>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function ConnectionHistoryPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ConnectionHistoryContent />
    </Suspense>
  );
}
