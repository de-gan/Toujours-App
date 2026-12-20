"use client";

/**
 * Inside the cottage: one room as an illustrated cut-away, and everything
 * you can do in it. Tap the door, the floor, the window, the lamp, the
 * hearth: each opens its steps, and once restored, what it is for (the lamp
 * to switch, the fire to light, a finish to choose).
 *
 * State is the garden's: the same WorldStore, filled from the same snapshot
 * (world_snapshot carries the house), the same live re-reads when the other
 * partner does something, the same clock. The house adds one timer, for
 * the next moment it changes by itself (a step dry, a fire out). Each room
 * is its own chunk, loaded when it is opened.
 */
import { Hourglass } from "lucide-react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { findKeepsake, loadWorld } from "../../actions";
import type { WorldCatalog } from "../../catalog";
import { WorldStore, useWorld } from "../../client/store";
import { useWorldLive } from "../../client/use-world-live";
import { HOUSE_CATEGORIES, type HouseCategory, type KeepsakeId, type RoomId, type TrackId } from "../../constants";
import { isBurning, nextHouseChange, roomLook, stepsOf, type RoomLook } from "../../house/look";
import { useWorldI18n } from "../../i18n/client";
import type { WorldState } from "../../model";
import { KEEPSAKE_SPOTS, ROOM, ROOMS, spotAnchor } from "../../scene/house";
import { keepsakeShown, noteText, pieceLife, roomLife } from "../../house/life";
import { HouseMusic, storedVolume, type Voice } from "../../house/music";
import type { FurnishingInfo } from "../../catalog";
import type { RoomArtProps } from "../../art/house/parts";
import worldStyles from "../../art/world.module.css";
import styles from "../../art/house/house.module.css";
import type { Person } from "../garden/garden-context";
import { useClock, usePageHidden } from "../shared/world-hooks";
import { useWorldRun } from "../shared/use-world-run";
import { HouseProvider, useHouse, type HouseAction, type HouseMusicControl, type HouseSelection, type HouseValue } from "./house-context";
import { moveTo } from "../../house/grid";
import { EditorStage } from "./editor-stage";
import { EditorTray } from "./editor-tray";
import { FurnishingArt, FurnishingGlows, PieceButtons, pieceLabel, roomPlacements, typeLookup, useLaidOut } from "./furnishings-layer";
import { HouseHud, RoomNav } from "./house-hud";
import { HousePanel } from "./house-panels";
import { useRoomEditor } from "./use-room-editor";

type Art = ComponentType<RoomArtProps>;

/** Each room, and its lights, as its own chunk. */
const ROOM_ART: Record<RoomId, { Scene: Art; Lights: Art }> = {
  living: {
    Scene: dynamic(() => import("../../art/house/living").then((m) => m.LivingRoom)),
    Lights: dynamic(() => import("../../art/house/living").then((m) => m.LivingLights)),
  },
  kitchen: {
    Scene: dynamic(() => import("../../art/house/kitchen").then((m) => m.Kitchen)),
    Lights: dynamic(() => import("../../art/house/kitchen").then((m) => m.KitchenLights)),
  },
  bedroom: {
    Scene: dynamic(() => import("../../art/house/bedroom").then((m) => m.Bedroom)),
    Lights: dynamic(() => import("../../art/house/bedroom").then((m) => m.BedroomLights)),
  },
};

const selectHouse = (s: WorldState) => s.house;
const NO_FRESH: ReadonlySet<HouseCategory> = new Set();
const pct = (n: number, of: number) => `${(n / of) * 100}%`;

