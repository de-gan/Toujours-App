"use server";

/**
 * Our Little World: every game action, one RPC each.
 *
 * - Who and which world come from the verified session, inside the
 *   database (my_space_id()); nothing here names a space or a user.
 * - Arguments are choices only (which plant, slot, seed, decoration, where
 *   stars sit), validated with zod. Prices, rewards, growth, unlocks and
 *   completion are decided by the database, which locks the world for the
 *   action, so both partners' actions take turns and nothing is granted twice.
 * - Each action returns the whole new world (or the database's refusal),
 *   so the page never computes game state itself.
 */
import { createHash } from "node:crypto";
import { after } from "next/server";
import { getMemberContext } from "@/features/auth/context";
import { registerUploadedAsset, removeMediaIfUnused, sweepUnusedMedia } from "@/features/media/server/assets";
import { signAssets } from "@/features/media/server/media";
import type { Database, Json } from "@/lib/supabase/database.types";
import { logError } from "@/lib/log";
import { translateFields } from "@/lib/translation/translator";
import {
  historySchema as historyRows,
  ledgerEntrySchema,
  pastWeekSchema,
  type LedgerEntry,
  type PastWeek,
  type WorldEvent,
  type WorldState,
} from "./model";
import {
  arrangeRoomSchema,
  arrangeSchema,
  buySchema,
  furnishingSchema,
  celestialSchema,
  cosmeticSchema,
  discoverSchema,
  groveFindSchema,
  groveMomentSchema,
  groveSecretSchema,
  editConstellationSchema,
  editStarSchema,
  finishSchema,
  lampSchema,
  restoreSchema,
  roomSchema,
  historySchema,
  ledgerSchema,
  moveSchema,
  plantIdSchema,
  plantSchema,
  playSchema,
  skySchema,
  starImageSchema,
  useCosmeticSchema,
  useSchema,
  roomSetSchema,
  flowersSchema,
  keepsakeSchema,
  noteWriteSchema,
  noteIdSchema,
  type UseInput,
  type RoomSetInput,
  type FlowersInput,
  type NoteWriteInput,
  type ArrangeInput,
  type ArrangeRoomInput,
  type EditConstellationInput,
  type EditStarInput,
  type FinishInput,
  type LampInput,
  type HistoryInput,
  type LedgerInput,
  type MoveInput,
  type PlantInput,
  type PlayInput,
  type SkyInput,
  type StarImageInput,
  type UseCosmeticInput,
} from "./schemas";
import { loadWorldState, toWorldResult, worldErrorOf } from "./server/state";
import type { WorldResult } from "./types";

type Functions = Database["public"]["Functions"];
/** The generated types don't know which arguments the functions accept as null. */
type NullableArgs<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null };

const refused = (error: "notSignedIn" | "invalid_input") => ({ ok: false as const, error });

/** The world as it is now (after a partner's change, or on return to the tab). */
export async function loadWorld(): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  return loadWorldState(ctx.supabase);
}

/** Plants a seed: one the world owns, else bought at its price. */
export async function plantSeed(input: PlantInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = plantSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_plant", {
    p_plot: parsed.data.plot,
    p_slot: parsed.data.slot,
    p_species: parsed.data.species,
  });
  return toWorldResult(data, error);
}

/** Waters a plant (once a day each); the day's first watering is the daily activity. */
export async function waterPlant(plant: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = plantIdSchema.safeParse({ plant });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_water", { p_plant: parsed.data.plant });
  return toWorldResult(data, error);
}

/** Collects the garden's dew, once a day for the world. */
export async function collectDew(): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const { data, error } = await ctx.supabase.rpc("world_collect_dew");
  return toWorldResult(data, error);
}

/** Moves a plant to a free slot it can grow in; it keeps its growth. */
export async function movePlant(input: MoveInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_move_plant", {
    p_plant: parsed.data.plant,
    p_plot: parsed.data.plot,
    p_slot: parsed.data.slot,
  });
  return toWorldResult(data, error);
}

