"use client";

/**
 * What the house's pieces share: the world store (the same one the garden
 * uses, filled from the same snapshot), the catalog and dictionary, who is
 * who, the room on screen, what is selected, and `run`.
 */
import { createContext, use } from "react";
import type { Locale } from "@/i18n/config";
import type { WorldCatalog } from "../../catalog";
import type { HouseCategory, KeepsakeId, RoomId, TrackId } from "../../constants";
import type { Voice } from "../../house/music";
import type { WorldStore } from "../../client/store";
import type { WorldDictionary } from "../../i18n/en";
import type { Person } from "../garden/garden-context";
import type { Run } from "../shared/use-world-run";

export type HouseSelection =
  | { kind: "spot"; category: HouseCategory }
  | { kind: "book"; area?: "outside" }
  | { kind: "decorate" }
  | { kind: "locked"; room: RoomId }
  /** A piece of furniture, when you're not arranging. */
  | { kind: "piece"; id: string }
  /** A keepsake, just found (or found before). */
  | { kind: "keepsake"; id: KeepsakeId };

export type HouseAction = "restore" | "finish" | "lamp" | "fire" | "reload" | "buy" | "arrange" | "use" | "set" | "flowers" | "keepsake" | "note";

/** The music corner, on this screen only. */
export type HouseMusicControl = {
  supported: boolean;
  /** The piece playing, and what. */
  playing: { piece: string; track: TrackId } | null;
  volume: number;
  play: (piece: string, track: TrackId, voice: Voice) => void;
  stop: () => void;
  setVolume: (v: number) => void;
};

export type HouseValue = {
  store: WorldStore;
  catalog: WorldCatalog;
  w: WorldDictionary;
  locale: Locale;
  me: Person;
  partner: Person | null;
  room: RoomId;
  selection: HouseSelection | null;
  select: (next: HouseSelection | null, opener?: HTMLElement | null) => void;
  pending: HouseAction | null;
  error: string | null;
  run: Run<HouseAction>;
  nameOf: (userId: string | null) => string;
  note: (text: string, tone: "reward" | "news" | "error") => void;
  /** The kettle: steam for a moment, on this screen only. */
  kettle: () => void;
  /** Whether the page is a design preview (nothing is sent). */
  preview: boolean;
  /** Whether this room's furniture can be arranged yet, and starting to (with a piece chosen). */
  canArrange: boolean;
  arrange: (select?: string) => void;
  music: HouseMusicControl;
};

const HouseContext = createContext<HouseValue | null>(null);
export const HouseProvider = HouseContext.Provider;

export function useHouse(): HouseValue {
  const value = use(HouseContext);
  if (!value) throw new Error("useHouse must be used inside the house");
  return value;
}
