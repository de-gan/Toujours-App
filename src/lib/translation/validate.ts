import { isLocale, type Locale } from "@/i18n/config";

/** Named pieces of one text, e.g. { title, caption }. Null or empty fields are skipped. */
export type TextFields<K extends string> = Record<K, string | null>;

export type TranslationResult<K extends string> = {
  /** Language the original is written in. */
  sourceLocale: Locale;
  /** The fields in the target language, or null when only detection was asked for. */
  fields: TextFields<K> | null;
};

/** The fields that have text, in order. */
export function presentFields<K extends string>(fields: TextFields<K>): [K, string][] {
  return (Object.entries(fields) as [K, string | null][]).filter(
    (entry): entry is [K, string] => typeof entry[1] === "string" && entry[1].trim() !== "",
  );
}

/**
 * Checks the model's answer before anything is stored: a supported language,
 * the same fields back, none empty, none implausibly longer than the original.
 * Returns null when the answer can't be trusted; the caller keeps the original.
 */
export function readTranslation<K extends string>(
  output: unknown,
  fields: TextFields<K>,
  target: Locale | null,
): TranslationResult<K> | null {
  if (typeof output !== "object" || output === null) return null;
  const { source_locale: source, translation } = output as { source_locale?: unknown; translation?: unknown };
  if (!isLocale(source)) return null;
  if (!target) return { sourceLocale: source, fields: null };
  if (typeof translation !== "object" || translation === null) return null;

  const out = Object.fromEntries(Object.keys(fields).map((key) => [key, null])) as TextFields<K>;
  for (const [key, text] of presentFields(fields)) {
    const value = (translation as Record<string, unknown>)[key];
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (!trimmed || trimmed.length > Math.max(64, text.length * 3)) return null;
    out[key] = trimmed;
  }
  return { sourceLocale: source, fields: out };
}