/** Removes a plant for good (the caller has confirmed). */
export async function removePlant(plant: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = plantIdSchema.safeParse({ plant });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_remove_plant", { p_plant: parsed.data.plant });
  return toWorldResult(data, error);
}

/** Buys a decoration into storage. */
export async function buyDecoration(decor: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = buySchema.safeParse({ decor });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_buy_decoration", { p_decor: parsed.data.decor });
  return toWorldResult(data, error);
}

/** Picks up the day's discovery at its spot (once a day for the world, while it is out). */
export async function discover(spot: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = discoverSchema.safeParse({ spot });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_discover", { p_spot: parsed.data.spot });
  return toWorldResult(data, error);
}

/** Leaves your light at the Heartwood: once a day for each of you. */
export async function lightHeartwood(): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const { data, error } = await ctx.supabase.rpc("heartwood_light");
  return toWorldResult(data, error);
}

/** Picks up the Grove's find of the day at its spot (once a day for the world, while it is out). */
export async function findInGrove(spot: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = groveFindSchema.safeParse({ spot });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("heartwood_find", { p_spot: parsed.data.spot });
  return toWorldResult(data, error);
}

/** Shares one of today's moments in the Grove (each of you once a day, while it is out). */
export async function shareGroveMoment(id: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = groveMomentSchema.safeParse({ id });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("heartwood_moment", { p_moment: parsed.data.id });
  return toWorldResult(data, error);
}

/** Finds one of the Grove's secrets (once, by either of you, while it is out). */
export async function findGroveSecret(id: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = groveSecretSchema.safeParse({ id });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("heartwood_secret", { p_secret: parsed.data.id });
  return toWorldResult(data, error);
}

/** Saves an edit-mode session; "conflict" if the other partner arranged meanwhile. */
export async function arrangeDecorations(input: ArrangeInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = arrangeSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_arrange", {
    p_changes: parsed.data.changes as unknown as Json,
    p_version: parsed.data.version,
  });
  return toWorldResult(data, error);
}

/**
 * A star's words (title, description, date, message), and for a special
 * star its category and look. Empty clears. "conflict" if the star changed
 * since the form read it (`expected`, its updated_at).
 */
export async function editStar(input: EditStarInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = editStarSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { star, title, description, date, message, category, style, expected } = parsed.data;
  const args: NullableArgs<
    Functions["world_edit_star"]["Args"],
    "p_title" | "p_description" | "p_date" | "p_message" | "p_category" | "p_style"
  > = {
    p_star: star,
    p_title: title,
    p_description: description,
    p_date: date,
    p_message: message,
    p_category: category,
    p_style: style,
    p_expected: expected,
  };
  const { data, error } = await ctx.supabase.rpc("world_edit_star", args as Functions["world_edit_star"]["Args"]);
  return toWorldResult(data, error);
}

const MEDIA_SOURCE = "world";

/**
 * A special star's photo: one just uploaded to your own folder (checked and
 * recorded like every other photo in the app), or none. The photo it had is
 * let go of if nothing else uses it.
 */
