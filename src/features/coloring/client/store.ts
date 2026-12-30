/**
 * One colouring on this device: what is filled, the chosen colour, undo, and
 * saving. The picture listens to `onPaint` and changes only the areas that
 * changed; React components read small snapshots with `useColoring`.
 *
 * Saving: fills are gathered for a moment and sent together. What isn't
 * confirmed yet is also kept on the device, so closing the app loses
 * nothing. A server state never takes away fills that are still on their way.
 */
import type { FillInput } from "../schemas";
import type { ColoringResult, Page, WorkState } from "../types";

export type Backend = {
  save: (input: FillInput) => Promise<ColoringResult<WorkState>>;
  read: (id: string) => Promise<ColoringResult<WorkState>>;
};

export type Snapshot = {
  /** Index into the palette; null once every colour is done. */
  color: number | null;
  /** Areas left to fill, per colour. */
  left: readonly number[];
  filled: number;
  total: number;
  canUndo: boolean;
  shared: boolean;
  completedAt: string | null;
  /** The server knows it is finished: what that opens (the partner's photo) can be read. */
  confirmed: boolean;
  saving: "saved" | "saving" | "offline";
  /** The work was removed, or is no longer shared with this person. */
  gone: boolean;
};

export type Paint = { areas: number[]; by: "me" | "other" | "reset" };

const SAVE_AFTER = 900;
const RETRY_AFTER = 5000;
const keepKey = (id: string) => `toujours:coloring:${id}`;

