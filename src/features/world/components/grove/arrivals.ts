"use client";

/**
 * What just arrived at the Heartwood: the milestones and the stage it
 * reached since this screen last saw it, whether by your own action or by a
 * live re-read after your partner's. The scene draws them growing in for a
 * moment, and the Grove says what came. Only a diff of the world store:
 * nothing is sent and nothing is written.
 *
 * The first state seen is the baseline (what is there when you arrive is
 * simply there). In preview, the design page can ask for some to arrive.
 */
import type { HeartwoodMilestoneId, HeartwoodStage } from "../../constants";
import type { WorldStore } from "../../client/store";
import type { WorldState } from "../../model";

export type Arrived = { fresh: ReadonlySet<HeartwoodMilestoneId>; grew: boolean; key: number };

type News = (milestones: HeartwoodMilestoneId[], stage: HeartwoodStage | null) => void;

const NOTHING: Arrived = { fresh: new Set(), grew: false, key: 0 };

/** How long an arrival is drawn as arriving (the CSS animations take less). */
const HOLD = 3_000;

export class Arrivals {
  private listeners = new Set<() => void>();
  private current: Arrived = NOTHING;
  private seen: Set<HeartwoodMilestoneId>;
  private stage: HeartwoodStage | null;
  private timer: number | null = null;

  private onNews: News = () => {};

  constructor(store: WorldStore, preview?: { fresh: HeartwoodMilestoneId[]; grew: boolean }) {
    const hw = store.state.heartwood;
    this.seen = new Set(hw?.milestones.map((m) => m.id) ?? []);
    this.stage = hw?.stage ?? null;
    if (preview && (preview.fresh.length || preview.grew)) this.current = { fresh: new Set(preview.fresh), grew: preview.grew, key: 1 };
  }

  /** Follows the store, saying what arrives through `onNews`; returns the unsubscribe. */
  follow(store: WorldStore, onNews: News) {
    this.onNews = onNews;
    const stop = store.subscribe(() => this.take(store.state));
    return () => {
      stop();
      this.onNews = () => {};
      if (this.timer !== null) window.clearTimeout(this.timer);
      this.timer = null;
    };
  }

  private take(state: WorldState) {
    const hw = state.heartwood;
    if (!hw) return;
    const fresh = hw.milestones.map((m) => m.id).filter((id) => !this.seen.has(id));
    const grew = this.stage !== null && hw.stage > this.stage;
    // The tree opening while you watch: everything there is new.
    const opened = this.stage === null;
    fresh.forEach((id) => this.seen.add(id));
    this.stage = hw.stage;
    if (!fresh.length && !grew && !opened) return;
    this.current = { fresh: new Set(fresh), grew: grew || opened, key: this.current.key + 1 };
    this.emit();
    this.onNews(opened ? [] : fresh, grew ? hw.stage : null);
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.current = { ...NOTHING, key: this.current.key };
      this.emit();
    }, HOLD);
  }

  private emit() {
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get = () => this.current;
  static none = () => NOTHING;
}
