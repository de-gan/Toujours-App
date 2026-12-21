"use client";

/**
 * The Meadow's picture, in pixel art (docs/PIXEL_ART_STYLE_GUIDE.md §16;
 * migration phase 1): the garden as the store and the decorating draft have
 * it, composed once per change and shown at a whole number of device pixels
 * per art pixel, under the garden's buttons.
 *
 * It draws only: every tap, label, panel and rule stays with the buttons in
 * scene-items.tsx, on the same geometry (one art pixel = 4 scene units).
 * What it adds on top of the art is feedback: a 1 art-pixel ring round what
 * is selected (or being moved or arranged), and a water drop over each
 * plant that would like water today.
 */
import { useEffect, useMemo, useState } from "react";
import { useWorld } from "../../client/store";
import { exteriorDone } from "../../house/look";
import type { WorldState } from "../../model";
import { loadAssets, type AssetBook } from "../../pixel/registry";
import { compose, silhouetteRing } from "../../pixel/scene";
import { MEADOW_CATEGORIES, meadowIds, meadowScene, type MeadowView } from "../../pixel/scenes/meadow";
import { PixMark, PixelPicture, PixelRain, PixelRing } from "../../pixel/stage";
import { Pix } from "../../pixel/pix";
import { usePageHidden } from "../shared/world-hooks";
import { useFireBurning } from "./cottage-state";
import { useEditor } from "./editor";
import { useGarden } from "./garden-context";

const selectPlants = (s: WorldState) => s.plants;
const selectDecorations = (s: WorldState) => s.decorations;
const selectUnlockedPlots = (s: WorldState) => s.unlocked.plots;
const selectPaint = (s: WorldState) => s.world.cosmetics.cottage ?? "original";
const selectHouse = (s: WorldState) => s.house;
const selectPhase = (s: WorldState) => s.time.phase;
const selectWeather = (s: WorldState) => s.time.weather?.kind ?? "clear";

/** A water drop, 5 × 7: the plant would like water today. */
const DROP = (() => {
  const p = new Pix(5, 7);
  const rows = ["..a..", "..a..", ".aba.", "abbba", "abcba", "abbba", ".aaa."];
  const key: Record<string, string> = { a: "water1", b: "water3", c: "white3" };
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== "." && p.set(x, y, key[ch])));
  p.set(2, 3, "water4");
  return p;
})();

export function MeadowPicture({ px }: { px: number }) {
  const { store, selection, mode } = useGarden();
  const editor = useEditor();
  const hidden = usePageHidden();
  const plants = useWorld(store, selectPlants);
  const decorations = useWorld(store, selectDecorations);
  const unlockedPlots = useWorld(store, selectUnlockedPlots);
  const paint = useWorld(store, selectPaint);
  const house = useWorld(store, selectHouse);
  const phase = useWorld(store, selectPhase);
  const weather = useWorld(store, selectWeather);
  const smoke = useFireBurning();
  const [book, setBook] = useState<AssetBook | null>(null);

  useEffect(() => {
    let live = true;
    void loadAssets(MEADOW_CATEGORIES).then((b) => live && setBook(b));
    return () => {
      live = false;
    };
  }, []);

  // While decorating, the picture follows the draft (as the buttons do).
  const editing = mode.kind === "edit";
  const placedKey = decorations.map((d) => `${d.id}=${editing ? editor.slotOf(d.id) : d.slot_id}`).join(",");
  const placed = useMemo(
    () => decorations.map((d) => ({ decor_id: d.decor_id, slot_id: editing ? editor.slotOf(d.id) : d.slot_id })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- placedKey is what the draft changes
    [decorations, editing, placedKey],
  );
  const restored = useMemo(() => [...exteriorDone({ house })], [house]);

  const view = useMemo<MeadowView>(
    () => ({ plants, decorations: placed, unlockedPlots, cottage: { paint, restored, smoke } }),
    [plants, placed, unlockedPlots, paint, restored, smoke],
  );
  // composed when the garden changes, never per frame
  const scene = useMemo(() => (book ? compose(meadowScene(view, book)) : null), [view, book]);

  // what to ring: the selection, the plant being moved, the piece being arranged
  const ringed = useMemo(() => {
    const ids: { id: string; tone: "select" | "target" }[] = [];
    const plantId = (id: string) => {
      const p = plants.find((q) => q.id === id);
      return p ? meadowIds.plant(p.plot_id, p.slot) : null;
    };
    const decorId = (id: string) => {
      const d = decorations.find((q) => q.id === id);
      const slot = d ? (editing ? editor.slotOf(d.id) : d.slot_id) : null;
      return slot ? meadowIds.decoration(slot) : null;
    };
    if (mode.kind === "move") {
      const id = plantId(mode.plant);
      if (id) ids.push({ id, tone: "target" });
    } else if (editing) {
      const id = editor.selected ? decorId(editor.selected) : null;
      if (id) ids.push({ id, tone: "target" });
    } else if (selection?.kind === "plant") {
      const id = plantId(selection.id);
      if (id) ids.push({ id, tone: "select" });
    } else if (selection?.kind === "decor") {
      const id = decorId(selection.id);
      if (id) ids.push({ id, tone: "select" });
    } else if (selection?.kind === "place") {
      ids.push({ id: meadowIds.place(selection.place), tone: "select" });
    }
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- placedKey stands for the draft
  }, [mode, editing, editor.selected, selection, plants, decorations, placedKey]);

  const rings = useMemo(
    () =>
      scene
        ? ringed.flatMap(({ id, tone }) => {
            const still = scene.stills[id];
            return still ? [{ id, tone, ring: silhouetteRing(still.art), x: still.x, y: still.y }] : [];
          })
        : [],
    [scene, ringed],
  );

  const thirsty = mode.kind === "play" && scene ? plants.filter((p) => !p.watered_today) : [];

  return (
    <PixelPicture scene={scene} phase={phase} px={px} paused={hidden}>
      {rings.map((r) => (
        <PixelRing key={r.id} ring={r.ring} x={r.x} y={r.y} tone={r.tone} />
      ))}
      {thirsty.map((p) => {
        const box = scene?.boxes[meadowIds.plant(p.plot_id, p.slot)];
        return box ? <PixMark key={p.id} pix={DROP} x={Math.round(box.x + box.w / 2) - 2} y={Math.max(0, box.y - 9)} /> : null;
      })}
      {weather === "rain" ? <PixelRain phase={phase} /> : null}
    </PixelPicture>
  );
}
