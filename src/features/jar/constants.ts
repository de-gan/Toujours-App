/**
 * Note jars: limits and paper colours. The database checks the same values
 * (jar_notes constraints in 20261215120000_note_jars.sql).
 */
export const NOTE_TITLE_MAX = 120;
export const NOTE_BODY_MAX = 2000;

/** Paper keys as stored; colours live in components/paper.ts. */
export const PAPERS = ["cream", "blush", "sage", "mist", "butter", "lilac"] as const;
export type Paper = (typeof PAPERS)[number];

export const isPaper = (value: unknown): value is Paper =>
  typeof value === "string" && (PAPERS as readonly string[]).includes(value);

/** At most this many folded notes are drawn inside a jar; more just fill it. */
export const JAR_VISIBLE_NOTES = 28;
