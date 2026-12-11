/**
 * Together: the values the database already defines (mood_checkins.mood,
 * mood_checkins.visibility, bucket_list_items.status) and the limits its
 * checks enforce. Labels live in t.together.
 */

/** In the order they are offered, brightest first. */
export const MOODS = ["amazing", "happy", "good", "okay", "tired", "stressed", "low", "sad", "difficult"] as const;
export type Mood = (typeof MOODS)[number];

/**
 * Where a mood sits in the history chart, from heavy (0) to bright (1).
 * A reading aid only: moods are not scores, and nothing is averaged.
 */
export const MOOD_LIFT: Record<Mood, number> = {
  amazing: 1,
  happy: 0.86,
  good: 0.72,
  okay: 0.55,
  tired: 0.42,
  stressed: 0.32,
  low: 0.24,
  sad: 0.12,
  difficult: 0,
};

export const VISIBILITIES = ["shared", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export const BUCKET_STATUSES = ["planned", "in_progress", "completed"] as const;
export type BucketStatus = (typeof BUCKET_STATUSES)[number];

export const MOOD_NOTE_MAX = 500;
export const BUCKET_TITLE_MAX = 200;
export const BUCKET_DESCRIPTION_MAX = 2000;
export const LOCATION_LABEL_MAX = 160;

/** How far back the mood history reaches. */
export const MOOD_RANGES = [30, 90] as const;
export type MoodRange = (typeof MOOD_RANGES)[number];

export const isMood = (value: unknown): value is Mood =>
  typeof value === "string" && (MOODS as readonly string[]).includes(value);
export const isBucketStatus = (value: unknown): value is BucketStatus =>
  typeof value === "string" && (BUCKET_STATUSES as readonly string[]).includes(value);
