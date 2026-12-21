/**
 * The Home widgets: every card Home can show, what sizes it comes in, and
 * the size it is added at. The single list the layout, the widget library
 * and the server's renderers all read from. Names and descriptions live in
 * the dictionaries (t.home.widgets.items[id]); what each widget shows is
 * rendered by the page (one renderer per id) from the existing queries.
 *
 * Adding a widget: an id here, its strings in both dictionaries, and its
 * renderer on the page. The database stores ids only and needs no change.
 */
import {
  CalendarDays,
  CalendarClock,
  HeartHandshake,
  Hourglass,
  ListChecks,
  MapPin,
  Sprout,
  Quote,
  Smile,
  Timer,
  TreeDeciduous,
  type LucideIcon,
} from "lucide-react";
import type { Tone } from "@/components/brand/character";
import type { OrnamentName } from "@/components/brand/ornament-art";

export const WIDGET_SIZES = ["small", "medium", "large"] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];

export const WIDGET_IDS = [
  "countdown",
  "countdowns",
  "affirmation",
  "moods",
  "distance",
  "connection",
  "wishes",
  "calendar",
  "upcoming",
  "world",
  "heartwood",
] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export type WidgetDefinition = {
  sizes: readonly WidgetSize[];
  defaultSize: WidgetSize;
  icon: LucideIcon;
  /** Its character (components/brand/character.ts): tints its surface and marks its title. */
  tone: Tone;
  /** None where the content fills the card to its corners (the calendar's grid). */
  ornament?: OrnamentName;
};

export const WIDGETS: Record<WidgetId, WidgetDefinition> = {
  countdown: { sizes: ["small", "medium", "large"], defaultSize: "large", icon: Timer, tone: "brand", ornament: "moon" },
  countdowns: { sizes: ["medium", "large"], defaultSize: "medium", icon: Hourglass, tone: "gold", ornament: "planet" },
  affirmation: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: Quote, tone: "gold", ornament: "sun" },
  moods: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: Smile, tone: "rosewood", ornament: "wave" },
  distance: { sizes: ["small", "medium"], defaultSize: "medium", icon: MapPin, tone: "mocha", ornament: "mountain" },
  connection: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: HeartHandshake, tone: "brand", ornament: "infinity" },
  wishes: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: ListChecks, tone: "sage", ornament: "sprig" },
  calendar: { sizes: ["large"], defaultSize: "large", icon: CalendarDays, tone: "gold" },
  upcoming: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: CalendarClock, tone: "plum", ornament: "lotus" },
  world: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: Sprout, tone: "sage", ornament: "sprig" },
  // Only from the widget library: never on a Home by default (F-3).
  heartwood: { sizes: ["small", "medium"], defaultSize: "medium", icon: TreeDeciduous, tone: "sage", ornament: "phases" },
};

export const isWidgetId = (value: unknown): value is WidgetId =>
  typeof value === "string" && (WIDGET_IDS as readonly string[]).includes(value);

export const isWidgetSize = (value: unknown): value is WidgetSize =>
  typeof value === "string" && (WIDGET_SIZES as readonly string[]).includes(value);
