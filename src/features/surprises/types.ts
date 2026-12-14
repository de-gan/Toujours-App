import type { Occasion } from "./constants";
import type { PresentType } from "./experiences/schemas";
import type { ExperienceContent, MediaView } from "./experiences/types";

export type Status = "draft" | "published";

/** An occasion's scene (Christmas 2026): its intro and when it opens to the partner. */
export type ExperienceView = {
  id: string;
  occasion: Occasion;
  title: string;
  description: string | null;
  status: Status;
  publishAt: string;
};

/**
 * A present under the tree, as the scene shows it: its wrapping, tag and
 * place. Nothing of what is inside (not even its kind) is sent until it is
 * opened (loadPresentContents). `openable` is false while it is locked,
 * until `revealAt`.
 */
export type PresentView = {
  id: string;
  label: string | null;
  wrapping: string | null;
  position: number;
  revealAt: string | null;
  openable: boolean;
  /** When the partner first opened it. */
  openedAt: string | null;
};

/** What the owner edits: the public content plus, for a quiz or a mystery, the answers. */
export type EditorContent = ExperienceContent & { secret?: unknown };

/** The owner's full view of a present, for preparing it. */
export type PresentDraft = {
  id: string;
  title: string;
  label: string | null;
  wrapping: string | null;
  position: number;
  status: Status;
  publishAt: string;
  revealAt: string | null;
  openedAt: string | null;
  /** Null until the owner chooses what it holds. */
  type: PresentType | null;
  content: EditorContent | null;
  media: MediaView | null;
};

export type SurprisesError =
  | "notSignedIn"
  | "notOwner"
  | "invalidInput"
  | "notFound"
  | "tooMany"
  | "notAllowed"
  | "uploadMissing"
  | "invalidFile"
  | "fileTooLarge"
  | "mediaRequired"
  | "failed";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: SurprisesError };