export function HouseExperience({
  initial,
  catalog,
  me,
  partner,
  spaceId,
  room,
  className,
  preview = false,
}: {
  initial: WorldState;
  catalog: WorldCatalog;
  me: Person;
  partner: Person | null;
  spaceId: string;
  room: RoomId;
  className?: string;
  /** A sample house on the design pages: drawn like the real one, never live, never sent anything. */
  preview?: boolean;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const [store] = useState(() => new WorldStore(initial));
  const [selection, setSelection] = useState<HouseSelection | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [kettleOn, setKettleOn] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<HouseCategory>>(NO_FRESH);
  const { run, pending, error, setError, notes, note } = useWorldRun<HouseAction>({ store, w, locale, preview });
  const opener = useRef<HTMLElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hidden = usePageHidden();
  const phase = useWorld(store, (s: WorldState) => s.time.phase);
  const weather = useWorld(store, (s: WorldState) => s.time.weather?.kind ?? "clear");
  const house = useWorld(store, selectHouse);

  useWorldLive(spaceId, store, !preview);
  useClock(store, !preview);

  // The next moment the house changes by itself: re-read it then.
  useEffect(() => {
    const at = nextHouseChange(store.state, Date.now());
    if (at === null || preview) return;
    const wait = Math.max(1_000, at - Date.now() + 1_500);
    if (wait > 2 ** 31 - 1) return;
    const timer = window.setTimeout(async () => {
      setNow(Date.now());
      const result = await loadWorld();
      if (result.ok) store.replace(result.data);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [store, house, preview]);

  const look: RoomLook = useMemo(() => roomLook({ house }, catalog, room), [house, catalog, room]);
  const fixtures = useMemo(() => roomLife({ house }, room), [house, room]);
  const music = useHouseMusic(hidden, room);
  const playingPiece = music.playing?.piece ?? null;
  const latest = house.notes[0];
  const latestText = latest ? noteText(latest, locale, false) : null;
  const byId = useMemo(() => new Map(house.furnishings.map((f) => [f.id, f])), [house.furnishings]);
  const lifeOf = useCallback(
    (id: string, t: FurnishingInfo) => pieceLife(byId.get(id), t, { roomLamp: look.lampOn, now, playing: playingPiece, note: latestText }),
    [byId, look.lampOn, now, playingPiece, latestText],
  );
  const open = house.rooms.find((r) => r.id === room)?.open ?? room === "living";
  const burning = look.steps.fixtures >= 2 && isBurning(look.fireUntil, now);

  // Whatever was just restored (by you or, live, by your partner) settles in with a sparkle.
  const seen = useRef(look.steps);
  useEffect(
    () =>
      store.subscribe(() => {
        const next = roomLook(store.state, catalog, room).steps;
        const changed = HOUSE_CATEGORIES.filter((c) => next[c] > seen.current[c]);
        seen.current = next;
        if (!changed.length) return;
        setFresh(new Set(changed));
        window.setTimeout(() => setFresh(NO_FRESH), 1_400);
      }),
    [store, catalog, room],
  );

  const kettle = useCallback(() => {
    setKettleOn(true);
    window.setTimeout(() => setKettleOn(false), 4_000);
  }, []);

  const select = useCallback<HouseValue["select"]>(
    (next, from) => {
      setError(null);
      if (next && from) opener.current = from;
      if (!next) {
        const back = opener.current;
        opener.current = null;
        if (back?.isConnected) window.requestAnimationFrame(() => back.focus({ preventScroll: true }));
      }
      setSelection(next);
      setNow(Date.now());
      if (from && scroller.current && scroller.current.scrollWidth > scroller.current.clientWidth) {
        from.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
      }
    },
    [setError],
  );

  const nameOf = useCallback(
    (userId: string | null) => {
      // Mid-sentence ("Placed by you"); lines that start with a name capitalise it (sentence()).
      if (userId === me.id) return w.garden.you.toLocaleLowerCase(locale);
      if (partner && userId === partner.id) return partner.name;
      return w.garden.partner;
    },
    [me.id, partner, w, locale],
  );

  // Furnishing: what's in the room (or the draft, while arranging).
  const grid = catalog.roomById[room]?.grid ?? null;
  const typeOf = useMemo(() => typeLookup(house.furnishings, catalog), [house.furnishings, catalog]);
  const placed = useMemo(() => roomPlacements(house.furnishings, room), [house.furnishings, room]);
  const editor = useRoomEditor<HouseAction>({ store, catalog, room, w, locale, run, note, nameOf, setError });
  const chosen = editor.selected ? editor.draft.find((p) => p.id === editor.selected) : undefined;
  const shown = useMemo(
    () => (!editor.active ? placed : chosen && editor.hover ? moveTo(editor.draft, chosen, editor.hover) : editor.draft),
    [editor.active, editor.draft, editor.hover, chosen, placed],
  );
  const laid = useLaidOut(room, grid, shown, typeOf);
  const layout = useMemo(() => new Map(laid.map((x) => [x.p.id, x.at])), [laid]);
  const typeName = useCallback((id: string) => {
    const t = typeOf(id);
    return t ? w.furnishings[t.id].name : "";
  }, [typeOf, w]);

  const { start: startEditor, active: editing, changes } = editor;
  const arrange = useCallback(
    (pick?: string) => {
      setSelection(null);
      startEditor(pick);
    },
    [startEditor],
  );

  // Leaving the page with an unsaved arrangement asks first.
  useEffect(() => {
    if (!editing || !changes) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editing, changes]);

  // Phones: start the sideways view where the room's heart is.
  useEffect(() => {
    const el = scroller.current;
    const stage = el?.firstElementChild;
    if (!el || !(stage instanceof HTMLElement) || stage.offsetWidth <= el.clientWidth) return;
    el.scrollLeft = (ROOMS[room].focusX / ROOM.width) * stage.offsetWidth - el.clientWidth / 2;
  }, [room]);

  const value = useMemo<HouseValue>(
    () => ({ store, catalog, w, locale, me, partner, room, selection, select, pending, error, run, nameOf, note, kettle, preview, canArrange: editor.canArrange, arrange, music }),
    [store, catalog, w, locale, me, partner, room, selection, select, pending, error, run, nameOf, note, kettle, preview, editor.canArrange, arrange, music],
  );

  const { Scene, Lights } = ROOM_ART[room];
  const windowOpen = fixtures.windowOpen && look.steps.window >= 1;
  const art: RoomArtProps = { look, burning, kettle: kettleOn, fresh, windowOpen };

  return (
    <HouseProvider value={value}>
      <section
        aria-label={interpolate(w.house.sceneLabel, { room: w.rooms[room].name })}
        data-phase={phase}
        data-weather={weather}
        data-paused={hidden ? "" : undefined}
        data-arranging={editing && editor.selected ? "" : undefined}
        data-mood={fixtures.mood}
        data-lamp={look.lampOn ? "" : undefined}
        className={cn(worldStyles.frame, styles.room, className)}
      >
        <div ref={scroller} className={worldStyles.scroller}>
          <div ref={stageRef} className={worldStyles.stage}>
            <Scene {...art} />
            {grid ? <FurnishingArt room={room} grid={grid} laid={laid} lifeOf={lifeOf} ghost={editor.hover ? editor.selected : null} /> : null}
            <div aria-hidden className={styles.tint} />
            {look.steps.window >= 1 ? <WindowLight room={room} open={windowOpen} phase={phase} /> : null}
            <div className={cn(worldStyles.fill, styles.lights)}>
              <Lights {...art} />
              <FurnishingGlows laid={laid} lifeOf={lifeOf} uid={room} />
            </div>
            {open && !editing ? <Spots room={room} selection={selection} select={select} /> : null}
            {open && !editing ? (
              <PieceButtons
                laid={laid}
                active={selection?.kind === "piece" ? selection.id : null}
                label={(x) => pieceLabel(w.furnishings[x.t.id].name, house.furnishings.find((f) => f.id === x.p.id)?.placed_by ? nameOf(house.furnishings.find((f) => f.id === x.p.id)!.placed_by) : null, w.house.editor.placedBy)}
                onOpen={(id, el) => select(selection?.kind === "piece" && selection.id === id ? null : { kind: "piece", id }, el)}
              />
            ) : null}
            {open && !editing ? <Keepsakes room={room} phase={phase} /> : null}
            {editing ? <EditorStage editor={editor} room={room} w={w} stage={stageRef} layout={layout} name={typeName} /> : null}
            {[...fresh].map((c) => {
              const a = spotAnchor(room, c);
              return (
                <span key={c} aria-hidden className={styles.spark} style={{ left: pct(a.x - 20, ROOM.width), top: pct(a.y + 20, ROOM.height) }}>
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              );
            })}
          </div>
        </div>
        {!open ? <ClosedRoom room={room} /> : null}
        <HouseHud editing={editing} onDecorate={(el) => (editing ? editor.cancel() : editor.canArrange ? arrange() : select(selection?.kind === "decorate" ? null : { kind: "decorate" }, el))} />
        {!editing ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2400] flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-start sm:p-4">
            <RoomNav />
          </div>
        ) : null}
        <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-16 z-[2600] flex flex-col items-center gap-1.5 sm:top-20">
          {notes.map((n) => (
            <p
              key={n.id}
              className={cn(
                worldStyles.reward,
                "rounded-control px-3 py-1.5 text-small font-semibold shadow-[0_4px_14px_rgb(41_39_36/0.14)]",
                n.tone === "reward" ? "bg-paper/95 text-[#3f5f47]" : "bg-[#526d58] text-[#f3eedf]",
              )}
            >
              {n.text}
            </p>
          ))}
        </div>
        <AnimatePresence>
          {editing ? <EditorTray key="editor" editor={editor} /> : selection ? <HousePanel key={selectionKey(selection)} selection={selection} now={now} /> : null}
        </AnimatePresence>
      </section>
    </HouseProvider>
  );
}

/**
 * The music corner's player: one engine for the page, started only from a
 * press, stopped when you leave the room, waiting while the tab is hidden.
 */
function useHouseMusic(hidden: boolean, room: RoomId): HouseMusicControl {
  const engine = useRef<HouseMusic | null>(null);
  const [started, setStarted] = useState<{ piece: string; track: TrackId; room: RoomId } | null>(null);
  const [volume, setVolumeState] = useState(storedVolume);
  const supported = useSyncExternalStore(noSubscribe, HouseMusic.supported, () => false);
  useEffect(
    () => () => {
      engine.current?.close();
      engine.current = null;
    },
    [],
  );
  useEffect(() => {
    void engine.current?.pause(hidden);
  }, [hidden]);
  // Another room: the music stays behind.
  useEffect(() => () => engine.current?.stop(), [room]);
  const playing = started && started.room === room ? { piece: started.piece, track: started.track } : null;
  const play = useCallback(
    (piece: string, track: TrackId, voice: Voice) => {
      engine.current ??= new HouseMusic();
      void engine.current.play(track, voice).then((ok) => setStarted(ok ? { piece, track, room } : null));
    },
    [room],
  );
  const stop = useCallback(() => {
    engine.current?.stop();
    setStarted(null);
  }, []);
  const setVolume = useCallback((v: number) => {
    engine.current ??= new HouseMusic();
    engine.current.setVolume(v);
    setVolumeState(v);
  }, []);
  const piece = playing?.piece;
  const track = playing?.track;
  return useMemo(
    () => ({ supported, playing: piece && track ? { piece, track } : null, volume, play, stop, setVolume }),
    [supported, piece, track, volume, play, stop, setVolume],
  );
}

const noSubscribe = () => () => {};

/** Light through the window onto the floor: by the time of day; wider when the window is open. */
function WindowLight({ room, open, phase }: { room: RoomId; open: boolean; phase: string }) {
  const box = ROOMS[room].spots.window[0];
  if (!box) return null;
  const spread = open ? 1.25 : 1;
  // A patch of light on the floor just in front of the window, leaning with the sun.
  const x0 = box.x0 + 30;
  const x1 = box.x1 - 30;
  const slant = phase === "evening" ? 150 : phase === "night" ? 40 : 90;
  const top = 584;
  const floor = 740;
  const colour = phase === "evening" ? "#ffb86b" : phase === "night" ? "#b9c8f0" : "#fff3d6";
  const id = `beam-${room}`;
  const w = (x1 - x0) * spread * 1.15;
  return (
    <svg aria-hidden viewBox={`0 0 ${ROOM.width} ${ROOM.height}`} preserveAspectRatio="none" className={cn(worldStyles.fill, styles.beam)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colour} stopOpacity={0.85} />
          <stop offset="0.7" stopColor={colour} stopOpacity={0.3} />
          <stop offset="1" stopColor={colour} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`M${x0},${top}H${x1}L${x0 - slant + w},${floor}H${x0 - slant}Z`} fill={`url(#${id})`} />
    </svg>
  );
}

/** Small things hidden in the room, once their corner is restored: a glint to tap. */
function Keepsakes({ room, phase }: { room: RoomId; phase: string }) {
  const { store, catalog, w, run, note, select, preview, pending } = useHouse();
  const state = useWorld(store, (s: WorldState) => s);
  return (
    <>
      {catalog.keepsakes.map((k) => {
        const at = KEEPSAKE_SPOTS[k.id];
        if (!at || at.room !== room || !keepsakeShown(k, state, phase)) return null;
        return (
          <button
            key={k.id}
            type="button"
            aria-label={w.house.keepsake.look}
            data-keepsake={k.id}
            disabled={preview || pending !== null}
            className={styles.keepsake}
            style={{ left: pct(at.x - at.w / 2, ROOM.width), top: pct(at.y - at.h / 2, ROOM.height), width: pct(at.w, ROOM.width), height: pct(at.h, ROOM.height) }}
            onClick={(event) => {
              const el = event.currentTarget;
              const id: KeepsakeId = k.id;
              void run("keepsake", () => findKeepsake(id), () => {
                note(interpolate(w.house.keepsake.found, { item: w.keepsakes[id].a }), "reward");
                select({ kind: "keepsake", id }, el);
              });
            }}
          >
            <i />
          </button>
        );
      })}
    </>
  );
}

function selectionKey(s: HouseSelection): string {
  if (s.kind === "spot") return `spot:${s.category}`;
  if (s.kind === "locked") return `locked:${s.room}`;
  if (s.kind === "piece") return `piece:${s.id}`;
  if (s.kind === "keepsake") return `keepsake:${s.id}`;
  return s.kind;
}

/* ------------------------------------------------------------- spots */

/** One button per renovation category, over its part of the drawing. */
function Spots({ room, selection, select }: { room: RoomId; selection: HouseSelection | null; select: HouseValue["select"] }) {
  const { store, catalog, w } = useHouse();
  const house = useWorld(store, selectHouse);
  return (
    <div className="absolute inset-0">
      {HOUSE_CATEGORIES.map((category) => {
        const steps = stepsOf({ house }, catalog, room, category);
        // Restored, the furniture and the details are furnishings you can tap (and move) themselves.
        if ((category === "furniture" || category === "details") && steps.every((s) => s.status === "done")) return null;
        const canRestore = steps.some((s) => s.status === "available");
        const waiting = steps.some((s) => s.status === "waiting");
        const name = w.rooms[room].spots[category];
        const label = canRestore
          ? interpolate(w.house.spot.canRestore, { name })
          : waiting
            ? interpolate(w.house.spot.waiting, { name })
            : interpolate(w.house.spot.restored, { name });
        const active = selection?.kind === "spot" && selection.category === category;
        return ROOMS[room].spots[category].map((box, i) => (
          <button
            key={`${category}-${i}`}
            type="button"
            data-spot={category}
            aria-label={label}
            aria-pressed={active}
            tabIndex={i === 0 ? 0 : -1}
            onClick={(event) => select(active ? null : { kind: "spot", category }, event.currentTarget)}
            className={styles.spot}
            style={{
              left: pct(box.x0, ROOM.width),
              top: pct(box.y0, ROOM.height),
              width: pct(box.x1 - box.x0, ROOM.width),
              height: pct(box.y1 - box.y0, ROOM.height),
            }}
          >
            {i === 0 && (canRestore || waiting) ? (
              <span
                aria-hidden
                className={cn(styles.markerDot, canRestore ? cn(styles.marker, "bg-[#d8bb76] shadow-[0_0_0_3px_rgb(255_250_235/0.85)]") : "bg-paper/90 text-[#6b5a3a]")}
              >
                {canRestore ? <span className="size-2 rounded-full bg-[#fffaf0]" /> : <Hourglass className="size-3.5" strokeWidth={2} />}
              </span>
            ) : null}
          </button>
        ));
      })}
    </div>
  );
}

/* ------------------------------------------------------- closed room */

function ClosedRoom({ room }: { room: RoomId }) {
  const { w, select } = useHouse();
  return (
    <div className="absolute inset-0 z-[2300] grid place-items-center bg-[#2a221c]/55 p-6">
      <button
        type="button"
        onClick={(event) => select({ kind: "locked", room }, event.currentTarget)}
        className="pointer-events-auto max-w-xs cursor-pointer rounded-media bg-paper/95 px-5 py-4 text-center shadow-float"
      >
        <span className="block type-label text-ink-soft">{w.house.locked}</span>
        <span className="mt-1 block font-serif text-[1.25rem]">{w.rooms[room].name}</span>
      </button>
    </div>
  );
}
