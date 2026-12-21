/**
 * The welcome letter: shown once to each person on their first visit.
 * The moment they closed it is kept in user_preferences.display_preferences
 * under this key (an ISO timestamp), so it follows them to every device.
 * To see the letter again, remove this key from that person's row.
 *
 * The words themselves are in the dictionaries: `welcome` in
 * src/i18n/dictionaries/en.ts and fr.ts.
 */
export const WELCOME_KEY = "welcomedAt";

/** The pages the letter walks through, in order (names match t.welcome.pages). */
export const WELCOME_PAGES = ["home", "together", "letters", "memories", "world", "surprises"] as const;
export type WelcomePage = (typeof WELCOME_PAGES)[number];
