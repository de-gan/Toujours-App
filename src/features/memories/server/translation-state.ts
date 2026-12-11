/**
 * Which stored memory translations are current. Pure (no I/O) so it can be
 * shared by queries, the translation lifecycle and tests.
 */
import { isLocale, type Locale } from "@/i18n/config";
import { sourceFingerprint } from "@/lib/translation/fingerprint";
import type { MemoryTranslation } from "../types";

export type TranslationRow = {
  locale: string;
  title: string | null;
  caption: string | null;
  origin: string;
  source_hash: string;
};

export type Original = { title: string | null; caption: string | null };

export function memoryFingerprint(original: Original): string {
  return sourceFingerprint([original.title, original.caption]);
}

export const hasText = (original: Original) => Boolean(original.title?.trim() || original.caption?.trim());

/** The current translations of one memory, by locale. Rows made from an older original are dropped. */
export function currentTranslations(
  original: Original,
  rows: readonly TranslationRow[],
): Partial<Record<Locale, MemoryTranslation>> {
  const hash = memoryFingerprint(original);
  const out: Partial<Record<Locale, MemoryTranslation>> = {};
  for (const row of rows) {
    if (!isLocale(row.locale) || row.source_hash !== hash) continue;
    out[row.locale] = { title: row.title, caption: row.caption, machine: row.origin === "machine" };
  }
  return out;
}
