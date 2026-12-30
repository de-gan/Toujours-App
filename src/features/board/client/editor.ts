"use client";

/**
 * The board editor: every change goes through here.
 *
 * A change is applied to the local store at once (so the board answers the
 * finger), recorded for undo, and queued for saving. Changes from the
 * partner arrive over Realtime and are applied unless this device still has
 * unsaved changes to the same element, or is moving it right now: then this
 * device's version is about to be saved and wins (last write wins, per
 * element and per column).
 */
import { prepareFile } from "@/features/media/client/prepare";
import { BOARD_HEIGHT, BOARD_WIDTH, HISTORY_LIMIT, MIN_ITEM_SIZE, type Background } from "../constants";
import {
  arrangedZ,
  center,
  eraserHits,
  keepOnBoard,
  photoHeight,
  strokeToDrawing,
  type Arrange,
  type Point,
} from "../geometry";
import { contentIsValid, type BoardItem, type Geometry, type ItemPatch } from "../model";
import type { BoardBackend, LiveMessage, UploadErrorKey } from "./backend";
import { Camera } from "./camera";
import { Saver } from "./saver";
import { BoardStore, type MediaEntry, type Upload } from "./store";

type Change = { id: string; before: BoardItem | null; after: BoardItem | null };
type Command = { type: "items"; changes: Change[] } | { type: "background"; before: Background; after: Background };

export type Notice =
  | { type: "refused" }
  | { type: "uploadFailed"; name: string; error: UploadErrorKey | "notImage" }
  | { type: "tooLong" };

/** New elements, before they get an id, owner and layer. */
export type Draft = Omit<BoardItem, "id" | "z" | "createdBy" | "updatedBy" | "createdAt" | "updatedAt">;

const MUTABLE = ["x", "y", "width", "height", "rotation", "z", "content"] as const;
const LIVE_INTERVAL_MS = 50;
const RESIGN_BEFORE_MS = 5 * 60_000;
const PHOTO_WIDTH = 380;

/** A little imperfection: things are rarely pinned perfectly straight. */
export const tilt = (range = 4) => Math.round((Math.random() * 2 - 1) * range * 10) / 10;

function diff(from: BoardItem, to: BoardItem): ItemPatch {
  const patch: Record<string, unknown> = {};
  for (const key of MUTABLE) {
    if (key === "content" ? JSON.stringify(from.content) !== JSON.stringify(to.content) : from[key] !== to[key]) {
      patch[key] = to[key];
    }
  }
  return patch as ItemPatch;
}

export class BoardEditor {
  readonly store: BoardStore;
  readonly camera = new Camera();
  private saver: Saver;
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private gesture: { id: string; start: BoardItem; lastLive: number } | null = null;
  private erased: BoardItem[] | null = null;
  /** Text elements created but not yet written in: recorded for undo once they have words. */
  private unrecorded = new Set<string>();
  private disconnect: (() => void) | null = null;
  private resignTimer: ReturnType<typeof setInterval> | undefined;
  private resyncTimer: ReturnType<typeof setTimeout> | undefined;
  private signing = new Set<string>();

  private onNotice: (notice: Notice) => void = () => {};
  private notify = (notice: Notice) => this.onNotice(notice);

  /** How notices reach the person (the component shows them in their language). */
  setNoticeHandler(handler: (notice: Notice) => void) {
    this.onNotice = handler;
  }

  constructor(
    private backend: BoardBackend,
    initial: { items: BoardItem[]; background: Background; media: Record<string, MediaEntry> },
  ) {
    this.store = new BoardStore(initial.items, initial.background);
    this.store.setMedia(initial.media);
    this.saver = new Saver(backend, {
      onStatus: (status) => this.store.setStatus(status),
      onRefused: () => {
        this.notify({ type: "refused" });
        this.scheduleResync();
      },
      onBackgroundRefused: () => {
        this.notify({ type: "refused" });
        this.scheduleResync();
      },
    });
  }

  get me() {
    return this.backend.userId;
  }

