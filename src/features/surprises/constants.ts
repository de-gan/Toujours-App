/**
 * Surprises: the values the database defines (surprises.surprise_type,
 * surprises.status) and the limits its checks enforce. What a present can
 * hold is experiences/schemas.ts. Labels live in t.surprises.
 */

/** Occasions the database accepts. Each needs a theme (themes/registry) before it can be prepared. */
export const OCCASIONS = ["christmas", "birthday", "anniversary", "game", "hidden_content", "custom"] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const isOccasion = (value: string): value is Occasion => (OCCASIONS as readonly string[]).includes(value);

export const TITLE_MAX = 200;
export const INTRO_MAX = 2000;
export const LABEL_MAX = 40;
export const LETTER_MAX = 20000;
/** As many as the scene has places for under the tree (themes/christmas/layout.ts). */
export const MAX_PRESENTS = 12;

/** Tags the owner can pick with one tap (t.surprises.labels); any other text is fine too. */
export const LABEL_SUGGESTIONS = ["openMe", "littleSomething", "forYou", "memory", "special", "fromMe"] as const;
