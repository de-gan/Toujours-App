"use client";

/**
 * The cottage in the Meadow, as the house stands: the worn thatch, the
 * sooty chimney with its nest, the cracked and boarded panes, until each
 * is restored from the garden or inside, and smoke from the chimney while
 * a fire burns. (The windows are already lit at night by the backdrop.)
 * Drawn in the Meadow's own units over the fixed scenery.
 */
import { useEffect, useState } from "react";
import { useWorld } from "../../client/store";
import { exteriorDone, isBurning } from "../../house/look";
import type { WorldState } from "../../model";
import worldStyles from "../../art/world.module.css";
import styles from "../../art/house/house.module.css";
import { useGarden } from "./garden-context";

const selectHouse = (s: WorldState) => s.house;

function useFireBurning(): boolean {
  const { store } = useGarden();
  const house = useWorld(store, selectHouse);
  const [now, setNow] = useState(() => Date.now());
  const until = house.rooms.reduce<number | null>((max, r) => {
    const t = r.fire_until ? new Date(r.fire_until).getTime() : null;
    return t && (!max || t > max) ? t : max;
  }, null);
  useEffect(() => {
    if (!until) return;
    const wait = until - Date.now() + 500;
    if (wait <= 0 || wait > 2 ** 31 - 1) return;
    const t = window.setTimeout(() => setNow(Date.now()), wait);
    return () => window.clearTimeout(t);
  }, [until]);
  return house.rooms.some((r) => isBurning(r.fire_until, now));
}

/** The wear on the outside, and the chimney's smoke. Above the backdrop, under the garden's things. */
export function CottageWear() {
  const { store } = useGarden();
  const house = useWorld(store, selectHouse);
  const burning = useFireBurning();
  const done = exteriorDone({ house });
  return (
    <svg viewBox="0 0 1600 900" className={worldStyles.fill} aria-hidden focusable="false">
      {!done.has("exterior-roof") ? (
        <g>
          {/* thin, sagging thatch, a hole by the ridge, moss */}
          <path d="M150,254C176,240 214,236 238,246C230,262 196,272 156,270Z" fill="#b39468" />
          <path d="M184,250C192,246 204,246 210,252C204,258 192,258 186,256Z" fill="#4a3a2a" />
          <path d="M260,286C280,280 312,282 330,292C312,298 284,298 262,294Z" fill="#7e8c58" opacity={0.8} />
          <path d="M120,300c10,-6 22,-6 30,0" stroke="#5c4930" strokeWidth={2} fill="none" />
        </g>
      ) : null}
      {!done.has("exterior-chimney") ? (
        <g>
          {/* a nest on the pot, soot down the stack, a brick gone */}
          <path d="M290,128c4,-12 34,-12 38,0Z" fill="#8a7450" />
          <path d="M294,126c8,-6 22,-6 30,0" stroke="#6d5a3c" strokeWidth={2} fill="none" />
          <path d="M296,136h28v40c-6,8 -20,8 -28,0Z" fill="#3d3530" opacity={0.35} />
          <rect x={312} y={170} width={12} height={8} fill="#6f6556" />
        </g>
      ) : null}
      {!done.has("exterior-windows") ? (
        <g>
          {/* a crack across one pane, a board over another */}
          <path d="M130,352l8,10l-4,8l10,10M138,362l8,-4" stroke="#d9e2ea" strokeWidth={1.4} fill="none" />
          <rect x={290} y={374} width={46} height={12} fill="#a08868" transform="rotate(-8 313 380)" />
          <circle cx={294} cy={379} r={1.6} fill="#5b4a36" />
          <circle cx={332} cy={374} r={1.6} fill="#5b4a36" />
        </g>
      ) : null}
      {burning ? (
        <g className={styles.smoke}>
          <circle cx={309} cy={112} r={9} fill="#e9e4da" />
          <circle cx={309} cy={112} r={8} fill="#e2ddd2" />
          <circle cx={309} cy={112} r={10} fill="#ece8df" />
        </g>
      ) : null}
    </svg>
  );
}