  /** Starts listening for the partner and keeping photo links fresh. */
  start() {
    this.disconnect = this.backend.connect({
      onItem: (item) => this.receive(item),
      onItemDeleted: (id) => {
        if (this.saver.isPending(id) && this.store.has(id)) return;
        this.store.remove(id);
        this.store.setLive(id, null);
      },
      onBackground: (background) => {
        if (!this.saver.busy) this.store.setUi({ background });
      },
      onLive: (message) => this.receiveLive(message),
      onPeers: (peers) => this.store.setPeers(peers),
      onResync: () => this.scheduleResync(0),
    });
    this.resignTimer = setInterval(() => this.resignExpiring(), 60_000);
    this.signMissing();
  }

  /** Stops listening. Anything still unsaved keeps being sent. */
  stop() {
    this.disconnect?.();
    this.disconnect = null;
    clearInterval(this.resignTimer);
    clearTimeout(this.resyncTimer);
    this.saver.flushNow();
  }

  /** Something is still on its way to the database (or a photo is uploading). */
  get unsaved(): boolean {
    return this.saver.busy || this.store.uploads.length > 0;
  }

  /* ------------------------------------------------------------ history */

  private record(command: Command) {
    this.undoStack.push(command);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.syncHistory();
  }

  private syncHistory() {
    this.store.setHistory(this.undoStack.length > 0, this.redoStack.length > 0);
  }

  undo() {
    this.finishEditing();
    const command = this.undoStack.pop();
    if (!command) return;
    this.replay(command, "undo");
    this.redoStack.push(command);
    this.syncHistory();
  }

  redo() {
    const command = this.redoStack.pop();
    if (!command) return;
    this.replay(command, "redo");
    this.undoStack.push(command);
    this.syncHistory();
  }

  private replay(command: Command, direction: "undo" | "redo") {
    if (command.type === "background") {
      this.applyBackground(direction === "undo" ? command.before : command.after);
      return;
    }
    const changes = direction === "undo" ? [...command.changes].reverse() : command.changes;
    for (const change of changes) {
      const target = direction === "undo" ? change.before : change.after;
      const current = this.store.get(change.id);
      if (!target) {
        if (current) this.deleteLocal(change.id);
      } else if (!current) {
        // Brought back: created again, by whoever brings it back.
        const restored = { ...target, createdBy: this.me } as BoardItem;
        this.store.put(restored);
        this.saver.insert(restored);
      } else {
        const patch = diff(current, target);
        if (Object.keys(patch).length > 0) this.patchLocal(change.id, patch);
      }
    }
    this.saver.flushNow();
  }

  /* ------------------------------------------------------- local writes */

  private patchLocal(id: string, patch: ItemPatch) {
    const current = this.store.get(id);
    if (!current) return;
    this.store.put({ ...current, ...patch, updatedBy: this.me } as BoardItem);
    this.saver.patch(id, patch);
  }

  private deleteLocal(id: string) {
    this.store.remove(id);
    this.saver.delete(id);
  }

  /** Adds a new element on top, selects it, and records it (unless `record` is false). */
  add(draft: Draft, options: { record?: boolean; select?: boolean } = {}): BoardItem | null {
    if (!contentIsValid(draft)) return null;
    const now = new Date().toISOString();
    const item = {
      ...draft,
      ...keepOnBoard(draft),
      id: crypto.randomUUID(),
      z: this.store.topZ() + 1,
      createdBy: this.me,
      updatedBy: this.me,
      createdAt: now,
      updatedAt: now,
    } as BoardItem;
    this.store.put(item);
    this.saver.insert(item);
    if (options.record === false) this.unrecorded.add(item.id);
    else this.record({ type: "items", changes: [{ id: item.id, before: null, after: item }] });
    if (options.select !== false) this.select(item.id);
    return item;
  }

  /** A recorded change to one element (style, text, frame…). */
  change(id: string, patch: ItemPatch) {
    const before = this.store.get(id);
    if (!before) return;
    const next = { ...before, ...patch } as BoardItem;
    if (!contentIsValid(next)) return;
    const geometry = patch.x !== undefined || patch.width !== undefined ? keepOnBoard(next) : null;
    const applied = { ...patch, ...(geometry ?? {}) };
    this.patchLocal(id, applied);
    this.record({ type: "items", changes: [{ id, before, after: this.store.get(id)! }] });
    this.saver.flushNow();
  }

