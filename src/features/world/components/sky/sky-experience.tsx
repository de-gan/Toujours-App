"use client";

/**
 * The constellation: your shared star map. Looking (pan, zoom, open a star
 * or a constellation) is the default; Arrange places, moves and connects
 * stars as a draft you save. Personal words, photos and constellation names
 * save on their own, each refused if the partner changed it meanwhile.
 *
 * Both partners see changes live (useWorldLive re-reads the world on every
 * event). While you arrange, your draft is a list of operations replayed on
 * the newest sky, so a partner's save shows up under your changes instead
 * of being overwritten; a save made against an older sky is refused by the
 * database and simply tried again on top of the new one.
 */
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { loadStarImages, loadWorld } from "../../actions";
import { WorldStore, useWorld } from "../../client/store";
import { useWorldLive } from "../../client/use-world-live";
import { useWorldI18n } from "../../i18n/client";
import type { WorldState } from "../../model";
import { SkyDefs } from "../../sky/art";
import { centreOn, clampCamera, fitPoints, fitScale, inSky, toSky, zoomAt, type Camera, type Point } from "../../sky/camera";
import { applyOps, type Sky, type SkyOp } from "../../sky/draft";
import styles from "../../sky/sky.module.css";
import type { Note, Person } from "../garden/garden-context";
import { STALE, useClock, usePageHidden } from "../shared/world-hooks";
import { WorldNav } from "../shared/world-nav";
import { SkyCanvas } from "./sky-canvas";
import { SkyProvider, type SkyAction, type SkyMode, type SkySelection, type SkyValue, type StarImages } from "./sky-context";
import { ArrangeBar, SkyHud, ZoomControls } from "./sky-hud";
import { SkyPanel } from "./sky-panels";

const selectStars = (s: WorldState) => s.stars;
const selectConstellations = (s: WorldState) => s.constellations;
const selectLinks = (s: WorldState) => s.links;

