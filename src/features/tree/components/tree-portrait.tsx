"use client";

/** The tree in a small frame (Home). The renderer loads by itself, so Home's own code stays light. */
import dynamic from "next/dynamic";
import { useMemo, useSyncExternalStore } from "react";
import type { TreeState } from "../model";
import { portraitSafe } from "../scene/portrait";

const TreeCanvas = dynamic(() => import("./tree-canvas").then((m) => m.TreeCanvas), { ssr: false });

const subscribe = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};

export function TreePortrait({ state, className }: { state: TreeState; className?: string }) {
  const hidden = useSyncExternalStore(subscribe, () => document.visibilityState === "hidden", () => false);
  const { growth, tree, clock } = state;
  const cycles = tree?.cycles ?? 0;
  const safe = useMemo(() => portraitSafe(growth, cycles), [growth, cycles]);
  return <TreeCanvas className={className} growth={growth} tree={tree ? { seed: tree.seed, cycles, damp: tree.watered_today !== null } : null} phase={clock.phase} paused={hidden} safe={safe} />;
}
