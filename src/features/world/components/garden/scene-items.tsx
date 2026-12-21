"use client";

/**
 * Everything in the Meadow that can be touched, placed on the geometry of
 * scene/meadow.ts: plants and empty spots, locked plots, decorations, the
 * cottage, the oak and the pond, and the day's find.
 *
 * Each touchable thing is a real <button> over its box, labelled in words.
 * The drawing under them is the pixel Meadow (meadow-picture.tsx), on the
 * same geometry; the buttons add the moment's effects (water, sparkles,
 * rings for where something may go). Buttons stack by where they stand.
 */
import { Lock } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { discover, movePlant } from "../../actions";
import { useWorld } from "../../client/store";
import type { PlotId, SlotId } from "../../constants";
import { PLOT_IDS, SLOT_IDS } from "../../constants";
import type { WorldDecoration, WorldPlant, WorldState } from "../../model";
import {
  DECOR_SLOTS,
  PLACES,
  PLOTS,
  boxOf,
  boxStyle,
  plotBox,
  spotBox,
  type Box,
  type Footprint,
  type PlaceId,
} from "../../scene/meadow";
import { DiscoveryArt } from "../../art/discoveries";
import styles from "../../art/world.module.css";
import { requirementText, stageName } from "./format";
import { useEffectOn, useGarden } from "./garden-context";
import { useEditor } from "./editor";

const selectPlants = (s: WorldState) => s.plants;
const selectUnlockedPlots = (s: WorldState) => s.unlocked.plots;
const selectUnlockedSlots = (s: WorldState) => s.unlocked.slots;
const selectDecorations = (s: WorldState) => s.decorations;
const selectToday = (s: WorldState) => s.today;
const selectPhase = (s: WorldState) => s.time.phase;

const z = (base: number) => ({ zIndex: Math.round(base) }) satisfies CSSProperties;

/* --------------------------------------------------------------- plants */

function Droplets({ nonce }: { nonce: number }) {
  return (
    <span key={nonce} aria-hidden className={styles.droplets}>
      {[18, 34, 50, 64, 78, 42].map((left, i) => (
        <span key={i} className={styles.droplet} style={{ left: `${left}%`, "--delay": `${i * 70}ms` } as CSSProperties} />
      ))}
    </span>
  );
}

function Sparkles({ nonce }: { nonce: number }) {
  return (
    <span key={nonce} aria-hidden className={styles.sparkles}>
      {[[20, 50], [46, 30], [70, 46], [34, 66], [60, 70]].map(([left, top], i) => (
        <span key={i} className={styles.sparkle} style={{ left: `${left}%`, top: `${top}%`, "--delay": `${i * 90}ms` } as CSSProperties} />
      ))}
    </span>
  );
}

function PlantThing({ plant, footprint }: { plant: WorldPlant; footprint: Footprint }) {
  const { w, locale, select, selection, effects, mode } = useGarden();
  const effect = useEffectOn(effects, plant.id);
  const previousStage = useRef(plant.stage);
  const [grew, setGrew] = useState(0);

  useEffect(() => {
    if (plant.stage > previousStage.current) setGrew((n) => n + 1);
    previousStage.current = plant.stage;
  }, [plant.stage]);

  const name = w.species[plant.species_id].name;
  const stage = stageName(w, plant.stage);
  const label = interpolate(plant.watered_today ? w.garden.plant.label : w.garden.plant.labelThirsty, { name, stage: stage.toLocaleLowerCase(locale) });
  const selected = selection?.kind === "plant" && selection.id === plant.id;
  const moving = mode.kind === "move" && mode.plant === plant.id;

  return (
    <button
      type="button"
      data-plant={plant.id}
      aria-label={label}
      aria-pressed={selected || moving}
      onClick={(event) => select({ kind: "plant", id: plant.id }, event.currentTarget)}
      className={cn(styles.thing, (selected || moving) && styles.selected)}
      style={{ ...boxStyle(boxOf(footprint)), ...z(footprint.base) }}
    >
      {effect?.kind === "water" ? <Droplets nonce={effect.nonce} /> : null}
      {grew > 0 ? <Sparkles nonce={grew} /> : null}
    </button>
  );
}

