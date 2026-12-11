"use server";

/**
 * Letters: every mutation, plus the translation suggestion.
 *
 * - Who and which space come from the verified session; the recipient is the
 *   other member of that space, read from space_memberships. Nothing about
 *   identity is taken from arguments, which are validated with zod.
 * - Writes run as the member, under RLS: only the author can create, edit or
 *   delete a letter or its words; only the recipient can mark it opened, and
 *   only once it is readable. The checks here give the UI a clear answer;
 *   RLS is what enforces them.
 * - A letter and its words are saved together by save_letter() (one
 *   transaction), so a delivered letter never arrives without its text.
 */
import { logError } from "@/lib/log";
import { getSpacePeople } from "@/features/auth/people";
import { getMemberContext } from "@/features/memories/server/context";
import type { Locale } from "@/i18n/config";
import type { Database } from "@/lib/supabase/database.types";
import { translateFields } from "@/lib/translation/translator";
import { plainText } from "./markup";
import { letterIdSchema, letterTextSchema, saveLetterSchema, type SaveLetterInput } from "./schemas";
import { letterFingerprint } from "./server/queries";
import { hasArrived, letterPhase, planDelivery } from "./state";
import type { ActionResult, LetterPhase, LettersError } from "./types";

type SaveLetterArgs = Database["public"]["Functions"]["save_letter"]["Args"];
type NullableArgs<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null };

/** A failure for the UI; `cause` (a Supabase or thrown error) is logged, never shown. */
const fail = (error: LettersError, cause?: unknown) => {
  logError("letters", cause);
  return { ok: false as const, error };
};
const hasWords = (text: string) => plainText(text).trim() !== "";

export async function saveLetter(input: SaveLetterInput): Promise<ActionResult<{ id: string; phase: LetterPhase }>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = saveLetterSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const letter = parsed.data;
  const { supabase, member } = ctx;
  const now = Date.now();

  const { partner } = await getSpacePeople(supabase, member);
  if (!partner) return fail("noPartner");

  let existing: { publishAt: string; arrived: boolean } | null = null;
  if (letter.id) {
    const { data } = await supabase
      .from("letters")
      .select("status, publish_at, unlock_at")
      .eq("id", letter.id)
      .eq("author_id", member.id)
      .maybeSingle();
    if (!data) return fail("notFound");
    const phase = letterPhase(
      {
        status: data.status,
        publishAt: data.publish_at,
        unlockAt: data.unlock_at,
      },
      now,
    );
    existing = { publishAt: data.publish_at, arrived: hasArrived(phase) };
  }

  if (letter.intent === "send" && !hasWords(letter.body)) return fail("bodyRequired");
  if (letter.intent === "draft" && !hasWords(letter.body) && letter.title === "") return fail("bodyRequired");
  if (letter.intent === "send" && letter.type === "open_when" && !letter.category) return fail("categoryRequired");

  const delivery = planDelivery(letter, existing, now);
  if (typeof delivery === "string") return fail(delivery);

  let translation: {
    locale: Locale;
    title: string;
    body: string;
    origin: string;
    source_hash: string;
  } | null = null;
  if (letter.translation) {
    const { title, body, origin } = letter.translation;
    // Every part of the original needs its counterpart.
    if ((letter.title !== "" && title === "") || (hasWords(letter.body) && !hasWords(body)))
      return fail("invalidInput");
    translation = {
      locale: letter.sourceLocale === "en" ? "fr" : "en",
      title,
      body,
      origin,
      // Stamped with the original it was reviewed against: editing the original makes it stale.
      source_hash: letterFingerprint({
        title: letter.title,
        body: letter.body,
      }),
    };
  }

  const args: NullableArgs<SaveLetterArgs, "p_letter_id" | "p_category" | "p_unlock_at" | "p_translation"> = {
    p_letter_id: letter.id,
    p_space_id: member.spaceId,
    p_recipient_id: partner.id,
    p_letter_type: letter.type,
    p_category: letter.category,
    p_status: delivery.status,
    p_publish_at: delivery.publishAt,
    p_unlock_at: delivery.unlockAt,
    p_source_locale: letter.sourceLocale,
    p_title: letter.title,
    p_body: letter.body,
    p_translation: translation,
  };
  // The generated types can't say which SQL arguments accept null; these do.
  const { data: id, error } = await supabase.rpc("save_letter", args as SaveLetterArgs);
  if (error || !id) return error?.code === "P0002" ? fail("notFound") : fail("failed", error);

  return {
    ok: true,
    data: {
      id,
      phase: letterPhase(
        {
          status: delivery.status,
          publishAt: delivery.publishAt,
          unlockAt: delivery.unlockAt,
        },
        now,
      ),
    },
  };
}

export async function deleteLetter(id: string): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = letterIdSchema.safeParse(id);
  if (!parsed.success) return fail("invalidInput");
  const { data, error } = await ctx.supabase
    .from("letters")
    .delete()
    .eq("id", parsed.data)
    .eq("author_id", ctx.member.id)
    .select("id");
  if (error) return fail("failed", error);
  if (!data?.length) return fail("notFound");
  return { ok: true, data: null };
}

/** The recipient opened the letter. RLS accepts it only once the letter is readable. */
export async function markLetterOpened(id: string): Promise<ActionResult<null>> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = letterIdSchema.safeParse(id);
  if (!parsed.success) return fail("invalidInput");
  const { error } = await ctx.supabase
    .from("letter_reads")
    .upsert(
      { letter_id: parsed.data, user_id: ctx.member.id },
      { onConflict: "letter_id,user_id", ignoreDuplicates: true },
    );
  return error ? fail("failed", error) : { ok: true, data: null };
}

/**
 * A suggested translation for the author to review. Nothing is stored: the
 * author reads it, corrects it if needed, and it is saved with the letter.
 */
export async function suggestLetterTranslation(input: { title: string; body: string }): Promise<
  ActionResult<{
    sourceLocale: Locale;
    locale: Locale;
    title: string;
    body: string;
  }>
> {
  const ctx = await getMemberContext();
  if (!ctx) return fail("notSignedIn");
  const parsed = letterTextSchema.safeParse(input);
  if (!parsed.success) return fail("invalidInput");
  const { title, body } = parsed.data;
  if (!hasWords(body)) return fail("bodyRequired");

  const result = await translateFields({ title: title || null, body }, "other", "letter");
  if (!result?.fields || !result.targetLocale) return fail("translationFailed");
  return {
    ok: true,
    data: {
      sourceLocale: result.sourceLocale,
      locale: result.targetLocale,
      title: result.fields.title ?? "",
      body: result.fields.body ?? "",
    },
  };
}
