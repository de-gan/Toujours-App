import type { Metadata } from "next";
import { Suspense, cache, type ReactNode } from "react";
import { PageLoading } from "@/components/layout/page-loading";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { DailyAffirmation } from "@/features/affirmation/components/daily-affirmation";
import { loadAffirmationDay } from "@/features/affirmation/server/queries";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { CountdownListWidget, FeaturedCountdownWidget } from "@/features/countdowns/components/countdowns";
import { loadCountdowns } from "@/features/countdowns/server/queries";
import { ConnectionCard } from "@/features/home/components/connection-card";
import { DistanceCard } from "@/features/home/components/distance-card";
import { Greeting } from "@/features/home/components/greeting";
import { MoodCard } from "@/features/home/components/mood-card";
import { SharedCalendar } from "@/features/home/components/shared-calendar";
import { UpcomingWidget } from "@/features/home/components/upcoming-widget";
import { WishesCard } from "@/features/home/components/wishes-card";
import { loadHomeLayout } from "@/features/home/server/layout";
import { loadCalendar, loadSpaceBasics } from "@/features/home/server/queries";
import { HomeDashboard } from "@/features/home/widgets/home-dashboard";
import type { WidgetId } from "@/features/home/widgets/registry";
import { WidgetBoundary } from "@/features/home/widgets/widget-boundary";
import { viewerTimeZone } from "@/features/letters/server/queries";
import type { People } from "@/features/together/components/people";
import { getDistance, latestCheckIns, loadConnection } from "@/features/together/server/queries";
import { HeartwoodWidget } from "@/features/world/components/home/heartwood-widget";
import { WorldWidget } from "@/features/world/components/home/world-widget";
import { getWorldDictionary } from "@/features/world/i18n/server";
import { loadWorldSummary } from "@/features/world/server/summary";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.home };
}

/*
 * Home: the dashboard of your space. A greeting, then your own arrangement
 * of widgets (home_layouts, yours alone): countdowns, today's affirmation,
 * how you both are, the distance, today's Daily Connection, what would
 * help, the calendar and what's coming up. Only the widgets on your layout
 * (and not hidden) are read; each streams in on its own, read as the member
 * under RLS through the same queries Together and the countdowns use.
 * Reads shared by several widgets run once per request (React cache).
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
const readAt = cache(async () => {
  // After the session (cookies): the clock is read per request, never while prerendering.
  await session();
  return Date.now();
});

const checkIns = cache(async () => {
  const { member, supabase } = await session();
  return latestCheckIns(supabase, member);
});

async function GreetingPart() {
  const [timeZone, basics, { me, partner }, checkedAt] = await Promise.all([zone(), space(), spacePeople(), readAt()]);
  return (
    <Greeting
      name={me.name}
      partnerName={partner?.name ?? null}
      timeZone={timeZone}
      checkedAt={checkedAt}
      togetherSince={basics.togetherSince}
      dayZone={basics.dayZone}
    />
  );
}

const countdowns = cache(async () => {
  const { member, supabase } = await session();
  return loadCountdowns(supabase, member);
});

async function CountdownsPart({ list }: { list?: boolean }) {
  const { member } = await session();
  const [{ countdowns: all, checkedAt }, timeZone] = await Promise.all([countdowns(), zone()]);
  const Widget = list ? CountdownListWidget : FeaturedCountdownWidget;
  return <Widget countdowns={all} checkedAt={checkedAt} spaceId={member.spaceId} timeZone={timeZone} />;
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
  const [{ mine, partner }, everyone, timeZone, checkedAt] = await Promise.all([
    checkIns(),
    people(),
    zone(),
    readAt(),
  ]);
  return (
    <MoodCard
      key={member.id}
      mine={mine}
      partner={partner}
      people={everyone}
      spaceId={member.spaceId}
      timeZone={timeZone}
      checkedAt={checkedAt}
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

const calendar = cache(async () => {
  const { member, supabase } = await session();
  const [everyone, basics] = await Promise.all([spacePeople(), space()]);
  return loadCalendar(supabase, member, everyone, basics);
});

async function CalendarPart() {
  const { member } = await session();
  const [data, names, timeZone] = await Promise.all([calendar(), people(), zone()]);
  return <SharedCalendar data={data} timeZone={timeZone} spaceId={member.spaceId} people={names} />;
}

async function UpcomingPart() {
  const { member } = await session();
  const [data, names, timeZone] = await Promise.all([calendar(), people(), zone()]);
  return <UpcomingWidget data={data} timeZone={timeZone} spaceId={member.spaceId} people={names} />;
}

/** Our world: a summary only (world_summary), never the whole world. */
async function WorldPart() {
  const { locale, supabase } = await session();
  const [summary, w] = await Promise.all([loadWorldSummary(supabase), getWorldDictionary(locale)]);
  return <WorldWidget summary={summary} w={w} locale={locale} />;
}

