/**
 * Ids the app and the database share (migration growing_tree), and ids of the
 * drawn art (art/tree/manifest.json). This module imports nothing, so the
 * tests and the art tools load it directly.
 */

/** public.tree_stages, in order. Names for how far the tree has come; they never change its size. */
export const STAGE_IDS = ["sapling", "taking-root", "growing-strong", "flourishing", "majestic", "eternal"] as const;
export type StageId = (typeof STAGE_IDS)[number];

/** What the tree_* functions refuse with (`tree:<code>`). */
export const TREE_REFUSALS = ["not_member", "not_planted"] as const;
export type TreeError = (typeof TREE_REFUSALS)[number] | "failed";

/** Drawn creatures, waiting for phase 2. */
export const CREATURE_IDS = ["songbird", "rabbit", "squirrel", "stag", "wren", "frog", "owl", "moth", "butterfly"] as const;

/** Drawn decorations, waiting for phase 3. */
export const DECORATION_IDS = ["lantern-brass"] as const;
