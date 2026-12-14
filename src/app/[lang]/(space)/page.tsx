import type { Metadata } from "next";
import { Suspense, cache, type ReactNode } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { DailyAffirmation } from "@/features/affirmation/components/daily-affirmation";
import { loadAffirmationDay } from "@/features/affirmation/server/queries";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { Countdowns } from "@/features/countdowns/components/countdowns";
import { loadCountdowns } from "@/features/countdowns/server/queries";
import { ConnectionCard } from "@/features/home/components/connection-card";
import { DistanceCard } from "@/features/home/components/distance-card";
import { Greeting } from "@/features/home/components/greeting";
import { MoodCard } from "@/features/home/components/mood-card";
import { SharedCalendar } from "@/features/home/components/shared-calendar";
import { WishesCard } from "@/features/home/components/wishes-card";
import { loadCalendar, loadSpaceBasics } from "@/features/home/server/queries";
import { viewerTimeZone } from "@/features/letters/server/queries";
import type { People } from "@/features/together/components/people";
import { getDistance, latestCheckIns, loadConnection } from "@/features/together/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.home };
}

/*
 * Home: the dashboard of your space. A greeting; the featured countdown
 * beside today's affirmation, the other countdowns below; how you both are
 * and the distance between you; today's Daily Connection and what would
 * help; and your shared calendar with what's coming up. Each card streams in on its own, read as the
 * member under RLS through the same queries Together and the countdowns use.
 * Reads shared by several cards run once per request (React cache).
 */
const session = cache(async () => {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  return { locale, t, member, supabase };
});

/** Both members as the data layer reads them; the cards' People view is derived from it. */
const spacePeople = cache(async () => {
  const { member, supabase } = await session();
  return getSpacePeople(supabase, member);
});

const people = cache(async (): Promise<People> => {
  const { t } = await session();
  const { me, partner } = await spacePeople();
  return {
    me: { id: me.id, name: me.name ?? t.together.you, ink: me.ink },
    partner: partner ? { id: partner.id, name: partner.name ?? t.together.someone, ink: partner.ink } : null,
  };
});

const zone = cache(async () => {
  const { member, supabase } = await session();
  return viewerTimeZone(supabase, member);
});

const space = cache(async () => {
  const { member, supabase } = await session();
  return loadSpaceBasics(supabase, member);
});

/** When this request read the page: the first frame of the clocks, so the markup hydrates. */
const readAt = cache(async () => Date.now());

const checkIns = cache(async () => {
  const { member, supabase } = await session();
  return latestCheckIns(supabase, member);
});

async function GreetingPart() {
  const [timeZone, basics, { me }, checkedAt] = await Promise.all([zone(), space(), spacePeople(), readAt()]);
  return (
    <Greeting
      name={me.name}
      timeZone={timeZone}
      checkedAt={checkedAt}
      togetherSince={basics.togetherSince}
      dayZone={basics.dayZone}
    />
  );
}

async function CountdownsPart({ aside }: { aside: ReactNode }) {
  const { member, supabase } = await session();
  const [{ countdowns, checkedAt }, timeZone] = await Promise.all([loadCountdowns(supabase, member), zone()]);
  return (
    <Countdowns
      countdowns={countdowns}
      checkedAt={checkedAt}
      spaceId={member.spaceId}
      timeZone={timeZone}
      aside={aside}
    />
  );
}

async function AffirmationPart() {
  const { member, supabase } = await session();
  const [day, everyone] = await Promise.all([loadAffirmationDay(supabase), people()]);
  if (!day) return null;
  return (
    <section aria-labelledby="home-affirmation" className="h-full">
      <DailyAffirmation
        initial={day}
        spaceId={member.spaceId}
        meId={member.id}
        partnerName={everyone.partner?.name ?? null}
      />
    </section>
  );
}

