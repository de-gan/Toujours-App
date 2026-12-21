/**
 * Life in the house, as the page reads it from the snapshot: whether a
 * piece's light is on, its flowers, a pot of tea still warm, the places set
 * at a table, a room's window and light. Nothing is decided here: the state
 * is what house_use and house_set stored; this only interprets it against
 * the catalog's action descriptions and the clock.
 *
 * Only type imports: the unit tests load this file directly with Node.
 */
import type { ActionSpec, FurnishingInfo, Vessel, WorldCatalog } from "../catalog";
import type { ActionOption, Mood, RoomId, SpeciesId } from "../constants";
import type { WorldFurnishing, WorldState } from "../model";

export type Life = {
  on: boolean;
  flowers: readonly SpeciesId[];
  tea: boolean;
  places: readonly ActionOption[];
  playing: boolean;
  note: string | null;
};

const MOOD_SET: readonly string[] = ["bright", "warm", "cozy"];
const OPTION_SET: readonly string[] = ["tea", "breakfast", "supper", "bright", "warm", "cozy"];

/** A timed action's value: until when (an ISO time), if still running. */
export function timedUntil(value: unknown, now: number): string | null {
  return typeof value === "string" && new Date(value).getTime() > now ? value : null;
}

/** The places set at a table, each partner's choice, in a fixed order (by person) so both screens agree. */
export function placesOf(state: Record<string, unknown>, key = "places"): { by: string; option: ActionOption }[] {
  const raw = state[key];
  if (!raw || typeof raw !== "object") return [];
  return Object.entries(raw as Record<string, unknown>)
    .filter((e): e is [string, ActionOption] => typeof e[1] === "string" && OPTION_SET.includes(e[1]))
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([by, option]) => ({ by, option }));
}

/** Whether a piece's light is on: its own switch if it has one; candles only when lit; else the room's lamp. */
export function lightOn(t: FurnishingInfo, state: Record<string, unknown>, roomLamp: boolean): boolean {
  if (t.actions.on) return typeof state.on === "boolean" ? state.on : roomLamp;
  if (t.actions.lit) return state.lit === true;
  return t.glow && roomLamp;
}

export function pieceLife(
  f: Pick<WorldFurnishing, "id" | "state" | "flowers"> | undefined,
  t: FurnishingInfo,
  ctx: { roomLamp: boolean; now: number; playing: string | null; note: string | null },
): Life {
  const state = f?.state ?? {};
  return {
    on: lightOn(t, state, ctx.roomLamp),
    flowers: f?.flowers ?? [],
    tea: !!t.actions.tea && timedUntil(state.tea, ctx.now) !== null,
    places: placesOf(state).map((p) => p.option),
    playing: !!f && ctx.playing === f.id,
    note: t.features.includes("notes") ? ctx.note : null,
  };
}

/** A room's fixtures: the window open, the lamps' light. */
export function roomLife(state: Pick<WorldState, "house">, room: RoomId): { windowOpen: boolean; mood: Mood } {
  const s = state.house.rooms.find((r) => r.id === room)?.state ?? {};
  return {
    windowOpen: s.window === true,
    mood: typeof s.mood === "string" && MOOD_SET.includes(s.mood) ? (s.mood as Mood) : "warm",
  };
}

/** Species the two of you have grown to bloom (the collection): what flowers can come indoors. */
export function grownSpecies(state: Pick<WorldState, "collection">): Set<SpeciesId> {
  return new Set(state.collection.flatMap((c) => (c.kind === "species" ? [c.item_id] : [])));
}

/** Which species may go in a vessel, of those grown. */
export function vesselChoices(vessel: Vessel, catalog: Pick<WorldCatalog, "species">, grown: ReadonlySet<SpeciesId>): { species: SpeciesId; grown: boolean }[] {
  return catalog.species
    .filter((s) => vessel.kinds.includes(s.category))
    .map((s) => ({ species: s.id, grown: grown.has(s.id) }));
}

/** An action's next value when its button is pressed (toggle and timed: the other way). */
export function nextValue(spec: ActionSpec, current: unknown, now: number): boolean {
  if (spec.kind === "timed") return timedUntil(current, now) === null;
  return current !== true;
}

/** The latest note's words in your language, if it was translated into it. */
export function noteText(note: { body: string; locale: "en" | "fr" | null; translation: { locale: "en" | "fr"; body: string } | null }, locale: "en" | "fr", original: boolean): string {
  if (!original && note.translation && note.translation.locale === locale && note.locale !== locale) return note.translation.body;
  return note.body;
}

/**
 * Whether a keepsake can be seen now: not found yet, its steps done, enough
 * species grown, and (the mouse) only after dark.
 */
export function keepsakeShown(
  k: { id: string; requirement: { projects?: string[] }; min_species: number },
  state: Pick<WorldState, "collection" | "house">,
  phase: string,
): boolean {
  if (state.collection.some((c) => c.kind === "keepsake" && c.item_id === k.id)) return false;
  const ready = new Set<string>(state.house.progress.filter((p) => p.ready).map((p) => p.project));
  if (!(k.requirement.projects ?? []).every((p) => ready.has(p))) return false;
  if (state.collection.filter((c) => c.kind === "species").length < k.min_species) return false;
  if (k.id === "mouse-hole" && phase !== "evening" && phase !== "night") return false;
  return true;
}

/** A bouquet's stems for a picture of it (the collection): its species, then a first species of each kind it asks for. */
export function bouquetSample(
  rule: { species?: string[]; categories?: Record<string, number>; only?: string[]; vessels?: string[] },
  species: readonly { id: SpeciesId; category: string }[],
): { vessel: string; stems: SpeciesId[] } {
  const known = new Set<string>(species.map((s) => s.id));
  const stems = [...(rule.species ?? []), ...(rule.species?.length ? [] : (rule.only ?? []))].filter((s): s is SpeciesId => known.has(s));
  for (const [category, n] of Object.entries(rule.categories ?? {})) {
    const of = species.filter((s) => s.category === category && !stems.includes(s.id));
    for (let i = 0; i < n; i++) {
      const pick = of[i % Math.max(1, of.length)];
      if (pick) stems.push(pick.id);
    }
  }
  const vessel = rule.vessels?.[0] ?? (stems.some((s) => s.startsWith("lotus")) ? "bowl-floating" : stems.length > 5 ? "vase-crystal" : "vase-ceramic");
  return { vessel, stems };
}
