/**
 * Surprises: the values the database defines (surprises.surprise_type,
 * surprises.status, surprise_items.item_type) and the limits its checks
 * enforce. Labels live in t.surprises.
 */

/** Occasions the database accepts. Each needs a theme (themes/registry) before it can be prepared. */
export const OCCASIONS = ["christmas", "birthday", "anniversary", "game", "hidden_content", "custom"] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const isOccasion = (value: string): value is Occasion => (OCCASIONS as readonly string[]).includes(value);

/** What a present can hold, in the order the editor offers them. */
export const CONTENT_KINDS = ["note", "letter", "photo", "video"] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

/** surprise_items.item_type for each kind (the database also allows audio, link and game). */
export const ITEM_TYPE: Record<ContentKind, "text" | "letter" | "photo" | "video"> = {
  note: "text",
  letter: "letter",
  photo: "photo",
  video: "video",
};

export function contentKind(itemType: string): ContentKind | null {
  switch (itemType) {
    case "text":
      return "note";
    case "letter":
    case "photo":
    case "video":
      return itemType;
    default:
      return null;
  }
}

export const TITLE_MAX = 200;
export const INTRO_MAX = 2000;
export const LABEL_MAX = 40;
export const NOTE_MAX = 1200;
export const LETTER_MAX = 20000;
/** As many as the scene has places for under the tree (themes/christmas/layout.ts). */
export const MAX_PRESENTS = 12;
export const MAX_ITEMS = 30;

/** Tags the owner can pick with one tap (t.surprises.labels); any other text is fine too. */
export const LABEL_SUGGESTIONS = ["openMe", "littleSomething", "forYou", "memory", "special", "fromMe"] as const;
