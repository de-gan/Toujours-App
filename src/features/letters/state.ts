/**
 * Pure rules for a letter's state and for turning the composer's choices into
 * database values. Shared by the server (which decides) and tests. The
 * database's RLS is what actually keeps unpublished and locked words from the
 * recipient; these rules only describe the same states for the interface.
 */
import { SCHEDULE_GRACE_MS, type LetterType } from "./constants";
import type { LetterPhase } from "./types";

export type LetterTiming = {
  status: string;
  publishAt: string;
  unlockAt: string | null;
};

export function letterPhase({ status, publishAt, unlockAt }: LetterTiming, now: number): LetterPhase {
  if (status === "draft") return "draft";
  if (status === "archived") return "archived";
  if (Date.parse(publishAt) > now) return "scheduled";
  if (unlockAt && Date.parse(unlockAt) > now) return "locked";
  return "open";
}

/** Has the recipient been able to see this letter (as an envelope or more)? */
export const hasArrived = (phase: LetterPhase) => phase === "locked" || phase === "open";

export type Delivery = {
  status: "draft" | "scheduled" | "published";
  publishAt: string;
  unlockAt: string | null;
};

export type DeliveryError = "unlockRequired" | "unlockBeforeDelivery";

/**
 * Database values for a save.
 *
 * - draft: nothing is delivered; times are kept as chosen so the author can
 *   come back to them (publish_at is required by the table, so "now").
 * - send: a time in the future means "scheduled" (RLS keeps it from the
 *   recipient until then); otherwise it is delivered now. A letter that has
 *   already arrived keeps its original arrival time when edited.
 * - A letter for a future day ("scheduled" kind) must unlock after it
 *   arrives; other kinds are never locked.
 */
export function planDelivery(
  input: {
    intent: "draft" | "send";
    type: LetterType;
    publishAt: string | null;
    unlockAt: string | null;
  },
  existing: { publishAt: string; arrived: boolean } | null,
  now: number,
): Delivery | DeliveryError {
  const unlockAt = input.type === "scheduled" ? input.unlockAt : null;
  const chosen = input.publishAt ? Date.parse(input.publishAt) : null;

  if (input.intent === "draft") {
    const publishAt = new Date(chosen ?? now).toISOString();
    if (unlockAt && Date.parse(unlockAt) < Date.parse(publishAt)) return "unlockBeforeDelivery";
    return { status: "draft", publishAt, unlockAt };
  }

  let status: Delivery["status"];
  let publishAt: string;
  if (existing?.arrived) {
    status = "published";
    publishAt = existing.publishAt;
  } else if (chosen !== null && chosen > now + SCHEDULE_GRACE_MS) {
    status = "scheduled";
    publishAt = new Date(chosen).toISOString();
  } else {
    status = "published";
    publishAt = new Date(now).toISOString();
  }

  if (input.type === "scheduled") {
    if (!unlockAt) return "unlockRequired";
    const unlock = Date.parse(unlockAt);
    if (unlock <= Math.max(Date.parse(publishAt), existing?.arrived ? 0 : now)) return "unlockBeforeDelivery";
  }
  return { status, publishAt, unlockAt };
}
