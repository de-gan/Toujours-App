"use client";

/**
 * The Moonlit Grove's picture, in pixel art (migration phase 3): the
 * Heartwood at its stage with everything its milestones brought, today's
 * moments and visitors where they are, the secrets, and the Grove's light
 * after dark (pixel/scenes/grove.ts), composed once per change and shown at
 * a whole number of device pixels per art pixel, under the Grove's buttons.
 *
 * It draws only: every tap, label and panel stays with the buttons in
 * grove-experience.tsx and moments.tsx, on the same geometry (one art pixel
 * = 4 scene units). What it adds on top of the art is feedback, small and
 * brief: a 1 art-pixel ring round the tree while its panel is open, and a
 * few square sparkles where something just changed (a milestone arriving,
 * the tree growing a stage, a moment you did, a secret found).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import styles from "../../art/world.module.css";
import type { HeartwoodMilestoneId } from "../../constants";
import type { WorldHeartwood, WorldState } from "../../model";
import { loadAssets, type AssetBook } from "../../pixel/registry";
import { compose, silhouetteRing, type Box as ArtBox } from "../../pixel/scene";
import { GROVE_BRANCH_PLACES, GROVE_CATEGORIES, groveIds, groveScene, type GroveView } from "../../pixel/scenes/grove";
import { PixelPicture, PixelRain, PixelRing } from "../../pixel/stage";
import { groveLayout } from "../../scene/heartwood";
import { doneByMe } from "./moments";

type Phase = WorldState["time"]["phase"];

export function GrovePicture({
  heartwood,
  phase,
  rain,
  me,
  px,
  paused,
  treeSelected,
  arrived,
}: {
  /** Null before the Grove opens: the clearing as it waits, with nothing grown. */
  heartwood: WorldHeartwood | null;
  phase: Phase;
  rain: boolean;
  me: string;
  px: number;
  paused: boolean;
  treeSelected: boolean;
  /** What arrived while you were here (arrivals.ts): sparkled once. */
  arrived: { fresh: ReadonlySet<HeartwoodMilestoneId>; grew: boolean; key: number };
}) {
  const [book, setBook] = useState<AssetBook | null>(null);
  useEffect(() => {
    let live = true;
    void loadAssets(GROVE_CATEGORIES).then((b) => live && setBook(b));
    return () => {
      live = false;
    };
  }, []);

  const hw = heartwood ?? WAITING;
  const has = useMemo(() => new Set(hw.milestones.map((m) => m.id)), [hw.milestones]);
  const { stage } = hw;

  // The same layout as the buttons (moments.tsx): over all of today's, so nothing moves as the day turns.
  const view = useMemo<GroveView>(() => {
    const spots = [...hw.moments.map((m) => m.spot), ...hw.secrets.map((s) => s.spot)];
    const layout = groveLayout(spots, stage);
    const count = hw.moments.length;
    return {
      stage,
      has,
      lights: hw.lights.length,
      phase,
      rain,
      bare: !heartwood,
      moments: hw.moments.flatMap((m, i) => {
        const done = doneByMe(m, me);
        if (!done && !m.phases.includes(phase)) return [];
        return [{ id: m.id, box: layout[i], state: done ? ("done" as const) : ("waiting" as const), branch: GROVE_BRANCH_PLACES.has(m.spot) }];
      }),
      secrets: hw.secrets.flatMap((s, i) => {
        if (!s.found && !s.phases.includes(phase)) return [];
        return [{ id: s.id, box: layout[count + i], state: s.found ? ("found" as const) : ("waiting" as const) }];
      }),
    };
  }, [hw, heartwood, stage, has, phase, rain, me]);

  // composed when the Grove changes, never per frame
  const scene = useMemo(() => (book ? compose(groveScene(view, book)) : null), [view, book]);

  const ring = useMemo(() => {
    const still = treeSelected ? scene?.stills[groveIds.tree] : undefined;
    return still ? { ring: silhouetteRing(still.art), x: still.x, y: still.y } : null;
  }, [scene, treeSelected]);

  // What just changed, for a sparkle: moments you did and secrets found while you are here.
  const changed = useChanged(view);
  const bursts = useMemo(() => {
    if (!scene) return [];
    const out: { key: string; box: ArtBox }[] = [];
    for (const id of arrived.fresh) {
      const box = scene.boxes[groveIds.feature(id)];
      if (box) out.push({ key: `f:${id}:${arrived.key}`, box });
    }
    if (arrived.grew) {
      const box = scene.boxes[groveIds.tree];
      if (box) out.push({ key: `grew:${arrived.key}`, box: { x: box.x, y: box.y, w: box.w, h: Math.round(box.h * 0.5) } });
    }
    for (const c of changed.ids) {
      const box = scene.boxes[c];
      if (box) out.push({ key: `${c}:${changed.nonce}`, box });
    }
    return out;
  }, [scene, arrived, changed]);

  return (
    <PixelPicture scene={scene} phase={phase} px={px} paused={paused}>
      {ring ? <PixelRing ring={ring.ring} x={ring.x} y={ring.y} tone="select" /> : null}
      {bursts.map((b) => (
        <Burst key={b.key} box={b.box} px={px} />
      ))}
      {rain ? <PixelRain phase={phase} /> : null}
    </PixelPicture>
  );
}

/** Before the Grove opens: the clearing, nothing grown, nothing out (drawn bare, without the tree). */
const WAITING: Pick<WorldHeartwood, "stage" | "milestones" | "moments" | "secrets" | "lights"> = { stage: 1, milestones: [], moments: [], secrets: [], lights: [] };

/** Drawables that turned done or found since the last view (never on first sight). */
function useChanged(view: GroveView) {
  const last = useRef<Map<string, string> | null>(null);
  const [changed, setChanged] = useState<{ ids: string[]; nonce: number }>({ ids: [], nonce: 0 });
  useEffect(() => {
    const now = new Map<string, string>([
      ...view.moments.map((m) => [groveIds.moment(m.id), m.state] as const),
      ...view.secrets.map((s) => [groveIds.secret(s.id), s.state] as const),
    ]);
    const before = last.current;
    last.current = now;
    if (!before) return;
    const ids = [...now].filter(([id, state]) => (state === "done" || state === "found") && before.get(id) !== state).map(([id]) => id);
    if (ids.length) setChanged((c) => ({ ids, nonce: c.nonce + 1 }));
  }, [view]);
  return changed;
}

/** A few square sparkles rising over a box (art pixels), once. Still under reduced motion (the CSS). */
function Burst({ box, px }: { box: ArtBox; px: number }) {
  const spots = [
    [0.2, 0.3],
    [0.75, 0.15],
    [0.5, 0.55],
    [0.9, 0.5],
    [0.1, 0.7],
  ];
  return (
    <span aria-hidden className={styles.sparkles} style={{ inset: "auto", left: box.x * px, top: box.y * px, width: box.w * px, height: box.h * px }}>
      {spots.map(([x, y], i) => (
        <span
          key={i}
          className={styles.sparkle}
          style={{ left: Math.round(x * box.w) * px, top: Math.round(y * box.h) * px, "--delay": `${i * 110}ms` } as CSSProperties}
        />
      ))}
    </span>
  );
}