function EmptySlot({ plot, slot, footprint }: { plot: PlotId; slot: number; footprint: Footprint }) {
  const { w, store, select, selection, mode, run, catalog, setMode, effects } = useGarden();
  const plants = useWorld(store, selectPlants);
  const plotName = w.plots[plot];
  const selected = selection?.kind === "slot" && selection.plot === plot && selection.slot === slot;
  const key = `slot:${plot}:${slot}`;
  const effect = useEffectOn(effects, key);

  if (mode.kind === "move") {
    const moving = plants.find((p) => p.id === mode.plant);
    const kinds = moving ? (catalog.speciesById[moving.species_id]?.plot_kinds ?? []) : [];
    const eligible = Boolean(moving) && kinds.includes(PLOTS[plot].kind);
    const label = moving
      ? interpolate(eligible ? w.garden.edit.slotFree : w.garden.edit.notHere, { slot: plotName, item: w.species[moving.species_id].a })
      : plotName;
    return (
      <button
        type="button"
        aria-label={label}
        aria-disabled={!eligible}
        onClick={() => {
          if (!moving || !eligible) {
            effects.emit(key, "shake");
            return;
          }
          void run("move", () => movePlant({ plant: moving.id, plot, slot }), () => {
            setMode({ kind: "play" });
            select({ kind: "plant", id: moving.id });
          });
        }}
        className={cn(styles.thing, eligible ? styles.eligible : styles.ineligible)}
        style={{ ...boxStyle(boxOf(footprint)), ...z(footprint.base) }}
      >
        <span key={effect?.nonce} className={cn(styles.ring, effect?.kind === "shake" && styles.shake)} />
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-label={interpolate(w.garden.seeds.emptyLabel, { plot: plotName })}
      aria-pressed={selected}
      onClick={(event) => select({ kind: "slot", plot, slot }, event.currentTarget)}
      className={cn(styles.thing, selected && styles.eligible)}
      style={{ ...boxStyle(boxOf(footprint)), ...z(footprint.base) }}
    >
      <span className={styles.ring} />
    </button>
  );
}

function LockedPlot({ plot }: { plot: PlotId }) {
  const { w, select, catalog } = useGarden();
  const box = plotBox(PLOTS[plot]);
  const requirement = catalog.plots[plot]?.requirement;
  const level = requirement?.level;
  return (
    <button
      type="button"
      aria-label={level ? interpolate(w.garden.locked.label, { name: w.plots[plot], level }) : `${w.plots[plot]}: ${requirementText(w, requirement)}`}
      onClick={(event) => select({ kind: "lockedPlot", plot }, event.currentTarget)}
      className={cn(styles.thing, styles.locked)}
      style={{ ...boxStyle(box), ...z(box.y1) }}
    >
      <span aria-hidden className={cn(styles.lockTag, "translate-y-[30%]")}>
        <Lock className="size-[1em]" strokeWidth={2} />
        {level ? interpolate(w.units.level, { level }) : null}
      </span>
    </button>
  );
}

export function Plots() {
  const { store } = useGarden();
  const plants = useWorld(store, selectPlants);
  const unlocked = useWorld(store, selectUnlockedPlots);
  return PLOT_IDS.map((plot) => {
    const geometry = PLOTS[plot];
    if (!unlocked.includes(plot)) return <LockedPlot key={plot} plot={plot} />;
    return geometry.slots.map((footprint, slot) => {
      const plant = plants.find((p) => p.plot_id === plot && p.slot === slot);
      return plant ? (
        <PlantThing key={plant.id} plant={plant} footprint={footprint} />
      ) : (
        <EmptySlot key={`${plot}:${slot}`} plot={plot} slot={slot} footprint={footprint} />
      );
    });
  });
}

/* ---------------------------------------------------------- decorations */

function DecorThing({ decoration, slot }: { decoration: WorldDecoration; slot: SlotId }) {
  const { w, select, selection, mode } = useGarden();
  const editor = useEditor();
  const footprint = DECOR_SLOTS[slot];
  const name = w.decorations[decoration.decor_id].name;
  const editing = mode.kind === "edit";
  const chosen = editing ? editor.selected === decoration.id : selection?.kind === "decor" && selection.id === decoration.id;
  const target = editing && editor.selected !== null && editor.selected !== decoration.id;
  const eligible = target && editor.canPlace(editor.selected!, slot);

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!editing) return select({ kind: "decor", id: decoration.id }, event.currentTarget);
    if (target) return editor.placeAt(slot);
    editor.choose(chosen ? null : decoration.id);
  };

  const label = editing
    ? target
      ? interpolate(eligible ? w.garden.edit.slotTaken : w.garden.edit.notHere, {
          slot: w.slots[slot],
          item: eligible ? w.decorations[decoration.decor_id].a : w.decorations[editor.decorOf(editor.selected!)!].a,
        })
      : interpolate(w.garden.edit.slotHolds, { slot: w.slots[slot], item: name })
    : name;

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={chosen}
      data-decor-slot={slot}
      onClick={onClick}
      className={cn(
        styles.thing,
        styles.placed,
        chosen && styles.selected,
        target && (eligible ? styles.eligible : styles.ineligible),
      )}
      style={{ ...boxStyle(boxOf(footprint)), ...z(footprint.base) }}
    >
      {target ? <span className={styles.ring} /> : null}
    </button>
  );
}

