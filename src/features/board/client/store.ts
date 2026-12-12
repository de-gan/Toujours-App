"use client";

/**
 * The board's state on this device, outside React so a drag touches one
 * element and not the whole tree. Components read it through the hooks at
 * the bottom (useSyncExternalStore); each subscribes only to what it shows.
 *
 * Snapshots are immutable: a change replaces the object, so React's identity
 * check is enough.
 */
import { useSyncExternalStore } from "react";
import type { MediaUrls } from "@/features/media/types";
import { BRUSH_SIZES, INKS, type Background } from "../constants";
import type { BoardItem, Geometry } from "../model";

export type Tool = "select" | "pen" | "eraser";
export type SaveStatus = "saved" | "saving" | "offline" | "failed";

export type Ui = {
  tool: Tool;
  selectedId: string | null;
  editingId: string | null;
  pen: { color: string; size: number };
  background: Background;
};

/** A photo on its way up: shown where it will land, with its progress. */
export type Upload = Geometry & { id: string; progress: number; preview: string; aspect: number };

export type MediaEntry = { urls: MediaUrls; expiresAt: number };

/** Who else is on the board, and what they have selected. */
export type Peer = { userId: string; selected: string | null };

type Listener = () => void;

export class BoardStore {
  private items = new Map<string, BoardItem>();
  private orderCache: readonly string[] = [];
  private listeners = new Map<string, Set<Listener>>();

  ui: Ui;
  media: ReadonlyMap<string, MediaEntry> = new Map();
  uploads: readonly Upload[] = [];
  live: ReadonlyMap<string, Geometry> = new Map();
  peers: readonly Peer[] = [];
  status: SaveStatus = "saved";
  canUndo = false;
  canRedo = false;

  constructor(items: readonly BoardItem[], background: Background) {
    for (const item of items) this.items.set(item.id, item);
    this.reorder();
    this.ui = {
      tool: "select",
      selectedId: null,
      editingId: null,
      pen: { color: INKS[1], size: BRUSH_SIZES[1] },
      background,
    };
  }

  /* -------------------------------------------------------- subscriptions */

  subscribe(key: string, listener: Listener): () => void {
    let set = this.listeners.get(key);
    if (!set) this.listeners.set(key, (set = new Set()));
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }

  emit(key: string) {
    this.listeners.get(key)?.forEach((listener) => listener());
  }

  /* ---------------------------------------------------------------- items */

  get(id: string): BoardItem | undefined {
    return this.items.get(id);
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  all(): BoardItem[] {
    return this.orderCache.map((id) => this.items.get(id)!).filter(Boolean);
  }

  /** Ids from the bottom layer to the top. */
  order(): readonly string[] {
    return this.orderCache;
  }

  topZ(): number {
    const last = this.orderCache.at(-1);
    return last ? this.items.get(last)!.z : 0;
  }

  put(item: BoardItem) {
    const before = this.items.get(item.id);
    this.items.set(item.id, item);
    this.emit(`item:${item.id}`);
    if (!before || before.z !== item.z) this.reorder();
  }

  remove(id: string) {
    if (!this.items.delete(id)) return;
    this.emit(`item:${id}`);
    this.reorder();
    if (this.ui.selectedId === id || this.ui.editingId === id) {
      this.setUi({
        selectedId: this.ui.selectedId === id ? null : this.ui.selectedId,
        editingId: this.ui.editingId === id ? null : this.ui.editingId,
      });
    }
  }

  private reorder() {
    this.orderCache = [...this.items.values()]
      .sort((a, b) => a.z - b.z || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1))
      .map((item) => item.id);
    this.emit("order");
  }

  /* ------------------------------------------------------------ the rest */

  setUi(patch: Partial<Ui>) {
    this.ui = { ...this.ui, ...patch };
    this.emit("ui");
  }

  setMedia(entries: Record<string, MediaEntry>) {
    if (Object.keys(entries).length === 0) return;
    this.media = new Map([...this.media, ...Object.entries(entries)]);
    this.emit("media");
  }

  setUploads(uploads: readonly Upload[]) {
    this.uploads = uploads;
    this.emit("uploads");
  }

  setLive(id: string, geometry: Geometry | null) {
    const next = new Map(this.live);
    if (geometry) next.set(id, geometry);
    else next.delete(id);
    this.live = next;
    this.emit(`live:${id}`);
  }

  setPeers(peers: readonly Peer[]) {
    this.peers = peers;
    this.emit("peers");
  }

  setStatus(status: SaveStatus) {
    if (this.status === status) return;
    this.status = status;
    this.emit("status");
  }

  setHistory(canUndo: boolean, canRedo: boolean) {
    if (this.canUndo === canUndo && this.canRedo === canRedo) return;
    this.canUndo = canUndo;
    this.canRedo = canRedo;
    this.emit("history");
  }
}

/* ------------------------------------------------------------------ hooks */

function useStore<T>(store: BoardStore, key: string, read: () => T): T {
  return useSyncExternalStore(
    (listener) => store.subscribe(key, listener),
    read,
    read,
  );
}

export const useItem = (store: BoardStore, id: string) => useStore(store, `item:${id}`, () => store.get(id));
export const useOrder = (store: BoardStore) => useStore(store, "order", () => store.order());
export const useUi = (store: BoardStore) => useStore(store, "ui", () => store.ui);
export const useMedia = (store: BoardStore) => useStore(store, "media", () => store.media);
export const useUploads = (store: BoardStore) => useStore(store, "uploads", () => store.uploads);
export const useLive = (store: BoardStore, id: string) => useStore(store, `live:${id}`, () => store.live.get(id));
export const usePeers = (store: BoardStore) => useStore(store, "peers", () => store.peers);
export const useStatus = (store: BoardStore) => useStore(store, "status", () => store.status);
export function useHistoryState(store: BoardStore) {
  const canUndo = useStore(store, "history", () => store.canUndo);
  const canRedo = useStore(store, "history", () => store.canRedo);
  return { canUndo, canRedo };
}