export async function setStarImage(input: StarImageInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const { supabase, member } = ctx;
  const parsed = starImageSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { star, photo, expected } = parsed.data;

  const { data: current, error: readError } = await supabase
    .from("world_stars")
    .select("media:media_assets(id, storage_path, metadata, uploaded_by)")
    .eq("id", star)
    .eq("space_id", member.spaceId)
    .maybeSingle();
  if (readError) {
    logError("world.setStarImage", readError);
    return { ok: false, error: "failed" };
  }
  if (!current) return { ok: false, error: "not_found" };

  let asset: Awaited<ReturnType<typeof registerUploadedAsset>> | null = null;
  if (photo) {
    asset = await registerUploadedAsset(
      supabase,
      member,
      { path: photo.path, kind: "photo", derivatives: photo.derivatives, metadata: photo.metadata },
      { visibility: "shared", source: MEDIA_SOURCE },
    );
    if (!asset.ok) {
      const reason = asset.error;
      return {
        ok: false,
        error:
          reason === "fileTooLarge" ? "fileTooLarge" : reason === "invalidFile" ? "invalidFile" : reason === "uploadMissing" ? "uploadFailed" : reason === "notAllowed" ? "invalid_input" : "failed",
      };
    }
  }

  const args: NullableArgs<Functions["world_set_star_image"]["Args"], "p_media"> = {
    p_star: star,
    p_media: asset?.ok ? asset.asset.id : null,
    p_expected: expected,
  };
  const { data, error } = await supabase.rpc("world_set_star_image", args as Functions["world_set_star_image"]["Args"]);
  const result = toWorldResult(data, error);
  if (!result.ok) {
    if (asset?.ok) await asset.asset.discard();
    return result;
  }
  if (current.media) await removeMediaIfUnused(supabase, member, current.media);
  await sweepUnusedMedia(supabase, member, MEDIA_SOURCE).catch(() => undefined);
  return result;
}

/** Short-lived links to the stars' photos, by media id. */
export async function loadStarImages(): Promise<
  WorldResult<{ urls: Record<string, { thumb?: string; display?: string }>; expiresAt: number }>
> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const { data, error } = await ctx.supabase
    .from("world_stars")
    .select("media:media_assets(id, storage_path, media_type, metadata)")
    .eq("space_id", ctx.member.spaceId)
    .not("image_media_id", "is", null);
  if (error) {
    logError("world.loadStarImages", error);
    return { ok: false, error: "failed" };
  }
  const assets = data.flatMap((row) => (row.media ? [row.media] : []));
  const { urls, expiresAt } = await signAssets(ctx.supabase, assets);
  return {
    ok: true,
    data: {
      urls: Object.fromEntries([...urls].map(([id, u]) => [id, { thumb: u.thumb, display: u.display }])),
      expiresAt,
    },
  };
}

/** A constellation's name, words, date and colour; "conflict" if it changed since `expected`. */
export async function editConstellation(input: EditConstellationInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = editConstellationSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { id, name, description, dated, hue, expected } = parsed.data;
  const args: NullableArgs<Functions["world_edit_constellation"]["Args"], "p_description" | "p_dated"> = {
    p_id: id,
    p_name: name,
    p_description: description,
    p_dated: dated,
    p_hue: hue,
    p_expected: expected,
  };
  const { data, error } = await ctx.supabase.rpc("world_edit_constellation", args as Functions["world_edit_constellation"]["Args"]);
  return toWorldResult(data, error);
}

/** Today's celestial visitor, found. */
export async function findCelestial(id: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = celestialSchema.safeParse({ id });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_find_celestial", { p_id: parsed.data.id });
  return toWorldResult(data, error);
}

/** Saves the whole sky; "conflict" if the other partner saved it meanwhile. */
export async function saveSky(input: SkyInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = skySchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { version, ...sky } = parsed.data;
  const { data, error } = await ctx.supabase.rpc("world_save_sky", { p_sky: sky as unknown as Json, p_version: version });
  return toWorldResult(data, error);
}

/** Earlier history, newest first. */
export async function loadHistory(input: HistoryInput): Promise<WorldResult<WorldEvent[]>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = historySchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const args: NullableArgs<Functions["world_history"]["Args"], "p_before"> = {
    p_before: parsed.data.before,
    p_limit: parsed.data.limit,
  };
  const { data, error } = await ctx.supabase.rpc("world_history", args as Functions["world_history"]["Args"]);
  if (error) {
    const reason = worldErrorOf(error);
    if (reason === "failed") logError("world", error);
    return { ok: false, error: reason };
  }
  const rows = historyRows.safeParse(data);
  return rows.success ? { ok: true, data: rows.data } : { ok: false, error: "failed" };
}

