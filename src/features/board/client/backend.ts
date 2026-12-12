"use client";

/**
 * What the board needs from the outside world. The app uses the Supabase
 * backend (persistent, shared, under RLS); the development style guide uses
 * an in-memory one to exercise the same editor without an account.
 */
import type { PreparedFile } from "@/features/media/client/prepare";
import type { Background } from "../constants";
import type { BoardItem, Geometry, ItemPatch, PhotoContent } from "../model";
import type { MediaEntry, Peer } from "./store";

/** `retry`: worth trying again (network). Otherwise the change was refused. */
export type SaveResult = { ok: true } | { ok: false; retry: boolean };

export type LiveMessage = { type: "move"; id: string; g: Geometry } | { type: "end"; id: string };

export type RemoteHandlers = {
  /** A row was added or changed by someone (possibly this device's own echo). */
  onItem: (item: BoardItem) => void;
  onItemDeleted: (id: string) => void;
  onBackground: (background: Background) => void;
  /** A drag in progress on the partner's screen. */
  onLive: (message: LiveMessage) => void;
  onPeers: (peers: Peer[]) => void;
  /** The connection came back after a drop: re-read to catch up. */
  onResync: () => void;
};

export type PhotoPlacement = Geometry & { id: string; z: number; content: PhotoContent };

export type UploadResult =
  | { ok: true; item: BoardItem; media: { assetId: string; entry: MediaEntry } }
  | { ok: false; error: UploadErrorKey };

export type UploadErrorKey =
  | "unsupportedType"
  | "fileTooLarge"
  | "unreadable"
  | "network"
  | "invalidFile"
  | "uploadMissing"
  | "notAllowed"
  | "failed";

export interface BoardBackend {
  readonly userId: string;
  insert(item: BoardItem): Promise<SaveResult>;
  update(id: string, patch: ItemPatch): Promise<SaveResult>;
  remove(id: string): Promise<SaveResult>;
  setBackground(background: Background): Promise<SaveResult>;
  /** Uploads a prepared photo and pins it as `placement` in one step. */
  addPhoto(file: PreparedFile, placement: PhotoPlacement, onProgress: (fraction: number) => void): Promise<UploadResult>;
  /** Fresh signed URLs for these media assets. */
  signMedia(assetIds: string[]): Promise<Record<string, MediaEntry>>;
  /** The board as stored now. */
  load(): Promise<{ items: BoardItem[]; background: Background } | null>;
  connect(handlers: RemoteHandlers): () => void;
  sendLive(message: LiveMessage): void;
  setPresence(selected: string | null): void;
}
