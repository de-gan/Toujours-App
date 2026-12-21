import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { GroveBackdrop, GroveForeground, GroveNightLights } from "@/features/world/art/heartwood/backdrop";
import { MeadowSky } from "@/features/world/art/sky";
import styles from "@/features/world/art/world.module.css";
import { GroveExperience } from "@/features/world/components/grove/grove-experience";
import {
  GROVE_SPOT_IDS,
  HEARTWOOD_MILESTONE_IDS,
  HEARTWOOD_STAGES,
  PHASES,
  isDiscoveryId,
  isGroveCreatureId,
  isGroveMomentId,
  type GroveCreatureId,
  type GroveMomentId,
  type GroveSpotId,
  type HeartwoodStage,
  type Phase,
} from "@/features/world/constants";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { SAMPLE_ME } from "../world/sample";
import { characterStyle } from "@/components/brand/character";
import { WIDGETS } from "@/features/home/widgets/registry";
import { HeartwoodWidget } from "@/features/world/components/home/heartwood-widget";
import { MILESTONE_STAGE, PARTNER, sampleHeartwood, sampleSummary } from "./sample";

/**
 * The Heartwood's art review: the Grove at any of its five stages, at any
 * time of day, in the rain, as the stage arrives (everything growing in),
 * bare (each stage's first milestone only) or full, with the special
 * milestones or without, and locked. Development only: 404 in production.
 * The Grove is in preview mode: never live, never sends anything.
 *
 *   ?stage=1..5  ?phase=day|evening|night  ?rain=1  ?arrive=1  ?bare=1  ?special=0
 *   ?lights=0..2  ?near=1  ?find=<discovery>:<spot>  ?later=1 (the find is out, not now)  ?locked=1  ?all=1  ?only=grove
 *   ?moments=<id>,<id>|none  ?done=me|partner|both (the first moment)  ?met=1  ?secrets=waiting|found
 *   ?widget=1 (Home's Heartwood widget: small and medium, each stage, and before the Grove opens)
 *   ?welcome=1 (the first visit's welcome; closing it is remembered on this device, as in the app)
 *
 * See docs/our-little-world/art-direction.md, "The Heartwood".
 */
export const metadata: Metadata = { title: "Heartwood art" };

type Search = Promise<Record<string, string | string[] | undefined>>;