  remove(id: string) {
    const before = this.store.get(id);
    if (!before) return;
    this.deleteLocal(id);
    if (this.unrecorded.delete(id)) return;
    this.record({ type: "items", changes: [{ id, before, after: null }] });
    this.saver.flushNow();
  }

  duplicate(id: string) {
    const source = this.store.get(id);
    if (!source) return;
    const draft = {
      kind: source.kind,
      mediaAssetId: source.mediaAssetId,
      content: source.content,
      x: source.x + 36,
      y: source.y + 36,
      width: source.width,
      height: source.height,
      rotation: source.rotation,
    } as Draft;
    this.add(draft);
  }

  arrange(id: string, how: Arrange) {
    const ordered = this.store.all().map((item) => ({ id: item.id, z: item.z }));
    const z = arrangedZ(id, ordered, how);
    if (z !== null) this.change(id, { z });
  }

  setBackground(background: Background) {
    const before = this.store.ui.background;
    if (before === background) return;
    this.applyBackground(background);
    this.record({ type: "background", before, after: background });
  }

  private applyBackground(background: Background) {
    this.store.setUi({ background });
    this.saver.setBackground(background);
  }

  /* ------------------------------------------------------------ selection */

  select(id: string | null) {
    if (this.store.ui.editingId && this.store.ui.editingId !== id) this.finishEditing();
    if (this.store.ui.selectedId === id) return;
    this.store.setUi({ selectedId: id });
    this.backend.setPresence(id);
  }

  startEditing(id: string) {
    const item = this.store.get(id);
    if (!item || (item.kind !== "text" && item.kind !== "note" && item.kind !== "photo")) return;
    if (item.kind === "photo" && item.content.frame !== "polaroid") return;
    this.store.setUi({ selectedId: id, editingId: id, tool: "select" });
    this.backend.setPresence(id);
  }

  /** Stops editing; the editor component commits its text first (commitText). */
  finishEditing() {
    if (this.store.ui.editingId) this.store.setUi({ editingId: null });
  }

  /**
   * Saves what was typed, and the box's `height` if it changed from
   * `savedHeight`. An empty new text element is simply dropped.
   */
  commitText(id: string, text: string, height?: number, savedHeight?: number) {
    let item = this.store.get(id);
    if (!item) return;
    // The box grew on this screen while it was written on. Measure the change from
    // the height that is stored, or the new one would look like no change at all.
    if (savedHeight !== undefined && savedHeight !== item.height) {
      item = { ...item, height: savedHeight };
      this.store.put(item);
    }
    const fresh = this.unrecorded.has(id);
    if (item.kind === "photo") {
      const caption = text.trim().slice(0, 200);
      if ((item.content.caption ?? "") !== caption) this.change(id, { content: { ...item.content, caption } });
      return;
    }
    if (item.kind !== "text" && item.kind !== "note") return;
    if (item.kind === "text" && text.trim() === "") {
      if (fresh) {
        this.unrecorded.delete(id);
        this.deleteLocal(id);
      } else {
        this.remove(id);
      }
      return;
    }
    if (text.length > 2000) {
      this.notify({ type: "tooLong" });
      text = text.slice(0, 2000);
    }
    const patch: ItemPatch = {};
    if (text !== item.content.text) patch.content = { ...item.content, text };
    if (height !== undefined && Math.abs(height - item.height) > 1) patch.height = Math.max(MIN_ITEM_SIZE, height);
    if (fresh) {
      this.unrecorded.delete(id);
      this.patchLocal(id, patch);
      this.record({ type: "items", changes: [{ id, before: null, after: this.store.get(id)! }] });
      this.saver.flushNow();
    } else if (Object.keys(patch).length > 0) {
      this.change(id, patch);
    }
  }

  /* ------------------------------------------------------------- gestures */

