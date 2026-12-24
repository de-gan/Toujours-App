import "server-only";

/**
 * Surprises reads, as the member under RLS.
 *
 * - The partner receives open experiences and open presents (with their
 *   contents and media) from RLS, and locked presents only as wrapping, tag
 *   and date from list_wrapped_presents(). Nothing locked reaches them.
 * - The owner reads everything. Their view of the stage is a preview of
 *   what the partner sees right now: drafts and presents not yet under the
 *   tree are left out, locked ones are stripped to their wrapping here,
 *   before anything is sent to the browser.
 */
import type { Member } from "@/features/auth/session";
import { signAssets, type AssetRow, type Supabase } from "@/features/media/server/media";
import { isOccasion, type Occasion } from "../constants";
import { CONFIG_SCHEMA, isPresentType, mysterySecret, quizSecret, type PresentType } from "../experiences/schemas";
import type { ExperienceContent, MediaView, PresentContentsView } from "../experiences/types";
import { experienceOpen, nextChange, presentPhase } from "../state";
import { hasTheme } from "../themes/catalog";
import type { EditorContent, ExperienceView, PresentDraft, PresentView, Status } from "../types";

type MediaRow = AssetRow;

type ItemRow = {
  id: string;
  item_type: string;
  config: unknown;
  position: number;
  created_at: string;
  media: MediaRow | null;
};

type PresentRow = {
  id: string;
  title: string;
  label: string | null;
  wrapping: string | null;
  position: number;
  status: string;
  publish_at: string;
  reveal_at: string | null;
  created_at: string;
  present_type: string | null;
};

/** What the tree needs: no title, no type, nothing inside. */
const PRESENT_COLUMNS = "id, title, label, wrapping, position, status, publish_at, reveal_at, created_at, present_type";
const ITEM_COLUMNS =
  "id, item_type, config, position, created_at, media:media_assets!surprise_items_media_asset_id_fkey(id, storage_path, media_type, metadata)";

const asStatus = (value: string): Status => (value === "published" || value === "scheduled" ? "published" : "draft");

function toExperience(row: {
  id: string;
  surprise_type: string;
  title: string;
  description: string | null;
  status: string;
  publish_at: string;
}): ExperienceView | null {
  if (!isOccasion(row.surprise_type) || !hasTheme(row.surprise_type)) return null;
  return {
    id: row.id,
    occasion: row.surprise_type,
    title: row.title,
    description: row.description,
    status: asStatus(row.status),
    publishAt: row.publish_at,
  };
}

/** The experience to show: the partner's most recent open one, or the owner's most recent. */
async function currentExperience(supabase: Supabase, member: Member): Promise<ExperienceView | null> {
  const { data, error } = await supabase
    .from("surprises")
    .select("id, surprise_type, title, description, status, publish_at, created_at")
    .eq("space_id", member.spaceId)
    .is("parent_id", null)
    .order(member.role === "owner" ? "created_at" : "publish_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  for (const row of data ?? []) {
    const experience = toExperience(row);
    if (experience) return experience;
  }
  return null;
}

function byPosition<T extends { position: number; created_at: string }>(a: T, b: T) {
  return a.position - b.position || a.created_at.localeCompare(b.created_at);
}

/** A present's content read back: its stored config, checked against its type. Null if it doesn't fit. */
function toContent(type: PresentType | null, config: unknown): ExperienceContent | null {
  if (!type) return null;
  const parsed = CONFIG_SCHEMA[type].safeParse(config ?? {});
  return parsed.success ? ({ type, config: parsed.data } as ExperienceContent) : null;
}

async function mediaView(supabase: Supabase, media: MediaRow | null): Promise<MediaView | null> {
  if (!media) return null;
  const { urls } = await signAssets(supabase, [media]);
  const meta = (media.metadata ?? {}) as { width?: unknown; height?: unknown; duration?: unknown };
  const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  const kind = media.media_type === "video" || media.media_type === "audio" ? media.media_type : "photo";
  return { kind, urls: urls.get(media.id) ?? {}, width: num(meta.width), height: num(meta.height), duration: num(meta.duration) };
}

