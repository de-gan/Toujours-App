import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { CheckInHistory } from "@/features/together/components/check-in-history";
import { CHECK_IN_PAGE } from "@/features/together/constants";
import { listCheckIns } from "@/features/together/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.together.checkIn.historyTitle };
}

/** Every check-in of yours, and your partner's shared ones, newest first. */
async function CheckInHistoryContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [entries, { me, partner }, timeZone] = await Promise.all([
    listCheckIns(supabase, member, { limit: CHECK_IN_PAGE }),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
  ]);
  const people = {
    me: { id: me.id, name: me.name ?? t.together.you, ink: me.ink },
    partner: partner ? { id: partner.id, name: partner.name ?? t.together.someone, ink: partner.ink } : null,
  };

  return (
    <>
      <Link
        href={`/${locale}/together#check-in`}
        className="inline-flex min-h-11 items-center gap-2 text-small font-medium text-ink-soft transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.5} />
        {t.together.checkIn.back}
      </Link>
      <PageHeader
        title={t.together.checkIn.historyTitle}
        standfirst={t.together.checkIn.historyIntro}
        className="mt-6"
        ornament="wave"
        tone="rosewood"
      />
      <div className="mt-intro">
        <CheckInHistory
          key={member.id}
          initial={entries}
          people={people}
          spaceId={member.spaceId}
          timeZone={timeZone}
        />
      </div>
    </>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function CheckInHistoryPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CheckInHistoryContent />
    </Suspense>
  );
}
