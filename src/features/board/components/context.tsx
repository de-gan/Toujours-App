"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import type { PartnerInk } from "@/components/brand/partner-ink";
import { DARK_BACKGROUNDS } from "../art/backgrounds";
import type { Camera } from "../client/camera";
import type { BoardEditor } from "../client/editor";
import type { BoardStore } from "../client/store";
import { INKS } from "../constants";

export type BoardPerson = { id: string; name: string; ink: PartnerInk };

type BoardContextValue = {
  editor: BoardEditor;
  me: BoardPerson;
  partner: BoardPerson | null;
};

const BoardContext = createContext<BoardContextValue | null>(null);

export const BoardProvider = BoardContext.Provider;

export function useBoard(): BoardContextValue {
  const value = useContext(BoardContext);
  if (!value) throw new Error("useBoard outside the board");
  return value;
}

/** One value derived from a store key; re-renders only when that value changes. */
export function useSelect<T>(store: BoardStore, key: string, select: () => T): T {
  return useSyncExternalStore((listener) => store.subscribe(key, listener), select, select);
}

/** The zoom, rounded to half-steps of two: enough to choose an image size, rarely changing. */
export function useZoomStep(camera: Camera): number {
  const read = () => 2 ** (Math.round(Math.log2(camera.view.zoom) * 2) / 2);
  return useSyncExternalStore(camera.subscribe, read, read);
}

/** The ink new marks start in: chalk on a dark board, ink otherwise. */
export function useDefaultInk(store: BoardStore): string {
  const dark = useSelect(store, "ui", () => DARK_BACKGROUNDS.includes(store.ui.background));
  return dark ? INKS[9] : INKS[0];
}
