import "server-only";

/**
 * Reads for Home, always as the signed-in member under RLS, each limited to
 * what one screen shows. Nothing here widens what the viewer may see:
 * - events: the creator also sees their drafts, so Home asks only for dates
 *   both of you can see (scheduled or published, publish_at passed);
 * - the affirmation comes from weekly_affirmation(), the same for both;
 * - letters: only those that have reached the viewer, open; sealed ones as
 *   envelopes (list_sealed_letters), never their words;
 * - surprises: RLS shows the partner open presents only; the owner sees
 *   everything, so their summary applies the database's "open" rule here;
 * - home updates: the owner can read drafts, so only live ones are kept.
 */
import type { SpacePerson } from "@/features/auth/people";
import type { Member } from "@/features/auth/session";
import { isLetterType } from "@/features/letters/constants";
import { boardFor, signBoardAssets } from "@/features/board/server/queries";
import { isMood } from "@/features/together/constants";
import type { Locale } from "@/i18n/config";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { COMING_UP, LATELY_DAYS, LATELY_LINES, LATELY_MEMORIES, isEventType } from "../constants";
import { isAllDay } from "../time";
import type { AffirmationView, ComingItem, EventView, LatelyLine, LatelyPhoto } from "../types";

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type People = { me: SpacePerson; partner: SpacePerson | null };

const DAY_MS = 86_400_000;
const LIVE = ["scheduled", "published"];
const EVENT_FIELDS = "id, event_type, title, description, start_at, end_at, timezone, created_by";

type EventRow = {
  id: string;
  event_type: string;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string | null;
  timezone: string;
  created_by: string;
};

function toEvent(row: EventRow, member: Member): EventView | null {
  if (!isEventType(row.event_type)) return null;
  return {
    id: row.id,
    type: row.event_type,
    title: row.title,
    place: row.event_type === "reunion" ? row.description : null,
    startAt: row.start_at,
    endAt: row.end_at,
    timeZone: row.timezone,
    allDay: isAllDay(row.start_at, row.timezone),
    canDelete: row.created_by === member.id || member.role === "owner",
  };
}

/** Dates both of you can see. */
const sharedEvents = (supabase: Supabase, member: Member, nowIso: string) =>
  supabase
    .from("events")
    .select(EVENT_FIELDS)
    .eq("space_id", member.spaceId)
    .in("status", LIVE)
    .lte("publish_at", nowIso);

/** Not over yet: starts later, or has started and not ended. */
const notOver = (nowIso: string) => `start_at.gt."${nowIso}",end_at.gt."${nowIso}"`;

const nameOf = (people: People, id: string) =>
  id === people.me.id ? people.me.name : people.partner?.id === id ? people.partner.name : null;

/* ------------------------------------------------------------------ reunion */