async function MoodPart() {
  const { member } = await session();
  const [{ mine, partner }, everyone, timeZone] = await Promise.all([checkIns(), people(), zone()]);
  return (
    <MoodCard
      key={member.id}
      mine={mine}
      partner={partner}
      people={everyone}
      spaceId={member.spaceId}
      timeZone={timeZone}
    />
  );
}

async function DistancePart() {
  const { member, supabase } = await session();
  const [distance, everyone, basics] = await Promise.all([getDistance(supabase, member), people(), space()]);
  return <DistanceCard distance={distance} people={everyone} unit={basics.distanceUnit} />;
}

async function ConnectionPart() {
  const { member, supabase } = await session();
  const [day, everyone] = await Promise.all([loadConnection(supabase), people()]);
  return <ConnectionCard day={day} people={everyone} spaceId={member.spaceId} />;
}

async function WishesPart() {
  const [{ mine, partner }, everyone] = await Promise.all([checkIns(), people()]);
  return <WishesCard mine={mine} partner={partner} people={everyone} />;
}

async function CalendarPart() {
  const { member, supabase } = await session();
  const [everyone, names, timeZone, basics] = await Promise.all([spacePeople(), people(), zone(), space()]);
  const data = await loadCalendar(supabase, member, everyone, basics);
  return <SharedCalendar data={data} timeZone={timeZone} spaceId={member.spaceId} people={names} />;
}

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-5 rounded-media bg-ivory/60 p-6 sm:p-8", className)}>
      <Skeleton className="h-5 w-40" />
      <SkeletonText lines={3} />
    </div>
  );
}

function CalendarSkeleton() {
  return (
    <div aria-hidden className="grid gap-8 lg:grid-cols-12 lg:gap-10">
      <Skeleton className="h-[22rem] w-full sm:h-[36rem] lg:col-span-8" />
      <div className="flex flex-col gap-4 lg:col-span-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}

/** A band of the dashboard: a quiet heading, then its cards. */
function Band({ id, title, children, className }: { id: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-6", className)}>
      <h2 id={id} className="type-label text-ink-soft">
        {title}
      </h2>
      {children}
    </section>
  );
}

async function HomeContent() {
  const { t } = await session();
  const th = t.home;
  return (
    <>
      <Suspense fallback={<Skeleton className="h-[clamp(8rem,6rem+8vw,14rem)] w-2/3" />}>
        <GreetingPart />
      </Suspense>

      <div className="mt-12 flex flex-col gap-section lg:mt-16">
        <section aria-label={t.countdowns.title}>
          <Suspense
            fallback={
              <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
                <CardSkeleton className="min-h-80 lg:col-span-7" />
                <CardSkeleton className="min-h-80 lg:col-span-5" />
              </div>
            }
          >
            <CountdownsPart
              aside={
                <Suspense fallback={<CardSkeleton className="min-h-64" />}>
                  <AffirmationPart />
                </Suspense>
              }
            />
          </Suspense>
        </section>

        <Band id="home-overview" title={th.sections.overview}>
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-7">
              <Suspense fallback={<CardSkeleton className="h-full min-h-56" />}>
                <MoodPart />
              </Suspense>
            </div>
            <div className="lg:col-span-5">
              <Suspense fallback={<CardSkeleton className="h-full min-h-56" />}>
                <DistancePart />
              </Suspense>
            </div>
          </div>
        </Band>

        <Band id="home-daily" title={th.sections.daily}>
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-7">
              <Suspense fallback={<CardSkeleton className="h-full min-h-64" />}>
                <ConnectionPart />
              </Suspense>
            </div>
            <div className="lg:col-span-5">
              <Suspense fallback={<CardSkeleton className="h-full min-h-64" />}>
                <WishesPart />
              </Suspense>
            </div>
          </div>
        </Band>

        <section aria-labelledby="home-calendar" className="flex flex-col gap-6 sm:gap-8">
          <h2 id="home-calendar" className="type-heading text-ink">
            {th.calendar.title}
          </h2>
          <Suspense fallback={<CalendarSkeleton />}>
            <CalendarPart />
          </Suspense>
        </section>
      </div>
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
