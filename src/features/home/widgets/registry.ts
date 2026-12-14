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
  Quote,
  Smile,
  Timer,
  type LucideIcon,
} from "lucide-react";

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
] as const;
export type WidgetId = (typeof WIDGET_IDS)[number];

export type WidgetDefinition = {
  sizes: readonly WidgetSize[];
  defaultSize: WidgetSize;
  icon: LucideIcon;
};

export const WIDGETS: Record<WidgetId, WidgetDefinition> = {
  countdown: { sizes: ["small", "medium", "large"], defaultSize: "large", icon: Timer },
  countdowns: { sizes: ["medium", "large"], defaultSize: "medium", icon: Hourglass },
  affirmation: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: Quote },
  moods: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: Smile },
  distance: { sizes: ["small", "medium"], defaultSize: "medium", icon: MapPin },
  connection: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: HeartHandshake },
  wishes: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: ListChecks },
  calendar: { sizes: ["large"], defaultSize: "large", icon: CalendarDays },
  upcoming: { sizes: ["small", "medium", "large"], defaultSize: "medium", icon: CalendarClock },
};

export const isWidgetId = (value: unknown): value is WidgetId =>
  typeof value === "string" && (WIDGET_IDS as readonly string[]).includes(value);

export const isWidgetSize = (value: unknown): value is WidgetSize =>
  typeof value === "string" && (WIDGET_SIZES as readonly string[]).includes(value);
