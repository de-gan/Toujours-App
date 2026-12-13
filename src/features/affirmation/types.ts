/** One affirmation, in each language it has. */
export type AffirmationText = { id: string; en: string | null; fr: string | null };

/**
 * The day's affirmations, the same for both of you (affirmation_days):
 * `daily` is chosen once for the day; `current` is what both of you see now,
 * the daily one or another revealed by either of you.
 */
export type AffirmationDay = {
  /** The space's calendar day (couple_spaces.day_timezone), YYYY-MM-DD. */
  day: string;
  /** When the next day starts there. */
  nextChangeAt: string;
  daily: AffirmationText;
  current: AffirmationText;
  /** Who last turned the card today, if anyone. */
  changedBy: string | null;
};

export type AffirmationError = "notSignedIn" | "empty" | "failed";
export type AffirmationResult = { ok: true; data: AffirmationDay } | { ok: false; error: AffirmationError };
