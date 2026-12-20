/**
 * The house as the page draws and explains it, worked out from the world the
 * database returned and the catalog. Nothing is decided here: what is done,
 * ready, open or available comes from the snapshot (house.progress,
 * house.available, house.rooms); this only groups it by room and category.
 */
import type { ProjectInfo, SurfaceKey, WorldCatalog } from "../catalog";
import type { FinishId, FinishSlot, HouseArea, HouseCategory, ProjectId, RoomId } from "../constants";
import type { WorldState } from "../model";

/** How a step stands for the two of you. */
export type StepStatus = "done" | "waiting" | "available" | "locked";

export type StepView = {
  project: ProjectInfo;
  status: StepStatus;
  by: string | null;
  at: string | null;
  readyAt: string | null;
};

/** What a room looks like right now: the highest ready step of each category, and its finishes. */
export type RoomLook = {
  room: RoomId;
  steps: Record<HouseCategory, number>;
  waiting: Record<HouseCategory, boolean>;
  finishes: Partial<Record<FinishSlot, FinishId>>;
  lampOn: boolean;
  fireUntil: string | null;
};

const CATEGORIES: HouseCategory[] = ["door", "floor", "walls", "window", "lighting", "details", "fixtures", "furniture"];

export function stepsOf(state: Pick<WorldState, "house">, catalog: WorldCatalog, area: HouseArea, category?: HouseCategory): StepView[] {
  const progress = new Map(state.house.progress.map((p) => [p.project, p]));
  const available = new Set(state.house.available);
  return catalog.projects
    .filter((p) => p.area === area && (!category || p.category === category))
    .sort((a, b) => (a.category === b.category ? a.step - b.step : a.sort - b.sort))
    .map((project) => {
      const done = progress.get(project.id);
      const status: StepStatus = done ? (done.ready ? "done" : "waiting") : available.has(project.id) ? "available" : "locked";
      return { project, status, by: done?.by ?? null, at: done?.at ?? null, readyAt: done?.ready_at ?? null };
    });
}

export function roomLook(state: Pick<WorldState, "house">, catalog: WorldCatalog, room: RoomId): RoomLook {
  const steps = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<HouseCategory, number>;
  const waiting = Object.fromEntries(CATEGORIES.map((c) => [c, false])) as Record<HouseCategory, boolean>;
  for (const step of stepsOf(state, catalog, room)) {
    const c = step.project.category;
    if (step.status === "done") steps[c] = Math.max(steps[c], step.project.step);
    if (step.status === "waiting") waiting[c] = true;
  }
  const finishes: Partial<Record<FinishSlot, FinishId>> = {};
  for (const f of state.house.finishes) if (f.room === room) finishes[f.slot] = f.id;
  const info = state.house.rooms.find((r) => r.id === room);
  return { room, steps, waiting, finishes, lampOn: info?.lamp_on ?? false, fireUntil: info?.fire_until ?? null };
}

/** Whether a room's surface (a finish slot, the lamp, the fire, the stove) has been restored. */
export function surfaceReady(state: Pick<WorldState, "house">, catalog: WorldCatalog, room: RoomId, surface: SurfaceKey): boolean {
  const project = catalog.roomById[room]?.surfaces[surface];
  return !!project && state.house.progress.some((p) => p.project === project && p.ready);
}

/** The step that opens a surface. */
export function surfaceProject(catalog: WorldCatalog, room: RoomId, surface: SurfaceKey): ProjectId | null {
  return catalog.roomById[room]?.surfaces[surface] ?? null;
}

export const isBurning = (fireUntil: string | null, now: number) => !!fireUntil && new Date(fireUntil).getTime() > now;

/** Done (and ready) out of all, for a room or the outside. */
export function areaCount(state: Pick<WorldState, "house">, catalog: WorldCatalog, area: HouseArea): { done: number; total: number } {
  const steps = stepsOf(state, catalog, area);
  return { done: steps.filter((s) => s.status === "done").length, total: steps.length };
}

/** The exterior's restored steps, for the cottage in the Meadow. */
export function exteriorDone(state: Pick<WorldState, "house">): ReadonlySet<ProjectId> {
  return new Set(state.house.progress.filter((p) => p.ready && p.project.startsWith("exterior-")).map((p) => p.project));
}

/** The earliest moment the house changes by itself (a step ready, a fire out, the tea cold), if any. */
export function nextHouseChange(state: WorldState, now: number): number | null {
  const times = [
    ...state.house.progress.filter((p) => !p.ready).map((p) => new Date(p.ready_at).getTime()),
    ...state.house.rooms.flatMap((r) => (r.fire_until ? [new Date(r.fire_until).getTime()] : [])),
    // A timed action's until-time (a pot of tea going cold).
    ...state.house.furnishings.flatMap((f) => Object.values(f.state).flatMap((v) => (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? [Date.parse(v)] : []))),
  ].filter((t) => t > now);
  return times.length ? Math.min(...times) : null;
}

/** What a requirement still needs, as the sets requirementText reads. */
export function metSets(state: WorldState) {
  return {
    level: state.world.level,
    projects: new Set<string>(state.house.progress.filter((p) => p.ready).map((p) => p.project)),
    achievements: new Set<string>(state.achievements.map((a) => a.id)),
    discoveries: new Set<string>(state.collection.filter((c) => c.kind === "discovery").map((c) => c.item_id)),
  };
}