async function Review({ searchParams }: { searchParams: Search }) {
  await connection();
  const q = await searchParams;
  const { locale, w } = await getWorldI18n();
  const stage = (HEARTWOOD_STAGES as readonly number[]).includes(Number(q.stage)) ? (Number(q.stage) as HeartwoodStage) : 3;
  const phase: Phase = (PHASES as readonly string[]).includes(String(q.phase)) ? (q.phase as Phase) : "day";
  const [findId, findSpot] = String(q.find ?? "").split(":");
  const find = isDiscoveryId(findId) && (GROVE_SPOT_IDS as readonly string[]).includes(findSpot) ? { id: findId, spot: findSpot as GroveSpotId } : null;
  const options = {
    phase,
    rain: q.rain === "1",
    bare: q.bare === "1",
    special: q.special !== "0",
    lights: Math.max(0, Math.min(2, Number(q.lights ?? 2) || 0)),
    near: q.near === "1",
    find,
    locked: q.locked === "1",
    later: q.later === "1",
    moments:
      q.moments === "none"
        ? []
        : typeof q.moments === "string"
          ? q.moments.split(",").filter((id): id is GroveMomentId | GroveCreatureId => isGroveMomentId(id) || isGroveCreatureId(id))
          : undefined,
    done: q.done === "me" || q.done === "partner" || q.done === "both" ? q.done : undefined,
    met: q.met === "1",
    secrets: q.secrets === "waiting" || q.secrets === "found" ? q.secrets : undefined,
  } as const;
  const params = (extra: Record<string, string>) => {
    const keep = Object.fromEntries(Object.entries(q).filter(([, v]) => typeof v === "string")) as Record<string, string>;
    return `/${locale}/design/heartwood?${new URLSearchParams({ ...keep, ...extra })}`;
  };

  const grove = (s: HeartwoodStage, className: string) => (
    <GroveExperience
      key={`${s}-${phase}-${q.arrive}`}
      preview
      initial={sampleHeartwood({ ...options, stage: s })}
      me={{ id: SAMPLE_ME, name: "Robin", ink: 1 }}
      partner={{ id: PARTNER, name: "Camille", ink: 2 }}
      spaceId="00000000-0000-4000-8000-000000000000"
      sky={<MeadowSky />}
      backdrop={<GroveBackdrop className={styles.fill} />}
      foreground={<GroveForeground className={styles.fill} />}
      nightLights={<GroveNightLights className={styles.fill} />}
      className={className}
      welcome={q.welcome === "1"}
      arriving={
        q.arrive === "1"
          ? { fresh: HEARTWOOD_MILESTONE_IDS.filter((id) => MILESTONE_STAGE[id] === s), grew: s > 1 }
          : undefined
      }
    />
  );

  const widget = (s: HeartwoodStage | null, size: "small" | "medium") => (
    <div
      data-size={size}
      className={`@container ${size === "small" ? "w-[11rem]" : "w-[23rem]"} max-w-full`}
      style={characterStyle(WIDGETS.heartwood.tone, WIDGETS.heartwood.ornament)}
    >
      <HeartwoodWidget
        summary={sampleSummary({ ...options, stage: s ?? 1, locked: s === null })}
        w={w}
        locale={locale}
        timeZone="Europe/Paris"
        nameOf={(id) => (id === SAMPLE_ME ? "You" : "Camille")}
      />
    </div>
  );
  if (q.widget === "1") {
    return (
      <WorldI18nProvider dictionary={w}>
        <div className="mx-auto flex max-w-wide flex-col gap-6 px-gutter py-10">
          <h1 className="type-title">Heartwood widget</h1>
          <div className="flex flex-wrap items-start gap-6">
            {HEARTWOOD_STAGES.map((s) => (
              <figure key={s} className="flex flex-col gap-2">
                {widget(s, "medium")}
                <figcaption className="text-small text-ink-soft">medium · stage {s}</figcaption>
              </figure>
            ))}
            {[1, 5].map((s) => (
              <figure key={`small-${s}`} className="flex flex-col gap-2">
                {widget(s as HeartwoodStage, "small")}
                <figcaption className="text-small text-ink-soft">small · stage {s}</figcaption>
              </figure>
            ))}
            <figure className="flex flex-col gap-2">
              {widget(null, "medium")}
              <figcaption className="text-small text-ink-soft">before the Grove opens</figcaption>
            </figure>
          </div>
        </div>
      </WorldI18nProvider>
    );
  }

  if (q.only === "grove") return <WorldI18nProvider dictionary={w}>{grove(stage, "h-dvh")}</WorldI18nProvider>;

  return (
    <WorldI18nProvider dictionary={w}>
      <div className="mx-auto flex max-w-wide flex-col gap-8 px-gutter py-10">
        <header className="flex flex-col gap-2">
          <h1 className="type-title">Heartwood art</h1>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-ink-soft">
            {HEARTWOOD_STAGES.map((s) => (
              <Link key={s} href={params({ stage: String(s), all: "" })} className={s === stage && q.all !== "1" ? "font-semibold text-ink" : "underline"}>
                stage {s}
              </Link>
            ))}
            <Link href={params({ all: "1" })} className="underline">all</Link>
            {PHASES.map((p) => (
              <Link key={p} href={params({ phase: p })} className={p === phase ? "font-semibold text-ink" : "underline"}>
                {p}
              </Link>
            ))}
            <Link href={params({ rain: q.rain === "1" ? "" : "1" })} className="underline">rain</Link>
            <Link href={params({ arrive: "1" })} className="underline">arrive</Link>
            <Link href={params({ bare: q.bare === "1" ? "" : "1" })} className="underline">bare</Link>
            <Link href={params({ special: q.special === "0" ? "1" : "0" })} className="underline">special</Link>
            <Link href={params({ find: "glow-mushroom:roots" })} className="underline">find</Link>
            <Link href={params({ locked: q.locked === "1" ? "" : "1" })} className="underline">locked</Link>
            <Link href={params({ widget: "1" })} className="underline">widget</Link>
            <Link href={params({ welcome: "1", only: "grove" })} className="underline">welcome</Link>
            <Link href={params({ done: q.done === "both" ? "" : "both" })} className="underline">done</Link>
            <Link href={params({ met: q.met === "1" ? "" : "1" })} className="underline">met</Link>
            <Link href={params({ secrets: q.secrets === "waiting" ? "found" : q.secrets === "found" ? "" : "waiting" })} className="underline">secrets</Link>
          </p>
        </header>
        {q.all === "1"
          ? HEARTWOOD_STAGES.map((s) => (
              <figure key={s} className="flex flex-col gap-2">
                {grove(s, "aspect-[16/9] w-full rounded-sheet")}
                <figcaption className="text-small text-ink-soft">
                  {s} · {w.heartwoodStages[s].name}
                </figcaption>
              </figure>
            ))
          : grove(stage, "h-[min(56.25vw,52rem)] min-h-[32rem] rounded-sheet")}
      </div>
    </WorldI18nProvider>
  );
}

export default function HeartwoodDesignPage({ searchParams }: { searchParams: Search }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Review searchParams={searchParams} />
    </Suspense>
  );
}