/** A present's one item (the first, should older ones linger). */
async function mainItem(supabase: Supabase, presentId: string): Promise<ItemRow | null> {
  const { data, error } = await supabase
    .from("surprise_items")
    .select(ITEM_COLUMNS)
    .eq("surprise_id", presentId)
    .overrideTypes<ItemRow[], { merge: false }>();
  if (error) throw error;
  return (data ?? []).slice().sort(byPosition)[0] ?? null;
}

async function partnerOpenings(supabase: Supabase, member: Member, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  // The partner of the owner opens presents; the owner never does.
  let query = supabase.from("surprise_openings").select("surprise_id, opened_at, user_id").in("surprise_id", ids);
  query = member.role === "owner" ? query.neq("user_id", member.id) : query.eq("user_id", member.id);
  const { data } = await query;
  return new Map((data ?? []).map((row) => [row.surprise_id, row.opened_at]));
}

export type Stage = {
  experience: ExperienceView;
  presents: PresentView[];
  /** The owner sees a preview of the partner's view. */
  preview: boolean;
  /** For the owner: whether the partner can see the scene at all yet. */
  visibleToPartner: boolean;
  /** When a present next appears or unlocks (ms), so the page can refresh itself. */
  nextChangeAt: number | null;
  checkedAt: number;
};

/** What the viewer sees under the tree right now. Null when there is nothing to show. */
export async function loadStage(supabase: Supabase, member: Member): Promise<Stage | null> {
  const now = Date.now();
  const experience = await currentExperience(supabase, member);
  if (!experience) return null;
  const owner = member.role === "owner";

  // The tree needs no title or type: those come when a present is opened.
  const { data, error } = await supabase
    .from("surprises")
    .select("id, label, wrapping, position, status, publish_at, reveal_at, created_at")
    .eq("parent_id", experience.id);
  if (error) throw error;
  const rows = (data ?? []).slice().sort(byPosition);

  type Place = Omit<PresentView, "openedAt">;
  const places: Place[] = [];
  const upcoming: (string | null)[] = [];

  if (owner) {
    // A preview of what the partner sees now: no drafts, nothing not yet under the tree.
    for (const row of rows) {
      const phase = presentPhase(
        { status: asStatus(row.status), publishAt: row.publish_at, revealAt: row.reveal_at },
        now,
      );
      if (phase === "open" || phase === "locked") {
        places.push({
          id: row.id,
          label: row.label,
          wrapping: row.wrapping,
          position: row.position,
          revealAt: row.reveal_at,
          openable: phase === "open",
        });
      }
      if (phase === "waiting" || phase === "locked")
        upcoming.push(phase === "waiting" ? row.publish_at : row.reveal_at);
    }
  } else {
    // RLS returns only open presents; locked ones come as wrapping from list_wrapped_presents().
    for (const row of rows) {
      places.push({ id: row.id, label: row.label, wrapping: row.wrapping, position: row.position, revealAt: row.reveal_at, openable: true });
    }
    const { data: sealed, error: sealedError } = await supabase.rpc("list_wrapped_presents");
    if (sealedError) throw sealedError;
    for (const row of sealed ?? []) {
      if (row.parent_id !== experience.id) continue;
      places.push({
        id: row.id,
        label: row.label,
        wrapping: row.wrapping,
        position: row.position,
        revealAt: row.reveal_at,
        openable: false,
      });
      upcoming.push(row.reveal_at);
    }
  }

  const openings = await partnerOpenings(
    supabase,
    member,
    places.filter((place) => place.openable).map((place) => place.id),
  );
  const presents: PresentView[] = places
    .map((place) => ({ ...place, openedAt: openings.get(place.id) ?? null }))
    .sort((a, b) => a.position - b.position);

  return {
    experience,
    presents,
    preview: owner,
    visibleToPartner: experienceOpen(experience, now),
    nextChangeAt: nextChange(upcoming, now),
    checkedAt: now,
  };
}

/**
 * An opened present's contents, read as the viewer under RLS: nothing comes
 * back for a present that isn't open to them. Its photo, film or recording
 * is signed now, only for this present; a mystery's photo waits for the
 * right answer (it comes with it).
 */
