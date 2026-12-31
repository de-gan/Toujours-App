import type { TreeError } from "./constants";
import type { TreeState } from "./model";

export type TreeResult = { ok: true; data: TreeState } | { ok: false; error: TreeError };
/** `granted`: this press was the day's one watering (false when your partner had just done it). */
export type WaterResult = { ok: true; data: TreeState; granted: boolean } | { ok: false; error: TreeError };

export type TreePerson = { id: string; name: string };
