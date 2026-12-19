"use client";

/**
 * The Meadow: the garden as one illustrated place, and everything you can
 * do in it. The page hands in the world as the database returned it, the
 * catalog, the two of you, and the fixed scenery (rendered on the server).
 *
 * State: the world lives in a WorldStore, replaced by each action's answer
 * and by live re-reads when the other partner changes something (and at
 * each change of the time of day, and at the new day). This component only
 * holds what is on screen: the selection, the mode, the action under way.
 */
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { loadWorld } from "../../actions";
import type { WorldCatalog } from "../../catalog";
import { WorldStore, useWorld } from "../../client/store";
import { useWorldLive } from "../../client/use-world-live";
import { STALE, useClock, usePageHidden } from "../shared/world-hooks";
import { WorldNav } from "../shared/world-nav";
import { useWorldI18n } from "../../i18n/client";
import type { WorldState } from "../../model";
import { PHONE_FOCUS_X, SCENE } from "../../scene/meadow";
import styles from "../../art/world.module.css";
import { COTTAGE_PAINTS } from "../../art/looks";
import { Ambient, GardenLights } from "./ambient";
import { EditorProvider } from "./editor";
import {
  Effects,
  GardenProvider,
  type ActionName,
  type GardenValue,
  type Mode,
  type Note,
  type Person,
  type Selection,
} from "./garden-context";
import { Hud } from "./hud";
import { PanelContent } from "./panels";
import { Beds, Decorations, DiscoveryThing, Places, Plots } from "./scene-items";
import { useI18n } from "@/i18n/client";

