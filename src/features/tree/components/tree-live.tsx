"use client";

import { plantTree, readTree, saveCharacter, waterTree } from "../actions";
import { useStillPage } from "../client/use-still-page";
import type { TreeState } from "../model";
import type { TreePerson } from "../types";
import { TreeExperience, type TreeIO } from "./tree-experience";

const io: TreeIO = { read: readTree, plant: plantTree, water: waterTree, save: saveCharacter };

/** The tree with the real actions behind it. */
export function TreeLive(props: { initial: TreeState; me: TreePerson; partner: TreePerson | null; spaceId: string; className?: string }) {
  useStillPage();
  return <TreeExperience {...props} io={io} />;
}
