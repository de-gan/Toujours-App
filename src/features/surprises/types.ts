import type { MediaUrls } from "@/features/memories/types";
import type { ContentKind, Occasion } from "./constants";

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

export type PresentItemView = {
  id: string;
  kind: ContentKind;
  /** Notes and letters. */
  text: string | null;
  /** Photos and videos (signed for this viewer). */
  media: { urls: MediaUrls; width: number | null; height: number | null; duration: number | null } | null;
};

/**
 * A present under the tree. `contents` is null while it is wrapped: locked
 * until `revealAt`, the viewer knows only its wrapping, tag and date.
 */
export type PresentView = {
  id: string;
  label: string | null;
  wrapping: string | null;
  position: number;
  revealAt: string | null;
  contents: { title: string; items: PresentItemView[] } | null;
  /** When the partner first opened it. */
  openedAt: string | null;
};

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
  items: PresentItemView[];
  openedAt: string | null;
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
  | "failed";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: SurprisesError };
