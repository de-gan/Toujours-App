"use client";

/**
 * The board, stored in Supabase and shared live.
 *
 * - Element writes go straight from the browser as the member: RLS decides
 *   (members only), the database checks every value and stamps who changed it.
 * - Photos: the browser uploads to the member's own folder, then pinPhoto
 *   verifies the file and pins it in one step.
 * - Row changes arrive over postgres_changes (RLS applied per subscriber).
 *   Drags in progress and presence go over the private channel
 *   `board:{space_id}`, which only members of that space can join
 *   (realtime.messages policies).
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { z } from "zod";
import type { PreparedFile } from "@/features/media/client/prepare";
import { removeObjects, uploadObject, UploadError } from "@/features/media/client/upload";
import { derivativePath, extensionFor, type DerivativeVariant } from "@/features/media/constants";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { pinPhoto, signBoardMedia } from "../actions";
import type { Background } from "../constants";
import { isBackground, itemFromRow, itemToInsert, patchToRow, type BoardItem, type ItemRow } from "../model";
import type { BoardBackend, LiveMessage, PhotoPlacement, RemoteHandlers, SaveResult, UploadResult } from "./backend";
import type { Peer } from "./store";

type Ids = { boardId: string; spaceId: string; userId: string };

const geometry = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number(),
});
const liveSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("move"), id: z.uuid(), g: geometry }),
  z.object({ type: z.literal("end"), id: z.uuid() }),
]);

/** PostgREST answers with a code when the database refused; network failures have none. */
function outcome(error: { code?: string; message?: string } | null): SaveResult {
  if (!error) return { ok: true };
  const refused = typeof error.code === "string" && error.code.length > 0 && !error.code.startsWith("PGRST0");
  return { ok: false, retry: !refused };
}

export class SupabaseBoardBackend implements BoardBackend {
  private supabase = getSupabaseBrowserClient();
  private live: RealtimeChannel | null = null;
  private liveReady = false;
  private selected: string | null = null;

  constructor(private ids: Ids) {}

  get userId() {
    return this.ids.userId;
  }

  async insert(item: BoardItem): Promise<SaveResult> {
    const { error } = await this.supabase.from("board_items").insert(itemToInsert(item, this.ids));
    // Already there: an earlier attempt got through before its answer was lost.
    if (error?.code === "23505") return { ok: true };
    return outcome(error);
  }

  async update(id: string, patch: Parameters<BoardBackend["update"]>[1]): Promise<SaveResult> {
    const { data, error } = await this.supabase
      .from("board_items")
      .update(patchToRow(patch))
      .eq("id", id)
      .select("id");
    if (error) return outcome(error);
    // Nothing updated: the element was deleted meanwhile.
    return data && data.length > 0 ? { ok: true } : { ok: false, retry: false };
  }

  async remove(id: string): Promise<SaveResult> {
    const { error } = await this.supabase.from("board_items").delete().eq("id", id);
    return outcome(error);
  }

  async setBackground(background: Background): Promise<SaveResult> {
    const { error } = await this.supabase.from("boards").update({ background }).eq("id", this.ids.boardId);
    return outcome(error);
  }

  async addPhoto(
    file: PreparedFile,
    placement: PhotoPlacement,
    onProgress: (fraction: number) => void,
  ): Promise<UploadResult> {
    const path = `${this.ids.spaceId}/${this.ids.userId}/${crypto.randomUUID()}.${extensionFor(file.mime)}`;
    const uploaded: string[] = [];
    const derivatives: Partial<Record<DerivativeVariant, "webp" | "jpg">> = {};
    try {
      await uploadObject(path, file.file, file.mime, (f) => onProgress(f * 0.8));
      uploaded.push(path);
      for (const variant of ["thumb", "display"] as const) {
        const copy = file.derivatives[variant];
        if (!copy) continue;
        const copyPath = derivativePath(path, variant, copy.ext);
        await uploadObject(copyPath, copy.blob, copy.blob.type || `image/${copy.ext === "jpg" ? "jpeg" : "webp"}`);
        uploaded.push(copyPath);
        derivatives[variant] = copy.ext;
      }
    } catch (error) {
      await removeObjects(uploaded);
      return { ok: false, error: error instanceof UploadError && error.status === 413 ? "fileTooLarge" : "network" };
    }
    onProgress(0.9);

    let result: Awaited<ReturnType<typeof pinPhoto>>;
    try {
      result = await pinPhoto({
        upload: { path, derivatives, metadata: { width: file.width, height: file.height } },
        placement,
      });
    } catch {
      // The server may or may not have pinned it; anything unused is swept later.
      return { ok: false, error: "network" };
    }
    if (!result.ok) {
      return { ok: false, error: result.error === "invalidInput" || result.error === "notSignedIn" ? "failed" : result.error };
    }
    const item = itemFromRow(result.data.row);
    if (!item) return { ok: false, error: "failed" };
    onProgress(1);
    return { ok: true, item, media: { assetId: result.data.assetId, entry: result.data.media } };
  }