export class ColoringStore {
  readonly id: string;
  private filled: Set<number>;
  private round: number;
  private version: number;
  private adding = new Set<number>();
  private removing = new Set<number>();
  private sending: FillInput | null = null;
  private history: number[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private painters = new Set<(paint: Paint) => void>();
  snapshot: Snapshot;

  readonly page: Page;
  private readonly backend: Backend;

  constructor(page: Page, state: WorkState, backend: Backend) {
    this.page = page;
    this.backend = backend;
    this.id = state.id;
    this.filled = new Set(state.filled);
    this.round = state.round;
    this.version = state.version;
    this.snapshot = {
      color: null, left: [], filled: 0, total: page.regions.length, canUndo: false,
      shared: state.shared, completedAt: state.completedAt, confirmed: state.completedAt !== null, saving: "saved", gone: false,
    };
    this.update({});
    this.update({ color: this.nextColor(-1) });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  onPaint(painter: (paint: Paint) => void) {
    this.painters.add(painter);
    return () => void this.painters.delete(painter);
  }

  private update(change: Partial<Snapshot>) {
    const left = this.page.palette.map(() => 0);
    this.page.regions.forEach((region, i) => {
      if (!this.filled.has(i)) left[region.c]++;
    });
    this.snapshot = { ...this.snapshot, left, filled: this.filled.size, canUndo: this.history.length > 0, ...change };
    this.listeners.forEach((listener) => listener());
  }
  private paint(areas: number[], by: Paint["by"]) {
    if (areas.length) this.painters.forEach((painter) => painter({ areas, by }));
  }

  isFilled = (area: number) => this.filled.has(area);

  /** The next colour with something left to fill, after `from`. */
  private nextColor(from: number): number | null {
    const { left } = this.snapshot;
    for (let step = 1; step <= left.length; step++) {
      const color = (from + step) % left.length;
      if (left[color] > 0) return color;
    }
    return null;
  }

  choose(color: number) {
    this.update({ color });
  }

  /** The largest area left in the chosen colour: where to look next. */
  findNext(): number | null {
    let best: number | null = null;
    this.page.regions.forEach((region, i) => {
      if (region.c !== this.snapshot.color || this.filled.has(i)) return;
      if (best === null || region.r > this.page.regions[best].r) best = i;
    });
    return best;
  }

  /** Fills an area with the chosen colour, if it is the right one. */
  fill(area: number): boolean {
    const region = this.page.regions[area];
    if (!region || this.snapshot.completedAt || this.filled.has(area) || region.c !== this.snapshot.color) return false;
    this.filled.add(area);
    this.history.push(area);
    if (!this.removing.delete(area)) this.adding.add(area);
    this.update({});
    if (this.snapshot.left[region.c] === 0) this.update({ color: this.nextColor(region.c) });
    const finished = this.filled.size === this.page.regions.length;
    this.paint([area], "me");
    if (finished) this.update({ completedAt: new Date().toISOString(), canUndo: false });
    this.schedule(finished ? 0 : SAVE_AFTER);
    return true;
  }

  /** Takes back my last fill, never my partner's. */
  undo() {
    const area = this.history.pop();
    if (area === undefined || this.snapshot.completedAt) return;
    this.filled.delete(area);
    if (!this.adding.delete(area)) this.removing.add(area);
    this.update({ color: this.page.regions[area].c });
    this.paint([area], "me");
    this.schedule(SAVE_AFTER);
  }

  /* ------------------------------------------------------------- saving */

  private schedule(delay: number) {
    this.keep();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  /** What isn't confirmed yet, kept on the device in case the page closes. */
  private keep() {
    try {
      const add = [...this.adding, ...(this.sending?.add ?? [])];
      const remove = [...this.removing, ...(this.sending?.remove ?? [])];
      if (add.length || remove.length) localStorage.setItem(keepKey(this.id), JSON.stringify({ round: this.round, add, remove }));
      else localStorage.removeItem(keepKey(this.id));
    } catch {
      // Private browsing or full storage: saving to the server still works.
    }
  }

  /** Picks up fills that a closed page never got to send. */
  resume() {
    try {
      const kept = JSON.parse(localStorage.getItem(keepKey(this.id)) ?? "null") as { round: number; add: number[]; remove: number[] } | null;
      if (!kept || kept.round !== this.round || this.snapshot.completedAt) return this.keep();
      const valid = (area: number) => Number.isInteger(area) && area >= 0 && area < this.page.regions.length;
      const added = kept.add.filter((area) => valid(area) && !this.filled.has(area));
      const removed = kept.remove.filter((area) => valid(area) && this.filled.has(area));
      added.forEach((area) => { this.filled.add(area); this.adding.add(area); });
      removed.forEach((area) => { this.filled.delete(area); this.removing.add(area); });
      if (!added.length && !removed.length) return this.keep();
      this.update({});
      if (this.snapshot.color === null || this.snapshot.left[this.snapshot.color] === 0) this.update({ color: this.nextColor(-1) });
      this.paint([...added, ...removed], "other");
      this.schedule(0);
    } catch {
      // Unreadable: the server's copy stands.
    }
  }

  flush = async (): Promise<void> => {
    clearTimeout(this.timer);
    if (this.sending || this.snapshot.gone || (!this.adding.size && !this.removing.size)) return;
    const input: FillInput = { id: this.id, round: this.round, add: [...this.adding], remove: [...this.removing] };
    this.sending = input;
    this.adding.clear();
    this.removing.clear();
    this.update({ saving: "saving" });

    const result = await this.backend.save(input).catch(() => null);
    this.sending = null;
    if (result?.ok) {
      this.receive(result.data);
      this.keep();
      if (this.adding.size || this.removing.size) this.schedule(SAVE_AFTER);
      else this.update({ saving: "saved" });
      return;
    }
    if (result && result.error === "notFound") return this.update({ gone: true, saving: "saved" });
    // Not saved: put it back (unless undone or redone meanwhile) and try again.
    if (input.round === this.round) {
      input.add.forEach((area) => { if (!this.removing.delete(area)) this.adding.add(area); });
      input.remove.forEach((area) => { if (!this.adding.delete(area)) this.removing.add(area); });
    }
    this.update({ saving: "offline" });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), RETRY_AFTER);
  };

  /** Re-reads from the server: my partner changed something, or I'm back. */
  refresh = async (): Promise<void> => {
    const result = await this.backend.read(this.id).catch(() => null);
    if (result?.ok) this.receive(result.data);
    else if (result?.error === "notFound") this.update({ gone: true });
  };

  /** Takes in a newer server state, keeping fills that haven't arrived there yet. */
  receive(state: WorkState) {
    if (state.version < this.version) return;
    this.version = state.version;
    if (state.round !== this.round) {
      this.round = state.round;
      this.filled = new Set(state.filled);
      this.adding.clear();
      this.removing.clear();
      this.history = [];
      this.update({ shared: state.shared, completedAt: state.completedAt, confirmed: state.completedAt !== null });
      this.update({ color: this.nextColor(-1) });
      this.keep();
      this.paint(this.page.regions.map((_, i) => i), "reset");
      return;
    }
    const next = new Set(state.filled);
    for (const area of [...(this.sending?.add ?? []), ...this.adding]) next.add(area);
    for (const area of [...(this.sending?.remove ?? []), ...this.removing]) next.delete(area);
    if (state.completedAt) state.filled.forEach((area) => next.add(area));
    const changed = this.page.regions.map((_, i) => i).filter((i) => next.has(i) !== this.filled.has(i));
    this.filled = next;
    this.history = state.completedAt ? [] : this.history.filter((area) => next.has(area));
    const finishedHere = next.size === this.page.regions.length ? this.snapshot.completedAt : null;
    this.update({ shared: state.shared, completedAt: state.completedAt ?? finishedHere, confirmed: state.completedAt !== null });
    const { color, left } = this.snapshot;
    if (color === null || left[color] === 0) this.update({ color: this.nextColor(color ?? -1) });
    this.paint(changed, "other");
  }

  dispose() {
    clearTimeout(this.timer);
    void this.flush();
  }
}
