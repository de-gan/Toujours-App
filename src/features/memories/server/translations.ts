import "server-only";

/**
 * Translations of memory titles and captions.
 *
 * The author's original stays on `memories` (title, caption, source_locale).
 * The other language lives in `memory_translations`, keyed by
 * (memory_id, locale) and stamped with the fingerprint of the original it was
 * made from. A row whose fingerprint no longer matches is stale and ignored.
 *
 * Translations are made only when someone needs them:
 *  - on save (`prepareMemoryTranslation`, run after the response): the
 *    original's language is detected and, if the partner prefers the other
 *    language, the translation is stored right away;
 *  - on view (`fillMemoryTranslations`): a reader whose language has no
 *    current translation gets one generated once, stored, then reused.
 * Every write runs as the signed-in member under RLS. A failure leaves the
 * original in place; nothing here throws to the caller.
 */
import type { Member } from "@/features/auth/session";
import { isLocale, type Locale } from "@/i18n/config";
import { translateFields } from "@/lib/translation/translator";
import type { MemoryTranslation } from "../types";
import type { Supabase } from "./media";
import { currentTranslations, hasText, memoryFingerprint, type Original } from "./translation-state";

/** The other participant's preferred language, if there is a partner. */
async function partnerLanguage(supabase: Supabase, member: Member): Promise<Locale | null> {
  const { data: memberships } = await supabase
    .from("space_memberships")
    .select("user_id")
    .eq("space_id", member.spaceId)
    .neq("user_id", member.id);
  const partnerId = memberships?.[0]?.user_id;
  if (!partnerId) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("preferred_language")
    .eq("user_id", partnerId)
    .maybeSingle();
  return isLocale(profile?.preferred_language) ? profile.preferred_language : null;
}

async function storeTranslation(
  supabase: Supabase,
  member: Member,
  memoryId: string,
  locale: Locale,
  text: Original,
  hash: string,
): Promise<boolean> {
  const { error } = await supabase.from("memory_translations").upsert(
    {
      memory_id: memoryId,
      locale,
      title: text.title,
      caption: text.caption,
      origin: "machine",
      source_hash: hash,
      translated_by: member.id,
    },
    { onConflict: "memory_id,locale" },
  );
  // RLS refuses to replace a translation the author wrote; that is expected.
  return !error;
}

/**
 * After the author saves a memory: record the original's language and, when
 * the partner reads the other language, store the translation now so it is
 * ready when they open it. Idempotent: does nothing if both are current.
 */
export async function prepareMemoryTranslation(supabase: Supabase, member: Member, memoryId: string): Promise<void> {
  const { data: memory } = await supabase
    .from("memories")
    .select("id, title, caption, source_locale, created_by, memory_translations(locale, title, caption, origin, source_hash)")
    .eq("id", memoryId)
    .eq("space_id", member.spaceId)
    .eq("created_by", member.id)
    .maybeSingle();
  if (!memory || !hasText(memory)) return;

  const partner = await partnerLanguage(supabase, member);
  const current = currentTranslations(memory, memory.memory_translations ?? []);
  const known = isLocale(memory.source_locale) ? memory.source_locale : null;
  // Nothing to do when the language is known and the partner already has their version.
  if (known && (!partner || partner === known || current[partner])) return;

  // One request: detect the language and, if there is a partner, translate for them.
  const result = await translateFields({ title: memory.title, caption: memory.caption }, partner);
  if (!result) return;

  if (result.sourceLocale !== memory.source_locale) {
    await supabase
      .from("memories")
      .update({ source_locale: result.sourceLocale })
      .eq("id", memory.id)
      .eq("created_by", member.id);
  }
  if (partner && result.fields && result.sourceLocale !== partner) {
    await storeTranslation(supabase, member, memory.id, partner, result.fields, memoryFingerprint(memory));
  }
}

/** Requests already running in this server instance, so one view doesn't translate twice. */
const inFlight = new Map<string, Promise<MemoryTranslation | null>>();

/**
 * Translations into `locale` for memories that have none that is current.
 * Generates each one once, stores it, and returns what is now available.
 * Memories already in `locale` (or without text) are left alone.
 */
export async function fillMemoryTranslations(
  supabase: Supabase,
  member: Member,
  ids: readonly string[],
  locale: Locale,
): Promise<Record<string, MemoryTranslation>> {
  if (ids.length === 0) return {};
  const { data } = await supabase
    .from("memories")
    .select("id, title, caption, source_locale, created_by, memory_translations(locale, title, caption, origin, source_hash)")
    .eq("space_id", member.spaceId)
    .in("id", ids);

  const filled: Record<string, MemoryTranslation> = {};
  const jobs = (data ?? []).map(async (memory) => {
    if (!hasText(memory) || memory.source_locale === locale) return;
    const existing = currentTranslations(memory, memory.memory_translations ?? [])[locale];
    if (existing) {
      filled[memory.id] = existing;
      return;
    }

    const hash = memoryFingerprint(memory);
    const key = `${memory.id}:${locale}:${hash}`;
    let job = inFlight.get(key);
    if (!job) {
      job = (async () => {
        const result = await translateFields({ title: memory.title, caption: memory.caption }, locale);
        if (!result?.fields) return null;
        const mine = memory.created_by === member.id;
        if (mine && result.sourceLocale !== memory.source_locale) {
          await supabase.from("memories").update({ source_locale: result.sourceLocale }).eq("id", memory.id);
        }
        // Already in the reader's language: the author's row now says so; for
        // the partner, storing the unchanged text avoids asking again.
        if (result.sourceLocale === locale && mine) return null;
        await storeTranslation(supabase, member, memory.id, locale, result.fields, hash);
        return { ...result.fields, machine: true };
      })().finally(() => inFlight.delete(key));
      inFlight.set(key, job);
    }
    const translation = await job;
    if (translation) filled[memory.id] = translation;
  });
  await Promise.all(jobs);
  return filled;
}
