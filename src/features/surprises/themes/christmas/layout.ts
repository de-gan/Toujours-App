/**
 * Where presents sit under the tree, in each composition's own units.
 * Slots were planned so that no two tap areas overlap: the back row's
 * bottoms stay above the front row's tops. They are filled in order of
 * prominence (nearest the trunk first), so a few presents still look like a
 * natural pile.
 */
import { SHAPE_HEIGHT, type PresentShape } from "./present-art";

export type Slot = { x: number; bottom: number; width: number; shape: PresentShape };

export type Composition = { width: number; height: number; horizon: number; slots: Slot[] };

const slot = (x: number, bottom: number, width: number, shape: PresentShape): Slot => ({ x, bottom, width, shape });

/** 1600 × 900, the tree centred, fireplace left, window right. */
export const DESKTOP: Composition = {
  width: 1600,
  height: 900,
  horizon: 640,
  slots: [
    slot(765, 764, 110, "cube"), // back, by the trunk
    slot(785, 878, 180, "flat"), // front centre
    slot(900, 760, 140, "wide"),
    slot(610, 880, 150, "wide"),
    slot(655, 766, 90, "tall"),
    slot(955, 876, 140, "wide"),
    slot(1027, 762, 95, "tall"),
    slot(472, 872, 105, "cube"),
    slot(535, 760, 130, "wide"),
    slot(1090, 884, 110, "cube"),
    slot(1135, 758, 100, "cube"),
    slot(1230, 874, 150, "flat"),
  ],
};

/**
 * 600 × 1060, the tree above three rows of presents. Each row is spaced so
 * that a tag, at its widest, ends before the next present's tag begins
 * (tagsHaveRoom).
 */
export const MOBILE: Composition = {
  width: 600,
  height: 1060,
  horizon: 700,
  slots: [
    slot(365, 798, 140, "wide"),
    slot(393, 918, 135, "wide"),
    slot(226, 1040, 160, "flat"),
    slot(212, 798, 100, "tall"),
    slot(241, 918, 110, "cube"),
    slot(402, 1040, 125, "wide"),
    slot(525, 798, 110, "cube"),
    slot(85, 918, 140, "wide"),
    slot(63, 1040, 105, "cube"),
    slot(74, 798, 115, "cube"),
    slot(538, 918, 95, "cube"),
    slot(539, 1040, 95, "cube"),
  ],
};

/**
 * Where a present's tag may reach on the portrait scene, as fractions of the
 * present's width: it starts this far left of the present and is at most
 * this wide (scene.tsx: -left-[8%], max-w-[120%]; longer labels wrap to two lines).
 */
export const TAG = { start: -0.08, maxWidth: 1.2 } as const;

/** True when, in every row, each tag ends before the next one starts and none leaves the scene. */
export function tagsHaveRoom(composition: Composition): boolean {
  const rows = Map.groupBy(composition.slots, (s) => s.bottom);
  return [...rows.values()].every((row) => {
    const spans = row
      .map((s) => {
        const left = s.x - s.width / 2 + TAG.start * s.width;
        return { left, right: left + TAG.maxWidth * s.width };
      })
      .sort((p, q) => p.left - q.left);
    return spans.every(
      (span, i) => span.left >= 0 && span.right <= composition.width && (i === 0 || spans[i - 1].right <= span.left),
    );
  });
}

/** The slot's box as percentages of the composition, for absolute placement. */
export function placement(composition: Composition, s: Slot) {
  const height = (s.width * SHAPE_HEIGHT[s.shape]) / 100;
  return {
    left: `${((s.x - s.width / 2) / composition.width) * 100}%`,
    top: `${((s.bottom - height) / composition.height) * 100}%`,
    width: `${(s.width / composition.width) * 100}%`,
    aspectRatio: `100 / ${SHAPE_HEIGHT[s.shape]}`,
    zIndex: Math.round(s.bottom),
  };
}

/** True when no two slots' boxes intersect (checked by the tests). */
export function slotsAreDisjoint(composition: Composition): boolean {
  const boxes = composition.slots.map((s) => {
    const h = (s.width * SHAPE_HEIGHT[s.shape]) / 100;
    return { x0: s.x - s.width / 2, x1: s.x + s.width / 2, y0: s.bottom - h, y1: s.bottom };
  });
  return boxes.every((a, i) =>
    boxes.every((b, j) => i === j || a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0),
  );
}
