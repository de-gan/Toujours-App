import type { Metadata } from "next";
import { Suspense, cache, type ReactNode } from "react";
import { characterStyle, type Tone } from "@/components/brand/character";
import { Ornament } from "@/components/brand/ornament";
import type { OrnamentName } from "@/components/brand/ornament-art";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { loadDistanceUnit } from "@/features/settings/server/queries";
import { BucketList } from "@/features/together/components/bucket-list";
import { CheckInPanel } from "@/features/together/components/check-in";
import { ConversationCards } from "@/features/together/components/conversation-cards";
import { DailyConnection } from "@/features/together/components/daily-connection";
import { DistanceStrip } from "@/features/together/components/distance-strip";
import type { People } from "@/features/together/components/people";
import {
  getDistance,
  latestCheckIns,
  listBucket,
  loadCards,
  loadConnection,
} from "@/features/together/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.together };
}

/*
 * Together: where the two of you connect every day. Today's activity first,
 * then how each of you is, the conversation cards, and the bucket list, with
 * the distance between you as a strip at the top. Each part streams in on its
 * own; everything is read as the member under RLS (features/together/server).
 */
const session = cache(async () => {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  return { locale, t, member, supabase };
});

const people = cache(async (): Promise<People> => {
  const { t, member, supabase } = await session();
  const { me, partner } = await getSpacePeople(supabase, member);
  return {
    me: { id: me.id, name: me.name ?? t.together.you, ink: me.ink },
    partner: partner ? { id: partner.id, name: partner.name ?? t.together.someone, ink: partner.ink } : null,
  };
});

async function DistancePart() {
  const { t, member, supabase } = await session();
  const [distance, everyone, unit] = await Promise.all([
    getDistance(supabase, member),
    people(),
    loadDistanceUnit(supabase, member),
  ]);
  return (
    <DistanceStrip
      distance={distance}
      me={everyone.me}
      partner={everyone.partner ?? { name: t.together.someone, ink: 2 }}
      unit={unit}
    />
  );
}

async function ConnectionPart() {
  const { member, supabase } = await session();
  const [day, everyone] = await Promise.all([loadConnection(supabase), people()]);
  return <DailyConnection key={member.id} initial={day} spaceId={member.spaceId} people={everyone} />;
}

/** When this request read the page: the first frame of the day check, so the markup hydrates. */
async function readAt() {
  // After the session (cookies): the clock is read per request, never while prerendering.
  await session();
  return Date.now();
}

async function CheckInPart() {
  const { member, supabase } = await session();
  const [latest, everyone, timeZone] = await Promise.all([
    latestCheckIns(supabase, member),
    people(),
    viewerTimeZone(supabase, member),
  ]);
  const checkedAt = await readAt();
  return (
    <CheckInPanel
      key={member.id}
      mine={latest.mine}
      partner={latest.partner}
      spaceId={member.spaceId}
      people={everyone}
      timeZone={timeZone}
      checkedAt={checkedAt}
    />
  );
}

async function CardsPart() {
  const { member, supabase } = await session();
  const [cards, everyone] = await Promise.all([loadCards(supabase), people()]);
  return <ConversationCards key={member.id} initial={cards} spaceId={member.spaceId} people={everyone} />;
}

async function BucketPart() {
  const { member, supabase } = await session();
  const [items, everyone] = await Promise.all([listBucket(supabase, member), people()]);
  return <BucketList key={member.id} items={items} people={everyone} spaceId={member.spaceId} />;
}

/** One of the four experiences: a numbered heading, a line about it, then the thing itself. */
/**
 * One part of Together. Each has its own character (tone and ornament, as
 * on Home: the same connection, mood and wishes keep the same marks), shown
 * beside its number and passed to the cards inside.
 */
function Experience({
  id,
  number,
  title,
  intro,
  tone,
  ornament,
  children,
  className,
}: {
  id: string;
  number: string;
  title: string;
  intro?: string;
  tone: Tone;
  ornament: OrnamentName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      style={characterStyle(tone, ornament)}
      className={cn("flex scroll-mt-28 flex-col gap-8", className)}
    >
      <header className="flex flex-col gap-3">
        <p aria-hidden className="flex items-center gap-3 font-serif text-(--tone-ink) italic numerals-tabular">
          <Ornament name={ornament} className="-my-2 size-14 [stroke-width:1.5]" />
          {number}
        </p>
        <h2 id={`${id}-title`} className="type-heading text-ink">
          {title}
        </h2>
        {intro ? <p className="max-w-measure text-ink-soft">{intro}</p> : null}
      </header>
      {children}
    </section>
  );
}

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-5", className)}>
      <Skeleton className="h-56 w-full max-w-4xl" />
      <SkeletonText lines={2} className="max-w-measure" />
    </div>
  );
}

async function TogetherContent() {
  const { t } = await session();
  const tt = t.together;
  const parts = [
    { id: "connection", label: tt.nav.connection },
    { id: "check-in", label: tt.nav.checkIn },
    { id: "cards", label: tt.nav.cards },
    { id: "bucket", label: tt.nav.bucket },
  ];

  return (
    <>
      <PageHeader title={t.nav.together} standfirst={t.pages.togetherIntro} ornament="infinity" />

      <div className="mt-intro flex flex-col gap-6">
        <Suspense fallback={<Skeleton className="h-20 w-full" />}>
          <DistancePart />
        </Suspense>
        <nav aria-label={tt.nav.label}>
          <ol className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
            {parts.map((part, index) => (
              <li key={part.id} className="shrink-0">
                <a
                  href={`#${part.id}`}
                  className="flex min-h-11 items-baseline gap-2 rounded-control px-3 text-small text-ink-soft transition-colors duration-200 hover:bg-ivory hover:text-ink"
                >
                  <span aria-hidden className="font-serif text-ink-faint italic numerals-tabular">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {part.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <div className="mt-section flex flex-col gap-section">
        <Experience id="connection" number="01" title={tt.sections.connection} tone="brand" ornament="infinity">
          <Suspense fallback={<CardSkeleton />}>
            <ConnectionPart />
          </Suspense>
        </Experience>

        <Experience id="check-in" number="02" title={tt.sections.checkIn} intro={tt.checkIn.intro} tone="rosewood" ornament="wave">
          <Suspense fallback={<CardSkeleton />}>
            <CheckInPart />
          </Suspense>
        </Experience>

        <Experience id="cards" number="03" title={tt.sections.cards} intro={tt.cards.intro} tone="plum" ornament="lotus">
          <Suspense fallback={<CardSkeleton />}>
            <CardsPart />
          </Suspense>
        </Experience>

        <Experience id="bucket" number="04" title={tt.sections.bucket} intro={tt.bucket.intro} tone="sage" ornament="sprig">
          <Suspense fallback={<CardSkeleton />}>
            <BucketPart />
          </Suspense>
        </Experience>
      </div>
    </>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function TogetherPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <TogetherContent />
    </Suspense>
  );
}
