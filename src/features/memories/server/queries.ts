import "server-only";

/**
 * Reads for Memories. Every query runs as the member under RLS, and is also
 * scoped to their space explicitly so intent is clear in the code.
 */
import { parseMediaMetadata } from "@/components/media/types";
import type { Member } from "@/features/auth/session";
import { isLocale } from "@/i18n/config";
import { PAGE_SIZE } from "../constants";
import type { ListQuery } from "../schemas";
import type { AlbumView, MemberName, MemoryView, Page } from "../types";
import { memoryKind, signAssets, type AssetRow, type Supabase } from "./media";
import { currentTranslations, type TranslationRow } from "./translation-state";

const MEDIA_FIELDS = "id, storage_path, media_type, metadata";

const MEMORY_FIELDS = `id, title, caption, source_locale, event_date, created_by, created_at,
  memory_translations(locale, title, caption, origin, source_hash),
  media:media_assets!memories_media_asset_id_fkey(${MEDIA_FIELDS}),
  memory_albums(album_id)`;

type MemoryRow = {
  id: string;
  title: string | null;
  caption: string | null;
  source_locale: string | null;
  memory_translations: TranslationRow[];
  event_date: string | null;
  created_by: string;
  created_at: string;
  media: AssetRow | null;
  memory_albums: { album_id: string }[];
};

async function toViews(supabase: Supabase, member: Member, rows: MemoryRow[]): Promise<MemoryView[]> {
  const withMedia = rows.filter((row): row is MemoryRow & { media: AssetRow } => row.media !== null);
  const { urls, expiresAt } = await signAssets(
    supabase,
    withMedia.map((row) => row.media),
  );
  return withMedia.map((row) => {
    const meta = parseMediaMetadata(row.media.metadata);
    return {
      id: row.id,
      mediaId: row.media.id,
      kind: memoryKind(row.media.media_type),
      title: row.title,
      caption: row.caption,
      sourceLocale: isLocale(row.source_locale) ? row.source_locale : null,
      translations: currentTranslations(row, row.memory_translations ?? []),
      eventDate: row.event_date,
      createdAt: row.created_at,
      createdBy: row.created_by,
      mine: row.created_by === member.id,
      albumIds: row.memory_albums.map((link) => link.album_id),
      width: meta.width,
      height: meta.height,
      duration: meta.duration,
      urls: urls.get(row.media.id) ?? {},
      expiresAt,
    };
  });
}

/** One page of memories, newest or oldest first, optionally within an album. */
export async function listMemories(supabase: Supabase, member: Member, query: ListQuery): Promise<Page<MemoryView>> {
  const ascending = query.order === "oldest";
  const fields = query.albumId ? `${MEMORY_FIELDS}, in_album:memory_albums!inner(album_id)` : MEMORY_FIELDS;

  let request = supabase.from("memories").select(fields).eq("space_id", member.spaceId);
  if (query.albumId) request = request.eq("in_album.album_id", query.albumId);

  const { data, error } = await request
    .order("event_date", { ascending, nullsFirst: false })
    .order("created_at", { ascending })
    .order("id", { ascending })
    .range(query.offset, query.offset + PAGE_SIZE); // one extra row says whether more exist

  if (error) throw new Error(`memories: ${error.message}`);
  const rows = (data ?? []) as unknown as MemoryRow[];
  const hasMore = rows.length > PAGE_SIZE;
  return {
    items: await toViews(supabase, member, rows.slice(0, PAGE_SIZE)),
    nextOffset: hasMore ? query.offset + PAGE_SIZE : null,
  };
}

/** The most recently added memories, with signed URLs (Home shows a few). */
export async function recentMemories(supabase: Supabase, member: Member, limit: number): Promise<MemoryView[]> {
  const { data, error } = await supabase
    .from("memories")
    .select(MEMORY_FIELDS)
    .eq("space_id", member.spaceId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`memories: ${error.message}`);
  return toViews(supabase, member, (data ?? []) as unknown as MemoryRow[]);
}

/** Specific memories, e.g. to re-sign URLs or after an edit. */
export async function getMemories(supabase: Supabase, member: Member, ids: readonly string[]): Promise<MemoryView[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from("memories")
    .select(MEMORY_FIELDS)
    .eq("space_id", member.spaceId)
    .in("id", ids);
  if (error) throw new Error(`memories: ${error.message}`);
  return toViews(supabase, member, (data ?? []) as unknown as MemoryRow[]);
}

export async function countMemories(supabase: Supabase, member: Member): Promise<number> {
  const { count } = await supabase
    .from("memories")
    .select("id", { count: "exact", head: true })
    .eq("space_id", member.spaceId);
  return count ?? 0;
}

type AlbumRow = {
  id: string;
  title: string;
  description: string | null;
  cover_media_id: string | null;
  created_by: string;
  cover: AssetRow | null;
  memory_albums: { count: number }[];
};

const ALBUM_FIELDS = `id, title, description, cover_media_id, created_by,
  cover:media_assets!albums_cover_media_fk(${MEDIA_FIELDS}),
  memory_albums(count)`;

async function toAlbumViews(supabase: Supabase, member: Member, rows: AlbumRow[]): Promise<AlbumView[]> {
  const covers = rows.flatMap((row) => (row.cover ? [row.cover] : []));
  const { urls, expiresAt } = await signAssets(supabase, covers);
  return rows.map((row) => {
    const meta = row.cover ? parseMediaMetadata(row.cover.metadata) : null;
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      coverMediaId: row.cover_media_id,
      createdBy: row.created_by,
      canDelete: row.created_by === member.id || member.role === "owner",
      count: row.memory_albums[0]?.count ?? 0,
      cover:
        row.cover && meta
          ? {
              kind: memoryKind(row.cover.media_type),
              width: meta.width,
              height: meta.height,
              urls: urls.get(row.cover.id) ?? {},
            }
          : null,
      expiresAt,
    };
  });
}

export async function listAlbums(supabase: Supabase, member: Member): Promise<AlbumView[]> {
  const { data, error } = await supabase
    .from("albums")
    .select(ALBUM_FIELDS)
    .eq("space_id", member.spaceId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`albums: ${error.message}`);
  return toAlbumViews(supabase, member, (data ?? []) as unknown as AlbumRow[]);
}

export async function getAlbum(supabase: Supabase, member: Member, id: string): Promise<AlbumView | null> {
  const { data, error } = await supabase
    .from("albums")
    .select(ALBUM_FIELDS)
    .eq("space_id", member.spaceId)
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const [album] = await toAlbumViews(supabase, member, [data as unknown as AlbumRow]);
  return album ?? null;
}

/** Both members' names for bylines. Ink 1 is the owner, ink 2 the partner. */
export async function listMemberNames(supabase: Supabase, member: Member): Promise<MemberName[]> {
  const { data: memberships } = await supabase
    .from("space_memberships")
    .select("user_id, role")
    .eq("space_id", member.spaceId);
  const ids = (memberships ?? []).map((row) => row.user_id);
  if (ids.length === 0) return [];
  const { data: profiles } = await supabase.from("profiles").select("user_id, display_name").in("user_id", ids);
  const names = new Map((profiles ?? []).map((row) => [row.user_id, row.display_name]));
  return (memberships ?? []).map((row) => ({
    id: row.user_id,
    name: names.get(row.user_id) ?? null,
    ink: row.role === "owner" ? 1 : 2,
  }));
}
