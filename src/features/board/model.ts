/**
 * Board elements as the app sees them, how they map to `board_items` rows,
 * and the content each kind may hold. Rows from the server or Realtime are
 * parsed here; anything that doesn't fit is left out rather than trusted.
 */
import { z } from "zod";
import type { Json } from "@/lib/supabase/database.types";
import {
  ALIGNS,
  BACKGROUNDS,
  CAPTION_MAX,
  FONTS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  FRAMES,
  MAX_STROKE_NUMBERS,
  NOTE_STYLES,
  SHAPES,
  STICKERS,
  TEXT_MAX,
  type Background,
} from "./constants";

const color = z.string().regex(/^#[0-9a-f]{6}$/);
const fontSize = z.number().min(FONT_SIZE_MIN).max(FONT_SIZE_MAX);

export const photoContent = z.object({
  frame: z.enum(FRAMES),
  caption: z.string().max(CAPTION_MAX).optional(),
  /** The picture's own width / height, so frames keep it undistorted. */
  aspect: z.number().positive().max(100),
});

export const textContent = z.object({
  text: z.string().max(TEXT_MAX),
  font: z.enum(FONTS),
  size: fontSize,
  color,
  align: z.enum(ALIGNS),
});

export const noteContent = textContent.extend({
  style: z.enum(NOTE_STYLES),
  paper: color,
});

export const shapeContent = z.object({
  shape: z.enum(SHAPES),
  color,
  fill: z.boolean(),
  stroke: z.number().min(1).max(40),
});

export const stickerContent = z.object({
  sticker: z.enum(STICKERS),
  color: color.optional(),
});

export const drawingContent = z.object({
  /** Flat [x, y, …] in the drawing's own space (w0 × h0). */
  points: z.array(z.number()).min(2).max(MAX_STROKE_NUMBERS),
  w0: z.number().positive(),
  h0: z.number().positive(),
  color,
  size: z.number().min(1).max(80),
});

export type PhotoContent = z.infer<typeof photoContent>;
export type TextContent = z.infer<typeof textContent>;
export type NoteContent = z.infer<typeof noteContent>;
export type ShapeContent = z.infer<typeof shapeContent>;
export type StickerContent = z.infer<typeof stickerContent>;
export type DrawingContent = z.infer<typeof drawingContent>;

export type Geometry = { x: number; y: number; width: number; height: number; rotation: number };

type Base = Geometry & {
  id: string;
  z: number;
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BoardItem =
  | (Base & { kind: "photo"; mediaAssetId: string; content: PhotoContent })
  | (Base & { kind: "text"; mediaAssetId: null; content: TextContent })
  | (Base & { kind: "note"; mediaAssetId: null; content: NoteContent })
  | (Base & { kind: "shape"; mediaAssetId: null; content: ShapeContent })
  | (Base & { kind: "sticker"; mediaAssetId: null; content: StickerContent })
  | (Base & { kind: "drawing"; mediaAssetId: null; content: DrawingContent });

export type ItemOf<K extends BoardItem["kind"]> = Extract<BoardItem, { kind: K }>;

const contentSchemas = {
  photo: photoContent,
  text: textContent,
  note: noteContent,
  shape: shapeContent,
  sticker: stickerContent,
  drawing: drawingContent,
} as const;

/** The columns a row carries (snake_case, as stored). */
export type ItemRow = {
  id: string;
  board_id: string;
  space_id: string;
  kind: string;
  media_asset_id: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  z: number;
  content: unknown;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export const ITEM_COLUMNS =
  "id, board_id, space_id, kind, media_asset_id, x, y, width, height, rotation, z, content, created_by, updated_by, created_at, updated_at";

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** A row as an element, or null when it doesn't describe a valid one. */
export function itemFromRow(row: ItemRow): BoardItem | null {
  const kind = row.kind as BoardItem["kind"];
  const schema = contentSchemas[kind];
  if (!schema) return null;
  if (![row.x, row.y, row.width, row.height, row.rotation, row.z].every(finite)) return null;
  const parsed = schema.safeParse(row.content);
  if (!parsed.success) return null;
  if ((kind === "photo") !== (row.media_asset_id !== null)) return null;
  return {
    id: row.id,
    kind,
    mediaAssetId: row.media_asset_id,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    rotation: row.rotation,
    z: row.z,
    content: parsed.data,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  } as BoardItem;
}

/** Validates an element's content before it is sent (the database checks again). */
export function contentIsValid(item: Pick<BoardItem, "kind" | "content">): boolean {
  return contentSchemas[item.kind].safeParse(item.content).success;
}

/** Columns that can change after creation, as a partial update. */
export type ItemPatch = Partial<Pick<BoardItem, "x" | "y" | "width" | "height" | "rotation" | "z" | "content">>;

const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places;

type RowPatch = Partial<Pick<ItemRow, "x" | "y" | "width" | "height" | "rotation" | "z">> & { content?: NonNullable<Json> };

export function patchToRow(patch: ItemPatch): RowPatch {
  const row: RowPatch = {};
  if (patch.x !== undefined) row.x = round(patch.x);
  if (patch.y !== undefined) row.y = round(patch.y);
  if (patch.width !== undefined) row.width = round(patch.width);
  if (patch.height !== undefined) row.height = round(patch.height);
  if (patch.rotation !== undefined) row.rotation = round(patch.rotation);
  if (patch.z !== undefined) row.z = patch.z;
  if (patch.content !== undefined) row.content = patch.content as NonNullable<Json>;
  return row;
}

export function itemToInsert(item: BoardItem, ids: { boardId: string; spaceId: string; userId: string }) {
  return {
    id: item.id,
    board_id: ids.boardId,
    space_id: ids.spaceId,
    kind: item.kind,
    media_asset_id: item.mediaAssetId,
    created_by: ids.userId,
    x: round(item.x),
    y: round(item.y),
    width: round(item.width),
    height: round(item.height),
    rotation: round(item.rotation),
    z: item.z,
    content: item.content as NonNullable<Json>,
  };
}

export const backgroundSchema = z.enum(BACKGROUNDS);
export const isBackground = (value: unknown): value is Background => backgroundSchema.safeParse(value).success;

/** What the photo placement action accepts from the browser. */
export const placementSchema = z.object({
  id: z.uuid(),
  x: z.number().min(-2000).max(5200),
  y: z.number().min(-2000).max(4200),
  width: z.number().min(4).max(8000),
  height: z.number().min(4).max(8000),
  rotation: z.number().min(-360).max(360),
  z: z.number().min(-1e12).max(1e12),
  content: photoContent,
});
export type Placement = z.infer<typeof placementSchema>;
