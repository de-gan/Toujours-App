/**
 * When a surprise is visible to the partner, mirroring the database rule
 * (public.surprise_is_open and list_wrapped_presents). The database enforces
 * it; this copy only lets the owner preview what the partner sees, and
 * labels each present in the owner's list.
 */
import type { Status } from "./types";

type Timing = { status: Status; publishAt: string; revealAt: string | null };

/**
 * - draft: only the owner sees it.
 * - waiting: ready, but not under the tree yet (publishAt in the future).
 * - locked: under the tree, wrapped until revealAt.
 * - open: can be opened.
 */
export type PresentPhase = "draft" | "waiting" | "locked" | "open";

export function presentPhase(present: Timing, now: number): PresentPhase {
  if (present.status !== "published") return "draft";
  if (Date.parse(present.publishAt) > now) return "waiting";
  if (present.revealAt && Date.parse(present.revealAt) > now) return "locked";
  return "open";
}

/** The experience is open to the partner. */
export function experienceOpen(experience: Pick<Timing, "status" | "publishAt">, now: number): boolean {
  return experience.status === "published" && Date.parse(experience.publishAt) <= now;
}

/** The next moment something changes for the viewer (a present appears or unlocks), if any. */
export function nextChange(moments: readonly (string | null)[], now: number): number | null {
  const future = moments.map((iso) => (iso ? Date.parse(iso) : NaN)).filter((time) => time > now);
  return future.length > 0 ? Math.min(...future) : null;
}
