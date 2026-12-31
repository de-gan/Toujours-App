/** One visit, put together: what stands around the tree, and who happens to be there. */
import type { Phase } from "@/features/tree/pixel/palette";
import { girthAt, type GrowthConfig } from "@/features/tree/scene/growth";
import type { Extra } from "@/features/tree/scene/scene";
import { LOW_BOUGH, skeletonOf } from "@/features/tree/scene/tree";
import { extraOf, ITEMS, nextSpot, spotsOf, type Item } from "./items";
import type { Pair } from "@/features/tree/scene/characters";
import { peopleOn, POSES, type Setting, type Zone } from "@/features/tree/scene/people";
import { visitorsOn, type Wish } from "./visitors";

export type Placed = { item: Item; spot: number; age: number };
export type Visit = {
  /** Which visit this is: it decides who is there. */
  number: number;
  animals: Wish;
  /** "chance", "none", or a pose's id. */
  people: string;
  pair: Pair;
};

/** Where the pond stands, if there is one in the picture: the lotus may go there too. */
export const pondOf = (placed: readonly Placed[]) => {
  const pond = placed.find((q) => q.item.id === "pond");
  return pond ? spotsOf(pond.item)[pond.spot] : null;
};

export function arrange({ seed, cycles, phase, growth, placed, visit }: { seed: number; cycles: number; phase: Phase; growth: GrowthConfig; placed: readonly Placed[]; visit: Visit }): { extras: Extra[]; who: string[] } {
  const all = [...placed];
  // asked for something they'd need: lend it to them
  const wanted = POSES.find((q) => q.id === visit.people);
  if (wanted?.needs && !all.some((q) => wanted.needs!.includes(q.item.id))) {
    const item = ITEMS.find((i) => i.id === wanted.needs![0])!;
    const spot = nextSpot(item, -1, new Set(all.filter((q) => q.item.size === item.size).map((q) => q.spot)));
    all.push({ item, spot: Math.max(0, spot), age: 90 });
  }
  const pond = pondOf(all);
  const standing = all.filter((q) => cycles >= (q.item.from ?? 0));
  const where = (q: Placed) => spotsOf(q.item, pond)[q.spot] ?? ([0, 0] as const);
  const setting: Setting = {
    cycles,
    trunk: girthAt(growth, cycles) / 2,
    owned: new Map(standing.map((q) => [q.item.id, where(q)] as const)),
    side: skeletonOf(seed).boughs[LOW_BOUGH].to[0] > 0 ? 1 : -1,
  };
  const people = peopleOn(visit.number, visit.people, setting, visit.pair);
  const riding = people?.pose.id === "swing" ? visit.pair[0] : null;
  const busy: Zone[] = [
    ...standing.filter((q) => q.item.clear).map((q) => { const [x, y] = where(q); return { x, y, ...q.item.clear! }; }),
    ...(people ? [people.zone] : []),
  ];
  const visitors = visitorsOn(visit.number, phase, cycles, visit.animals, busy);
  return {
    extras: [...standing.flatMap((q) => extraOf(q.item, q.spot, growth, cycles, q.age, { pond, riding }) ?? []), ...(people?.extras ?? []), ...visitors.extras],
    who: [...(people ? [people.pose.says] : []), ...visitors.names],
  };
}
