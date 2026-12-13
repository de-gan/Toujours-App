import "server-only";

import { z } from "zod";
import type { Member } from "@/features/auth/session";
import type { Supabase } from "@/features/media/server/media";
import { isLocale } from "@/i18n/config";
import { logError } from "@/lib/log";
import { sourceFingerprint } from "@/lib/translation/fingerprint";
import { PAPERS, isPaper } from "../constants";
import type { JarNote, JarSnapshot, JarState, NoteTranslation } from "../types";

/**
 * Reading the jars, always as the member under RLS:
 * - notes in my jar are visible only once I have drawn them;
 * - notes I wrote are visible to me whatever their state;
 * - unopened notes in my jar are known only as counts (jar_state()).
 */

export const NOTE_COLUMNS =
  "id, author_id, title, body, paper, source_locale, created_at, first_opened_at, jar_note_translations(locale, title, body, source_hash)";

type TranslationRow = { locale: string; title: string | null; body: string; source_hash: string };
export type NoteRow = {
  id: string;
  author_id: string;
  title: string | null;
  body: string;
  paper: string;
  source_locale: string | null;
  created_at: string;
  first_opened_at: string | null;
  jar_note_translations?: TranslationRow[] | null;
};

/** The translation made from these exact words, if there is one. */
export function currentTranslation(
  note: { title: string | null; body: string; sourceLocale: string | null },
  rows: readonly TranslationRow[],
): NoteTranslation | null {
  const hash = sourceFingerprint([note.title, note.body]);
  const row = rows.find((entry) => entry.source_hash === hash && entry.locale !== note.sourceLocale);
  return row && isLocale(row.locale) ? { locale: row.locale, title: row.title, body: row.body } : null;
}

export function toNote(row: NoteRow, viewerId: string): JarNote {
  return {
    id: row.id,
    mine: row.author_id === viewerId,
    authorId: row.author_id,
    title: row.title,
    body: row.body,
    paper: isPaper(row.paper) ? row.paper : "cream",
    sourceLocale: isLocale(row.source_locale) ? row.source_locale : null,
    createdAt: row.created_at,
    openedAt: row.first_opened_at,
    translation: currentTranslation(
      { title: row.title, body: row.body, sourceLocale: row.source_locale },
      row.jar_note_translations ?? [],
    ),
  };
}

const count = z.number().int().nonnegative();
const stateSchema = z.object({
  mine: z.object({ total: count, unread: count, papers: z.array(z.string()) }),
  theirs: z.object({ total: count, unread: count }),
});

export const EMPTY_STATE: JarState = { mine: { total: 0, unread: 0, papers: [] }, theirs: { total: 0, unread: 0 } };

export function readState(value: unknown): JarState | null {
  const parsed = stateSchema.safeParse(value);
  if (!parsed.success) return null;
  const { mine, theirs } = parsed.data;
  return {
    mine: { ...mine, papers: mine.papers.map((paper) => (isPaper(paper) ? paper : PAPERS[0])) },
    theirs,
  };
}

/** Both jars for the Letters page. Null when the database can't be read. */
export async function loadJarSnapshot(supabase: Supabase, member: Member): Promise<JarSnapshot | null> {
  const [state, found, left] = await Promise.all([
    supabase.rpc("jar_state"),
    supabase
      .from("jar_notes")
      .select(NOTE_COLUMNS)
      .eq("recipient_id", member.id)
      .not("first_opened_at", "is", null)
      .order("first_opened_at", { ascending: false })
      .limit(300),
    supabase.from("jar_notes").select(NOTE_COLUMNS).eq("author_id", member.id).order("created_at", { ascending: false }).limit(300),
  ]);
  const parsed = state.error ? null : readState(state.data);
  if (!parsed || found.error || left.error) {
    logError("jar", state.error ?? found.error ?? left.error ?? "jar_state: unexpected shape");
    return null;
  }
  return {
    state: parsed,
    found: (found.data as NoteRow[]).map((row) => toNote(row, member.id)),
    left: (left.data as NoteRow[]).map((row) => toNote(row, member.id)),
  };
}