export async function loadPresentContents(
  supabase: Supabase,
  member: Member,
  presentId: string,
): Promise<PresentContentsView | null> {
  const { data, error } = await supabase
    .from("surprises")
    .select("id, title, present_type")
    .eq("id", presentId)
    .eq("space_id", member.spaceId)
    .not("parent_id", "is", null)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const type = isPresentType(data.present_type) ? data.present_type : null;
  const item = type ? await mainItem(supabase, data.id) : null;
  const content = item ? toContent(type, item.config) : null;
  return {
    presentId: data.id,
    itemId: item?.id ?? null,
    title: data.title,
    content,
    media: content && content.type !== "mystery" ? await mediaView(supabase, item?.media ?? null) : null,
  };
}

/** A present item's photo, signed for this viewer (RLS decides). */
export async function loadItemMedia(supabase: Supabase, itemId: string): Promise<MediaView | null> {
  const { data } = await supabase
    .from("surprise_items")
    .select("media:media_assets!surprise_items_media_asset_id_fkey(id, storage_path, media_type, metadata)")
    .eq("id", itemId)
    .maybeSingle()
    .overrideTypes<{ media: MediaRow | null } | null, { merge: false }>();
  return mediaView(supabase, data?.media ?? null);
}

export type Workshop = { experience: ExperienceView | null; presents: PresentDraft[]; checkedAt: number };

function toDraft(
  row: PresentRow,
  openedAt: string | null,
  inside: { content: EditorContent | null; media: MediaView | null } = { content: null, media: null },
): PresentDraft {
  return {
    id: row.id,
    title: row.title,
    label: row.label,
    wrapping: row.wrapping,
    position: row.position,
    status: asStatus(row.status),
    publishAt: row.publish_at,
    revealAt: row.reveal_at,
    openedAt,
    type: isPresentType(row.present_type) ? row.present_type : null,
    ...inside,
  };
}

/** The owner's workshop: the current experience and every present in it, drafts included. */
export async function loadWorkshop(supabase: Supabase, member: Member): Promise<Workshop> {
  const now = Date.now();
  const experience = await currentExperience(supabase, member);
  if (!experience) return { experience: null, presents: [], checkedAt: now };
  const { data, error } = await supabase
    .from("surprises")
    .select(PRESENT_COLUMNS)
    .eq("parent_id", experience.id)
    .overrideTypes<PresentRow[], { merge: false }>();
  if (error) throw error;
  const rows = (data ?? []).slice().sort(byPosition);
  const openings = await partnerOpenings(
    supabase,
    member,
    rows.map((row) => row.id),
  );
  return { experience, presents: rows.map((row) => toDraft(row, openings.get(row.id) ?? null)), checkedAt: now };
}

/** One present for the owner's editor, with its answers. Null when it isn't theirs to edit. */
export async function loadPresentDraft(
  supabase: Supabase,
  member: Member,
  id: string,
): Promise<{ present: PresentDraft; occasion: Occasion; experienceId: string; checkedAt: number } | null> {
  const { data, error } = await supabase
    .from("surprises")
    .select(`${PRESENT_COLUMNS}, parent_id, surprise_type`)
    .eq("id", id)
    .eq("space_id", member.spaceId)
    .not("parent_id", "is", null)
    .maybeSingle()
    .overrideTypes<(PresentRow & { parent_id: string; surprise_type: string }) | null, { merge: false }>();
  if (error) throw error;
  if (!data || !isOccasion(data.surprise_type)) return null;

  const type = isPresentType(data.present_type) ? data.present_type : null;
  const item = type ? await mainItem(supabase, data.id) : null;
  const base = item ? toContent(type, item.config) : null;
  let content: EditorContent | null = base;
  if (base && item && (base.type === "quiz" || base.type === "lesson" || base.type === "mystery")) {
    // Owner only (RLS): the answers, for editing.
    const { data: row } = await supabase.from("surprise_item_secrets").select("secret").eq("item_id", item.id).maybeSingle();
    const parsed = (base.type === "mystery" ? mysterySecret : quizSecret).safeParse(row?.secret);
    content = { ...base, secret: parsed.success ? parsed.data : undefined };
  }
  const [media, openings] = await Promise.all([
    mediaView(supabase, item?.media ?? null),
    partnerOpenings(supabase, member, [data.id]),
  ]);
  return {
    present: toDraft(data, openings.get(data.id) ?? null, { content, media }),
    occasion: data.surprise_type,
    experienceId: data.parent_id,
    checkedAt: Date.now(),
  };
}
