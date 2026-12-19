"use client";

/**
 * Everything in the Meadow that changes or can be touched, placed on the
 * geometry of scene/meadow.ts: beds (soil, or wild grass while a plot is
 * locked), plants and empty spots, decorations, the cottage, the oak and
 * the pond, and the day's find.
 *
 * Each touchable thing is a real <button> over its box, labelled in words;
 * its drawing is aria-hidden. Things stack by where they stand (further
 * back is behind), so the picture reads as one place.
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
import { DecorArt } from "../../art/decor";
import { DiscoveryArt } from "../../art/discoveries";
import { DECOR_BOX } from "../../art/looks";
import { PlantArt, plantTop } from "../../art/plants";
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

/* ------------------------------------------------------------------ beds */

const SOIL_DOTS = [0.12, 0.27, 0.41, 0.58, 0.73, 0.88];

/** The beds' ground, under the plants: soil with a stone edge, or wild grass while locked. */
export function Beds() {
  const { store } = useGarden();
  const unlocked = useWorld(store, selectUnlockedPlots);
  return (
    <svg viewBox="0 0 1600 900" className={styles.fill} aria-hidden focusable="false">
      {PLOT_IDS.map((id) => {
        const { ground: g, kind } = PLOTS[id];
        const open = unlocked.includes(id);
        const w = g.x1 - g.x0;
        const h = g.y1 - g.y0;
        const cx = (g.x0 + g.x1) / 2;
        const cy = (g.y0 + g.y1) / 2;
        if (kind === "pond") return null; // drawn by the backdrop; locked, it simply has no lotus spots
        if (!open) {
          return (
            <g key={id}>
              <ellipse cx={cx} cy={cy + 4} rx={w / 2} ry={h / 2} fill="#8ea476" opacity={0.6} />
              {Array.from({ length: Math.round(w / 26) }, (_, i) => {
                const x = g.x0 + 14 + i * 26;
                return (
                  <path
                    key={i}
                    d={`M${x - 6},${g.y1 - 4}Q${x - 4},${g.y0 - 8} ${x - 1},${g.y0 - 18}M${x + 2},${g.y1 - 2}Q${x + 5},${g.y0} ${x + 9},${g.y0 - 10}`}
                    stroke={i % 2 ? "#6f8a55" : "#7e9a62"}
                    strokeWidth={3}
                    fill="none"
                    strokeLinecap="round"
                  />
                );
              })}
            </g>
          );
        }
        if (kind === "orchard") {
          return (
            <g key={id}>
              <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} fill="#8a6a4c" opacity={0.35} />
              <ellipse cx={cx} cy={cy - 2} rx={w / 2 - 10} ry={h / 2 - 8} fill="#7a5c40" opacity={0.3} />
            </g>
          );
        }
        return (
          <g key={id}>
            <rect x={g.x0} y={g.y0 + 4} width={w} height={h} rx={h / 2} fill="#3e5236" opacity={0.25} />
            <rect x={g.x0} y={g.y0} width={w} height={h} rx={h / 2} fill="#b3a58c" />
            <rect x={g.x0 + 6} y={g.y0 + 5} width={w - 12} height={h - 12} rx={(h - 12) / 2} fill="#6e4f37" />
            <rect x={g.x0 + 6} y={g.y0 + 5} width={w - 12} height={8} rx={4} fill="#5a3f2b" opacity={0.6} />
            {SOIL_DOTS.map((t, i) => (
              <ellipse key={i} cx={g.x0 + w * t} cy={g.y0 + h * (i % 2 ? 0.55 : 0.68)} rx={5} ry={2} fill="#866249" />
            ))}
            {/* stones along the front edge */}
            {Array.from({ length: Math.round(w / 34) }, (_, i) => (
              <ellipse key={`s${i}`} cx={g.x0 + 17 + i * 34} cy={g.y1 - 3} rx={11} ry={5} fill={i % 2 ? "#c5bcab" : "#d6cfbf"} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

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

function ThirstMark({ top }: { top: number }) {
  return (
    <svg viewBox="0 0 20 24" className={styles.thirst} style={{ top: `${Math.round(top * 1000) / 10}%` }} aria-hidden focusable="false">
      <path d="M10,2C14,8 17,12 17,16A7,7 0 0 1 3,16C3,12 6,8 10,2Z" fill="#fbf6e8" opacity={0.9} />
      <path d="M10,5C13,9.5 15,12.5 15,16A5,5 0 0 1 5,16C5,12.5 7,9.5 10,5Z" fill="#8cbccc" />
    </svg>
  );
}

const SWAY_PACE = [6.4, 7.2, 8.1, 6.8, 7.7];

function PlantThing({ plant, footprint }: { plant: WorldPlant; footprint: Footprint }) {
  const { w, locale, select, selection, effects, mode } = useGarden();
  const effect = useEffectOn(effects, plant.id);
  const previousStage = useRef(plant.stage);
  const [grew, setGrew] = useState(0);
  // Just planted from this screen: it settles into the soil.
  const fresh = effect?.kind === "planted";

  useEffect(() => {
    if (plant.stage > previousStage.current) setGrew((n) => n + 1);
    previousStage.current = plant.stage;
  }, [plant.stage]);

  const name = w.species[plant.species_id].name;
  const stage = stageName(w, plant.stage);
  const label = interpolate(plant.watered_today ? w.garden.plant.label : w.garden.plant.labelThirsty, { name, stage: stage.toLocaleLowerCase(locale) });
  const selected = selection?.kind === "plant" && selection.id === plant.id;
  const moving = mode.kind === "move" && mode.plant === plant.id;
  const pace = SWAY_PACE[(plant.slot + plant.plot_id.length) % SWAY_PACE.length];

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
      <span className={cn(styles.art, styles.plantArt, fresh && styles.settle)}>
        <span key={grew} className={cn("absolute inset-0", grew > 0 && styles.bloom)}>
          <PlantArt
            species={plant.species_id}
            stage={plant.stage}
            className={cn("absolute inset-0 size-full overflow-visible", plant.stage >= 2 && styles.sway)}
            style={{ "--sway": `${pace}s`, "--sway-delay": `-${(plant.slot * 1.3) % 5}s` } as CSSProperties}
          />
        </span>
      </span>
      {!plant.watered_today && mode.kind === "play" ? <ThirstMark top={plantTop(plant.species_id, plant.stage)} /> : null}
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

/** The decoration's drawing inside its slot's tap box, standing on the slot's foot. */
function decorArtStyle(decor: WorldDecoration["decor_id"], slot: Footprint): CSSProperties {
  const box = DECOR_BOX[decor];
  return {
    left: `${((slot.width - box.width) / 2 / slot.width) * 100}%`,
    width: `${(box.width / slot.width) * 100}%`,
    height: `${(box.height / slot.height) * 100}%`,
    bottom: 0,
    top: "auto",
  };
}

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
        decoration.decor_id === "fountain-stone" && styles.trickle,
        chosen && styles.selected,
        target && (eligible ? styles.eligible : styles.ineligible),
      )}
      style={{ ...boxStyle(boxOf(footprint)), ...z(footprint.base) }}
    >
      {target ? <span className={styles.ring} /> : null}
      <span className={styles.art}>
        <DecorArt id={decoration.decor_id} className="absolute overflow-visible" style={decorArtStyle(decoration.decor_id, footprint)} />
      </span>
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
        <span
          key={i}
          className={styles.sparkle}
          style={{ left: `${left}%`, top: `${top}%`, width: "7%", opacity: 0.9, animation: `none` }}
        />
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
