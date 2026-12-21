import "server-only";

/**
 * The world as Home's widget shows it, through world_summary(): only what
 * the card needs, read without creating, locking or settling the world.
 * The space comes from the session inside the database, as everywhere.
 */
import { cache } from "react";
import { z } from "zod";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";
import { CHALLENGE_IDS, COTTAGE_COLOUR_IDS, DAILY_ACTIVITIES, HEARTWOOD_MILESTONE_IDS, HEARTWOOD_STAGES, PHASES, SPECIES_IDS, type HeartwoodStage } from "../constants";
import { worldErrorOf } from "./state";

const count = z.number().int().nonnegative();

/** The Heartwood as Home shows it (null until the Grove opens): never growth, never what comes next. */
const heartwoodSchema = z
  .object({
    opened_at: z.string().min(1),
    stage: z.number().refine((n): n is HeartwoodStage => (HEARTWOOD_STAGES as readonly number[]).includes(n)),
    stage_at: z.string().min(1),
    near: z.boolean(),
    // Unknown ids (a newer catalog) are dropped, not an error.
    milestones: z.array(z.unknown()).transform((list) =>
      list.flatMap((item) => {
        const parsed = z.object({ id: z.enum(HEARTWOOD_MILESTONE_IDS), by: z.uuid().nullable(), at: z.string().min(1) }).safeParse(item);
        return parsed.success ? [parsed.data] : [];
      }),
    ),
    moments: z.object({ total: count, done: count }),
  })
  .nullable()
  .catch(null);

const summarySchema = z.discriminatedUnion("exists", [
  z.object({ exists: z.literal(false) }),
  z.object({
    exists: z.literal(true),
    level: z.number().int().min(1),
    xp: count,
    dewdrops: count,
    level_xp: count,
    next_level_xp: count.nullable(),
    phase: z.enum(PHASES),
    weather: z.enum(["clear", "rain"]).nullable().catch(null),
    cottage: z.enum(COTTAGE_COLOUR_IDS).nullable().catch(null),
    today: z.object({
      done: z.array(z.string()).transform((list) => list.filter((a): a is (typeof DAILY_ACTIVITIES)[number] => (DAILY_ACTIVITIES as readonly string[]).includes(a))),
      puzzle: z.boolean(),
      discovery_waiting: z.boolean(),
      celestial_waiting: z.boolean(),
    }),
    stars_to_place: count,
    week: z
      .object({ template_id: z.enum(CHALLENGE_IDS), progress: count, target: z.number().int().positive(), completed: z.boolean() })
      .nullable()
      .catch(null),
    plants: z
      .array(z.unknown())
      .transform((list) =>
        list.flatMap((item) => {
          const parsed = z.object({ species: z.enum(SPECIES_IDS), stage: z.number().int().min(0).max(3) }).safeParse(item);
          return parsed.success ? [parsed.data] : [];
        }),
      ),
    heartwood: heartwoodSchema.optional().transform((h) => h ?? null),
  }),
]);

export type WorldSummary = z.output<typeof summarySchema>;

export type HeartwoodSummary = NonNullable<Extract<WorldSummary, { exists: true }>["heartwood"]>;

/**
 * Null when it can't be read (the widget then says so quietly). Read once a
 * request, however many of its widgets (the world's, the Heartwood's) are on Home.
 */
export const loadWorldSummary = cache(async function loadWorldSummary(supabase: Supabase): Promise<WorldSummary | null> {
  const { data, error } = await supabase.rpc("world_summary");
  if (error) {
    if (worldErrorOf(error) === "failed") logError("world", error);
    return null;
  }
  const parsed = summarySchema.safeParse(data);
  if (!parsed.success) {
    logError("world", { code: "parse", message: "world summary did not parse" });
    return null;
  }
  return parsed.data;
});