/** Today's puzzle, answered. "wrong_answer" leaves everything as it was. */
export async function playPuzzle(input: PlayInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = playSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_play", { p_game: parsed.data.game, p_answer: parsed.data.answer as unknown as Json });
  return toWorldResult(data, error);
}

/** A cosmetic, bought once with dewdrops, and put to use. */
export async function buyCosmetic(id: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = cosmeticSchema.safeParse({ id });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("world_buy_cosmetic", { p_cosmetic: parsed.data.id });
  return toWorldResult(data, error);
}

/** Which owned cosmetic a slot shows; null for the original look. */
export async function chooseCosmetic(input: UseCosmeticInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = useCosmeticSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const args: NullableArgs<Functions["world_use_cosmetic"]["Args"], "p_cosmetic"> = { p_slot: parsed.data.slot, p_cosmetic: parsed.data.id };
  const { data, error } = await ctx.supabase.rpc("world_use_cosmetic", args as Functions["world_use_cosmetic"]["Args"]);
  return toWorldResult(data, error);
}

/** A renovation step in the house, paid from the world's dewdrops. */
export async function restoreProject(project: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = restoreSchema.safeParse({ project });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_restore", { p_project: parsed.data.project });
  return toWorldResult(data, error);
}

/** A finish for a restored surface of a room, bought first if the world hasn't got it; null: as restored. */
export async function chooseFinish(input: FinishInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const args: NullableArgs<Functions["house_finish"]["Args"], "p_cosmetic"> = {
    p_room: parsed.data.room,
    p_slot: parsed.data.slot,
    p_cosmetic: parsed.data.id,
  };
  const { data, error } = await ctx.supabase.rpc("house_finish", args as Functions["house_finish"]["Args"]);
  return toWorldResult(data, error);
}

/** A room's lamp, on or off, for both of you. */
export async function switchLamp(input: LampInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = lampSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_lamp", { p_room: parsed.data.room, p_on: parsed.data.on });
  return toWorldResult(data, error);
}

/** Lights the fire in a room with a working hearth. */
export async function lightFire(room: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = roomSchema.safeParse({ room });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_light_fire", { p_room: parsed.data.room });
  return toWorldResult(data, error);
}

/** Buys a piece of furniture or a decoration for the house: into storage, paid from the world's dewdrops. */
export async function buyFurnishing(type: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = furnishingSchema.safeParse({ type });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_buy", { p_type: parsed.data.type });
  return toWorldResult(data, error);
}

/**
 * Saves a room's whole arrangement from the editor. Refused (conflict) if
 * the other partner saved the room since `version`; pieces left out go to
 * storage. The database checks every placement rule again.
 */
export async function arrangeRoom(input: ArrangeRoomInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = arrangeRoomSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_arrange", {
    p_room: parsed.data.room,
    p_version: parsed.data.version,
    p_items: parsed.data.items as Json,
  });
  return toWorldResult(data, error);
}

/** Switches or chooses something on a piece: a lamp, candles, the teapot, your place at the table. */
export async function actOnFurnishing(input: UseInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = useSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_use", { p_piece: parsed.data.piece, p_key: parsed.data.key, p_value: parsed.data.value as Json });
  return toWorldResult(data, error);
}

/** A room's fixture: the window open or shut, the lamps' light. */
export async function setRoom(input: RoomSetInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = roomSetSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_set", { p_room: parsed.data.room, p_key: parsed.data.key, p_value: parsed.data.value as Json });
  return toWorldResult(data, error);
}

/** Puts the fire out before it burns down. */
export async function putOutFire(room: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = roomSchema.safeParse({ room });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_put_out_fire", { p_room: parsed.data.room });
  return toWorldResult(data, error);
}

/** Flowers in a vessel (none: emptied). Any species grown to bloom; the database checks the vessel. */
export async function arrangeFlowers(input: FlowersInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = flowersSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_flowers", { p_piece: parsed.data.piece, p_stems: parsed.data.stems });
  return toWorldResult(data, error);
}

