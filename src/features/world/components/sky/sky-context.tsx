"use client";

/**
 * What the constellation's pieces share: the world store, the dictionary,
 * who is who, what is selected, the mode (looking, or arranging with the
 * move or connect tool), the arranging draft (operations on top of the
 * newest sky: sky/draft.ts), the camera, and `run`, the one way an action
 * is sent (one at a time; refusals that mean the screen was behind re-read
 * the world).
 */
import { createContext, use } from "react";
import type { Locale } from "@/i18n/config";
import { formatDate, interpolate } from "@/i18n/format";
import type { WorldStore } from "../../client/store";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldConstellation, WorldStar, WorldState } from "../../model";
import type { Point } from "../../sky/camera";
import type { Sky, SkyOp } from "../../sky/draft";
import type { WorldResult } from "../../types";
import type { Note, Person } from "../garden/garden-context";

export type SkySelection =
  | { kind: "star"; id: string }
  | { kind: "constellation"; id: string }
  | { kind: "stars" }
  | { kind: "celestial" };

export type SkyTool = "move" | "connect";
export type SkyMode = { kind: "look" } | { kind: "arrange"; tool: SkyTool };
export type SkyAction = "save" | "star" | "photo" | "constellation" | "celestial";

export type StarImages = Record<string, { thumb?: string; display?: string }>;

export type SkyValue = {
  store: WorldStore;
  w: WorldDictionary;
  locale: Locale;
  me: Person;
  partner: Person | null;
  spaceId: string;
  nameOf: (userId: string | null) => string;
  selection: SkySelection | null;
  select: (next: SkySelection | null, opener?: Element | null) => void;
  mode: SkyMode;
  setMode: (next: SkyMode) => void;
  pending: SkyAction | null;
  error: string | null;
  setError: (message: string | null) => void;
  run: (
    name: SkyAction,
    send: () => Promise<WorldResult<WorldState>>,
    after?: (next: WorldState, previous: WorldState) => void,
  ) => Promise<boolean>;
  note: (text: string, tone: Note["tone"]) => void;
  /** The sky as the database has it, and as it looks with your operations applied. */
  base: Sky;
  view: Sky;
  ops: readonly SkyOp[];
  addOp: (op: SkyOp) => void;
  resetOps: () => void;
  /** Arranging: the star chosen (to place, or to act on), and the first star of a line being drawn. */
  chosen: string | null;
  choose: (id: string | null) => void;
  from: string | null;
  setFrom: (id: string | null) => void;
  /** Moves the view to show these sky points. */
  focus: (points: Point[]) => void;
  /** The sky point in the middle of the view (rounded, inside the sky). */
  viewCentre: () => Point | null;
  images: StarImages;
  refreshImages: () => void;
};

const SkyContext = createContext<SkyValue | null>(null);
export const SkyProvider = SkyContext.Provider;

export function useSky(): SkyValue {
  const value = use(SkyContext);
  if (!value) throw new Error("useSky must be used inside the constellation");
  return value;
}

/** A star's name: its own title, else what it was earned for. */
export function starName(w: WorldDictionary, star: WorldStar): string {
  if (star.title) return star.title;
  if (star.source === "achievement") {
    const achievement = (w.achievements as Record<string, { name: string } | undefined>)[star.source_id];
    return interpolate(w.sky.star.untitled.achievement, { name: achievement?.name ?? w.starStyles.ordinary });
  }
  return w.sky.star.untitled[star.source];
}

/** "Bloom star", "Star". */
export function starKind(w: WorldDictionary, star: WorldStar): string {
  return w.starStyles[star.special ? star.style : "ordinary"];
}

/** Where a star came from, in words. */
export function starSource(w: WorldDictionary, star: WorldStar, locale: Locale): string {
  switch (star.source) {
    case "achievement": {
      const achievement = (w.achievements as Record<string, { name: string } | undefined>)[star.source_id];
      return interpolate(w.sky.star.source.achievement, { name: achievement?.name ?? "" });
    }
    case "challenge":
    case "celestial": {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(star.source_id) ? star.source_id : null;
      return interpolate(w.sky.star.source[star.source], {
        date: day ? formatDate(`${day}T12:00:00Z`, locale, "long", "UTC") : formatDate(star.earned_at, locale, "long"),
      });
    }
    default:
      return w.sky.star.source.origin;
  }
}

export function constellationOf(state: WorldState, id: string | null): WorldConstellation | undefined {
  return id ? state.constellations.find((c) => c.id === id) : undefined;
}

/** A calendar date ("2024-06-21") in words, without moving it across time zones. */
export function dayText(day: string, locale: Locale): string {
  return formatDate(`${day}T12:00:00Z`, locale, "long", "UTC");
}
