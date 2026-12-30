/** What tree_state(), tree_summary() and the tree actions return, checked before anything is drawn. */
import { z } from "zod";
import { STAGE_IDS } from "./constants";

const count = z.number().int().nonnegative();
const moment = z.string().min(1);

const growthSchema = z.object({
  seed_height: z.number().positive(),
  reach: z.number().positive(),
  half: z.number().positive(),
  ease: z.number().positive(),
  girth: z.number().positive(),
  girth_ease: z.number().positive(),
  ripen: z.object({ limb: z.number().positive(), twig: z.number().positive(), root: z.number().positive() }),
});

const treeSchema = z.object({
  seed: z.number().int().positive(),
  planted_by: z.uuid().nullable(),
  planted_at: moment,
  planted_day: z.iso.date(),
  dewdrops: count,
  version: count,
  cycles: count,
  // A stage this version doesn't know yet has no name to show, and changes nothing else.
  stage: z.enum(STAGE_IDS).nullable().catch(null),
  days_watered: count,
  watered_today: z.object({ by: z.uuid().nullable(), at: moment }).nullable(),
});

const stateSchema = z.object({
  clock: z.object({ now: moment, today: z.iso.date(), next_day_at: moment, phase: z.enum(["day", "evening", "night"]), next_phase_at: moment }),
  growth: growthSchema,
  tree: treeSchema.nullable(),
});

export type TreeState = z.output<typeof stateSchema>;
export type Tree = NonNullable<TreeState["tree"]>;

export function parseTreeState(data: unknown): TreeState | null {
  const parsed = stateSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** Whether `next` is at least as recent as `current` (a slow re-read never undoes a newer answer). */
export function isNewer(current: TreeState, next: TreeState): boolean {
  if (!next.tree) return !current.tree;
  if (!current.tree) return true;
  if (next.tree.version !== current.tree.version) return next.tree.version > current.tree.version;
  return Date.parse(next.clock.now) >= Date.parse(current.clock.now);
}
