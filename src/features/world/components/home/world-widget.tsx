/**
 * Home's window onto your world: a small picture of the Meadow at the
 * world's time of day, with a few of your own plants in it; the level and
 * how far to the next; today's activities; and what is waiting (something
 * hidden, a visitor in the sky, stars to place, the week's challenge). The
 * whole card leads into the world.
 *
 * A server component with no client code: Home stays light. It reads only
 * world_summary() (never the whole world) and is fresh on every visit to
 * Home; it doesn't subscribe to the world's live updates.
 */
import { Eye, Moon, Sparkles } from "lucide-react";
import { CardTitle, LinkCard } from "@/features/home/components/dashboard-card";
import type { Locale } from "@/i18n/config";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { PlantPortrait } from "../../art/plants";
import { PlacePreview } from "../../art/places";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldSummary } from "../../server/summary";

/**
 * Where your plants stand in the picture: on its two beds (left and bottom,
 * as shares of the picture), the bed by the cottage first.
 */
const SPOTS = [
  { left: 71, bottom: 13 },
  { left: 29.5, bottom: 20 },
  { left: 64, bottom: 13 },
  { left: 24, bottom: 20 },
  { left: 78, bottom: 13 },
  { left: 35, bottom: 20 },
];

export function WorldWidget({ summary, w, locale }: { summary: WorldSummary | null; w: WorldDictionary; locale: Locale }) {
  const href = `/${locale}/world`;
  const tw = w.home;

  if (!summary || !summary.exists) {
    return (
      <LinkCard href={href} label={tw.open} labelledBy="home-world" className="h-full">
        <CardTitle id="home-world">{tw.title}</CardTitle>
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-control @max-xs:hidden">
          <PlacePreview id="meadow" phase="day" locked={false} className="absolute inset-0 size-full" />
        </div>
        <p className="text-small text-ink-soft italic">{summary ? tw.waiting : tw.unavailable}</p>
      </LinkCard>
    );
  }

  const activities = summary.today.puzzle ? 4 : 3;
  const done = Math.min(activities, summary.today.done.filter((a) => a !== "grove" && (summary.today.puzzle || a !== "challenge")).length);
  const ratio = summary.next_level_xp === null ? 1 : (summary.xp - summary.level_xp) / Math.max(1, summary.next_level_xp - summary.level_xp);
  const progress =
    summary.next_level_xp === null
      ? tw.maxed
      : interpolate(tw.progress, { xp: summary.xp - summary.level_xp, next: summary.next_level_xp - summary.level_xp, level: summary.level + 1 });
  const cues = [
    summary.today.discovery_waiting ? { icon: Eye, text: tw.hidden } : null,
    summary.today.celestial_waiting ? { icon: Moon, text: tw.visitor } : null,
    summary.stars_to_place > 0 ? { icon: Sparkles, text: plural(tw.stars, summary.stars_to_place, locale) } : null,
  ].filter((cue): cue is NonNullable<typeof cue> => cue !== null);
  const week = summary.week;

  return (
    <LinkCard href={href} label={tw.open} labelledBy="home-world" className="h-full">
      <CardTitle id="home-world" eyebrow={interpolate(w.home.level, { level: summary.level })}>
        {tw.title}
      </CardTitle>

      <div
        role="img"
        aria-label={interpolate(tw.picture, { phase: w.phases[summary.phase].toLowerCase() })}
        className="relative aspect-[16/9] w-full overflow-hidden rounded-control @max-xs:aspect-[4/3]"
      >
        <PlacePreview id="meadow" phase={summary.phase} locked={false} paint={summary.cottage} flowers={false} className="absolute inset-0 size-full" />
        {summary.plants.map((plant, i) => (
          <span
            key={i}
            aria-hidden
            className={cn("absolute aspect-square h-[30%] -translate-x-1/2", i >= 4 && "@max-xs:hidden")}
            // Fixed spots: the picture is the same on every render.
            style={{ left: `${SPOTS[i].left}%`, bottom: `${SPOTS[i].bottom}%` }}
          >
            <PlantPortrait species={plant.species} stage={plant.stage} className={cn("size-full", summary.phase === "night" && "brightness-75")} />
          </span>
        ))}
        {summary.weather === "rain" ? <div aria-hidden className="absolute inset-0 bg-[#6f8aa3]/18" /> : null}
      </div>

      <div className="flex flex-col gap-2">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone" aria-hidden>
          <div className="h-full rounded-full bg-[#526d58]" style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%` }} />
        </div>
        <p className="text-caption text-ink-soft numerals-tabular @max-xs:hidden">{progress}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="flex items-center gap-2 text-small">
          <span className="text-ink-soft">{tw.today}</span>
          <span aria-hidden className="flex gap-1">
            {Array.from({ length: activities }, (_, i) => (
              <span key={i} className={cn("size-1.5 rounded-full", i < done ? "bg-[#526d58]" : "bg-stone")} />
            ))}
          </span>
          <span className="numerals-tabular">
            {done === activities ? tw.allDone : interpolate(tw.todayDone, { done, total: activities })}
          </span>
        </p>
      </div>

      {cues.length || week ? (
        <ul className="flex flex-col gap-1.5 text-small @max-xs:hidden">
          {cues.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2 text-ink">
              <Icon aria-hidden className="size-4 shrink-0 text-[#b78d67]" strokeWidth={1.7} />
              {text}
            </li>
          ))}
          {week ? (
            <li className="text-ink-soft numerals-tabular">
              {week.completed
                ? interpolate(tw.weekDone, { name: w.challenges[week.template_id].name })
                : interpolate(tw.week, { name: w.challenges[week.template_id].name, progress: week.progress, target: week.target })}
            </li>
          ) : null}
        </ul>
      ) : null}
    </LinkCard>
  );
}
