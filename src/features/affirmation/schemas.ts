import { z } from "zod";
import type { AffirmationDay } from "./types";

const text = z.object({
  id: z.uuid(),
  en: z.string().nullish(),
  fr: z.string().nullish(),
});

/** What daily_affirmation(), another_affirmation() and show_daily_affirmation() return. */
const daySchema = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  next_change_at: z.string(),
  daily: text,
  current: text,
  changed_by: z.uuid().nullable(),
});

export const affirmationIdSchema = z.uuid();

/** The day, or null when there's nothing to show (no space, or an empty library). */
export function readAffirmationDay(value: unknown): AffirmationDay | null {
  const parsed = daySchema.safeParse(value);
  if (!parsed.success) return null;
  const { day, next_change_at, daily, current, changed_by } = parsed.data;
  const clean = (entry: z.infer<typeof text>) => ({ id: entry.id, en: entry.en ?? null, fr: entry.fr ?? null });
  return {
    day,
    nextChangeAt: new Date(next_change_at).toISOString(),
    daily: clean(daily),
    current: clean(current),
    changedBy: changed_by,
  };
}