  async signMedia(assetIds: string[]) {
    try {
      const result = await signBoardMedia(assetIds);
      return result.ok ? result.data : {};
    } catch {
      return {};
    }
  }

  async load() {
    const [board, items] = await Promise.all([
      this.supabase.from("boards").select("background").eq("id", this.ids.boardId).maybeSingle(),
      this.supabase
        .from("board_items")
        .select("*")
        .eq("board_id", this.ids.boardId)
        .order("z", { ascending: true })
        .limit(4000),
    ]);
    if (board.error || items.error || !board.data) return null;
    return {
      background: isBackground(board.data.background) ? board.data.background : ("cork" as const),
      items: ((items.data ?? []) as ItemRow[]).flatMap((row) => {
        const item = itemFromRow(row);
        return item ? [item] : [];
      }),
    };
  }

  connect(handlers: RemoteHandlers): () => void {
    const { boardId, spaceId, userId } = this.ids;
    const supabase = this.supabase;
    let dropped = false;

    const onRow = (payload: { new: unknown }) => {
      const item = itemFromRow(payload.new as ItemRow);
      if (item) handlers.onItem(item);
    };

    const rows = supabase
      .channel(`board-rows:${boardId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "board_items", filter: `board_id=eq.${boardId}` }, onRow)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "board_items", filter: `board_id=eq.${boardId}` }, onRow)
      // Deletes can't be filtered and carry only the id; unknown ids are ignored.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "board_items" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id) handlers.onItemDeleted(id);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "boards", filter: `id=eq.${boardId}` }, (payload) => {
        const background = (payload.new as { background?: unknown }).background;
        if (isBackground(background)) handlers.onBackground(background);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED" && dropped) handlers.onResync();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") dropped = true;
      });

    let disposed = false;
    const joinLive = async () => {
      await supabase.realtime.setAuth();
      if (disposed) return;
      const live = supabase.channel(`board:${spaceId}`, {
        config: { private: true, broadcast: { self: false }, presence: { key: userId } },
      });
      this.live = live;
      live
        .on("broadcast", { event: "live" }, ({ payload }) => {
          const message = liveSchema.safeParse(payload);
          if (message.success) handlers.onLive(message.data as LiveMessage);
        })
        .on("presence", { event: "sync" }, () => {
          const state = live.presenceState<{ selected: string | null }>();
          const peers: Peer[] = Object.entries(state)
            .filter(([key]) => key !== userId)
            .map(([key, metas]) => ({ userId: key, selected: metas.at(-1)?.selected ?? null }));
          handlers.onPeers(peers);
        })
        .subscribe(async (status) => {
          this.liveReady = status === "SUBSCRIBED";
          if (this.liveReady) await live.track({ selected: this.selected });
        });
    };
    void joinLive();

    // Back from the background (a locked phone, another tab): catch up.
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 15_000) handlers.onResync();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void supabase.removeChannel(rows);
      if (this.live) void supabase.removeChannel(this.live);
      this.live = null;
      this.liveReady = false;
    };
  }

  sendLive(message: LiveMessage) {
    if (!this.live || !this.liveReady) return;
    void this.live.send({ type: "broadcast", event: "live", payload: message });
  }

  setPresence(selected: string | null) {
    this.selected = selected;
    if (this.live && this.liveReady) void this.live.track({ selected });
  }
}