/** The next reunion (or the one under way), with the moment it was checked. */
export async function loadReunion(
  supabase: Supabase,
  member: Member,
): Promise<{ reunion: EventView | null; checkedAt: number }> {
  const checkedAt = Date.now();
  const nowIso = new Date(checkedAt).toISOString();
  const { data, error } = await sharedEvents(supabase, member, nowIso)
    .eq("event_type", "reunion")
    .or(notOver(nowIso))
    .order("start_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`reunion: ${error.message}`);
  const row = data?.[0];
  return { reunion: row ? toEvent(row, member) : null, checkedAt };
}

/* -------------------------------------------------------------- affirmation */

/** This week's affirmation in the viewer's language (or the other, if only that exists). */
export async function loadAffirmation(supabase: Supabase, locale: Locale): Promise<AffirmationView | null> {
  const { data, error } = await supabase.rpc("weekly_affirmation");
  if (error) throw new Error(`affirmation: ${error.message}`);
  const week = data?.[0];
  if (!week?.affirmation_id) return null;
  const { data: texts, error: textError } = await supabase
    .from("affirmation_translations")
    .select("locale, content")
    .eq("affirmation_id", week.affirmation_id);
  if (textError) throw new Error(`affirmation: ${textError.message}`);
  const text = texts?.find((row) => row.locale === locale) ?? texts?.[0];
  if (!text) return null;
  return { id: week.affirmation_id, text: text.content, locale: text.locale === "fr" ? "fr" : "en" };
}

/* ------------------------------------------------------------------- lately */

async function letterLines(supabase: Supabase, member: Member, people: People, since: number, nowIso: string) {
  const { data, error } = await supabase
    .from("letters")
    .select(
      "id, author_id, letter_type, category, publish_at, unlock_at, letter_translations(title, is_source), letter_reads(user_id)",
    )
    .eq("space_id", member.spaceId)
    .eq("recipient_id", member.id)
    .in("status", LIVE)
    .lte("publish_at", nowIso)
    .or(`unlock_at.is.null,unlock_at.lte."${nowIso}"`)
    .order("publish_at", { ascending: false })
    .limit(LATELY_LINES);
  if (error) throw new Error(`letters: ${error.message}`);
  return (data ?? []).flatMap((row): LatelyLine[] => {
    const at = row.unlock_at && row.unlock_at > row.publish_at ? row.unlock_at : row.publish_at;
    if (!isLetterType(row.letter_type) || Date.parse(at) < since) return [];
    const source = row.letter_translations?.find((entry) => entry.is_source) ?? row.letter_translations?.[0];
    return [
      {
        kind: "letter",
        id: row.id,
        at,
        title: source?.title?.trim() || null,
        letterType: row.letter_type,
        category: row.category,
        authorName: nameOf(people, row.author_id),
        unread: !row.letter_reads?.some((read) => read.user_id === member.id),
      },
    ];
  });
}

/** The latest mood of each of you (your partner's only if shared: RLS). */
async function moodLines(supabase: Supabase, member: Member, people: People, since: number) {
  const { data, error } = await supabase
    .from("mood_checkins")
    .select("id, user_id, mood, created_at")
    .eq("space_id", member.spaceId)
    .gte("created_at", new Date(Math.max(since, Date.now() - 3 * DAY_MS)).toISOString())
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(`moods: ${error.message}`);
  const seen = new Set<string>();
  return (data ?? []).flatMap((row): LatelyLine[] => {
    if (seen.has(row.user_id) || !isMood(row.mood)) return [];
    seen.add(row.user_id);
    return [
      {
        kind: "mood",
        id: row.id,
        at: row.created_at,
        mine: row.user_id === member.id,
        name: nameOf(people, row.user_id),
        mood: row.mood,
      },
    ];
  });
}

async function bucketLines(supabase: Supabase, member: Member, since: number) {
  const { data, error } = await supabase
    .from("bucket_list_items")
    .select("id, title, completed_at")
    .eq("space_id", member.spaceId)
    .eq("status", "completed")
    .gte("completed_at", new Date(since).toISOString())
    .order("completed_at", { ascending: false })
    .limit(2);
  if (error) throw new Error(`bucket: ${error.message}`);
  return (data ?? []).flatMap((row): LatelyLine[] =>
    row.completed_at ? [{ kind: "bucket", id: row.id, at: row.completed_at, title: row.title }] : [],
  );
}

/** Announcements and messages for Home that are live now. */
async function updateLines(supabase: Supabase, member: Member, locale: Locale, nowIso: string) {
  const { data, error } = await supabase
    .from("home_updates")
    .select("id, publish_at, home_update_translations(locale, title, body)")
    .eq("space_id", member.spaceId)
    .in("status", LIVE)
    .lte("publish_at", nowIso)
    .or(`expires_at.is.null,expires_at.gt."${nowIso}"`)
    .order("publish_at", { ascending: false })
    .limit(2);
  if (error) throw new Error(`home updates: ${error.message}`);
  return (data ?? []).flatMap((row): LatelyLine[] => {
    const texts = row.home_update_translations ?? [];
    const text = texts.find((entry) => entry.locale === locale) ?? texts[0];
    return text ? [{ kind: "update", id: row.id, at: row.publish_at, title: text.title, body: text.body }] : [];
  });
}

type SurpriseRow = {
  id: string;
  parent_id: string | null;
  status: string;
  publish_at: string;
  reveal_at: string | null;
  surprise_openings: { user_id: string; opened_at: string }[] | null;
};

/** The database's rule (surprise_is_open), for rows the owner can read anyway. */
const isOpen = (row: SurpriseRow, now: number) =>
  LIVE.includes(row.status) &&
  Date.parse(row.publish_at) <= now &&
  (row.reveal_at === null || Date.parse(row.reveal_at) <= now);

async function surpriseLine(supabase: Supabase, member: Member, people: People, now: number) {
  const { data, error } = await supabase
    .from("surprises")
    .select("id, parent_id, status, publish_at, reveal_at, surprise_openings(user_id, opened_at)")
    .eq("space_id", member.spaceId)
    .in("status", LIVE)
    .lte("publish_at", new Date(now).toISOString())
    .limit(200);
  if (error) throw new Error(`surprises: ${error.message}`);
  const rows = (data ?? []) as SurpriseRow[];
  const openParents = new Set(rows.filter((row) => row.parent_id === null && isOpen(row, now)).map((row) => row.id));
  const open = rows.filter((row) => row.parent_id !== null && openParents.has(row.parent_id) && isOpen(row, now));
  if (open.length === 0) return [];
  const appeared = (row: SurpriseRow) =>
    row.reveal_at && row.reveal_at > row.publish_at ? row.reveal_at : row.publish_at;
  const latest = (values: string[]) => values.reduce((a, b) => (a > b ? a : b));

  if (member.role !== "owner") {
    const waiting = open.filter((row) => !row.surprise_openings?.some((o) => o.user_id === member.id));
    return waiting.length
      ? [{ kind: "presentsWaiting", at: latest(waiting.map(appeared)), count: waiting.length } satisfies LatelyLine]
      : [];
  }
  const partnerId = people.partner?.id;
  const openings = open.flatMap((row) => row.surprise_openings?.filter((o) => o.user_id === partnerId) ?? []);
  return [
    {
      kind: "presentsOpened",
      at: latest([...open.map(appeared), ...openings.map((o) => o.opened_at)]),
      // One opening per present and person (primary key), so this counts presents.
      opened: openings.length,
      total: open.length,
      name: people.partner?.name ?? null,
    } satisfies LatelyLine,
  ];
}

/** The newest memories, and a few lines about what else happened lately, newest first. */
export async function loadLately(
  supabase: Supabase,
  member: Member,
  people: People,
  locale: Locale,
): Promise<{ photos: LatelyPhoto[]; lines: LatelyLine[] }> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const since = now - LATELY_DAYS * DAY_MS;
  const [photos, ...groups] = await Promise.all([
    boardPhotos(supabase, member, LATELY_MEMORIES),
    updateLines(supabase, member, locale, nowIso),
    letterLines(supabase, member, people, since, nowIso),
    moodLines(supabase, member, people, since),
    bucketLines(supabase, member, since),
    surpriseLine(supabase, member, people, now),
  ]);
  const lines = groups
    .flat()
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, LATELY_LINES);
  return { photos, lines };
}

