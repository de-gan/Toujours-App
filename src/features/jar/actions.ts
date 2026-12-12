"use server";

/**
 * Note jars: writing, changing and removing notes, drawing one, and the
 * snapshot the page refreshes from when the other jar changes.
 *
 * - Who and which space come from the verified session; the recipient is the
 *   other member of the space. Arguments are validated with zod.
 * - Everything runs as the member, under RLS: only the author writes, edits
 *   (until it's opened) or deletes a note; only draw_jar_note(), as the
 *   recipient, opens one. These checks give the UI clear answers; RLS and the
 *   column grants are what enforce them.
 * - A note is translated once, after it's saved (and again only if its words
 *   change): the translation is stored and reused, never made on reading.
 */
import { after } from "next/server";
import { getMemberContext } from "@/features/auth/context";
import { getSpacePeople } from "@/features/auth/people";
import type { Supabase } from "@/features/media/server/media";
import { logError } from "@/lib/log";
import { sourceFingerprint } from "@/lib/translation/fingerprint";
import { translateFields } from "@/lib/translation/translator";
import { editNoteSchema, noteIdSchema, writeNoteSchema, type EditNoteInput, type WriteNoteInput } from "./schemas";
import { NOTE_COLUMNS, loadJarSnapshot, toNote, type NoteRow } from "./server/queries";
import type { JarError, JarNote, JarResult, JarSnapshot } from "./types";

const fail = (error: JarError, cause?: unknown): { ok: false; error: JarError } => {
  if (cause) logError("jar", cause);
  return { ok: false, error };
};

/**
 * Detects the note's language and stores its translation into the other one.
 * Runs after the response; a failure only means no translation is offered.
 */
async function translateNote(supabase: Supabase, note: { id: string; title: string | null; body: string }) {
  const result = await translateFields({ title: note.title, body: note.body }, "other", "caption");
  if (!result?.fields || !result.targetLocale || !result.fields.body) return;
  // Only while unopened (RLS): once found, the language stays as it was detected.
  await supabase.from("jar_notes").update({ source_locale: result.sourceLocale }).eq("id", note.id);
  const { error: clearError } = await supabase.from("jar_note_translations").delete().eq("note_id", note.id);
  if (clearError) return logError("jar", clearError);
  const { error } = await supabase.from("jar_note_translations").insert({
    note_id: note.id,
    locale: result.targetLocale,
    title: note.title ? result.fields.title : null,
    body: result.fields.body,
    source_hash: sourceFingerprint([note.title, note.body]),
  });
  if (error) logError("jar", error);
}

/** Puts a new note in my partner's jar. */
export async function leaveNote(input: WriteNoteInput): Promise<JarResult<JarNote>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = writeNoteSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { supabase, member } = ctx;
  const { partner } = await getSpacePeople(supabase, member);
  if (!partner) return fail("noPartner");

  const { data, error } = await supabase
    .from("jar_notes")
    .insert({
      space_id: member.spaceId,
      author_id: member.id,
      recipient_id: partner.id,
      title: parsed.data.title,
      body: parsed.data.body,
      paper: parsed.data.paper,
    })
    .select(NOTE_COLUMNS)
    .single();
  if (error || !data) return fail("failed", error);

  const note = toNote(data as NoteRow, member.id);
  after(() => translateNote(supabase, note));
  return { ok: true, data: note };
}

/** Changes a note I wrote, while it is still waiting in the jar. */
export async function editNote(input: EditNoteInput): Promise<JarResult<JarNote>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = editNoteSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { supabase, member } = ctx;
  const { id, title, body, paper } = parsed.data;

  const { data, error } = await supabase
    .from("jar_notes")
    .update({ title, body, paper })
    .eq("id", id)
    .eq("author_id", member.id)
    .select(NOTE_COLUMNS)
    .maybeSingle();
  if (error) return fail("failed", error);
  if (!data) {
    // Not changed: either it isn't mine, or it has been opened since.
    const { data: existing } = await supabase
      .from("jar_notes")
      .select("first_opened_at")
      .eq("id", id)
      .eq("author_id", member.id)
      .maybeSingle();
    return fail(existing?.first_opened_at ? "alreadyOpened" : "notFound");
  }

  const note = toNote(data as NoteRow, member.id);
  if (!note.translation) after(() => translateNote(supabase, note));
  return { ok: true, data: note };
}

/** Takes a note I wrote out of the jar for good (opened or not). */
export async function deleteNote(id: string): Promise<JarResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = noteIdSchema.safeParse(id);
  if (!parsed.success) return fail("invalidInput");
  const { supabase, member } = ctx;
  const { data, error } = await supabase
    .from("jar_notes")
    .delete()
    .eq("id", parsed.data)
    .eq("author_id", member.id)
    .select("id");
  if (error) return fail("failed", error);
  if (!data?.length) return fail("notFound");
  return { ok: true, data: null };
}

/** Draws a note from my jar: an unread one if any is left, marking it read. */
export async function drawNote(): Promise<JarResult<JarNote>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const { supabase, member } = ctx;

  const { data, error } = await supabase.rpc("draw_jar_note");
  if (error) return fail("failed", error);
  const drawn = data?.[0];
  if (!drawn) return fail("empty");

  // Now that it's opened, its translation is visible to me too.
  const { data: translations } = await supabase
    .from("jar_note_translations")
    .select("locale, title, body, source_hash")
    .eq("note_id", drawn.id);
  return {
    ok: true,
    data: toNote({ ...drawn, jar_note_translations: translations ?? [] }, member.id),
  };
}

/** Both jars as they are now, for live updates. */
export async function jarSnapshot(): Promise<JarResult<JarSnapshot>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const snapshot = await loadJarSnapshot(ctx.supabase, ctx.member);
  return snapshot ? { ok: true, data: snapshot } : fail("failed");
}
