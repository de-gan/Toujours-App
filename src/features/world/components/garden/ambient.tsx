"use client";

/**
 * The garden's quiet life, and its lights after dark.
 *
 * Ambient: two butterflies over the beds by day, a pair of birds crossing
 * the sky now and then, two ripples on the pond, fireflies at night. A
 * dozen moving things at most, CSS only, paused when the page is hidden.
 *
 * Lights: above the night tint, a soft glow around each flower that glows
 * (white and blue roses, lotuses, white tulips) once it blooms, and the warm
 * pool of each lantern standing in the garden.
 */
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { useWorld } from "../../client/store";
import type { WorldState } from "../../model";
import { DECOR_SLOTS, PLOTS, SCENE } from "../../scene/meadow";
import { DECOR_LIGHTS, PLANT_LOOKS } from "../../art/looks";
import styles from "../../art/world.module.css";
import { useGarden } from "./garden-context";

const pct = (value: number, of: number) => `${(value / of) * 100}%`;
const at = (x: number, y: number): CSSProperties => ({ left: pct(x, SCENE.width), top: pct(y, SCENE.height) });

function ButterflyArt({ hue }: { hue: string }) {
  return (
    <svg viewBox="-10 -10 20 20" className="size-full overflow-visible" aria-hidden focusable="false">
      <g className={styles.wings}>
        <path d="M0,0C-6,-9 -11,-6 -9,-1C-8,2 -3,2 0,0ZM0,0C6,-9 11,-6 9,-1C8,2 3,2 0,0Z" fill={hue} />
        <path d="M0,1C-5,3 -7,8 -4,8C-2,8 -1,4 0,1ZM0,1C5,3 7,8 4,8C2,8 1,4 0,1Z" fill={hue} opacity={0.8} />
      </g>
      <rect x={-0.7} y={-4} width={1.4} height={9} rx={0.7} fill="#3b3330" />
    </svg>
  );
}

const FIREFLIES: [number, number, number, number][] = [
  [960, 690, 0, 11], [1040, 650, -3, 13], [1330, 660, -6, 12], [1460, 600, -2, 10], [880, 600, -8, 14],
  [700, 440, -4, 12], [520, 450, -9, 11], [1180, 520, -5, 13], [300, 540, -1, 12], [140, 640, -7, 14],
];

export function Ambient() {
  return (
    <div aria-hidden className={styles.fill}>
      <span className={styles.butterfly} style={{ ...at(300, 520), "--path": "42s", "--delay": "-6s" } as CSSProperties}>
        <ButterflyArt hue="#f2e6c8" />
      </span>
      <span className={styles.butterfly} style={{ ...at(760, 560), "--path": "36s", "--delay": "-22s" } as CSSProperties}>
        <ButterflyArt hue="#e9a3b3" />
      </span>
      <span className={styles.birds}>
        <svg viewBox="0 0 60 24" className="w-full overflow-visible" focusable="false">
          {[[8, 12], [30, 6]].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`} className={styles.flap} style={{ animationDelay: `${i * 0.18}s` }}>
              <path d="M-8,0Q-4,-5 0,0Q4,-5 8,0" stroke="#4a5148" strokeWidth={1.8} fill="none" strokeLinecap="round" />
            </g>
          ))}
        </svg>
      </span>
      {[
        [1100, 730, 120, 0],
        [1280, 790, 90, -3],
      ].map(([x, y, width, delay], i) => (
        <span
          key={i}
          className={styles.ripple}
          style={{ ...at(x - width / 2, y - width / 6.4), width: pct(width, SCENE.width), "--delay": `${delay}s` } as CSSProperties}
        />
      ))}
      <div className={styles.nightOnly}>
        {FIREFLIES.map(([x, y, delay, path], i) => (
          <span key={i} className={styles.firefly} style={{ ...at(x, y), "--delay": `${delay}s`, "--path": `${path}s` } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}

const selectPlants = (s: WorldState) => s.plants;
const selectDecorations = (s: WorldState) => s.decorations;

export function GardenLights() {
  const { store } = useGarden();
  const plants = useWorld(store, selectPlants);
  const decorations = useWorld(store, selectDecorations);

  const glows = plants.flatMap((plant) => {
    const look = PLANT_LOOKS[plant.species_id];
    if (!look.glows || plant.stage < 2) return [];
    const slot = PLOTS[plant.plot_id].slots[plant.slot];
    if (!slot) return [];
    return [{ id: plant.id, x: slot.cx, y: slot.base - look.bloomHeight, r: plant.stage >= 3 ? 46 : 36, color: look.petal.light }];
  });
  const lamps = decorations.flatMap((d) => {
    const light = DECOR_LIGHTS[d.decor_id];
    if (!light || !d.slot_id) return [];
    const slot = DECOR_SLOTS[d.slot_id];
    return [{ id: d.id, x: slot.cx, y: slot.base - light.y, r: light.radius }];
  });

  return (
    <svg viewBox={`0 0 ${SCENE.width} ${SCENE.height}`} className={cn(styles.fill, styles.glow)} aria-hidden focusable="false">
      <defs>
        <radialGradient id="tj-world-lamp">
          <stop offset="0" stopColor="#ffd88a" stopOpacity={0.75} />
          <stop offset="0.35" stopColor="#ffc96a" stopOpacity={0.3} />
          <stop offset="1" stopColor="#ffc96a" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="tj-world-bloom">
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.6} />
          <stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </radialGradient>
      </defs>
      {lamps.map((lamp) => (
        <circle key={lamp.id} cx={lamp.x} cy={lamp.y} r={lamp.r} fill="url(#tj-world-lamp)" />
      ))}
      {glows.map((glow) => (
        <g key={glow.id}>
          <circle cx={glow.x} cy={glow.y} r={glow.r} fill="url(#tj-world-bloom)" />
          <circle cx={glow.x} cy={glow.y} r={glow.r * 0.45} fill={glow.color} opacity={0.22} />
        </g>
      ))}
    </svg>
  );
}
