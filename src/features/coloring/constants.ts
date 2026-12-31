/**
 * The colouring book's built-in illustrations and limits. The drawings are
 * made by scripts/coloring (npm run coloring:build); every id here needs its
 * data file, its thumbnail and a title in both dictionaries.
 */
export const ILLUSTRATION_IDS = [
  "peony", "posy", "owl", "koi-pond", "lake", "lavender", "lantern-tree",
  "castle", "swans", "balloon", "rosette", "waves", "cabin", "autumn",
] as const;
export type IllustrationId = (typeof ILLUSTRATION_IDS)[number];

export function isIllustrationId(value: unknown): value is IllustrationId {
  return (ILLUSTRATION_IDS as readonly unknown[]).includes(value);
}

export type Difficulty = "easy" | "medium" | "rich";
/** How long a page takes depends on how many areas it has. */
export const difficultyOf = (regions: number): Difficulty => (regions <= 75 ? "easy" : regions <= 125 ? "medium" : "rich");

export const TITLE_MAX = 60;
/** The database's limits for a photo page (migration 20270103120000). */
export const REGIONS_MAX = 400;
export const THUMB_MAX = 80_000;
export const PATH_MAX = 60_000;
