import type { ComponentType } from "react";
import type { Occasion } from "../constants";
import type { PresentView } from "../types";

/**
 * What an occasion's theme provides. The Surprises feature owns the data,
 * the rules and the reveal flow (opening a present, showing its contents,
 * recording the opening); a theme only decides how it looks and moves.
 */
export type SceneProps = {
  /** The owner's words for the occasion. */
  title: string;
  description: string | null;
  presents: PresentView[];
  /** Presents opened by the viewer, including during this visit. */
  opened: ReadonlySet<string>;
  onOpen: (present: PresentView) => void;
  /** A locked present was tapped: the stage explains when it opens. */
  onLocked: (present: PresentView) => void;
  /** The locked present currently explaining itself, and what it says. */
  peek: { id: string; message: string; nonce: number } | null;
  /** Shown under the centrepiece when nothing is there yet. */
  emptyMessage: string | null;
  /** The viewer's time zone, for unlock dates. */
  timeZone: string;
};

export type OpeningProps = {
  wrapping: string | null;
  /** Called once the contents should appear. */
  onRevealed: () => void;
};

export type Theme = {
  occasion: Occasion;
  /** The environment, its centrepiece and the interactive presents. */
  Scene: ComponentType<SceneProps>;
  /** The opening moment, played over the dimmed scene. */
  Opening: ComponentType<OpeningProps>;
  /** A small picture of a wrapping, for the owner's editor. */
  Swatch: ComponentType<{ wrapping: string; className?: string }>;
  /** Backdrop behind an opened present, and the paper its contents sit on. */
  overlayClassName: string;
  paperClassName: string;
};
