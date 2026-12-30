/**
 * The demo's sums: a day on the calendar → watered days → Dewdrops left.
 * A purchase remembers the watered day it was made on, so sliding back in
 * time takes it out of the picture and gives its Dewdrops back.
 */
export type Bought = { id: string; /** Watered days when it was bought. */ at: number; /** Index into its places. */ spot: number; /** Put away: owned, but not in the picture. */ away: boolean };
export type Price = (id: string) => number;

/** How many days out of every seven the tree is watered. */
export const PACES = [7, 5, 3] as const;

/** Watered days after `days` nights: spread evenly, never more than one a day. */
export const wateredBy = (days: number, pace: number) => Math.floor((days * pace) / 7);
/** The first day on which that many have been watered. */
export const dayOf = (watered: number, pace: number) => Math.ceil((watered * 7) / pace);

export const balanceAt = (watered: number, bought: readonly Bought[], price: Price) =>
  watered - bought.reduce((sum, b) => sum + (b.at <= watered ? price(b.id) : 0), 0);

/** Affordable now, without leaving a later purchase unpaid for. */
export const canBuy = (id: string, watered: number, bought: readonly Bought[], price: Price) =>
  !bought.some((b) => b.id === id) &&
  [watered, ...bought.map((b) => b.at).filter((at) => at > watered)].every((at) => balanceAt(at, bought, price) >= price(id));
