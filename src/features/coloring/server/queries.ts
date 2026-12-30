import "server-only";

/**
 * Reads for the colouring book, as the signed-in member under RLS: their own
 * colourings and the ones shared between the two, never a private one of the
 * partner's.
 */
import { z } from "zod";
import type { Member } from "@/features/auth/session";
import { signAssets, type AssetRow, type Supabase } from "@/features/media/server/media";
import { isIllustrationId } from "../constants";
import { ILLUSTRATIONS, illustrationThumb } from "../illustrations";
import { pageSchema } from "../schemas";
import type { OpenWork, WorkCard, WorkSource, WorkState } from "../types";
import { loadIllustration } from "./illustrations";

const WORK_COLUMNS = "id, created_by, page_id, illustration_id, shared, region_count, filled, round, version, completed_at";

const workRow = z.object({
  id: z.uuid(),
  created_by: z.uuid(),
  page_id: z.uuid().nullable(),
  illustration_id: z.string().nullable(),
  shared: z.boolean(),
  region_count: z.number(),
  filled: z.array(z.number()),
  round: z.number(),
  version: z.number(),
  completed_at: z.string().nullable(),
});
type WorkRow = z.infer<typeof workRow>;

const pageCard = z.object({ id: z.uuid(), title: z.string(), thumb: z.string(), w: z.number(), h: z.number() });

const toState = (row: WorkRow): WorkState => ({
  id: row.id,
  filled: row.filled,
  round: row.round,
  version: row.version,
  shared: row.shared,
  completedAt: row.completed_at,
});

/** Every colouring this person can see, the most recently coloured first. */
export async function loadWorks(supabase: Supabase, member: Member): Promise<WorkCard[]> {
  const [works, pages] = await Promise.all([
    supabase
      .from("coloring_works")
      .select(WORK_COLUMNS)
      .eq("space_id", member.spaceId)
      .order("updated_at", { ascending: false })
      .limit(200),
    supabase
      .from("coloring_pages")
      .select("id, title, thumb, w:geometry->w, h:geometry->h")
      .eq("space_id", member.spaceId)
      .limit(200),
  ]);
  if (works.error) throw new Error(`coloring works: ${works.error.message}`);
  if (pages.error) throw new Error(`coloring pages: ${pages.error.message}`);
  const pageById = new Map(z.array(pageCard).parse(pages.data).map((page) => [page.id, page]));

  return z.array(workRow).parse(works.data).flatMap((row): WorkCard[] => {
    const common = {
      id: row.id,
      regions: row.region_count,
      filled: row.filled.length,
      mine: row.created_by === member.id,
      shared: row.shared,
      completedAt: row.completed_at,
    };
    if (isIllustrationId(row.illustration_id)) {
      const { w, h } = ILLUSTRATIONS[row.illustration_id];
      const thumb = illustrationThumb(row.illustration_id);
      return [{ ...common, source: { kind: "illustration", id: row.illustration_id }, thumb, width: w, height: h }];
    }
    const page = row.page_id ? pageById.get(row.page_id) : undefined;
    if (!page) return [];
    return [{ ...common, source: { kind: "photo", id: page.id, title: page.title }, thumb: page.thumb, width: page.w, height: page.h }];
  });
}

export async function loadWorkState(supabase: Supabase, member: Member, id: string): Promise<WorkState | null> {
  const { data, error } = await supabase
    .from("coloring_works")
    .select(WORK_COLUMNS)
    .eq("space_id", member.spaceId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`coloring work: ${error.message}`);
  return data ? toState(workRow.parse(data)) : null;
}

export async function loadWork(supabase: Supabase, member: Member, id: string): Promise<OpenWork | null> {
  const { data, error } = await supabase
    .from("coloring_works")
    .select(WORK_COLUMNS)
    .eq("space_id", member.spaceId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`coloring work: ${error.message}`);
  if (!data) return null;
  const row = workRow.parse(data);
  const base = { state: toState(row), mine: row.created_by === member.id };

  if (isIllustrationId(row.illustration_id)) {
    const source: WorkSource = { kind: "illustration", id: row.illustration_id };
    return { ...base, source, page: await loadIllustration(row.illustration_id), photoUrl: null };
  }
  if (!row.page_id) return null;

  const { data: page, error: pageError } = await supabase
    .from("coloring_pages")
    .select("id, title, geometry, source_media_id")
    .eq("space_id", member.spaceId)
    .eq("id", row.page_id)
    .maybeSingle();
  if (pageError) throw new Error(`coloring page: ${pageError.message}`);
  const drawing = pageSchema.safeParse(page?.geometry);
  if (!page || !drawing.success) return null;
  return {
    ...base,
    source: { kind: "photo", id: page.id, title: page.title },
    page: drawing.data,
    // RLS decides: the partner's photo is there only once a shared colouring is finished.
    photoUrl: page.source_media_id && (base.mine || row.completed_at) ? await signPhoto(supabase, member, page.source_media_id) : null,
  };
}

async function signPhoto(supabase: Supabase, member: Member, id: string): Promise<string | null> {
  const { data } = await supabase
    .from("media_assets")
    .select("id, storage_path, media_type, metadata")
    .eq("space_id", member.spaceId)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const { urls } = await signAssets(supabase, [data as AssetRow]);
  return urls.get(id)?.display ?? null;
}
