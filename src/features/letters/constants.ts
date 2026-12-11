/**
 * Letter kinds and occasions. The database stores these keys (letters.
 * letter_type is checked by the database; letters.category only for its
 * format), and the interface translates them (t.letters.types / categories).
 *
 * Kinds:
 * - personalized: a letter, read as soon as it arrives.
 * - note:         a few lines.
 * - open_when:    arrives sealed with an occasion ("Open when you miss me");
 *                 the recipient opens it whenever that moment comes. The seal
 *                 is a ritual, not a lock: the recipient may read it any time.
 * - scheduled:    a letter for a future day: the envelope arrives now, the
 *                 words stay locked in the database until `unlock_at`.
 *
 * Any kind can also be scheduled to arrive later (`publish_at`): until then
 * the recipient cannot see it exists at all.
 */
export const LETTER_TYPES = ["personalized", "note", "open_when", "scheduled"] as const;
export type LetterType = (typeof LETTER_TYPES)[number];

export const GENERAL_CATEGORIES = [
  "love",
  "gratitude",
  "encouragement",
  "celebration",
  "memory",
  "apology",
  "just_because",
] as const;

export const OPEN_WHEN_CATEGORIES = [
  "miss_me",
  "sad",
  "cant_sleep",
  "need_courage",
  "need_laugh",
  "stressed",
  "celebrating",
] as const;

export type LetterCategory = (typeof GENERAL_CATEGORIES)[number] | (typeof OPEN_WHEN_CATEGORIES)[number];

export const categoriesFor = (type: LetterType): readonly LetterCategory[] =>
  type === "open_when" ? OPEN_WHEN_CATEGORIES : GENERAL_CATEGORIES;

export function isLetterType(value: unknown): value is LetterType {
  return typeof value === "string" && (LETTER_TYPES as readonly string[]).includes(value);
}

export function isCategoryFor(type: LetterType, value: unknown): value is LetterCategory {
  return typeof value === "string" && (categoriesFor(type) as readonly string[]).includes(value);
}

/** Limits, matched by database checks on letter_translations. */
export const TITLE_MAX = 200;
export const BODY_MAX = 20_000;
export const NOTE_BODY_MAX = 1_200;

/** A scheduled time closer than this counts as "now". */
export const SCHEDULE_GRACE_MS = 60_000;
