/**
 * Together: the values the database defines (moods, bucket categories,
 * activity kinds, card categories, statuses) and the limits its checks
 * enforce. Labels live in t.together.
 */

/** In the order they are offered. `other` is for anything else (say it in words). */
export const MOODS = [
  "happy",
  "loved",
  "excited",
  "calm",
  "tired",
  "stressed",
  "sad",
  "overwhelmed",
  "lonely",
  "frustrated",
  "other",
] as const;
export type Mood = (typeof MOODS)[number];

/** The three things a check-in can ask for, in the order they are offered. */
export const NEEDS = ["want", "need", "wouldLike"] as const;
export type NeedKind = (typeof NEEDS)[number];

export const BUCKET_STATUSES = ["planned", "in_progress", "completed"] as const;
export type BucketStatus = (typeof BUCKET_STATUSES)[number];

export const BUCKET_CATEGORIES = [
  "travel",
  "food",
  "adventure",
  "experience",
  "home",
  "romantic",
  "future",
  "other",
] as const;
export type BucketCategory = (typeof BUCKET_CATEGORIES)[number];

export const ACTIVITY_KINDS = [
  "question",
  "challenge",
  "would_you_rather",
  "finish_sentence",
  "memory",
  "appreciation",
  "creative",
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** How an activity is answered: in words, by one of two choices, or by doing it. */
export const ACTIVITY_RESPONSES = ["text", "choice", "done"] as const;
export type ActivityResponse = (typeof ACTIVITY_RESPONSES)[number];

export const CARD_CATEGORIES = [
  "getting_to_know",
  "relationship",
  "memories",
  "love",
  "dreams",
  "deep",
  "fun",
  "hypothetical",
] as const;
export type CardCategory = (typeof CARD_CATEGORIES)[number];

export const MOOD_NOTE_MAX = 500;
export const NEED_MAX = 500;
export const ANSWER_MAX = 1000;
export const BUCKET_TITLE_MAX = 200;
export const BUCKET_DESCRIPTION_MAX = 2000;
export const LOCATION_LABEL_MAX = 160;

/** Check-ins read for the page (the latest of each of you, and the recent ones). */
export const CHECK_IN_RECENT = 60;
/** Check-ins loaded at a time in the history. */
export const CHECK_IN_PAGE = 30;
/** Earlier days of Daily Connection loaded at a time. */
export const HISTORY_PAGE = 14;

const includes =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): value is T =>
    typeof value === "string" && (values as readonly string[]).includes(value);

export const isMood = includes(MOODS);
export const isBucketStatus = includes(BUCKET_STATUSES);
export const isBucketCategory = includes(BUCKET_CATEGORIES);
export const isActivityKind = includes(ACTIVITY_KINDS);
export const isActivityResponse = includes(ACTIVITY_RESPONSES);
export const isCardCategory = includes(CARD_CATEGORIES);
