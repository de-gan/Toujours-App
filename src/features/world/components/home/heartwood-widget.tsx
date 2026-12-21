/**
 * Home's window onto the Heartwood (F-3): a small, still picture of the
 * tree as it is, its stage, the latest change and who brought it, the
 * "near" hint, and how many of today's moments you have done. Never growth,
 * never what comes next (HW-7). Before the Grove opens it says so and leads
 * to the map. The whole card leads into the Grove.
 *
 * Only ever on a Home where someone added it from the widget library. A
 * server component with no client code, reading world_summary() (shared
 * with the world's widget in one request).
 */
import { Sparkles } from "lucide-react";
import { CardTitle, LinkCard } from "@/features/home/components/dashboard-card";
import type { Locale } from "@/i18n/config";
import { formatDate, interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { HeartwoodPreview } from "../../art/heartwood/preview";
import { PlacePreview } from "../../art/places";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldSummary } from "../../server/summary";

export function HeartwoodWidget({
  summary,
  w,
  locale,
  timeZone,
  nameOf,
}: {
  summary: WorldSummary | null;
  w: WorldDictionary;
  locale: Locale;
  timeZone: string | null;
  /** "You", or your partner's name, for whoever brought a change. */
  nameOf: (id: string | null) => string;
}) {
  const tw = w.homeHeartwood;
  const heartwood = summary?.exists ? summary.heartwood : null;

  if (!summary || !heartwood) {
    return (
      <LinkCard href={`/${locale}/world/explore`} label={summary ? tw.lockedOpen : w.home.open} labelledBy="home-heartwood" className="h-full">
        <CardTitle id="home-heartwood">{tw.title}</CardTitle>
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-control @max-xs:hidden">
          <PlacePreview id="grove" phase="night" locked className="absolute inset-0 size-full" />
        </div>
        <p className="text-small text-ink-soft italic">{summary ? tw.locked : w.home.unavailable}</p>
      </LinkCard>
    );
  }

  const phase = summary.exists ? summary.phase : "day";
  const stage = w.heartwoodStages[heartwood.stage];
  const latest = heartwood.milestones.reduce<(typeof heartwood.milestones)[number] | undefined>((a, m) => (!a || m.at > a.at ? m : a), undefined);
  const { done, total } = heartwood.moments;

  return (
    <LinkCard href={`/${locale}/world/grove`} label={tw.open} labelledBy="home-heartwood" className="h-full">
      <CardTitle id="home-heartwood" eyebrow={stage.name}>
        {tw.title}
      </CardTitle>

      <div
        role="img"
        aria-label={interpolate(tw.picture, { stage: stage.name.toLowerCase(), phase: w.phases[phase].toLowerCase() })}
        className="relative aspect-[16/9] w-full overflow-hidden rounded-control @max-xs:aspect-[4/3]"
      >
        <HeartwoodPreview
          stage={heartwood.stage}
          milestones={heartwood.milestones.map((m) => m.id)}
          phase={phase}
          className="absolute inset-0 size-full"
        />
      </div>

      {latest ? (
        <div className="flex flex-col gap-0.5 @max-xs:hidden">
          <p className="type-label text-ink-soft">{tw.latest}</p>
          <p className="font-serif text-body text-ink">{w.heartwoodMilestones[latest.id].name}</p>
          <p className="text-caption text-ink-soft">
            {interpolate(tw.latestBy, { name: nameOf(latest.by), date: formatDate(latest.at, locale, "short", timeZone ?? undefined) })}
          </p>
        </div>
      ) : null}

      {heartwood.near ? (
        <p className="flex items-center gap-2 text-small text-ink @max-xs:hidden">
          <Sparkles aria-hidden className="size-4 shrink-0 text-[#b78d67]" strokeWidth={1.7} />
          {w.grove.near}
        </p>
      ) : null}

      {total > 0 ? (
        <p className="mt-auto flex items-center gap-2 text-small">
          <span className="text-ink-soft @max-xs:sr-only">{tw.today}</span>
          <span aria-hidden className="flex gap-1">
            {Array.from({ length: total }, (_, i) => (
              <span key={i} className={cn("size-1.5 rounded-full", i < done ? "bg-[#526d58]" : "bg-stone")} />
            ))}
          </span>
          <span className="whitespace-nowrap numerals-tabular">{done >= total ? tw.allDone : interpolate(tw.todayDone, { done, total })}</span>
        </p>
      ) : null}
    </LinkCard>
  );
}
