"use client";

/**
 * An in-memory board for the development style guide (/design/board): the
 * real editor, toolbar and gestures without an account or a database.
 * Nothing persists past the page; photos stay as local previews.
 */
import type { PreparedFile } from "@/features/media/client/prepare";
import type { Background } from "../constants";
import type { BoardItem, ItemPatch } from "../model";
import type { BoardBackend, PhotoPlacement, SaveResult, UploadResult } from "./backend";

const ok: SaveResult = { ok: true };
const later = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

export class MemoryBoardBackend implements BoardBackend {
  readonly userId = "00000000-0000-4000-8000-000000000001";
  private items = new Map<string, BoardItem>();
  private background: Background = "cork";

  async insert(item: BoardItem) {
    await later();
    this.items.set(item.id, item);
    return ok;
  }

  async update(id: string, patch: ItemPatch) {
    await later();
    const item = this.items.get(id);
    if (!item) return { ok: false, retry: false } as const;
    this.items.set(id, { ...item, ...patch } as BoardItem);
    return ok;
  }

  async remove(id: string) {
    await later();
    this.items.delete(id);
    return ok;
  }

  async setBackground(background: Background) {
    await later();
    this.background = background;
    return ok;
  }

  async addPhoto(file: PreparedFile, placement: PhotoPlacement, onProgress: (f: number) => void): Promise<UploadResult> {
    for (const step of [0.25, 0.5, 0.75, 1]) {
      await later(120);
      onProgress(step);
    }
    const now = new Date().toISOString();
    const assetId = crypto.randomUUID();
    const preview = URL.createObjectURL(file.derivatives.display?.blob ?? file.file);
    const item: BoardItem = {
      ...placement,
      kind: "photo",
      mediaAssetId: assetId,
      createdBy: this.userId,
      updatedBy: this.userId,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(item.id, item);
    return {
      ok: true,
      item,
      media: { assetId, entry: { urls: { thumb: preview, display: preview }, expiresAt: Date.now() + 3_600_000 } },
    };
  }

  async signMedia() {
    return {};
  }

  async load() {
    return { items: [...this.items.values()], background: this.background };
  }

  connect() {
    return () => {};
  }

  sendLive() {}

  setPresence() {}
}
