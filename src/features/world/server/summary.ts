import "server-only";

/**
 * The world as Home's widget shows it, through world_summary(): only what
 * the card needs, read without creating, locking or settling the world.
 * The space comes from the session inside the database, as everywhere.
 */
import { z } from "zod";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";
import { CHALLENGE_IDS, COTTAGE_COLOUR_IDS, DAILY_ACTIVITIES, PHASES, SPECIES_IDS } from "../constants";
import { worldErrorOf } from "./state";

const count = z.number().int().nonnegative();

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
  }),
]);

export type WorldSummary = z.output<typeof summarySchema>;

/** Null when it can't be read (the widget then says so quietly). */
export async function loadWorldSummary(supabase: Supabase): Promise<WorldSummary | null> {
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
}