  /** A move, resize or rotate begins: the element as it was is kept for undo. */
  beginGesture(id: string) {
    const start = this.store.get(id);
    if (start) this.gesture = { id, start, lastLive: 0 };
  }

  /** Moves the element locally while the finger moves; the partner sees it live. */
  preview(id: string, geometry: Geometry, content?: BoardItem["content"]) {
    const current = this.store.get(id);
    if (!current) return;
    const g = keepOnBoard(geometry);
    this.store.put({ ...current, ...g, ...(content ? { content } : {}) } as BoardItem);
    if (this.gesture?.id === id) {
      const now = performance.now();
      if (now - this.gesture.lastLive >= LIVE_INTERVAL_MS) {
        this.gesture.lastLive = now;
        this.backend.sendLive({ type: "move", id, g });
      }
    }
  }

  endGesture() {
    const gesture = this.gesture;
    this.gesture = null;
    if (!gesture) return;
    const after = this.store.get(gesture.id);
    this.backend.sendLive({ type: "end", id: gesture.id });
    if (!after) return;
    const patch = diff(gesture.start, after);
    if (Object.keys(patch).length === 0) return;
    this.saver.patch(gesture.id, patch);
    this.record({ type: "items", changes: [{ id: gesture.id, before: gesture.start, after }] });
    this.saver.flushNow();
  }

  /* -------------------------------------------------------------- drawing */

  addStroke(points: Point[]) {
    const { color, size } = this.store.ui.pen;
    const drawing = strokeToDrawing(points, size);
    if (!drawing) {
      this.notify({ type: "tooLong" });
      return;
    }
    this.add(
      {
        kind: "drawing",
        mediaAssetId: null,
        ...drawing.geometry,
        content: { points: drawing.points, w0: drawing.w0, h0: drawing.h0, color, size },
      },
      { select: false },
    );
  }

  beginErasing() {
    this.erased = [];
  }

  /** Removes drawings the eraser touches (one undo step per gesture). */
  eraseAt(point: Point, radius: number) {
    for (const item of this.store.all()) {
      if (item.kind !== "drawing") continue;
      if (eraserHits(item, item.content, point, radius)) {
        this.erased?.push(item);
        this.deleteLocal(item.id);
      }
    }
  }

  endErasing() {
    const erased = this.erased;
    this.erased = null;
    if (!erased || erased.length === 0) return;
    this.record({ type: "items", changes: erased.map((item) => ({ id: item.id, before: item, after: null })) });
    this.saver.flushNow();
  }

  /* --------------------------------------------------------------- photos */

