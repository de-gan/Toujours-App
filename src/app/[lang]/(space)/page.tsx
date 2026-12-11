import type { Metadata } from "next";
import { Suspense, cache } from "react";
import { Section } from "@/components/layout/container";
import { PageLoading } from "@/components/layout/page-loading";
import { TodayDate } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { ComingUp } from "@/features/home/components/coming-up";
import { Lately } from "@/features/home/components/lately";
import { ReunionCountdown } from "@/features/home/components/reunion-countdown";
import { loadAffirmation, loadComingUp, loadLately, loadReunion } from "@/features/home/server/queries";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.home };
}

/*
 * Home: the reunion countdown first, then this week's affirmation, what
 * happened lately and what is coming up. Each part streams in on its own;
 * everything is read as the member under RLS (features/home/server/queries).
 * Reads shared by several parts run once per request (React cache).
 */
const session = cache(async () => {
  const { locale } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  return { locale, member, supabase };
});

const reunion = cache(async () => {
  const { member, supabase } = await session();
  return loadReunion(supabase, member);
});

const people = cache(async () => {
  const { member, supabase } = await session();
  return getSpacePeople(supabase, member);
});

const zone = cache(async () => {
  const { member, supabase } = await session();
  return viewerTimeZone(supabase, member);
});

async function ReunionPart() {
  const [{ reunion: next, checkedAt }, timeZone] = await Promise.all([reunion(), zone()]);
  return <ReunionCountdown reunion={next} checkedAt={checkedAt} timeZone={timeZone} />;
}

async function AffirmationPart() {
  const { locale, supabase } = await session();
  const { t } = await getI18n();
  const affirmation = await loadAffirmation(supabase, locale);
  if (!affirmation) return null;
  return (
    <Section aria-labelledby="home-affirmation" className="flex flex-col gap-4">
      <h2 id="home-affirmation" className="type-label text-ink-soft">
        {t.home.affirmation.label}
      </h2>
      <blockquote lang={affirmation.locale} className="max-w-[28ch] type-quote text-balance text-ink">
        {affirmation.text}
      </blockquote>
      <p className="text-caption text-ink-soft">{t.home.affirmation.note}</p>
    </Section>
  );
}

async function LatelyPart() {
  const { locale, member, supabase } = await session();
  const [everyone, timeZone] = await Promise.all([people(), zone()]);
  const { memories, lines } = await loadLately(supabase, member, everyone, locale);
  return <Lately memories={memories} lines={lines} timeZone={timeZone} />;
}

async function ComingUpPart() {
  const { member, supabase } = await session();
  const [everyone, timeZone, { reunion: next }] = await Promise.all([people(), zone(), reunion()]);
  const { items, checkedAt } = await loadComingUp(supabase, member, everyone, next?.id ?? null);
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
      <section aria-label={t.home.form.reunionTitle} className="mt-14 lg:mt-20">
        <Suspense fallback={<CountdownSkeleton />}>
          <ReunionPart />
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