/** Placed decorations; while decorating, as the draft has them, with every open slot shown. */
export function Decorations() {
  const { store, mode, w, effects } = useGarden();
  const editor = useEditor();
  const decorations = useWorld(store, selectDecorations);
  const unlockedSlots = useWorld(store, selectUnlockedSlots);
  const editing = mode.kind === "edit";
  const placed = new Map<SlotId, WorldDecoration>();
  for (const d of decorations) {
    const slot = editing ? editor.slotOf(d.id) : d.slot_id;
    if (slot) placed.set(slot, d);
  }

  return SLOT_IDS.map((slot) => {
    const decoration = placed.get(slot);
    const footprint = DECOR_SLOTS[slot];
    if (decoration) {
      return (
        <DecorThing key={decoration.id} decoration={decoration} slot={slot} />
      );
    }
    if (!editing || !unlockedSlots.includes(slot)) return null;
    const selected = editor.selected;
    const eligible = selected !== null && editor.canPlace(selected, slot);
    const key = `decor-slot:${slot}`;
    return (
      <EmptyDecorSlot
        key={slot}
        slot={slot}
        footprint={footprint}
        eligible={eligible}
        armed={selected !== null}
        label={
          selected
            ? interpolate(eligible ? w.garden.edit.slotFree : w.garden.edit.notHere, {
                slot: w.slots[slot],
                item: w.decorations[editor.decorOf(selected)!].a,
              })
            : interpolate(w.garden.edit.slotEmpty, { slot: w.slots[slot] })
        }
        onPlace={() => (eligible ? editor.placeAt(slot) : effects.emit(key, "shake"))}
        effectKey={key}
      />
    );
  });
}

function EmptyDecorSlot({
  slot,
  footprint,
  eligible,
  armed,
  label,
  onPlace,
  effectKey,
}: {
  slot: SlotId;
  footprint: Footprint;
  eligible: boolean;
  armed: boolean;
  label: string;
  onPlace: () => void;
  effectKey: string;
}) {
  const { effects } = useGarden();
  const effect = useEffectOn(effects, effectKey);
  return (
    <button
      type="button"
      data-slot={slot}
      aria-label={label}
      aria-disabled={armed && !eligible}
      onClick={onPlace}
      className={cn(styles.thing, styles.decorSlot, styles.showRings, armed && (eligible ? styles.eligible : styles.ineligible))}
      style={{ ...boxStyle(boxOf(footprint)), ...z(footprint.base) }}
    >
      <span key={effect?.nonce} className={cn(styles.ring, effect?.kind === "shake" && styles.shake)} />
    </button>
  );
}

/* --------------------------------------------------------------- places */

const PLACE_ORDER: PlaceId[] = ["cottage", "pond", "oak"];

function DewGlints() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {[[22, 66], [38, 78], [58, 70], [74, 82], [12, 82]].map(([left, top], i) => (
        <span key={i} className={styles.dewGlint} style={{ left: `${left}%`, top: `${top}%`, "--delay": `${-i * 0.9}s` } as CSSProperties} />
      ))}
    </span>
  );
}

export function Places() {
  const { w, select, selection, store } = useGarden();
  const today = useWorld(store, selectToday);
  const dewWaiting = !today.activities.some((a) => a.activity === "care");
  return PLACE_ORDER.map((place) => {
    const box: Box = PLACES[place];
    const selected = selection?.kind === "place" && selection.place === place;
    return (
      <button
        key={place}
        type="button"
        aria-label={w.garden.places[place].name}
        aria-pressed={selected}
        onClick={(event) => select({ kind: "place", place }, event.currentTarget)}
        className={cn(styles.thing, selected && styles.selected)}
        style={{ ...boxStyle(box), ...z(box.y0) }}
      >
        {place === "oak" && dewWaiting ? <DewGlints /> : null}
      </button>
    );
  });
}

/* --------------------------------------------------------- today's find */

export function DiscoveryThing() {
  const { w, store, run, select, effects, catalog } = useGarden();
  const today = useWorld(store, selectToday);
  const phase = useWorld(store, selectPhase);
  const find = today.discovery;
  if (!find || find.found || !find.phases.includes(phase)) return null;
  const box = spotBox(find.spot);
  const key = `spot:${find.spot}`;
  return (
    <button
      type="button"
      aria-label={w.garden.discovery.label}
      onClick={() =>
        void run("discover", () => discover(find.spot), () => {
          effects.emit(key, "sparkle");
          select({ kind: "found", id: find.id, seed: catalog.discoveries[find.id]?.seed ?? null });
        })
      }
      className={cn(styles.thing, styles.find)}
      style={{ ...boxStyle(box), zIndex: 1000 }}
    >
      <span className={cn(styles.art, "grid place-items-center")}>
        <DiscoveryArt
          id={find.id}
          className={cn("h-[60%] w-[60%] overflow-visible", find.id === "blue-butterfly" && styles.findWings)}
        />
      </span>
      <span aria-hidden className={styles.glint} />
    </button>
  );
}