  /** Prepares, uploads and pins photos, starting at `at` (or the middle of the screen). */
  async addPhotos(files: File[], at?: Point) {
    const origin = at ?? this.camera.centerPoint();
    await Promise.all(
      files.map(async (file, index) => {
        const spot = { x: origin.x + index * 48, y: origin.y + index * 40 };
        if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) {
          this.notify({ type: "uploadFailed", name: file.name, error: "notImage" });
          return;
        }
        const prepared = await prepareFile(file);
        if (!prepared.ok) {
          this.notify({ type: "uploadFailed", name: file.name, error: prepared.error });
          return;
        }
        if (prepared.value.isVideo) {
          URL.revokeObjectURL(prepared.value.previewUrl);
          this.notify({ type: "uploadFailed", name: file.name, error: "notImage" });
          return;
        }
        const aspect = (prepared.value.width ?? 4) / (prepared.value.height ?? 3);
        const width = PHOTO_WIDTH;
        const height = photoHeight(width, aspect, "polaroid");
        const geometry = keepOnBoard({ x: spot.x - width / 2, y: spot.y - height / 2, width, height, rotation: tilt(5) });
        const upload: Upload = { id: crypto.randomUUID(), ...geometry, progress: 0, preview: prepared.value.previewUrl, aspect };
        this.store.setUploads([...this.store.uploads, upload]);
        const setProgress = (progress: number) =>
          this.store.setUploads(this.store.uploads.map((u) => (u.id === upload.id ? { ...u, progress } : u)));

        const result = await this.backend.addPhoto(
          prepared.value,
          { id: upload.id, ...geometry, z: this.store.topZ() + 1, content: { frame: "polaroid", aspect } },
          setProgress,
        );
        this.store.setUploads(this.store.uploads.filter((u) => u.id !== upload.id));
        if (!result.ok) {
          URL.revokeObjectURL(prepared.value.previewUrl);
          this.notify({ type: "uploadFailed", name: file.name, error: result.error });
          return;
        }
        this.store.setMedia({ [result.media.assetId]: result.media.entry });
        this.store.put(result.item);
        this.record({ type: "items", changes: [{ id: result.item.id, before: null, after: result.item }] });
        this.select(result.item.id);
        // Keep the local preview briefly so the photo doesn't flash while the signed copy loads.
        setTimeout(() => URL.revokeObjectURL(prepared.value.previewUrl), 30_000);
      }),
    );
  }

  /* ------------------------------------------------------------- remote */

  private receive(item: BoardItem) {
    if (this.saver.isPending(item.id) || this.gesture?.id === item.id || this.store.ui.editingId === item.id) return;
    this.store.put(item);
    this.store.setLive(item.id, null);
    if (item.kind === "photo" && !this.store.media.has(item.mediaAssetId)) void this.sign([item.mediaAssetId]);
  }

  private receiveLive(message: LiveMessage) {
    if (this.gesture?.id === message.id) return;
    this.store.setLive(message.id, message.type === "move" ? message.g : null);
  }

  private scheduleResync(delay = 600) {
    clearTimeout(this.resyncTimer);
    this.resyncTimer = setTimeout(() => void this.resync(), delay);
  }

  /** Re-reads the board and takes the stored version of everything not waiting to be saved. */
  async resync() {
    const stored = await this.backend.load();
    if (!stored) return;
    const ids = new Set(stored.items.map((item) => item.id));
    for (const item of stored.items) this.receive(item);
    for (const id of this.store.order()) {
      if (!ids.has(id) && !this.saver.isPending(id) && this.gesture?.id !== id) this.store.remove(id);
    }
    if (!this.saver.busy) this.store.setUi({ background: stored.background });
    this.signMissing();
  }

  /* ---------------------------------------------------------- photo links */

  private assetIds(): string[] {
    return [
      ...new Set(
        this.store
          .all()
          .flatMap((item) => (item.kind === "photo" ? [item.mediaAssetId] : [])),
      ),
    ];
  }

  private signMissing() {
    const missing = this.assetIds().filter((id) => !this.store.media.has(id));
    if (missing.length) void this.sign(missing);
  }

  private resignExpiring() {
    const soon = Date.now() + RESIGN_BEFORE_MS;
    const due = this.assetIds().filter((id) => (this.store.media.get(id)?.expiresAt ?? 0) < soon);
    if (due.length) void this.sign(due);
  }

  /** A photo failed to load: its link may have lapsed. */
  refreshMedia(assetId: string) {
    void this.sign([assetId]);
  }

  private async sign(ids: string[]) {
    const todo = ids.filter((id) => !this.signing.has(id));
    if (todo.length === 0) return;
    todo.forEach((id) => this.signing.add(id));
    try {
      this.store.setMedia(await this.backend.signMedia(todo));
    } finally {
      todo.forEach((id) => this.signing.delete(id));
    }
  }

  /* -------------------------------------------------------------- helpers */

  /** Where a new element of this size goes: the middle of the screen, slightly askew. */
  placeAtCenter(width: number, height: number, rotation = tilt()): Geometry {
    // Before the viewport has been measured, the middle of the board.
    const c = this.camera.measured ? this.camera.centerPoint() : { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 };
    const jitter = () => Math.round((Math.random() * 2 - 1) * 40);
    return keepOnBoard({ x: c.x - width / 2 + jitter(), y: c.y - height / 2 + jitter(), width, height, rotation });
  }

  centerOf(id: string): Point | null {
    const item = this.store.get(id);
    return item ? center(item) : null;
  }
}
