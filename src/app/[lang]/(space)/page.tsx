import type { Metadata } from "next";
import { Suspense, cache } from "react";
import { Section } from "@/components/layout/container";
import { PageLoading } from "@/components/layout/page-loading";
import { TodayDate } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { DailyAffirmation } from "@/features/affirmation/components/daily-affirmation";
import { loadAffirmationDay } from "@/features/affirmation/server/queries";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { Countdowns } from "@/features/countdowns/components/countdowns";
import { loadCountdowns } from "@/features/countdowns/server/queries";
import { ComingUp } from "@/features/home/components/coming-up";
import { Lately } from "@/features/home/components/lately";
import { loadComingUp, loadLately } from "@/features/home/server/queries";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.home };
}

/*
 * Home: the countdowns first (the next one large), then today's
 * affirmation, what happened lately and what is coming up. Each part streams in on its own;
 * everything is read as the member under RLS (features/home/server/queries).
 * Reads shared by several parts run once per request (React cache).
 */
const session = cache(async () => {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  return { locale, member, supabase };
});

const people = cache(async () => {
  const { member, supabase } = await session();
  return getSpacePeople(supabase, member);
});

const zone = cache(async () => {
  const { member, supabase } = await session();
  return viewerTimeZone(supabase, member);
});

async function CountdownsPart() {
  const { member, supabase } = await session();
  const [{ countdowns, checkedAt }, timeZone] = await Promise.all([loadCountdowns(supabase, member), zone()]);
  return <Countdowns countdowns={countdowns} checkedAt={checkedAt} spaceId={member.spaceId} timeZone={timeZone} />;
}

async function AffirmationPart() {
  const { member, supabase } = await session();
  const [day, everyone] = await Promise.all([loadAffirmationDay(supabase), people()]);
  if (!day) return null;
  return (
    <Section aria-labelledby="home-affirmation">
      <DailyAffirmation
        initial={day}
        spaceId={member.spaceId}
        meId={member.id}
        partnerName={everyone.partner?.name ?? null}
      />
    </Section>
  );
}

async function LatelyPart() {
  const { locale, member, supabase } = await session();
  const [everyone, timeZone] = await Promise.all([people(), zone()]);
  const { photos, lines } = await loadLately(supabase, member, everyone, locale);
  return <Lately photos={photos} lines={lines} timeZone={timeZone} />;
}

async function ComingUpPart() {
  const { member, supabase } = await session();
  const [everyone, timeZone] = await Promise.all([people(), zone()]);
  const { items, checkedAt } = await loadComingUp(supabase, member, everyone);
  return <ComingUp items={items} checkedAt={checkedAt} timeZone={timeZone} />;
}

function CountdownSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-5">
      <Skeleton className="h-[clamp(5.5rem,3.4rem+9.4vw,11rem)] w-2/3 max-w-xl" />
      <SkeletonText lines={2} className="max-w-measure" />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <Skeleton className="h-16 w-full max-w-content" />
      <Skeleton className="h-16 w-full max-w-content" />
    </div>
  );
}

async function HomeContent() {
  const { t } = await getI18n();
  await session();
  return (
    <>
      <PageHeader
        context={<TodayDate style="long" className="min-w-0 text-left" />}
        contextClassName="lg:hidden"
        title={t.meta.conceptLines}
      />
      <section aria-label={t.countdowns.title} className="mt-14 lg:mt-20">
        <Suspense fallback={<CountdownSkeleton />}>
          <CountdownsPart />
        </Suspense>
      </section>
      <Suspense fallback={null}>
        <AffirmationPart />
      </Suspense>
      <Section aria-labelledby="home-lately" className="flex flex-col gap-8">
        <h2 id="home-lately" className="type-heading text-ink">
          {t.home.lately.title}
        </h2>
        <Suspense fallback={<ListSkeleton />}>
          <LatelyPart />
        </Suspense>
      </Section>
      <Section aria-labelledby="home-coming" className="flex flex-col gap-8">
        <h2 id="home-coming" className="type-heading text-ink">
          {t.home.coming.title}
        </h2>
        <Suspense fallback={<ListSkeleton />}>
          <ComingUpPart />
        </Suspense>
      </Section>
    </>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <HomeContent />
    </Suspense>
  );
}
