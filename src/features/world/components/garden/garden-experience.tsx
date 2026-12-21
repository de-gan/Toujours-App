"use client";

/**
 * The Meadow: the garden as one illustrated place, and everything you can
 * do in it. The page hands in the world as the database returned it, the
 * catalog and the two of you. The picture is pixel art (meadow-picture.tsx),
 * drawn at a whole number of device pixels per art pixel; the buttons over it
 * stand on the same geometry (scene/meadow.ts).
 *
 * State: the world lives in a WorldStore, replaced by each action's answer
 * and by live re-reads when the other partner changes something (and at
 * each change of the time of day, and at the new day). This component only
 * holds what is on screen: the selection, the mode, the action under way.
 */
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { WorldCatalog } from "../../catalog";
import { WorldStore, useWorld } from "../../client/store";
import { useWorldLive } from "../../client/use-world-live";
import { useClock, usePageHidden } from "../shared/world-hooks";
import { useWorldRun } from "../shared/use-world-run";
import { WorldNav } from "../shared/world-nav";
import { useWorldI18n } from "../../i18n/client";
import type { WorldState } from "../../model";
import { PHONE_FOCUS_X, SCENE } from "../../scene/meadow";
import styles from "../../art/world.module.css";
import { ART_H, ART_W } from "../../pixel/core";
import { cssOf } from "../../pixel/palette";
import { usePixelFit } from "../../pixel/stage";
import { EditorProvider } from "./editor";
import {
  Effects,
  GardenProvider,
  type ActionName,
  type GardenValue,
  type Mode,
  type Person,
  type Selection,
} from "./garden-context";
import { Hud } from "./hud";
import { PanelContent } from "./panels";
import { MeadowPicture } from "./meadow-picture";
import { Decorations, DiscoveryThing, Places, Plots } from "./scene-items";
import { useI18n } from "@/i18n/client";

export function GardenExperience({
  initial,
  catalog,
  me,
  partner,
  spaceId,
  className,
  preview = false,
}: {
  initial: WorldState;
  catalog: WorldCatalog;
  me: Person;
  partner: Person | null;
  spaceId: string;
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
  const { run, pending, error, setError, notes, note } = useWorldRun<ActionName>({ store, w, locale, preview });
  const opener = useRef<HTMLElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const hidden = usePageHidden();
  const phase = useWorld(store, (s: WorldState) => s.time.phase);
  const weather = useWorld(store, (s: WorldState) => s.time.weather?.kind ?? "clear");
  // One art pixel: a whole number of device pixels. Phones (narrow, portrait)
  // fit the height and pan sideways, exactly where the stage used to pan.
  const { px } = usePixelFit(frame, ART_W, ART_H, { pans: pansAt });
  const stageStyle = useMemo<CSSProperties>(
    () =>
      px
        ? ({ width: ART_W * px, height: ART_H * px, marginBlock: `max(0px, calc((100cqh - ${ART_H * px}px) / 2))`, "--px": px } as CSSProperties)
        : { visibility: "hidden" },
    [px],
  );

  useWorldLive(spaceId, store, !preview);
  useClock(store, !preview);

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
  }, [setError]);

  const setMode = useCallback((next: Mode) => {
    setError(null);
    setModeState(next);
  }, [setError]);

  const nameOf = useCallback(
    (userId: string | null) => {
      if (userId === me.id) return w.garden.you;
      if (partner && userId === partner.id) return partner.name;
      return w.garden.partner;
    },
    [me.id, partner, w],
  );

  // Phones: start the sideways view at the heart of the garden (once it has its size).
  const focused = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    const stage = el?.firstElementChild;
    if (!px || focused.current || !el || !(stage instanceof HTMLElement)) return;
    focused.current = true;
    if (stage.offsetWidth <= el.clientWidth) return;
    el.scrollLeft = (PHONE_FOCUS_X / SCENE.width) * stage.offsetWidth - el.clientWidth / 2;
  }, [px]);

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
          ref={frame}
          aria-label={w.garden.sceneLabel}
          data-phase={phase}
          data-weather={weather}
          data-paused={hidden ? "" : undefined}
          className={cn(styles.frame, mode.kind === "edit" && styles.editing, className)}
          // the mat round the picture when it is letterboxed: the lawn's own deepest green
          style={{ background: cssOf("grass1", phase) }}
        >
          <div ref={scroller} data-scroller className={styles.scroller}>
            <div className={cn(styles.stage, styles.pixelStage)} style={stageStyle}>
              {px ? <MeadowPicture px={px} /> : null}
              <div className={styles.items}>
                <Places />
                <Plots />
                <Decorations />
                <DiscoveryThing />
              </div>
            </div>
          </div>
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

/** Pan exactly where the Meadow always has: below 64rem, unless the frame is at least 16:9. */
const pansAt = (width: number, height: number) => !(width >= 1024 || width / height >= 16 / 9);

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
