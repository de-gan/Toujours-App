import type { PartnerInk } from "@/components/brand/partner-ink";
import type { Locale } from "@/i18n/config";
import type { Bilingual } from "../types";

/** One of the two of you, as the Together components show them. */
export type Person = { id: string; name: string; ink: PartnerInk };
export type People = { me: Person; partner: Person | null };

/** Ink colours as CSS values, for strokes and fills. */
export const inkVar: Record<PartnerInk, string> = { 1: "var(--color-ink-1)", 2: "var(--color-ink-2)" };
export const inkText: Record<PartnerInk, string> = { 1: "text-ink-1", 2: "text-ink-2" };

/** Library text in the reader's language (both are always stored). */
export const pick = (text: Bilingual, locale: Locale) => text[locale];

/** A person's name, or the stand-in when they have left or haven't joined. */
export function nameOf(people: People, userId: string | null, fallback: string): string {
  if (userId === people.me.id) return people.me.name;
  if (people.partner && userId === people.partner.id) return people.partner.name;
  return fallback;
}
