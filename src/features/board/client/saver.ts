"use client";

/**
 * Sends this device's changes, in order, without losing any.
 *
 * - One queue per element: its changes go one at a time, in the order they
 *   were made (an element is created before it is moved, moved before it is
 *   deleted). Different elements save in parallel.
 * - Consecutive changes to the same element are merged before sending, so a
 *   burst of edits is one request.
 * - Network failures are retried with backoff (and at once when the browser
 *   says it's back online). A change the database refuses is dropped and
 *   reported, so the editor can put the element back as it is stored.
 */
import type { Background } from "../constants";
import type { BoardItem, ItemPatch } from "../model";
import type { BoardBackend, SaveResult } from "./backend";
import type { SaveStatus } from "./store";

type Op = { type: "insert"; item: BoardItem } | { type: "patch"; patch: ItemPatch } | { type: "delete" };

const FLUSH_DELAY_MS = 120;
const MAX_RETRY_MS = 30_000;

export class Saver {
  private queues = new Map<string, Op[]>();
  private sending = new Map<string, Op>();
  private background: { value: Background; sending: boolean; queued: Background | null } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private retryDelay = 0;
  private waitingToRetry = false;
  private disposed = false;

  constructor(
    private backend: BoardBackend,
    private events: {
      onStatus: (status: SaveStatus) => void;
      /** The database refused a change to this element. */
      onRefused: (id: string) => void;
      onBackgroundRefused: () => void;
    },
  ) {
    if (typeof window !== "undefined") window.addEventListener("online", this.onOnline);
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    if (typeof window !== "undefined") window.removeEventListener("online", this.onOnline);
  }

  private onOnline = () => {
    if (!this.waitingToRetry) return;
    this.retryDelay = 0;
    this.schedule(0);
  };

  /** Anything not yet confirmed by the database (for leave warnings and echo checks). */
  get busy(): boolean {
    return this.queues.size > 0 || this.sending.size > 0 || this.background !== null;
  }

  isPending(id: string): boolean {
    return this.queues.has(id) || this.sending.has(id);
  }

  insert(item: BoardItem) {
    this.push(item.id, { type: "insert", item });
  }

  patch(id: string, patch: ItemPatch) {
    this.push(id, { type: "patch", patch });
  }

  delete(id: string) {
    this.push(id, { type: "delete" });
  }

  setBackground(value: Background) {
    if (this.background?.sending) this.background.queued = value;
    else this.background = { value, sending: false, queued: null };
    this.schedule();
  }

  private push(id: string, op: Op) {
    const queue = this.queues.get(id) ?? [];
    const tail = queue.at(-1);
    if (tail && op.type === "patch" && tail.type === "patch") {
      queue[queue.length - 1] = { type: "patch", patch: { ...tail.patch, ...op.patch } };
    } else if (tail && op.type === "patch" && tail.type === "insert") {
      queue[queue.length - 1] = { type: "insert", item: { ...tail.item, ...op.patch } as BoardItem };
    } else if (tail && op.type === "delete" && tail.type === "insert" && queue.length === 1 && !this.sending.has(id)) {
      // Created and removed before it was ever sent: nothing to do.
      this.queues.delete(id);
      this.report();
      return;
    } else if (tail && op.type === "delete" && tail.type === "patch") {
      queue[queue.length - 1] = op;
    } else {
      queue.push(op);
    }
    this.queues.set(id, queue);
    this.schedule();
  }

  private schedule(delay = FLUSH_DELAY_MS) {
    if (this.disposed) return;
    this.report();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  /** Sends what's waiting now (e.g. on drop, so the partner sees it sooner). */
  flushNow() {
    if (this.waitingToRetry) return;
    clearTimeout(this.timer);
    void this.flush();
  }

  private async flush() {
    this.waitingToRetry = false;
    const work: Promise<void>[] = [];
    for (const [id, queue] of this.queues) {
      if (this.sending.has(id) || queue.length === 0) continue;
      const op = queue.shift()!;
      if (queue.length === 0) this.queues.delete(id);
      this.sending.set(id, op);
      work.push(this.send(id, op));
    }
    if (this.background && !this.background.sending) work.push(this.sendBackground());
    this.report();
    await Promise.all(work);
  }

  private async send(id: string, op: Op) {
    let result: SaveResult;
    try {
      result =
        op.type === "insert"
          ? await this.backend.insert(op.item)
          : op.type === "patch"
            ? await this.backend.update(id, op.patch)
            : await this.backend.remove(id);
    } catch {
      result = { ok: false, retry: true };
    }
    this.sending.delete(id);
    if (result.ok) {
      this.retryDelay = 0;
      if (this.queues.has(id)) this.schedule(0);
    } else if (result.retry) {
      this.queues.set(id, [op, ...(this.queues.get(id) ?? [])]);
      this.backoff();
    } else {
      this.queues.delete(id);
      this.events.onRefused(id);
    }
    this.report();
  }

  private async sendBackground() {
    const slot = this.background!;
    slot.sending = true;
    let result: SaveResult;
    try {
      result = await this.backend.setBackground(slot.value);
    } catch {
      result = { ok: false, retry: true };
    }
    slot.sending = false;
    if (result.ok || !result.retry) {
      if (!result.ok) this.events.onBackgroundRefused();
      this.background = slot.queued ? { value: slot.queued, sending: false, queued: null } : null;
      if (this.background) this.schedule(0);
    } else {
      if (slot.queued) slot.value = slot.queued;
      slot.queued = null;
      this.backoff();
    }
    this.report();
  }

  private backoff() {
    this.retryDelay = Math.min(MAX_RETRY_MS, this.retryDelay ? this.retryDelay * 2 : 1000);
    this.waitingToRetry = true;
    this.events.onStatus("offline");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.retryDelay);
  }

  private report() {
    if (this.waitingToRetry) return this.events.onStatus("offline");
    this.events.onStatus(this.busy ? "saving" : "saved");
  }
}
