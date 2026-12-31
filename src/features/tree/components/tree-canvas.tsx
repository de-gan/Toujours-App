"use client";

/**
 * The picture, sized to its frame: painted once when the frame, the tree or
 * the damp earth changes, at a whole number of device pixels per art pixel.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Phase } from "../pixel/palette";
import { PixelPicture } from "../pixel/stage";
import { fitTree, treePicture, type Safe, type TreePicture, type TreeView } from "../scene/scene";
import styles from "./tree.module.css";

/** The floor's colour under the picture, until it is painted. */
export const GROUND: Record<Phase, string> = { day: "#64483d", evening: "#593a31", night: "#33293a" };

export function TreeCanvas({
  growth,
  tree,
  phase,
  paused,
  safe,
  extras,
  className,
  overlay,
}: {
  growth: TreeView["growth"];
  tree: TreeView["tree"];
  phase: Phase;
  paused?: boolean;
  safe?: Safe;
  extras?: TreeView["extras"];
  className?: string;
  /** Drawn over the picture, in its art pixels. */
  overlay?: (picture: TreePicture, view: TreeView) => ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ px: number; w: number; h: number } | null>(null);

  const measure = useCallback(() => {
    const el = frame.current;
    if (!el?.clientWidth || !el.clientHeight) return;
    const next = fitTree(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1, safe);
    setSize((current) => (current && current.px === next.px && current.w === next.w && current.h === next.h ? current : next));
  }, [safe]);
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (frame.current) observer.observe(frame.current);
    return () => observer.disconnect();
  }, [measure]);

  const seed = tree?.seed;
  const cycles = tree?.cycles ?? 0;
  const damp = tree?.damp ?? false;
  const view = useMemo<TreeView | null>(
    () => (size ? { w: size.w, h: size.h, growth, tree: seed === undefined ? null : { seed, cycles, damp }, safe, extras } : null),
    [size, growth, seed, cycles, damp, safe, extras],
  );
  const picture = useMemo(() => (view ? treePicture(view) : null), [view]);

  return (
    <div ref={frame} className={cn(styles.frame, className)} data-paused={paused ? "" : undefined} style={{ "--ground": GROUND[phase] } as CSSProperties}>
      {size && view && picture ? (
        <div className={styles.stage} style={{ width: size.w * size.px, height: size.h * size.px }}>
          <PixelPicture scene={picture} phase={phase} px={size.px} paused={paused}>
            {overlay?.(picture, view)}
          </PixelPicture>
        </div>
      ) : null}
    </div>
  );
}