/** The Heartwood: the same summary (read once a request), with who brought its latest change. */
async function HeartwoodPart() {
  const { locale, supabase, t } = await session();
  const [summary, w, { me, partner }, timeZone] = await Promise.all([loadWorldSummary(supabase), getWorldDictionary(locale), people(), zone()]);
  const nameOf = (id: string | null) => (id === me.id ? t.together.you : id && id === partner?.id ? partner.name : t.together.someone);
  return <HeartwoodWidget summary={summary} w={w} locale={locale} timeZone={timeZone} nameOf={nameOf} />;
}

/** What each widget shows. */
const WIDGET_PARTS: Record<WidgetId, () => ReactNode> = {
  countdown: () => <CountdownsPart />,
  countdowns: () => <CountdownsPart list />,
  affirmation: () => <AffirmationPart />,
  moods: () => <MoodPart />,
  distance: () => <DistancePart />,
  connection: () => <ConnectionPart />,
  wishes: () => <WishesPart />,
  calendar: () => <CalendarPart />,
  upcoming: () => <UpcomingPart />,
  world: () => <WorldPart />,
  heartwood: () => <HeartwoodPart />,
};

function WidgetSkeleton() {
  return (
    <div aria-hidden className="flex h-full min-h-40 flex-col gap-5 rounded-media bg-ivory/60 p-[clamp(1rem,6cqi,2rem)]">
      <Skeleton className="h-5 w-2/5" />
      <SkeletonText lines={3} />
    </div>
  );
}

function WidgetFailed({ text }: { text: string }) {
  return (
    <p className="flex h-full min-h-32 items-center rounded-media border border-dashed border-stone p-[clamp(1rem,6cqi,2rem)] text-small text-ink-soft italic">
      {text}
    </p>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-3 lg:gap-6">
      <Skeleton className="h-10 w-32 self-end" />
      <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4 lg:gap-8">
        <Skeleton className="col-span-2 row-span-2 min-h-80" />
        <Skeleton className="col-span-2 min-h-40" />
        <Skeleton className="col-span-2 min-h-40" />
      </div>
    </div>
  );
}

/** Your layout, and each widget on it (not the hidden ones), rendered here and arranged by HomeDashboard. */
async function Dashboard() {
  const { member, supabase, t } = await session();
  const [saved, everyone] = await Promise.all([loadHomeLayout(supabase, member), people()]);
  const slots: Partial<Record<WidgetId, ReactNode>> = {};
  for (const item of saved.layout) {
    if (item.hidden) continue;
    slots[item.widget] = (
      <WidgetBoundary fallback={<WidgetFailed text={t.home.widgets.failed} />}>
        <Suspense fallback={<WidgetSkeleton />}>{WIDGET_PARTS[item.widget]()}</Suspense>
      </WidgetBoundary>
    );
  }
  return (
    <HomeDashboard
      key={member.id}
      userId={member.id}
      userName={member.displayName}
      partnerName={everyone.partner?.name ?? null}
      initial={saved.layout}
      updatedAt={saved.updatedAt}
      slots={slots}
    />
  );
}

function HomeContent() {
  return (
    <>
      <Suspense fallback={<Skeleton className="h-24 w-2/3 lg:h-[clamp(6rem,3rem+6vw,10rem)]" />}>
        <GreetingPart />
      </Suspense>
      <div className="mt-4 lg:mt-6">
        <Suspense fallback={<DashboardSkeleton />}>
          <Dashboard />
        </Suspense>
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
