/**
 * A sample Heartwood for the design page: the sample world (../world/sample)
 * with the tree at a chosen stage, every milestone of that stage and the
 * ones before it reached (or only each stage's first, for a bare tree), the
 * special ones on request, today's lights, a Grove find, and the day's
 * moments, visitors met and secrets (mirroring world_grove_*). Never saved:
 * the Grove shows it in preview mode. Development only.
 */
import {
  HEARTWOOD_MILESTONE_IDS,
  HEARTWOOD_MILESTONE_STAGE,
  HEARTWOOD_SPECIAL_MILESTONES,
  PHASES,
  type DiscoveryId,
  type GroveCreatureId,
  type GroveMomentId,
  type GroveMomentKind,
  type GrovePlaceId,
  type GroveSecretId,
  type GroveSpotId,
  type HeartwoodMilestoneId,
  type HeartwoodStage,
  type Phase,
} from "@/features/world/constants";
import { worldStateSchema, type WorldState } from "@/features/world/model";
import type { WorldSummary } from "@/features/world/server/summary";
import { SAMPLE_ME, sampleWorld } from "../world/sample";

export const MILESTONE_STAGE = HEARTWOOD_MILESTONE_STAGE;
const SPECIAL = new Set<HeartwoodMilestoneId>(HEARTWOOD_SPECIAL_MILESTONES);
export const PARTNER = "00000000-0000-4000-8000-000000000002";

type Out = { milestone: HeartwoodMilestoneId | null; spot: GrovePlaceId; phases: Phase[] };
const ALL: Phase[] = ["day", "evening", "night"];
/** As in world_grove_moments (the first of each one's spots). */
const MOMENTS: Record<GroveMomentId, Out & { kind: GroveMomentKind }> = {
  "glowing-dew": { kind: "dew", milestone: null, spot: "ferns", phases: ALL },
  "new-leaf": { kind: "sprig", milestone: null, spot: "low-branch", phases: ALL },
  "new-bud": { kind: "sprig", milestone: "second-branch", spot: "high-branch", phases: ["day", "evening"] },
  "violet-bud": { kind: "bloom", milestone: "wild-violets", spot: "violets", phases: ["day", "evening"] },
  "root-flower-bud": { kind: "bloom", milestone: "root-flowers", spot: "root-flowers", phases: ["day", "evening"] },
  "moss-sprout": { kind: "sprig", milestone: "moss-carpet", spot: "moss", phases: ALL },
  "mushroom-cap": { kind: "sprig", milestone: "mushroom-ring", spot: "mushrooms", phases: ["evening", "night"] },
  "reed-shoot": { kind: "sprig", milestone: "reed-bank", spot: "reeds", phases: ["day", "evening"] },
  "rare-bloom-bud": { kind: "bloom", milestone: "rare-blooms", spot: "rare-blooms", phases: ["day", "evening"] },
};
/** As in world_grove_creatures. */
const CREATURES: Record<GroveCreatureId, Out> = {
  butterfly: { milestone: "wild-violets", spot: "violets", phases: ["day", "evening"] },
  rabbit: { milestone: "first-visitors", spot: "glade", phases: ["day", "evening"] },
  squirrel: { milestone: "first-visitors", spot: "roots", phases: ["day"] },
  wren: { milestone: "root-flowers", spot: "root-flowers", phases: ["day"] },
  frog: { milestone: "little-pond", spot: "pond", phases: ALL },
  songbird: { milestone: "nesting-birds", spot: "nest", phases: ["day", "evening"] },
  owl: { milestone: "night-glow", spot: "crown", phases: ["night"] },
  firefly: { milestone: "fireflies", spot: "pond-edge", phases: ["evening", "night"] },
  moth: { milestone: "moonflowers", spot: "moonflowers", phases: ["evening", "night"] },
  stag: { milestone: "rare-visitors", spot: "clearing", phases: ["day", "evening"] },
};
/** As in world_grove_secrets (the stone's constellation needs one in the sky, which the sample has). */
const SECRETS: Record<GroveSecretId, Out> = {
  "stone-constellation": { milestone: "glowing-stone", spot: "stone", phases: ["evening", "night"] },
  "nest-feather": { milestone: "nesting-birds", spot: "nest-rim", phases: ["day", "evening"] },
  "moonflower-open": { milestone: "moonflowers", spot: "moonflowers", phases: ["night"] },
  "hollow-acorn": { milestone: "branch-hollows", spot: "hollow", phases: ALL },
};
const MOMENTS_BY_STAGE = [2, 2, 3, 3, 3];

export type HeartwoodSample = {
  stage: HeartwoodStage;
  phase: Phase;
  rain: boolean;
  /** Only each stage's first milestone (the tree as it is the day a stage arrives). */
  bare: boolean;
  special: boolean;
  lights: number;
  near: boolean;
  find: { id: DiscoveryId; spot: GroveSpotId } | null;
  /** No tree yet: the locked Grove. */
  locked: boolean;
  /** The find is out today, but not at this time of day. */
  later?: boolean;
  /** Today's moments: these (any out at this stage), or by default a visitor and the first others out now. */
  moments?: (GroveMomentId | GroveCreatureId)[];
  /** Who has done today's first moment. */
  done?: "me" | "partner" | "both";
  /** Every visitor out at this stage already met. */
  met?: boolean;
  /** The secrets out at this stage: waiting, or found. */
  secrets?: "waiting" | "found";
};

