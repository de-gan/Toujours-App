/**
 * A Home layout: one person's widgets, in the order they are placed. The
 * grid lays them out in that order, filling gaps (CSS grid, dense), so
 * there are no positions to store and nothing can overlap: order and size
 * are the whole arrangement.
 *
 * Stored as home_layouts.widgets (one row per person, owner-only RLS); no
 * row means DEFAULT_LAYOUT. Every way in, from the database or from the
 * browser, goes through `normalizeLayout`, so an unknown widget (from a
 * newer version), an unsupported size or a repeated widget never reaches
 * the page. Pure functions: the same on the server and in the browser.
 */
import { z } from "zod";
import { WIDGETS, WIDGET_IDS, isWidgetId, isWidgetSize, type WidgetId, type WidgetSize } from "./registry";

export type WidgetInstance = {
  /** This placement of the widget, stable across saves (the drag and drop key). */
  id: string;
  widget: WidgetId;
  size: WidgetSize;
  /** Kept in place with its size, but not shown outside editing. */
  hidden: boolean;
  /** Per-widget settings, for widgets that have some. */
  config?: Record<string, unknown>;
};

export type HomeLayout = WidgetInstance[];

/** The most a layout holds (the database allows the same). */
export const LAYOUT_MAX = 40;

/** What the database accepts, checked again there (home_layout_valid). */
export const layoutSchema = z
  .array(
    z.strictObject({
      id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
      widget: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
      size: z.enum(["small", "medium", "large"]),
      hidden: z.boolean(),
      config: z
        .record(z.string(), z.unknown())
        .refine((value) => JSON.stringify(value).length <= 2048)
        .optional(),
    }),
  )
  .max(LAYOUT_MAX)
  .refine((list) => new Set(list.map((item) => item.id)).size === list.length);

const place = (widget: WidgetId, size: WidgetSize): WidgetInstance => ({
  id: `default-${widget}`,
  widget,
  size,
  hidden: false,
});

/**
 * The Home everyone starts from: on a wide screen (four columns), the main
 * countdown beside today's affirmation and your moods; the calendar beside
 * what's coming up and today's connection; then the other countdowns, what
 * would help and the distance, and your little world. Two columns on tablets and phones, in the
 * same order.
 */
export const DEFAULT_LAYOUT: HomeLayout = [
  place("countdown", "large"),
  place("affirmation", "medium"),
  place("moods", "medium"),
  place("calendar", "large"),
  place("upcoming", "medium"),
  place("connection", "medium"),
  place("countdowns", "medium"),
  place("wishes", "small"),
  place("distance", "small"),
  place("world", "medium"),
];

/** The size a widget is shown at: the one chosen if it has it, else its default. */
export const sizeFor = (widget: WidgetId, size: unknown): WidgetSize =>
  isWidgetSize(size) && WIDGETS[widget].sizes.includes(size) ? size : WIDGETS[widget].defaultSize;

/**
 * Only what this version can show: known widgets, each once, at a size it
 * has. Anything else is dropped or corrected, never an error.
 */
export function normalizeLayout(raw: unknown): HomeLayout {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const seenWidgets = new Set<WidgetId>();
  const layout: HomeLayout = [];
  for (const entry of raw.slice(0, LAYOUT_MAX)) {
    if (!entry || typeof entry !== "object") continue;
    const { id, widget, size, hidden, config } = entry as Record<string, unknown>;
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || seenIds.has(id)) continue;
    if (!isWidgetId(widget) || seenWidgets.has(widget)) continue;
    seenIds.add(id);
    seenWidgets.add(widget);
    const item: WidgetInstance = { id, widget, size: sizeFor(widget, size), hidden: hidden === true };
    if (config && typeof config === "object" && !Array.isArray(config)) item.config = config as Record<string, unknown>;
    layout.push(item);
  }
  return layout;
}

/** Widgets not on this layout yet: what the library offers. */
export const availableWidgets = (layout: HomeLayout): WidgetId[] =>
  WIDGET_IDS.filter((widget) => !layout.some((item) => item.widget === widget));

export function newInstanceId(widget: WidgetId): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replaceAll("-", "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${widget}-${random}`;
}

/* The changes editing makes. Each returns a new layout. */

/** Adds a widget at the end (or at `index`), unless it is already there. */
export function addWidget(layout: HomeLayout, widget: WidgetId, size: WidgetSize, index = layout.length): HomeLayout {
  if (layout.some((item) => item.widget === widget) || layout.length >= LAYOUT_MAX) return layout;
  const next = [...layout];
  next.splice(index, 0, { id: newInstanceId(widget), widget, size: sizeFor(widget, size), hidden: false });
  return next;
}

export const removeWidget = (layout: HomeLayout, id: string): HomeLayout => layout.filter((item) => item.id !== id);

export const resizeWidget = (layout: HomeLayout, id: string, size: WidgetSize): HomeLayout =>
  layout.map((item) => (item.id === id ? { ...item, size: sizeFor(item.widget, size) } : item));

export const setHidden = (layout: HomeLayout, id: string, hidden: boolean): HomeLayout =>
  layout.map((item) => (item.id === id ? { ...item, hidden } : item));

/** Moves the widget at `from` to `to` (both clamped). */
export function moveWidget(layout: HomeLayout, from: number, to: number): HomeLayout {
  if (from === to || from < 0 || from >= layout.length) return layout;
  const next = [...layout];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

/** Same widgets, same order, same sizes and visibility. */
export const sameLayout = (a: HomeLayout, b: HomeLayout): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Grid cells per size: small 1×1, medium 2×1, large 2×2 (of 2 columns on phones and tablets, 4 on wide screens). */
export const SIZE_CLASS: Record<WidgetSize, string> = {
  small: "col-span-1",
  medium: "col-span-2",
  large: "col-span-2 row-span-2",
};