export function GardenExperience({
  initial,
  catalog,
  me,
  partner,
  spaceId,
  sky,
  moonAndStars,
  backdrop,
  foreground,
  nightLights,
  className,
  preview = false,
}: {
  initial: WorldState;
  catalog: WorldCatalog;
  me: Person;
  partner: Person | null;
  spaceId: string;
  sky: ReactNode;
  moonAndStars: ReactNode;
  backdrop: ReactNode;
  foreground: ReactNode;
  nightLights: ReactNode;
  className?: string;
  /**
   * A sample world on the design pages: drawn and selectable like the real
   * one, but never live, never re-read and never sent anything.
   */
  preview?: boolean;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const [store] = useState(() => new WorldStore(initial));
  const [effects] = useState(() => new Effects());
  const [selection, setSelection] = useState<Selection | null>(null);
  const [mode, setModeState] = useState<Mode>({ kind: "play" });
  const [pending, setPending] = useState<ActionName | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const busy = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const hidden = usePageHidden();
  const phase = useWorld(store, (s: WorldState) => s.time.phase);
  const weather = useWorld(store, (s: WorldState) => s.time.weather?.kind ?? "clear");
  const paint = useWorld(store, (s: WorldState) => s.world.cosmetics.cottage ?? "original");
  const paintStyle = useMemo(() => {
    const p = COTTAGE_PAINTS[paint];
    return {
      "--cottage-shutter": p.shutter,
      "--cottage-shutter-shade": p.shutterShade,
      "--cottage-door": p.door,
      "--cottage-door-shade": p.doorShade,
    } as CSSProperties;
  }, [paint]);

  useWorldLive(spaceId, store, !preview);
  useClock(store, !preview);

  const note = useCallback((text: string, tone: Note["tone"]) => {
    const id = Date.now() + Math.random();
    setNotes((current) => [...current.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setNotes((current) => current.filter((n) => n.id !== id)), 3_200);
  }, []);

  const select = useCallback<GardenValue["select"]>((next, from) => {
    setError(null);
    if (next && from) opener.current = from;
    if (!next) {
      // Back to what opened the panel, if it is still there.
      const back = opener.current;
      opener.current = null;
      if (back?.isConnected) window.requestAnimationFrame(() => back.focus({ preventScroll: true }));
    }
    setSelection(next);
    // On phones, bring what was tapped into view.
    if (from && scroller.current && scroller.current.scrollWidth > scroller.current.clientWidth) {
      from.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  }, []);

  const setMode = useCallback((next: Mode) => {
    setError(null);
    setModeState(next);
  }, []);

  const nameOf = useCallback(
    (userId: string | null) => {
      if (userId === me.id) return w.garden.you;
      if (partner && userId === partner.id) return partner.name;
      return w.garden.partner;
    },
    [me.id, partner, w],
  );

  const run = useCallback<GardenValue["run"]>(
    async (name, send, after) => {
      if (busy.current || preview) return false;
      busy.current = true;
      setPending(name);
      setError(null);
      const previous = store.state;
      try {
        const result = await send();
        if (!result.ok) {
          setError(w.errors[result.error]);
          if (STALE.has(result.error)) {
            const fresh = await loadWorld();
            if (fresh.ok) store.replace(fresh.data);
          }
          return false;
        }
        const next = result.data;
        store.replace(next);
        // What it brought, as passing notes (the amounts are the database's).
        const dew = next.world.dewdrops - previous.world.dewdrops;
        const xp = next.world.xp - previous.world.xp;
        if (dew > 0) note(plural(w.garden.rewards.dew, dew, locale), "reward");
        if (xp > 0) note(w.garden.rewards.xp.replace("{count}", String(xp)), "reward");
        if (next.world.level > previous.world.level) note(w.garden.rewards.level.replace("{level}", String(next.world.level)), "news");
        const had = new Set(previous.achievements.map((a) => a.id));
        for (const a of next.achievements) if (!had.has(a.id)) note(w.achievements[a.id].name, "news");
        after?.(next, previous);
        return true;
      } finally {
        busy.current = false;
        setPending(null);
      }
    },
    [store, w, locale, note, preview],
  );

  // Phones: start the sideways view at the heart of the garden.
  useEffect(() => {
    const el = scroller.current;
    const stage = el?.firstElementChild;
    if (!el || !(stage instanceof HTMLElement) || stage.offsetWidth <= el.clientWidth) return;
    el.scrollLeft = (PHONE_FOCUS_X / SCENE.width) * stage.offsetWidth - el.clientWidth / 2;
  }, []);

  // Escape leaves moving a plant.
  useEffect(() => {
    if (mode.kind !== "move") return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setModeState({ kind: "play" });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode.kind]);

  const value = useMemo<GardenValue>(
    () => ({ store, catalog, w, locale, me, partner, selection, select, mode, setMode, pending, error, run, effects, nameOf, note }),
    [store, catalog, w, locale, me, partner, selection, select, mode, setMode, pending, error, run, effects, nameOf, note],
  );

  return (
    <GardenProvider value={value}>
      <EditorProvider>
        <section
          aria-label={w.garden.sceneLabel}
          data-phase={phase}
          data-weather={weather}
          data-paused={hidden ? "" : undefined}
          className={cn(styles.frame, mode.kind === "edit" && styles.editing, className)}
          style={paintStyle}
        >
          {sky}
          <div ref={scroller} className={styles.scroller}>
            <div className={styles.stage}>
              <div aria-hidden className={styles.lawnBeyond} />
              {backdrop}
              <Beds />
              <Ambient />
              <div className={styles.items}>
                <Places />
                <Plots />
                <Decorations />
                <DiscoveryThing />
              </div>
              {foreground}
              <div aria-hidden className={styles.tint} />
              {moonAndStars}
              <div className={cn(styles.fill, styles.lights)}>
                {nightLights}
                <GardenLights />
              </div>
            </div>
          </div>
          <div aria-hidden className={styles.rainShade} />
          <div aria-hidden className={styles.rain} />
          {weather === "rain" ? <p className="sr-only">{w.garden.hud.rain}</p> : null}
          <Hud />
          {mode.kind === "play" ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2400] flex justify-center p-3 sm:justify-start pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
              <WorldNav current="garden" w={w} locale={locale} />
            </div>
          ) : null}
          <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-16 z-[2600] flex flex-col items-center gap-1.5 sm:top-20">
            {notes.map((n) => (
              <p
                key={n.id}
                className={cn(
                  styles.reward,
                  "rounded-control px-3 py-1.5 text-small font-semibold shadow-[0_4px_14px_rgb(41_39_36/0.14)]",
                  n.tone === "reward" ? "bg-paper/95 text-[#3f5f47]" : "bg-[#526d58] text-[#f3eedf]",
                )}
              >
                {n.text}
              </p>
            ))}
          </div>
          <AnimatePresence>{selection ? <PanelContent key={selectionKey(selection)} /> : null}</AnimatePresence>
        </section>
      </EditorProvider>
    </GardenProvider>
  );
}

function selectionKey(selection: Selection): string {
  switch (selection.kind) {
    case "plant":
    case "decor":
      return `${selection.kind}:${selection.id}`;
    case "slot":
      return `slot:${selection.plot}:${selection.slot}`;
    case "lockedPlot":
      return `locked:${selection.plot}`;
    case "place":
      return `place:${selection.place}`;
    case "found":
      return `found:${selection.id}`;
    default:
      return selection.kind;
  }
}