/** A keepsake hidden in the house, found. */
export async function findKeepsake(id: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = keepsakeSchema.safeParse({ id });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_keepsake", { p_id: parsed.data.id });
  return toWorldResult(data, error);
}

/**
 * Detects a note's language and stores its translation into the other one,
 * after the response. Kept only if the note still has these words.
 */
async function translateHouseNote(supabase: NonNullable<Awaited<ReturnType<typeof getMemberContext>>>["supabase"], id: string, body: string) {
  const result = await translateFields({ body }, "other", "caption");
  if (!result?.fields?.body || !result.targetLocale || !result.sourceLocale || result.sourceLocale === result.targetLocale) return;
  const { error } = await supabase.rpc("house_note_translation", {
    p_id: id,
    p_hash: createHash("md5").update(body, "utf8").digest("hex"),
    p_source: result.sourceLocale,
    p_locale: result.targetLocale,
    p_body: result.fields.body.slice(0, 400),
  });
  if (error) logError("world", error);
}

/** Leaves a note on the board (id null) or changes one of your own. */
export async function writeNote(input: NoteWriteInput): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = noteWriteSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  const { supabase, member } = ctx;
  const { data, error } = await supabase.rpc("house_note_write", { p_id: parsed.data.id as string, p_body: parsed.data.body });
  const result = toWorldResult(data, error);
  if (result.ok) {
    const body = parsed.data.body;
    const note = parsed.data.id
      ? result.data.house.notes.find((n) => n.id === parsed.data.id)
      : result.data.house.notes.find((n) => n.by === member.id && n.body === body);
    if (note && note.body === body) after(() => translateHouseNote(supabase, note.id, body));
  }
  return result;
}

/** Takes one of your own notes down. */
export async function removeNote(id: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = noteIdSchema.safeParse({ id });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_note_remove", { p_id: parsed.data.id });
  return toWorldResult(data, error);
}

/** Your partner's note, read. */
export async function seeNote(id: string): Promise<WorldResult<WorldState>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = noteIdSchema.safeParse({ id });
  if (!parsed.success) return refused("invalid_input");
  const { data, error } = await ctx.supabase.rpc("house_note_seen", { p_id: parsed.data.id });
  return toWorldResult(data, error);
}

/** The dewdrop ledger, newest first (members read their own world's rows). */
export async function loadLedger(input: LedgerInput): Promise<WorldResult<LedgerEntry[]>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const parsed = ledgerSchema.safeParse(input);
  if (!parsed.success) return refused("invalid_input");
  let query = ctx.supabase
    .from("world_ledger")
    .select("id, actor_id, dew, xp, reason, ref, created_at")
    .eq("space_id", ctx.member.spaceId)
    .neq("dew", 0)
    .order("id", { ascending: false })
    .limit(parsed.data.limit);
  if (parsed.data.before) query = query.lt("id", parsed.data.before);
  const { data, error } = await query;
  if (error) {
    logError("world.loadLedger", error);
    return { ok: false, error: "failed" };
  }
  return { ok: true, data: data.flatMap((row) => {
    const entry = ledgerEntrySchema.safeParse(row);
    return entry.success ? [entry.data] : [];
  }) };
}

/** Past weeks' challenges, the newest first. */
export async function loadPastWeeks(): Promise<WorldResult<PastWeek[]>> {
  const ctx = await getMemberContext();
  if (!ctx) return refused("notSignedIn");
  const { data, error } = await ctx.supabase
    .from("world_weeks")
    .select("week_start, template_id, target, progress, contributions, completed_at")
    .eq("space_id", ctx.member.spaceId)
    .order("week_start", { ascending: false })
    .limit(13);
  if (error) {
    logError("world.loadPastWeeks", error);
    return { ok: false, error: "failed" };
  }
  return { ok: true, data: data.flatMap((row) => {
    const week = pastWeekSchema.safeParse(row);
    return week.success ? [week.data] : [];
  }) };
}
