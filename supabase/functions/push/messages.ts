/**
 * What a notification says, in its reader's language. Never content: a kind of
 * news and, at most, the partner's name (docs/mobile/native-plan.md §13.3).
 * Pure, so tests/unit/push.test.mjs reads it too.
 */
export type Locale = "en" | "fr";
export type Part = "mood" | "connection" | "tree";

/** The events of notification_outbox, and "test", which only an administrator sends. */
export const EVENTS = ["letter", "letter_unlocked", "note", "mood", "connection", "countdown", "coloring", "reminder", "test"] as const;
export type PushEvent = (typeof EVENTS)[number];

const NEWS: Record<Exclude<PushEvent, "reminder">, Record<Locale, (name: string) => string>> = {
  letter: { en: (n) => `${n} wrote you a letter.`, fr: (n) => `${n} vous a écrit une lettre.` },
  letter_unlocked: { en: () => "A sealed letter can be opened now.", fr: () => "Une lettre scellée peut maintenant être ouverte." },
  note: { en: (n) => `${n} left a note in your jar.`, fr: (n) => `${n} a glissé un mot dans votre bocal.` },
  mood: { en: (n) => `${n} shared how they feel.`, fr: (n) => `${n} a partagé son humeur.` },
  connection: { en: (n) => `${n} did today’s connection.`, fr: (n) => `${n} a participé au lien du jour.` },
  countdown: { en: (n) => `${n} added a countdown.`, fr: (n) => `${n} a ajouté un compte à rebours.` },
  coloring: { en: (n) => `${n} shared a picture to color together.`, fr: (n) => `${n} partage une image à colorier à deux.` },
  test: { en: () => "Notifications reach this iPhone.", fr: () => "Les notifications arrivent sur cet iPhone." },
};

const SOMEONE: Record<Locale, string> = { en: "Your partner", fr: "Votre partenaire" };

const WAITING: Record<Locale, Record<Part, string>> = {
  en: { mood: "sharing your mood", connection: "today’s connection", tree: "watering the tree" },
  fr: { mood: "partager votre humeur", connection: "le lien du jour", tree: "arroser l’arbre" },
};

export function messageText(event: PushEvent, locale: Locale, name: string | null, parts: readonly Part[]): string {
  if (event !== "reminder") return NEWS[event][locale](name?.trim() || SOMEONE[locale]);
  const things = new Intl.ListFormat(locale, { type: "conjunction" }).format(parts.map((part) => WAITING[locale][part]));
  return locale === "fr" ? `Quand vous voulez\u00a0: ${things}.` : `Whenever you like: ${things}.`;
}

/** The page a tap opens. Today's connection is on Together; the page the database names holds the earlier days. */
export const messagePath = (event: PushEvent, locale: Locale, path: string): string =>
  `/${locale}${event === "connection" ? "/together" : path}`;
