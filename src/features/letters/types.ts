import type { PartnerInk } from "@/components/brand/partner-ink";
import type { Locale } from "@/i18n/config";
import type { LetterType } from "./constants";

/**
 * Where a letter is in its life, from the viewer's side.
 * - draft:     the author is still writing it. Author only.
 * - scheduled: sent, but `publish_at` is in the future. Author only: the
 *              recipient cannot see it exists until then.
 * - locked:    arrived, but its words stay locked until `unlock_at`.
 *              The recipient sees only the envelope.
 * - open:      arrived and readable.
 * - archived:  set aside by the author. Author only.
 */
export type LetterPhase = "draft" | "scheduled" | "locked" | "open" | "archived";

export type Person = {
  id: string;
  name: string | null;
  ink: PartnerInk;
  language: Locale | null;
};

/** What a list shows. `title` is null when the viewer may not see it yet (locked). */
export type LetterSummary = {
  id: string;
  mine: boolean;
  authorId: string;
  recipientId: string | null;
  type: LetterType;
  category: string | null;
  phase: LetterPhase;
  publishAt: string;
  unlockAt: string | null;
  createdAt: string;
  updatedAt: string;
  title: string | null;
  /** When the recipient first opened it (letter_reads), if they have. */
  readAt: string | null;
};

export type LetterText = { title: string; body: string };

export type LetterTranslation = LetterText & {
  locale: Locale;
  /** machine: a suggestion the author accepted as is; author: written or corrected by the author. */
  origin: "author" | "machine";
  /** Checked against the original as it is now. Stale translations are never shown to the recipient. */
  current: boolean;
};

export type LetterDetail = LetterSummary & {
  sourceLocale: Locale;
  original: LetterText;
  translation: LetterTranslation | null;
  /** The words changed after the letter arrived. */
  edited: boolean;
};

export type LettersError =
  | "notSignedIn"
  | "invalidInput"
  | "notFound"
  | "noPartner"
  | "bodyRequired"
  | "unlockRequired"
  | "unlockBeforeDelivery"
  | "categoryRequired"
  | "translationStale"
  | "translationFailed"
  | "failed";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: LettersError };