/** The photos most recently pinned to the board, with their captions. */
async function boardPhotos(supabase: Supabase, member: Member, limit: number): Promise<LatelyPhoto[]> {
  const board = await boardFor(supabase, member);
  const { data, error } = await supabase
    .from("board_items")
    .select("id, media_asset_id, content")
    .eq("board_id", board.id)
    .eq("kind", "photo")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`board photos: ${error.message}`);
  const rows = (data ?? []).filter((row): row is typeof row & { media_asset_id: string } => row.media_asset_id !== null);
  const media = await signBoardAssets(supabase, member, rows.map((row) => row.media_asset_id));
  return rows.map((row) => {
    const caption = (row.content as { caption?: unknown } | null)?.caption;
    return {
      id: row.id,
      src: media[row.media_asset_id]?.urls.thumb,
      caption: typeof caption === "string" && caption.trim() ? caption.trim() : null,
    };
  });
}

/* ---------------------------------------------------------------- coming up */

/**
 * What lies ahead that the viewer may know about, soonest first: dates,
 * sealed letters to them, their own letters on their way, and presents that
 * unlock. `exclude` is the reunion already shown by the countdown.
 */
export async function loadComingUp(
  supabase: Supabase,
  member: Member,
  people: People,
  exclude: string | null,
): Promise<{ items: ComingItem[]; checkedAt: number }> {
  const checkedAt = Date.now();
  const nowIso = new Date(checkedAt).toISOString();

  let events = sharedEvents(supabase, member, nowIso).or(notOver(nowIso));
  if (exclude) events = events.neq("id", exclude);

  const [eventsResult, sealedResult, outgoingResult, presentsResult] = await Promise.all([
    events.order("start_at", { ascending: true }).limit(COMING_UP),
    supabase.rpc("list_sealed_letters"),
    supabase
      .from("letters")
      .select("id, recipient_id, publish_at")
      .eq("space_id", member.spaceId)
      .eq("author_id", member.id)
      .in("status", LIVE)
      .gt("publish_at", nowIso)
      .order("publish_at", { ascending: true })
      .limit(COMING_UP),
    supabase.rpc("list_wrapped_presents"),
  ]);
  for (const result of [eventsResult, sealedResult, outgoingResult, presentsResult]) {
    if (result.error) throw new Error(`coming up: ${result.error.message}`);
  }

  const items: ComingItem[] = [
    ...(eventsResult.data ?? []).flatMap((row) => {
      const event = toEvent(row, member);
      return event ? [{ kind: "event" as const, at: event.startAt, event }] : [];
    }),
    ...(sealedResult.data ?? []).map((row) => ({
      kind: "sealedLetter" as const,
      at: row.unlock_at,
      id: row.id,
      authorName: nameOf(people, row.author_id),
    })),
    ...(outgoingResult.data ?? []).map((row) => ({
      kind: "letterOut" as const,
      at: row.publish_at,
      id: row.id,
      recipientName: nameOf(people, row.recipient_id),
    })),
    ...(presentsResult.data ?? []).map((row) => ({
      kind: "present" as const,
      at: row.reveal_at,
      id: row.id,
      label: row.label,
    })),
  ];
  return {
    items: items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, COMING_UP),
    checkedAt,
  };
}
