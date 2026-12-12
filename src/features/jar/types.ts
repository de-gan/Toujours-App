import type { Locale } from "@/i18n/config";
import type { Paper } from "./constants";

/** A translation of a note into the other language, made once when it was written. */
export type NoteTranslation = { locale: Locale; title: string | null; body: string };

/**
 * A note as its reader sees it: the recipient (after drawing it) or its author.
 * `translation` is only ever the current one (made from these exact words).
 */
export type JarNote = {
  id: string;
  mine: boolean;
  authorId: string;
  title: string | null;
  body: string;
  paper: Paper;
  sourceLocale: Locale | null;
  createdAt: string;
  /** When the recipient first drew it; null while it waits in the jar. */
  openedAt: string | null;
  translation: NoteTranslation | null;
};

/** What the two jars hold: counts and colours, never words. */
export type JarState = {
  /** My jar: notes my partner wrote for me. */
  mine: { total: number; unread: number; papers: Paper[] };
  /** My partner's jar: notes I wrote. */
  theirs: { total: number; unread: number };
};

/** Everything the Letters page needs about the jars. */
export type JarSnapshot = {
  state: JarState;
  /** Notes I have found in my jar, most recently found first. */
  found: JarNote[];
  /** Notes I have left in my partner's jar, newest first. */
  left: JarNote[];
};

export type JarError = "notSignedIn" | "invalidInput" | "noPartner" | "notFound" | "alreadyOpened" | "empty" | "failed";

export type JarResult<T> = { ok: true; data: T } | { ok: false; error: JarError };
