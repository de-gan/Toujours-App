"use client";

/**
 * Arranging a room: a draft of its whole arrangement, changed freely on
 * this screen, then saved in one go (house_arrange) against the version it
 * started from. Nothing is sent before you save; Cancel drops the draft.
 *
 * If the other partner saves the room while you're arranging, the draft
 * is replayed on top of theirs (every piece you changed, as you left it,
 * where it still fits) and you're told; a save that crosses theirs is
 * refused by the database (conflict) and replayed the same way. Nothing is
 * ever silently overwritten.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { interpolate, plural } from "@/i18n/format";
import type { Locale } from "@/i18n/config";
import { arrangeRoom } from "../../actions";
import type { WorldCatalog } from "../../catalog";
import { useWorld, type WorldStore } from "../../client/store";
import type { FurnishingId, MaterialPart, RoomId, SwatchId } from "../../constants";
import {
  applyPreset,
  changeCount,
  checkArrangement,
  firstFit,
  moveTo,
  nudge as nudgeTarget,
  putAway as putAwayPiece,
  rebase,
  replace as replacePiece,
  update,
  type Direction,
  type FitContext,
  type Placement,
  type Target,
} from "../../house/grid";
import { surfaceReady } from "../../house/look";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldState } from "../../model";
import { PRESETS, type PresetId } from "../../scene/house-presets";
import type { Run } from "../shared/use-world-run";
import { roomPlacements } from "./furnishings-layer";

export type EditorTab = "room" | "stored" | "shop" | "layouts" | "finishes";

const selectHouse = (s: WorldState) => s.house;
const selectEvents = (s: WorldState) => s.events;

export function useRoomEditor<A extends string>({
  store,
  catalog,
  room,
  w,
  locale,
  run,
  note,
  nameOf,
  setError,
}: {
  store: WorldStore;
  catalog: WorldCatalog;
  room: RoomId;
  w: WorldDictionary;
  locale: Locale;
  run: Run<A | "arrange">;
  note: (text: string, tone: "reward" | "news" | "error") => void;
  nameOf: (id: string | null) => string;
  setError: (message: string | null) => void;
}) {
  const house = useWorld(store, selectHouse);
  const events = useWorld(store, selectEvents);
  const grid = catalog.roomById[room]?.grid ?? null;
  const info = house.rooms.find((r) => r.id === room);
  const version = info?.version ?? 0;

  const [active, setActive] = useState(false);
  const [base, setBase] = useState<Placement[]>([]);
  const [baseVersion, setBaseVersion] = useState(0);
  const [draft, setDraft] = useState<Placement[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<Target | null>(null);
  const [tab, setTab] = useState<EditorTab>("room");
  const [banner, setBanner] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [recheck, setRecheck] = useState(0);
  const saving = useRef(false);
  const crossed = useRef(false);

  const ready = useMemo(() => new Set<string>(house.progress.filter((p) => p.ready).map((p) => p.project)), [house.progress]);
  const typeMap = useMemo(() => new Map(house.furnishings.map((f) => [f.id, catalog.furnishingById[f.type]])), [house.furnishings, catalog]);
  const ctx: FitContext | null = useMemo(
    () =>
      grid
        ? {
            room,
            grid,
            typeOf: (id: string) => typeMap.get(id),
            ready,
            windowReady: surfaceReady({ house }, catalog, room, "window"),
            swatchOpen: new Set(house.swatches_open),
            familyOf: (s: string) => catalog.swatchById[s as SwatchId]?.family,
          }
        : null,
    [grid, room, typeMap, ready, house, catalog],
  );

  /** Decorating a room opens with its furniture step (world_rooms.grid.project). */
  const canArrange = !!grid && ready.has(grid.project) && !!info?.open;
  const current = useMemo(() => roomPlacements(house.furnishings, room), [house.furnishings, room]);

  const start = useCallback(
    (select?: string) => {
      setBase(current);
      setDraft(current);
      setBaseVersion(version);
      setSelected(select ?? null);
      setTab("room");
      setBanner(null);
      setConfirming(false);
      setError(null);
      setActive(true);
    },
    [current, version, setError],
  );

  const stop = useCallback(() => {
    setActive(false);
    setSelected(null);
    setHover(null);
    setConfirming(false);
    setBanner(null);
  }, []);

  // The other partner saved the room meanwhile (or crossed your save): replay yours on theirs.
  useEffect(() => {
    if (!active || saving.current || !ctx || version === baseVersion) return;
    const result = rebase(base, draft, current, ctx);
    const by = events.find((e) => e.kind === "house_arranged" && e.subject === room)?.actor_id ?? null;
    const who = nameOf(by);
    const line = interpolate(crossed.current ? w.house.editor.conflictSaved : w.house.editor.partnerSaved, { actor: who });
    crossed.current = false;
    setBase(current);
    setBaseVersion(version);
    setDraft(result.items);
    setSelected((s) => (s && result.items.some((p) => p.id === s) ? s : null));
    setBanner(result.dropped ? `${line} ${plural(w.house.editor.partnerDropped, result.dropped, locale)}` : line);
    // Only when the room's version moves (or a save was refused).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, active, recheck]);

  const changes = useMemo(() => changeCount(base, draft), [base, draft]);

  const select = useCallback((id: string | null) => {
    setSelected(id);
    setHover(null);
    setError(null);
  }, [setError]);

  /**
   * Brings a stored piece in, at the first place it fits, and selects it.
   * `known` names a piece this render doesn't know yet (just bought).
   */
  const bringIn = useCallback(
    (id: string, known?: { type: FurnishingId; materials: Placement["materials"] }) => {
      if (!ctx) return false;
      const f = known ?? house.furnishings.find((x) => x.id === id);
      const t = f ? catalog.furnishingById[f.type] : undefined;
      if (!t || !f) return false;
      if (t.rooms && !t.rooms.includes(room)) {
        setError(w.errors.not_eligible);
        return false;
      }
      const here: FitContext = { ...ctx, typeOf: (x) => (x === id ? t : ctx.typeOf(x)) };
      const piece: Placement = { id, layer: t.layer, col: null, row: null, flipped: false, parent: null, shelf: null, spot: null, materials: f.materials };
      const target = firstFit(draft, piece, t, here);
      if (!target) {
        setError(w.house.editor.noRoom);
        return false;
      }
      setDraft((d) => moveTo(d, piece, target));
      setSelected(id);
      setError(null);
      return true;
    },
    [ctx, house.furnishings, catalog, draft, room, setError, w],
  );

  const place = useCallback(
    (target: Target) => {
      if (!selected) return;
      const piece = draft.find((p) => p.id === selected);
      if (!piece) return;
      setDraft((d) => moveTo(d, piece, target));
      setHover(null);
    },
    [selected, draft],
  );

  const nudge = useCallback(
    (dir: Direction) => {
      if (!selected || !ctx) return;
      const target = nudgeTarget(draft, selected, dir, ctx);
      if (target) place(target);
    },
    [selected, ctx, draft, place],
  );

  const turn = useCallback(() => {
    if (!selected) return;
    setDraft((d) => d.map((p) => (p.id === selected ? { ...p, flipped: !p.flipped } : p)));
  }, [selected]);

  const setMaterial = useCallback(
    (part: MaterialPart, swatch: SwatchId | null) => {
      if (!selected) return;
      setDraft((d) => {
        const p = d.find((x) => x.id === selected);
        if (!p) return d;
        const materials = { ...p.materials };
        if (swatch) materials[part] = swatch;
        else delete materials[part];
        return update(d, selected, { materials });
      });
    },
    [selected],
  );

  const putAway = useCallback(() => {
    if (!selected) return;
    setDraft((d) => putAwayPiece(d, selected));
    setSelected(null);
  }, [selected]);

  const replaceWith = useCallback(
    (id: string) => {
      if (!selected || !ctx) return;
      const f = house.furnishings.find((x) => x.id === id);
      if (!f) return;
      const next = replacePiece(draft, selected, { id, layer: f.layer ?? "floor", col: null, row: null, flipped: false, parent: null, shelf: null, spot: null, materials: f.materials }, ctx);
      if (!next) {
        setError(w.house.editor.noRoom);
        return;
      }
      setDraft(next);
      setSelected(id);
      setError(null);
    },
    [selected, ctx, house.furnishings, draft, setError, w],
  );

  const usePreset = useCallback(
    (id: PresetId) => {
      if (!ctx) return;
      const preset = PRESETS[room].find((p) => p.id === id);
      if (!preset) return;
      const draftIds = new Set(draft.map((p) => p.id));
      const owned = house.furnishings
        .filter((f) => f.room === null || f.room === room)
        .map((f) => ({ id: f.id, type: f.type, room: draftIds.has(f.id) ? room : null, materials: draft.find((p) => p.id === f.id)?.materials ?? f.materials }));
      const next = applyPreset(preset.pieces, owned, ctx);
      setDraft(next);
      setSelected(null);
      const missing = preset.pieces.length - next.length;
      note(interpolate(w.house.editor.layoutUsed, { name: w.house.editor.presets[id] }), "news");
      if (missing > 0) note(plural(w.house.editor.layoutMissing, missing, locale), "news");
    },
    [ctx, room, draft, house.furnishings, note, w, locale],
  );

  const previous = useMemo(() => info?.previous ?? [], [info]);
  const usePrevious = useCallback(() => {
    if (!ctx) return;
    // Only pieces still here or stored can come back; the rest are left out.
    const here = new Set(house.furnishings.filter((f) => f.room === null || f.room === room).map((f) => f.id));
    let next: Placement[] = [];
    for (const p of previous) {
      if (!here.has(p.id)) continue;
      const tried = [...next, p];
      if (checkArrangement(tried, ctx) === null) next = tried;
    }
    setDraft(next);
    setSelected(null);
  }, [ctx, house.furnishings, previous, room]);

  const restart = useCallback(() => {
    setDraft(base);
    setSelected(null);
  }, [base]);

  const save = useCallback(async () => {
    if (!ctx) return;
    const refusal = checkArrangement(draft, ctx);
    if (refusal) {
      setError(w.errors[refusal]);
      return;
    }
    saving.current = true;
    const ok = await run(
      "arrange",
      () => arrangeRoom({ room, version: baseVersion, items: draft }),
      () => note(interpolate(w.house.editor.saved, { Room: capitalize(w.rooms[room].the) }), "news"),
    );
    saving.current = false;
    if (ok) {
      stop();
      return;
    }
    // Refused because the room moved on meanwhile (run re-read the world): replay on it.
    const now = store.state.house.rooms.find((r) => r.id === room)?.version ?? 0;
    if (now !== baseVersion) {
      crossed.current = true;
      setRecheck((n) => n + 1);
    }
  }, [ctx, draft, run, room, baseVersion, note, w, stop, setError, store]);

  const cancel = useCallback(() => {
    if (changes > 0) setConfirming(true);
    else stop();
  }, [changes, stop]);

  return {
    active,
    canArrange,
    grid,
    ctx,
    draft,
    base,
    selected,
    hover,
    setHover,
    tab,
    setTab,
    changes,
    banner,
    setBanner,
    confirming,
    setConfirming,
    previous,
    start,
    stop,
    select,
    bringIn,
    place,
    nudge,
    turn,
    setMaterial,
    putAway,
    replaceWith,
    usePreset,
    usePrevious,
    restart,
    save,
    cancel,
  };
}

export type RoomEditor = ReturnType<typeof useRoomEditor>;

const capitalize = (s: string) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);
