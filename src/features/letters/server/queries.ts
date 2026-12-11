import "server-only";

/**
 * Reads for Letters, always as the signed-in member under RLS:
 * - The author sees every letter they wrote, in any state.
 * - The recipient sees a letter (and its words, in letter_translations) only
 *   once it is scheduled or published, its publish_at has passed and its
 *   unlock_at (if any) has passed.
 * - Time-locked letters reach the recipient only through
 *   list_sealed_letters(), which returns the envelope and never the words.
 * Nothing here filters for privacy on its own: if RLS returns a row, the
 * viewer may see it.
 */
import type { Member } from "@/features/auth/session";
import { isLocale } from "@/i18n/config";
import { sourceFingerprint } from "@/lib/translation/fingerprint";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { isLetterType } from "../constants";
import { letterPhase } from "../state";
import type { LetterDetail, LetterSummary, LetterTranslation } from "../types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const BASE =
  "id, author_id, recipient_id, letter_type, category, status, publish_at, unlock_at, created_at, updated_at";
const LIST_FIELDS = `${BASE}, letter_translations(title, is_source), letter_reads(user_id, read_at)`;
const DETAIL_FIELDS = `${BASE}, letter_translations(locale, title, body, is_source, origin, source_hash, updated_at), letter_reads(user_id, read_at)`;
const LIST_LIMIT = 300;
/** Saving within a minute of arrival doesn't count as an edit. */
const EDIT_GRACE_MS = 60_000;

type BaseRow = {
  id: string;
  author_id: string;
  recipient_id: string;
  letter_type: string;
  category: string | null;
  status: string;
  publish_at: string;
  unlock_at: string | null;
  created_at: string;
  updated_at: string;
  letter_reads: { user_id: string; read_at: string }[] | null;
};

function toSummary(row: BaseRow, title: string | null, member: Member, now: number): LetterSummary | null {
  if (!isLetterType(row.letter_type)) return null;
  return {
    id: row.id,
    mine: row.author_id === member.id,
    authorId: row.author_id,
    recipientId: row.recipient_id,
    type: row.letter_type,
    category: row.category,
    phase: letterPhase(
      {
        status: row.status,
        publishAt: row.publish_at,
        unlockAt: row.unlock_at,
      },
      now,
    ),
    publishAt: row.publish_at,
    unlockAt: row.unlock_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    title,
    readAt: row.letter_reads?.find((read) => read.user_id === row.recipient_id)?.read_at ?? null,
  };
}

type SealedRow = {
  id: string;
  author_id: string;
  letter_type: string;
  category: string | null;
  publish_at: string;
  unlock_at: string;
};

function sealedSummary(row: SealedRow, member: Member): LetterSummary | null {
  if (!isLetterType(row.letter_type)) return null;
  return {
    id: row.id,
    mine: false,
    authorId: row.author_id,
    recipientId: member.id,
    type: row.letter_type,
    category: row.category,
    phase: "locked",
    publishAt: row.publish_at,
    unlockAt: row.unlock_at,
    createdAt: row.publish_at,
    updatedAt: row.publish_at,
    title: null,
    readAt: null,
  };
}

async function sealedLetters(supabase: Supabase, member: Member): Promise<LetterSummary[]> {
  const { data, error } = await supabase.rpc("list_sealed_letters");
  if (error) throw error;
  return (data ?? []).flatMap((row) => sealedSummary(row, member) ?? []);
}

/** Every letter the member may know about, newest arrival first. */
export async function listLetters(supabase: Supabase, member: Member): Promise<LetterSummary[]> {
  const now = Date.now();
  const [{ data, error }, sealed] = await Promise.all([
    supabase
      .from("letters")
      .select(LIST_FIELDS)
      .eq("space_id", member.spaceId)
      .order("publish_at", { ascending: false })
      .limit(LIST_LIMIT),
    sealedLetters(supabase, member),
  ]);
  if (error) throw error;
  const visible = (data ?? []).flatMap((row) => {
    const source = row.letter_translations?.find((entry) => entry.is_source) ?? row.letter_translations?.[0];
    return toSummary(row, source?.title ?? "", member, now) ?? [];
  });
  const seen = new Set(visible.map((letter) => letter.id));
  return [...visible, ...sealed.filter((letter) => !seen.has(letter.id))];
}

/** `checkedAt`: when visibility was evaluated (ms), for countdowns rendered from it. */
export type LetterLookup =
  | { kind: "detail"; letter: LetterDetail; checkedAt: number }
  | { kind: "sealed"; letter: LetterSummary; checkedAt: number }
  | null;

/**
 * One letter with its words, or its envelope when it is still locked for
 * the viewer, or null when the viewer may not know it exists.
 */
export async function getLetter(supabase: Supabase, member: Member, id: string): Promise<LetterLookup> {
  const now = Date.now();
  const { data: row, error } = await supabase
    .from("letters")
    .select(DETAIL_FIELDS)
    .eq("id", id)
    .eq("space_id", member.spaceId)
    .maybeSingle();
  if (error) throw error;

  if (!row) {
    const sealed = (await sealedLetters(supabase, member)).find((letter) => letter.id === id);
    return sealed ? { kind: "sealed", letter: sealed, checkedAt: now } : null;
  }

  const texts = row.letter_translations ?? [];
  const source = texts.find((entry) => entry.is_source) ?? texts[0];
  const summary = toSummary(row, source?.title ?? "", member, now);
  if (!summary) return null;

  const original = { title: source?.title ?? "", body: source?.body ?? "" };
  const sourceLocale = isLocale(source?.locale) ? source.locale : "en";
  const other = texts.find((entry) => entry !== source && isLocale(entry.locale));
  let translation: LetterTranslation | null = null;
  if (other && isLocale(other.locale)) {
    const current = other.source_hash === sourceFingerprint([original.title, original.body]);
    // A stale translation could misstate the letter: only its author sees it (to update it).
    if (current || summary.mine) {
      translation = {
        locale: other.locale,
        title: other.title,
        body: other.body,
        origin: other.origin === "machine" ? "machine" : "author",
        current,
      };
    }
  }

  const arrived = summary.phase === "open" || summary.phase === "locked";
  const edited =
    arrived && !!source?.updated_at && Date.parse(source.updated_at) > Date.parse(row.publish_at) + EDIT_GRACE_MS;

  return {
    kind: "detail",
    letter: { ...summary, sourceLocale, original, translation, edited },
    checkedAt: now,
  };
}

/** The fingerprint a translation of this original must carry to be current. */
export const letterFingerprint = (text: { title: string; body: string }) => sourceFingerprint([text.title, text.body]);

/** The member's saved time zone (user_preferences), used for the first render before the browser's takes over. */
export async function viewerTimeZone(supabase: Supabase, member: Member): Promise<string | null> {
  const { data } = await supabase.from("user_preferences").select("timezone").eq("user_id", member.id).maybeSingle();
  const zone = data?.timezone;
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
}