export function SkyExperience({
  initial,
  me,
  partner,
  spaceId,
  className,
}: {
  initial: WorldState;
  me: Person;
  partner: Person | null;
  spaceId: string;
  className?: string;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const [store] = useState(() => new WorldStore(initial));
  const [selection, setSelection] = useState<SkySelection | null>(null);
  const [mode, setModeState] = useState<SkyMode>({ kind: "look" });
  const [pending, setPending] = useState<SkyAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [ops, setOps] = useState<SkyOp[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [cameraState, setCameraState] = useState<Camera | null>(null);
  const [images, setImages] = useState<{ urls: StarImages; expiresAt: number; key: string }>({ urls: {}, expiresAt: 0, key: "" });
  const busy = useRef(false);
  const opener = useRef<Element | null>(null);
  const hidden = usePageHidden();

  useWorldLive(spaceId, store);
  useClock(store);

  const stars = useWorld(store, selectStars);
  const constellations = useWorld(store, selectConstellations);
  const links = useWorld(store, selectLinks);
  const base = useMemo<Sky>(
    () => ({
      stars: stars.map((s) => ({ id: s.id, x: s.x, y: s.y, constellation_id: s.constellation_id })),
      constellations: constellations.map((c) => ({ id: c.id, name: c.name, description: c.description, dated: c.dated, hue: c.hue })),
      links: links.map((l) => ({ constellation_id: l.constellation_id, a: l.a, b: l.b })),
    }),
    [stars, constellations, links],
  );
  const view = useMemo(() => applyOps(base, ops), [base, ops]);

  // The camera: fitted to the placed stars until you move it.
  const camera = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) return null;
    if (cameraState) return clampCamera(cameraState, size);
    return fitPoints(
      view.stars.flatMap((s) => (s.x !== null && s.y !== null ? [{ x: s.x, y: s.y }] : [])),
      size,
    );
    // Only the first fit follows the stars; after that the camera is yours.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, cameraState]);
  const setCamera = useCallback(
    (next: Camera | ((current: Camera | null) => Camera | null)) =>
      setCameraState((current) => (typeof next === "function" ? next(current) : next)),
    [],
  );
  const zoomBy = useCallback(
    (factor: number) => {
      if (camera) setCameraState(zoomAt(camera, size, factor, { x: size.width / 2, y: size.height / 2 }));
    },
    [camera, size],
  );
  const focus = useCallback(
    (points: Point[]) => {
      if (!camera || size.width <= 0) return;
      if (points.length === 1) {
        const closer = { ...camera, scale: Math.max(camera.scale, fitScale(size) * 2.2) };
        setCameraState(centreOn(closer, size, points[0]));
      } else {
        setCameraState(fitPoints(points, size));
      }
    },
    [camera, size],
  );
  const fitAll = useCallback(() => setCameraState(fitPoints([], size)), [size]);
  const viewCentre = useCallback(
    () => (camera ? inSky(toSky(camera, { x: size.width / 2, y: size.height / 2 })) : null),
    [camera, size],
  );

  // Photos: short-lived links, fetched when the set of photos changes or the links are about to expire.
  const imageKey = stars.flatMap((s) => (s.image_media_id ? [s.image_media_id] : [])).sort().join(",");
  const refreshImages = useCallback(() => {
    void loadStarImages().then((result) => {
      if (result.ok) setImages({ urls: result.data.urls, expiresAt: result.data.expiresAt, key: imageKey });
    });
  }, [imageKey]);
  useEffect(() => {
    if (!imageKey) return;
    const stale = images.key !== imageKey || images.expiresAt - Date.now() < 5 * 60_000;
    const wait = stale ? 0 : images.expiresAt - Date.now() - 5 * 60_000;
    const timer = window.setTimeout(refreshImages, wait);
    return () => window.clearTimeout(timer);
  }, [imageKey, images.key, images.expiresAt, refreshImages]);

  const note = useCallback((text: string, tone: Note["tone"]) => {
    const id = Date.now() + Math.random();
    setNotes((current) => [...current.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setNotes((current) => current.filter((n) => n.id !== id)), 3_600);
  }, []);

  const select = useCallback<SkyValue["select"]>((next, from) => {
    setError(null);
    if (next && from) opener.current = from;
    if (!next) {
      const back = opener.current;
      opener.current = null;
      if (back instanceof HTMLElement || back instanceof SVGElement) {
        if (back.isConnected) window.requestAnimationFrame(() => back.focus({ preventScroll: true }));
      }
    }
    setSelection(next);
  }, []);

  const setMode = useCallback((next: SkyMode) => {
    setError(null);
    setModeState(next);
    if (next.kind === "look") {
      setChosen(null);
      setFrom(null);
    } else {
      setSelection(null);
      setFrom(null);
    }
  }, []);

  const nameOf = useCallback(
    (userId: string | null) => {
      if (userId === me.id) return w.garden.you;
      if (partner && userId === partner.id) return partner.name;
      return w.garden.partner;
    },
    [me.id, partner, w],
  );

  const run = useCallback<SkyValue["run"]>(
    async (name, send, after) => {
      if (busy.current) return false;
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
    [store, w, locale, note],
  );

  const addOp = useCallback((op: SkyOp) => setOps((current) => [...current, op]), []);
  const resetOps = useCallback(() => setOps([]), []);

  // Escape steps back: the line being drawn, then the chosen star.
  useEffect(() => {
    if (mode.kind !== "arrange") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (from) setFrom(null);
      else if (chosen) setChosen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode.kind, from, chosen]);

  const value = useMemo<SkyValue>(
    () => ({
      store,
      w,
      locale,
      me,
      partner,
      spaceId,
      nameOf,
      selection,
      select,
      mode,
      setMode,
      pending,
      error,
      setError,
      run,
      note,
      base,
      view,
      ops,
      addOp,
      resetOps,
      chosen,
      choose: setChosen,
      from,
      setFrom,
      focus,
      viewCentre,
      images: images.urls,
      refreshImages,
    }),
    [store, w, locale, me, partner, spaceId, nameOf, selection, select, mode, setMode, pending, error, run, note, base, view, ops, addOp, resetOps, chosen, from, focus, viewCentre, images.urls, refreshImages],
  );

  return (
    <SkyProvider value={value}>
      <section
        aria-label={w.sky.sceneLabel}
        data-paused={hidden ? "" : undefined}
        className={cn(styles.frame, styles.celestial, className)}
      >
        <SkyDefs />
        <SkyCanvas camera={camera} setCamera={setCamera} size={size} setSize={setSize} />
        {mode.kind === "look" ? <SkyHud /> : <ArrangeBar />}
        <ZoomControls onIn={() => zoomBy(1.4)} onOut={() => zoomBy(1 / 1.4)} onFit={fitAll} arranging={mode.kind === "arrange"} />
        {mode.kind === "look" ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2400] flex justify-center p-3 sm:justify-start pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
            <WorldNav current="sky" w={w} locale={locale} tone="night" />
          </div>
        ) : null}
        <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-16 z-[2600] flex flex-col items-center gap-1.5 px-4 sm:top-20">
          {notes.map((n) => (
            <p
              key={n.id}
              className={cn(
                styles.note,
                "max-w-md rounded-control px-3 py-1.5 text-center text-small font-semibold shadow-[0_6px_18px_rgb(8_10_30/0.35)]",
                n.tone === "reward" && "bg-[#1b2346]/95 text-[#e2c98a] ring-1 ring-[#d8bb76]/30",
                n.tone === "news" && "bg-[#d8bb76] text-[#1a2142]",
                n.tone === "error" && "bg-[#3a2a4f] text-[#f6dce0] ring-1 ring-[#f2a290]/40",
              )}
            >
              {n.text}
            </p>
          ))}
        </div>
        <AnimatePresence>{selection ? <SkyPanel key={selectionKey(selection)} /> : null}</AnimatePresence>
      </section>
    </SkyProvider>
  );
}

function selectionKey(selection: SkySelection): string {
  return selection.kind === "star" || selection.kind === "constellation" ? `${selection.kind}:${selection.id}` : selection.kind;
}