export function sampleHeartwood(o: HeartwoodSample): WorldState {
  const base = sampleWorld({ phase: o.phase, rain: o.rain, starter: false, find: null });
  const at = "2026-12-19T12:00:00.000Z";
  const reached = HEARTWOOD_MILESTONE_IDS.filter((id, i) => {
    const stage = MILESTONE_STAGE[id];
    if (stage > o.stage) return false;
    if (SPECIAL.has(id)) return o.special;
    if (o.bare) return i % 5 === 0 || (stage === 1 && i < 2);
    return true;
  });
  const has = (m: HeartwoodMilestoneId | null) => m === null || reached.includes(m);
  const momentIds = Object.keys(MOMENTS) as GroveMomentId[];
  const creatureIds = (Object.keys(CREATURES) as GroveCreatureId[]).filter((id) => has(CREATURES[id].milestone));
  const visitor = creatureIds.filter((id) => CREATURES[id].phases.includes(o.phase)).at(-1);
  const picked =
    o.moments ??
    [
      ...(visitor ? [visitor] : []),
      ...momentIds.filter((id) => has(MOMENTS[id].milestone) && MOMENTS[id].phases.includes(o.phase)).reverse(),
    ].slice(0, MOMENTS_BY_STAGE[o.stage - 1]);
  const doneBy = { me: [SAMPLE_ME], partner: [PARTNER], both: [SAMPLE_ME, PARTNER] } as const;
  const moments = picked.map((id, i) => {
    const out = id in MOMENTS ? MOMENTS[id as GroveMomentId] : CREATURES[id as GroveCreatureId];
    return {
      id,
      kind: id in MOMENTS ? MOMENTS[id as GroveMomentId].kind : "visitor",
      spot: out.spot,
      phases: out.phases,
      done: i === 0 && o.done ? doneBy[o.done].map((by) => ({ by, at })) : [],
    };
  });
  const secrets = o.secrets
    ? (Object.keys(SECRETS) as GroveSecretId[])
        .filter((id) => has(SECRETS[id].milestone))
        .map((id) => ({
          id,
          spot: SECRETS[id].spot,
          phases: SECRETS[id].phases,
          found: o.secrets === "found",
          found_by: o.secrets === "found" ? PARTNER : null,
          found_at: o.secrets === "found" ? at : null,
        }))
    : [];
  const creatures = o.met ? creatureIds.map((id, i) => ({ id, by: i % 2 ? PARTNER : SAMPLE_ME, at, count: 1 + i })) : [];
  const heartwood = o.locked
    ? null
    : {
        // A story in order: opened, then each change a day apart, visitors and secrets lately.
        opened_at: "2026-11-01T10:00:00.000Z",
        opened_by: SAMPLE_ME,
        days: [0, 12, 40, 90, 200][o.stage - 1],
        stage: o.stage,
        stage_at: at,
        near: o.near,
        milestones: reached.map((id, i) => ({ id, by: i % 2 ? PARTNER : SAMPLE_ME, at: new Date(Date.UTC(2026, 10, 2 + i, 10)).toISOString() })),
        lights: [
          { by: SAMPLE_ME, at },
          { by: PARTNER, at },
        ].slice(0, o.lights),
        find: o.find ? { ...o.find, phases: PHASES.filter((p) => !o.later || p !== o.phase), found: false, found_by: null, found_at: null } : null,
        moments,
        creatures,
        secrets,
        recent: [
          { source: "light", by: PARTNER, at },
          { source: "water", by: SAMPLE_ME, at },
          { source: "bloom", by: PARTNER, at },
        ],
      };
  return worldStateSchema.parse({
    ...base,
    unlocked: { ...base.unlocked, locations: o.locked ? ["meadow"] : ["meadow", "grove"] },
    heartwood,
  });
}

/** Home's summary for the Heartwood widget, from the same sample (world_summary's shape). */
export function sampleSummary(o: HeartwoodSample): WorldSummary {
  const state = sampleHeartwood(o);
  const h = state.heartwood;
  return {
    exists: true,
    level: 6,
    xp: 1600,
    dewdrops: 120,
    level_xp: 1500,
    next_level_xp: 2100,
    phase: o.phase,
    weather: o.rain ? "rain" : "clear",
    cottage: null,
    today: { done: [], puzzle: false, discovery_waiting: false, celestial_waiting: false },
    stars_to_place: 0,
    week: null,
    plants: [],
    heartwood: h
      ? {
          opened_at: h.opened_at,
          stage: h.stage,
          stage_at: h.stage_at,
          near: h.near,
          milestones: h.milestones,
          moments: { total: h.moments.length, done: h.moments.filter((m) => m.done.some((d) => d.by === SAMPLE_ME)).length },
        }
      : null,
  };
}
