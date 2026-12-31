import type { PresetId } from "./convert/convert";
import type { IllustrationId } from "./constants";
import type { Page } from "./geometry";

/** How far a colouring has come, as the database holds it. */
export type WorkState = {
  id: string;
  /** Filled areas, by their place in the page. */
  filled: number[];
  /** Counts fresh starts: a fill from an earlier round is dropped. */
  round: number;
  version: number;
  shared: boolean;
  completedAt: string | null;
};

/** What is being coloured: one of the app's illustrations, or somebody's photo page. */
export type WorkSource = { kind: "illustration"; id: IllustrationId } | { kind: "photo"; id: string; title: string };

/** A colouring in a gallery: enough to show it, without its drawing. */
export type WorkCard = {
  id: string;
  source: WorkSource;
  thumb: string;
  width: number;
  height: number;
  regions: number;
  filled: number;
  mine: boolean;
  shared: boolean;
  completedAt: string | null;
};

/** Everything the colouring screen needs. */
export type OpenWork = {
  state: WorkState;
  source: WorkSource;
  page: Page;
  mine: boolean;
  /** The original photo: for whoever uploaded it, and for both once a shared colouring is finished. */
  photoUrl: string | null;
};

export type ColoringError =
  | "notSignedIn" | "invalidInput" | "notFound" | "alreadyShared" | "failed"
  | "notAllowed" | "uploadMissing" | "invalidFile" | "fileTooLarge";
export type ColoringResult<T> = { ok: true; data: T } | { ok: false; error: ColoringError };

export type { Page, PresetId };

/** A photo page just saved, and whether the partner can already color it. */
export type SavedPage = { id: string; shared: boolean };
