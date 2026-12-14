/**
 * The board's vocabulary: element kinds, the choices offered for each, and
 * the limits the database checks (migration 20261214120000). Labels live in
 * t.board; values here are stored keys and colours.
 */

/**
 * The board in board units. Elements may hang a little over its edges.
 * Halved from 4800 × 3300 (2026-12-14): the surface is one composited layer,
 * and at that size it made phones lag. Element sizes did not change, so they
 * now read larger on the board.
 */
export const BOARD_WIDTH = 2400;
export const BOARD_HEIGHT = 1650;
/** How far past the edges an element's centre may sit. */
export const BOARD_OVERHANG = 300;
/**
 * The top-left corners the database accepts (board_items_position). The board
 * plus overhang fits well inside; a very large element near an edge is held
 * here. Wider than the board needs, which is harmless.
 */
export const POSITION_LIMITS = { min: -2000, maxX: 5200, maxY: 4200 } as const;

export const ITEM_KINDS = ["photo", "text", "note", "shape", "sticker", "drawing"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const BACKGROUNDS = ["cork", "cream", "linen", "dotted", "kraft", "wine"] as const;
export type Background = (typeof BACKGROUNDS)[number];

/** Inks for pens, text and shapes: Toujours' palette, deepened for marks on paper. */
export const INKS = [
  "#2b2724", // ink
  "#7a3b47", // burgundy
  "#c46f7c", // rose
  "#b5603f", // terracotta
  "#b38a45", // gold
  "#5f7d5a", // sage
  "#5c7f9e", // dusk blue
  "#33415e", // navy
  "#86739f", // lilac
  "#fbf8f2", // chalk
] as const;

/** Papers for notes: soft, slightly warm pastels. */
export const PAPERS = [
  "#f3e3ab", // butter
  "#f1d3cd", // blush
  "#d8e2cc", // sage
  "#d5e0ea", // sky
  "#e3d9ea", // lilac
  "#f3dcc4", // apricot
  "#faf6ee", // cream
] as const;

export const FONTS = ["hand", "script", "serif", "sans"] as const;
export type FontKey = (typeof FONTS)[number];

export const ALIGNS = ["left", "center", "right"] as const;
export type Align = (typeof ALIGNS)[number];

export const SHAPES = ["heart", "star", "circle", "rectangle", "arrow", "line", "squiggle", "sparkle", "scribble"] as const;
export type ShapeKey = (typeof SHAPES)[number];
/** Shapes that can be filled; the rest are lines. */
export const FILLABLE_SHAPES: readonly ShapeKey[] = ["heart", "star", "circle", "rectangle", "sparkle"];

export const STICKERS = ["tape", "pin", "stamp", "key", "flower", "heart", "ticket", "envelope", "moon", "plane"] as const;
export type StickerKey = (typeof STICKERS)[number];
/** Stickers whose main colour can be changed. */
export const TINTABLE_STICKERS: readonly StickerKey[] = ["tape", "pin", "key", "heart", "stamp"];

export const FRAMES = ["polaroid", "print", "tape", "pin", "bare"] as const;
export type FrameKey = (typeof FRAMES)[number];

export const NOTE_STYLES = ["sticky", "card", "lined", "torn"] as const;
export type NoteStyle = (typeof NOTE_STYLES)[number];

export const BRUSH_SIZES = [3, 6, 12, 24] as const;
export const STROKE_WEIGHTS = [3, 6, 10] as const;

export const TEXT_MAX = 2000;
export const CAPTION_MAX = 200;
/** Flat [x, y, x, y, …] coordinates per stroke (the database allows 8000 numbers). */
export const MAX_STROKE_NUMBERS = 8000;

export const FONT_SIZE_MIN = 14;
export const FONT_SIZE_MAX = 240;

export const MIN_ITEM_SIZE = 16;
export const MAX_ITEM_SIZE = 6000;

export const ZOOM_MIN = 0.08;
export const ZOOM_MAX = 4;

/** Undo reaches this many steps back (this device, this visit). */
export const HISTORY_LIMIT = 100;
