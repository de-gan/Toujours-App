/** What the gallery shows about each illustration. The drawings load one at a time (server/illustrations.ts). */
import type { IllustrationId } from "../constants";
import stats from "./stats.json";

export type IllustrationStats = { w: number; h: number; regions: number; colors: number };

export const ILLUSTRATIONS: Record<IllustrationId, IllustrationStats> = stats;
export const illustrationThumb = (id: IllustrationId) => `/coloring/${id}.svg`;
