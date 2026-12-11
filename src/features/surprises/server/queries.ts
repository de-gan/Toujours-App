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
import { signAssets, type AssetRow, type Supabase } from "@/features/memories/server/media";
import { contentKind, isOccasion, type Occasion } from "../constants";
import { experienceOpen, nextChange, presentPhase } from "../state";
import { hasTheme } from "../themes/catalog";
import type { ExperienceView, PresentDraft, PresentItemView, PresentView, Status } from "../types";

type ItemRow = {
  id: string;
  item_type: string;
  content: string | null;
  position: number;
  created_at: string;
  media: (AssetRow & { mime_type?: string }) | null;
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
  surprise_items: ItemRow[];
};

const PRESENT_COLUMNS =
  "id, title, label, wrapping, position, status, publish_at, reveal_at, created_at, " +
  "surprise_items(id, item_type, content, position, created_at, media:media_assets!surprise_items_media_asset_id_fkey(id, storage_path, media_type, metadata))";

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

/** Items in order, with media signed for this viewer. */
async function itemViews(supabase: Supabase, rows: readonly ItemRow[]): Promise<Map<string, PresentItemView>> {
  const media = rows.flatMap((row) => (row.media ? [row.media] : []));
  const { urls } = await signAssets(supabase, media);
  const out = new Map<string, PresentItemView>();
  for (const row of rows) {
    const kind = contentKind(row.item_type);
    if (!kind) continue;
    if ((kind === "photo" || kind === "video") && !row.media) continue;
    const meta = (row.media?.metadata ?? {}) as { width?: unknown; height?: unknown; duration?: unknown };
    const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
    out.set(row.id, {
      id: row.id,
      kind,
      text: kind === "note" || kind === "letter" ? (row.content ?? "") : null,
      media: row.media
        ? {
            urls: urls.get(row.media.id) ?? {},
            width: num(meta.width),
            height: num(meta.height),
            duration: num(meta.duration),
          }
        : null,
    });
  }
  return out;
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

  const { data, error } = await supabase
    .from("surprises")
    .select(PRESENT_COLUMNS)
    .eq("parent_id", experience.id)
    .overrideTypes<PresentRow[], { merge: false }>();
  if (error) throw error;
  const rows = (data ?? []).slice().sort(byPosition);

  // What may be shown as open, and what only as wrapping.
  const open: PresentRow[] = [];
  const wrapped: { id: string; label: string | null; wrapping: string | null; position: number; revealAt: string }[] =
    [];
  let upcoming: (string | null)[] = [];

  if (owner) {
    for (const row of rows) {
      const phase = presentPhase(
        { status: asStatus(row.status), publishAt: row.publish_at, revealAt: row.reveal_at },
        now,
      );
      if (phase === "open") open.push(row);
      if (phase === "locked")
        wrapped.push({
          id: row.id,
          label: row.label,
          wrapping: row.wrapping,
          position: row.position,
          revealAt: row.reveal_at!,
        });
      if (phase === "waiting" || phase === "locked")
        upcoming.push(phase === "waiting" ? row.publish_at : row.reveal_at);
    }
  } else {
    open.push(...rows);
    const { data: sealed, error: sealedError } = await supabase.rpc("list_wrapped_presents");
    if (sealedError) throw sealedError;
    for (const row of sealed ?? []) {
      if (row.parent_id !== experience.id) continue;
      wrapped.push({
        id: row.id,
        label: row.label,
        wrapping: row.wrapping,
        position: row.position,
        revealAt: row.reveal_at,
      });
    }
    upcoming = wrapped.map((present) => present.revealAt);
  }

  const items = await itemViews(
    supabase,
    open.flatMap((row) => row.surprise_items),
  );
  const openings = await partnerOpenings(
    supabase,
    member,
    open.map((row) => row.id),
  );

  const presents: PresentView[] = [
    ...open.map((row) => ({
      id: row.id,
      label: row.label,
      wrapping: row.wrapping,
      position: row.position,
      revealAt: row.reveal_at,
      contents: {
        title: row.title,
        items: row.surprise_items
          .slice()
          .sort(byPosition)
          .flatMap((item) => (items.has(item.id) ? [items.get(item.id)!] : [])),
      },
      openedAt: openings.get(row.id) ?? null,
    })),
    ...wrapped.map((present) => ({ ...present, contents: null, openedAt: null })),
  ].sort((a, b) => a.position - b.position);

  return {
    experience,
    presents,
    preview: owner,
    visibleToPartner: experienceOpen(experience, now),
    nextChangeAt: nextChange(upcoming, now),
    checkedAt: now,
  };
}

export type Workshop = { experience: ExperienceView | null; presents: PresentDraft[]; checkedAt: number };

function toDraft(row: PresentRow, items: Map<string, PresentItemView>, openedAt: string | null): PresentDraft {
  return {
    id: row.id,
    title: row.title,
    label: row.label,
    wrapping: row.wrapping,
    position: row.position,
    status: asStatus(row.status),
    publishAt: row.publish_at,
    revealAt: row.reveal_at,
    items: row.surprise_items
      .slice()
      .sort(byPosition)
      .flatMap((item) => (items.has(item.id) ? [items.get(item.id)!] : [])),
    openedAt,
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
  // The list needs no media; thumbnails are signed for the editor only.
  const items = await itemViews(
    supabase,
    rows.flatMap((row) => row.surprise_items.map((item) => ({ ...item, media: item.media }))),
  );
  const openings = await partnerOpenings(
    supabase,
    member,
    rows.map((row) => row.id),
  );
  return { experience, presents: rows.map((row) => toDraft(row, items, openings.get(row.id) ?? null)), checkedAt: now };
}

/** One present for the owner's editor. Null when it isn't theirs to edit. */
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
  const items = await itemViews(supabase, data.surprise_items);
  const openings = await partnerOpenings(supabase, member, [data.id]);
  return {
    present: toDraft(data, items, openings.get(data.id) ?? null),
    occasion: data.surprise_type,
    experienceId: data.parent_id,
    checkedAt: Date.now(),
  };
}
