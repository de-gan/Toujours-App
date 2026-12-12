import type { Background } from "./constants";
import type { MediaEntry } from "./client/store";
import type { BoardItem, ItemRow } from "./model";

/** Everything the board page starts from, read as the member under RLS. */
export type BoardData = {
  boardId: string;
  spaceId: string;
  background: Background;
  items: BoardItem[];
  /** Signed links for the photos on the board, by media asset id. */
  media: Record<string, MediaEntry>;
};

export type BoardActionError =
  | "notSignedIn"
  | "invalidInput"
  | "invalidFile"
  | "fileTooLarge"
  | "uploadMissing"
  | "notAllowed"
  | "failed";

export type BoardActionResult<T> = { ok: true; data: T } | { ok: false; error: BoardActionError };

export type PinnedPhoto = { row: ItemRow; assetId: string; media: MediaEntry };
