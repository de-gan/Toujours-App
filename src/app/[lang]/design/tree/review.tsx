"use client";

/** The tree at any age: the live page's own component, over an in-memory tree. Labels are for development and stay in English. */
import { useMemo, useState } from "react";
import { STAGE_IDS } from "@/features/tree/constants";
import { TreeExperience, type TreeIO } from "@/features/tree/components/tree-experience";
import { TreePortrait } from "@/features/tree/components/tree-portrait";
import type { TreeState } from "@/features/tree/model";
import type { Phase } from "@/features/tree/pixel/palette";
import { FROM, GROWTH } from "./sample";

const ME = { id: "00000000-0000-4000-8000-000000000001", name: "Robin" };
const PARTNER = { id: "00000000-0000-4000-8000-000000000002", name: "Camille" };

type Options = { cycles: number; phase: Phase; seed: number; planted: boolean; watered: "no" | "me" | "partner" };

function sample({ cycles, phase, seed, planted, watered }: Options): TreeState {
  return {
    clock: { now: "2027-01-05T12:00:00Z", today: "2027-01-05", next_day_at: "2027-01-06T05:00:00Z", phase, next_phase_at: "2027-01-05T22:00:00Z" },
    growth: GROWTH,
    characters: [],
    tree: planted
      ? {
          seed, cycles, planted_by: ME.id, planted_at: "2027-01-05T12:00:00Z", planted_day: "2027-01-05", version: 1,
          stage: STAGE_IDS[FROM.findLastIndex((from) => from <= cycles)],
          days_watered: cycles + (watered === "no" ? 0 : 1),
          dewdrops: cycles + (watered === "no" ? 0 : 1),
          watered_today: watered === "no" ? null : { by: watered === "me" ? ME.id : PARTNER.id, at: "2027-01-05T12:00:00Z" },
        }
      : null,
  };
}

/** The database's rules, in miniature: one tree, one watering a day, one Dewdrop. */
function memory(start: TreeState): TreeIO {
  let state = start;
  const later = <T,>(value: T) => new Promise<T>((done) => window.setTimeout(() => done(value), 250));
  return {
    read: () => later({ ok: true, data: state }),
    plant: () => {
      state = { ...sample({ cycles: 0, phase: state.clock.phase, seed: 7, planted: true, watered: "no" }), characters: state.characters };
      return later({ ok: true, data: state });
    },
    water: () => {
      const { tree } = state;
      if (!tree) return later({ ok: false, error: "not_planted" });
      const granted = tree.watered_today === null;
      if (granted) state = { ...state, tree: { ...tree, version: tree.version + 1, dewdrops: tree.dewdrops + 1, days_watered: tree.days_watered + 1, watered_today: { by: ME.id, at: state.clock.now } } };
      return later({ ok: true, data: state, granted });
    },
    save: (look) => {
      state = { ...state, tree: state.tree && { ...state.tree, version: state.tree.version + 1 }, characters: [...state.characters.filter((c) => c.user_id !== ME.id), { user_id: ME.id, look }] };
      return later({ ok: true, data: state });
    },
  };
}

export function TreeReview() {
  const [options, setOptions] = useState<Options>({ cycles: 0, phase: "evening", seed: 7, planted: true, watered: "no" });
  const set = (patch: Partial<Options>) => setOptions((current) => ({ ...current, ...patch }));
  const state = useMemo(() => sample(options), [options]);
  const io = useMemo(() => memory(state), [state]);
  const field = "h-11 rounded-control bg-ivory px-3 text-small text-ink";
  return (
    <div className="flex flex-col gap-4 p-4">
      <h1 className="font-serif text-subheading">The tree, at any age</h1>
      <form className="flex flex-wrap items-end gap-3 text-caption text-ink-soft" onSubmit={(e) => e.preventDefault()}>
        <label className="flex min-w-60 flex-1 flex-col gap-1">
          Watered days: {options.cycles}
          <input type="range" min={0} max={1825} value={options.cycles} onChange={(e) => set({ cycles: Number(e.target.value) })} className="h-11 w-full accent-(--color-primary)" />
        </label>
        <label className="flex flex-col gap-1">Exact day<input type="number" min={0} max={9999} value={options.cycles} onChange={(e) => set({ cycles: Math.max(0, Math.min(9999, Math.floor(Number(e.target.value)) || 0)) })} className={`${field} w-24`} /></label>
        <label className="flex flex-col gap-1">Light<select value={options.phase} onChange={(e) => set({ phase: e.target.value as Phase })} className={field}><option>day</option><option>evening</option><option>night</option></select></label>
        <label className="flex flex-col gap-1">Watered today<select value={options.watered} onChange={(e) => set({ watered: e.target.value as Options["watered"] })} className={field}><option>no</option><option>me</option><option>partner</option></select></label>
        <label className="flex flex-col gap-1">Tree<input type="number" min={1} value={options.seed} onChange={(e) => set({ seed: Math.max(1, Math.floor(Number(e.target.value)) || 1) })} className={`${field} w-24`} /></label>
        <label className="flex h-11 items-center gap-2"><input type="checkbox" checked={options.planted} onChange={(e) => set({ planted: e.target.checked })} />Planted</label>
      </form>
      <TreeExperience key={JSON.stringify(options)} initial={state} io={io} me={ME} partner={PARTNER} spaceId={null} className="-mx-4 h-[calc(100dvh-10.5rem)] min-h-96 lg:mx-0 lg:rounded-sheet" />
      <div className="flex flex-wrap gap-4" aria-label="Home sizes">
        <TreePortrait state={state} className="h-36 w-40" />
        <TreePortrait state={state} className="h-48 w-80" />
      </div>
    </div>
  );
}
