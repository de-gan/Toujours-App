"use client";

/**
 * The rendering foundation, demonstrated (design review only): the Meadow
 * composed by features/world/pixel from a sample world snapshot shaped like
 * WorldState. Nothing is read from or written to the database; growing a
 * plant here only changes the sample, to show that the picture follows the
 * data and that tap targets follow the picture.
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { DECOR_SLOTS, PLACES, PLOTS, boxOf, type Box } from "@/features/world/scene/meadow";
import { ART_H, ART_W } from "@/features/world/pixel/core";
import type { Phase } from "@/features/world/pixel/palette";
import type { AssetBook } from "@/features/world/pixel/registry";
import { compose } from "@/features/world/pixel/scene";
import { meadowIds, meadowScene, type MeadowView } from "@/features/world/pixel/scenes/meadow";
import { PixelStage, PixelTarget } from "@/features/world/pixel/stage";
import styles from "@/features/world/pixel/pixel.module.css";
import type { Labels } from "./labels";

type Plant = MeadowView["plants"][number];

/** A sample world: every species, every stage, two drawn decorations, two stand-ins. */
const SAMPLE: MeadowView = {
  plants: [
    ...(["rose-blue", "rose-white", "rose-blue", "rose-white", "rose-blue"] as const).map((species_id, slot) => ({ plot_id: "meadow-bed-1" as const, slot, species_id, stage: [2, 3, 2, 1, 0][slot] })),
    ...(["tulip-red", "tulip-yellow", "tulip-white", "tulip-purple", "tulip-pink"] as const).map((species_id, slot) => ({ plot_id: "meadow-bed-2" as const, slot, species_id, stage: [2, 2, 3, 2, 1][slot] })),
    ...(["rose-white", "hydrangea", "rose-blue", "camellia"] as const).map((species_id, slot) => ({ plot_id: "meadow-bed-3" as const, slot, species_id, stage: [2, 2, 2, 3][slot] })),
    ...(["lavender", "daisy", "sunflower", "lavender"] as const).map((species_id, slot) => ({ plot_id: "meadow-bed-4" as const, slot, species_id, stage: [2, 2, 2, 1][slot] })),
    ...(["lotus-white", "lotus-pink", "lotus-white"] as const).map((species_id, slot) => ({ plot_id: "meadow-pond" as const, slot, species_id, stage: [1, 2, 3][slot] })),
    { plot_id: "meadow-orchard", slot: 0, species_id: "cherry-tree", stage: 2 },
    { plot_id: "meadow-orchard", slot: 1, species_id: "cherry-tree", stage: 3 },
  ],
  decorations: [
    { decor_id: "bench-garden", slot_id: "meadow-lawn-1" },
    { decor_id: "lantern-brass", slot_id: "meadow-porch" },
    { decor_id: "lantern-brass", slot_id: "meadow-pond-edge" },
    { decor_id: "statue-hare", slot_id: "meadow-corner" },
  ],
};

/** By the second rose of the first bed: its foot in front of the roses' feet, or behind them. */
const BIRD = { front: { x: 44, y: 158 }, behind: { x: 44, y: 151 } };

export function MeadowDemo({ book, phase, native, l, tapAreas }: { book: AssetBook; phase: Phase; native: boolean; l: Labels; tapAreas: boolean }) {
  const [plants, setPlants] = useState<readonly Plant[]>(SAMPLE.plants);
  const [decorated, setDecorated] = useState(true);
  const [front, setFront] = useState(true);
  const [layers, setLayers] = useState(false);

  const view: MeadowView = useMemo(
    () => ({
      plants,
      decorations: decorated ? SAMPLE.decorations : [],
      visitors: [{ id: "songbird", ...(front ? BIRD.front : BIRD.behind), pecking: true }],
    }),
    [plants, decorated, front],
  );
  // composed once per change of the data, never per frame
  const scene = useMemo(() => compose(meadowScene(view, book)), [view, book]);

  const grow = (p: Plant) =>
    setPlants((all) => all.map((q) => (q.plot_id === p.plot_id && q.slot === p.slot ? { ...q, stage: (q.stage + 1) % 4 } : q)));

  return (
    <div className="flex flex-col gap-3">
      <p className="max-w-measure text-small text-ink-soft">{l.foundationNote}</p>
      <div className="flex flex-wrap gap-2">
        <Toggle on={layers} onClick={() => setLayers((v) => !v)}>{l.layers}</Toggle>
        <Toggle on={!front} onClick={() => setFront((v) => !v)}>{l.moveBird}</Toggle>
        <button type="button" onClick={() => setDecorated((v) => !v)} className="min-h-11 rounded-control border border-line px-3 text-small text-ink">{decorated ? l.undecorate : l.decorate}</button>
        <button type="button" onClick={() => { setPlants(SAMPLE.plants); setDecorated(true); setFront(true); }} className="min-h-11 rounded-control border border-line px-3 text-small text-ink">
          {l.resetWorld}
        </button>
        <p className="sr-only" aria-live="polite">{front ? l.birdFront : l.birdBehind}</p>
      </div>
      <div className="h-[64dvh] w-full sm:aspect-video sm:h-auto sm:max-h-[78dvh]">
        <PixelStage scene={scene} phase={phase} width={ART_W} height={ART_H} focusX={190} label={l.gardenLabel} bleed={BLEED[phase]} native={native} showLayers={layers}>
          {tapAreas ? <TapBoxes /> : null}
          {plants.map((p) => {
            const box = scene.boxes[meadowIds.plant(p.plot_id, p.slot)];
            return box ? <PixelTarget key={`${p.plot_id}:${p.slot}`} box={box} label={l.growPlant.replace("{stage}", String(p.stage))} onPress={() => grow(p)} /> : null;
          })}
        </PixelStage>
      </div>
    </div>
  );
}

const BLEED: Record<Phase, string> = { day: "#4f7350", evening: "#4b5140", night: "#1d2433" };

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="min-h-11 rounded-control border border-line px-3 text-small text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
    >
      {children}
    </button>
  );
}

/** The live Meadow's tap areas (scene/meadow.ts), over the pixel garden: they line up. */
function TapBoxes() {
  const all: Box[] = [
    ...Object.values(PLOTS).flatMap((pl) => pl.slots.map(boxOf)),
    ...Object.values(DECOR_SLOTS).map(boxOf),
    ...Object.values(PLACES),
  ];
  return all.map((b, i) => (
    <span key={i} className={styles.tapBox} style={{ "--x": b.x0 / 4, "--y": b.y0 / 4, "--w": (b.x1 - b.x0) / 4, "--h": (b.y1 - b.y0) / 4 } as CSSProperties} />
  ));
}
