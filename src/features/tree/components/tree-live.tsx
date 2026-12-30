"use client";

import { plantTree, readTree, waterTree } from "../actions";
import type { TreeState } from "../model";
import type { TreePerson } from "../types";
import { TreeExperience, type TreeIO } from "./tree-experience";

const io: TreeIO = { read: readTree, plant: plantTree, water: waterTree };

/** The tree with the real actions behind it. */
export function TreeLive(props: { initial: TreeState; me: TreePerson; partner: TreePerson | null; spaceId: string; className?: string }) {
  return <TreeExperience {...props} io={io} />;
}
