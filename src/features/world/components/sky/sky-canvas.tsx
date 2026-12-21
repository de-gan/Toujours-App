"use client";

/**
 * The star map: one SVG over two drifting starfields. Stars sit at sky
 * coordinates (0–10,000) and are drawn at screen positions from the camera,
 * so lines stay fine and stars stay crisp at any zoom.
 *
 * One pointer handler for everything, so gestures never fight:
 * - one finger or the mouse on the sky pans; two fingers pinch; the wheel
 *   (or a trackpad pinch) zooms where the pointer is;
 * - a press that barely moves is a tap: it selects, places or connects,
 *   depending on the mode;
 * - while arranging with the move tool, dragging a star moves it. With the
 *   connect tool stars don't move at all, so a line is never drawn by a drag,
 *   and a drag is never a line.
 *
 * Stars are also buttons: Tab reaches them, Enter selects or connects, and
 * the arrow keys move the focused star while arranging.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useWorld } from "../../client/store";
import type { WorldState } from "../../model";
import { CelestialGlyph, HUES, STARFIELD, StarGlyph } from "../../sky/art";
import { clampCamera, fitScale, inSky, toScreen, toSky, zoomAt, type Camera, type Point } from "../../sky/camera";
import { checkLink, nextName } from "../../sky/draft";
import { findCelestial } from "../../actions";
import styles from "../../sky/sky.module.css";
import { starKind, starName, useSky } from "./sky-context";

const TAP_SLOP = 6;

type Gesture =
  | { kind: "pan"; start: Point; camera: Camera; moved: boolean }
  | { kind: "pinch"; distance: number; mid: Point; camera: Camera }
  | { kind: "drag"; star: string; start: Point; moved: boolean }
  | { kind: "tap"; target: Target; start: Point };

type Target = { kind: "star"; id: string } | { kind: "celestial" } | { kind: "constellation"; id: string };

const selectStars = (s: WorldState) => s.stars;
const selectCelestial = (s: WorldState) => s.today.celestial;
const selectConstellations = (s: WorldState) => s.constellations;

/** A steady small number from an id, for twinkle timing. */
function hashUnit(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (h % 1000) / 1000;
}

function targetOf(element: EventTarget | null): Target | null {
  if (!(element instanceof Element)) return null;
  const hit = element.closest("[data-star],[data-celestial],[data-constellation]");
  if (!hit) return null;
  const star = hit.getAttribute("data-star");
  if (star) return { kind: "star", id: star };
  const constellation = hit.getAttribute("data-constellation");
  if (constellation) return { kind: "constellation", id: constellation };
  return { kind: "celestial" };
}

export function SkyCanvas({ camera, setCamera, size, setSize }: {
  camera: Camera | null;
  setCamera: (next: Camera | ((current: Camera | null) => Camera | null)) => void;
  size: { width: number; height: number };
  setSize: (size: { width: number; height: number }) => void;
}) {
  const sky = useSky();
  const { w, view, mode, store, selection, chosen, from } = sky;
  const meta = useWorld(store, selectStars);
  const celestial = useWorld(store, selectCelestial);
  const constellations = useWorld(store, selectConstellations);
  const root = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const [drag, setDrag] = useState<{ star: string; at: Point } | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const cameraRef = useRef(camera);
  const sizeRef = useRef(size);
  useLayoutEffect(() => {
    cameraRef.current = camera;
    sizeRef.current = size;
  });

  // Size of the view; the camera keeps its centre when it changes.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [setSize]);

  // Wheel and trackpad pinch: zoom where the pointer is (a listener that may prevent scrolling the page).
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const current = cameraRef.current;
      if (!current) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015));
      setCamera(zoomAt(current, sizeRef.current, factor, { x: event.clientX - rect.left, y: event.clientY - rect.top }));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [setCamera]);

  const metaById = useMemo(() => new Map(meta.map((s) => [s.id, s])), [meta]);
  const hueOf = useMemo(() => new Map(view.constellations.map((c) => [c.id, c.hue])), [view.constellations]);
  const nameOfConstellation = useMemo(() => new Map(constellations.map((c) => [c.id, c.name])), [constellations]);

  if (!camera) {
    return <div ref={root} className={styles.canvas} />;
  }

  const zoom = Math.min(1.8, Math.max(0.85, Math.sqrt(camera.scale / (fitScale(size) || camera.scale))));
  const point = (event: { clientX: number; clientY: number }): Point => {
    const rect = root.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const positionOf = (id: string): Point | null => {
    if (drag?.star === id) return drag.at;
    const star = view.stars.find((s) => s.id === id);
    return star && star.x !== null && star.y !== null ? { x: star.x, y: star.y } : null;
  };
  const arranging = mode.kind === "arrange";
  const tool = arranging ? mode.tool : null;

  /* ----------------------------------------------------------- taps */

  const tapStar = (id: string, opener?: Element | null) => {
    if (!arranging) {
      sky.select({ kind: "star", id }, opener);
      return;
    }
    if (tool === "move") {
      sky.choose(chosen === id ? null : id);
      return;
    }
    if (!from) {
      sky.setFrom(id);
      return;
    }
    if (from === id) {
      sky.setFrom(null);
      return;
    }
    const check = checkLink(view, from, id);
    if (check === "ok") {
      sky.addOp({ t: "link", a: from, b: id, id: crypto.randomUUID(), name: nextName(view, w.sky.edit.newConstellation) });
      sky.note(w.sky.edit.joined, "news");
      sky.setFrom(id);
    } else if (check === "linked") {
      sky.addOp({ t: "unlink", a: from, b: id });
      sky.note(w.sky.edit.unjoined, "news");
      sky.setFrom(null);
    } else if (check !== "self") {
      sky.note(w.sky.edit[check === "different" ? "different" : check === "full" ? "full" : check === "tooMany" ? "tooMany" : "unplaced"], "error");
    }
  };

  const tapSky = (at: Point) => {
    if (!arranging) {
      sky.select(null);
      return;
    }
    const waiting = chosen ? view.stars.find((s) => s.id === chosen && s.x === null) : undefined;
    if (waiting) {
      const spot = inSky(toSky(camera, at));
      sky.addOp({ t: "place", star: waiting.id, x: spot.x, y: spot.y });
      sky.choose(null);
      return;
    }
    sky.choose(null);
    sky.setFrom(null);
  };

  const tapTarget = (target: Target, opener?: Element | null) => {
    if (target.kind === "star") tapStar(target.id, opener);
    else if (target.kind === "constellation" && !arranging) sky.select({ kind: "constellation", id: target.id }, opener);
    else if (target.kind === "celestial" && !arranging && celestial && !celestial.found) {
      const id = celestial.id;
      void sky.run("celestial", () => findCelestial(id), () => sky.select({ kind: "celestial" }));
    }
  };

  /* ------------------------------------------------------- pointers */

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    root.current?.setPointerCapture(event.pointerId);
    const at = point(event);
    pointers.current.set(event.pointerId, at);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      setDrag(null);
      gesture.current = {
        kind: "pinch",
        distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        camera,
      };
      return;
    }
    if (pointers.current.size > 2) return;
    const target = targetOf(event.target);
    if (target?.kind === "star" && tool === "move" && positionOf(target.id)) {
      gesture.current = { kind: "drag", star: target.id, start: at, moved: false };
    } else if (target) {
      gesture.current = { kind: "tap", target, start: at };
    } else {
      gesture.current = { kind: "pan", start: at, camera, moved: false };
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const at = point(event);
    if (tool === "connect" && from && event.pointerType === "mouse") setHover(at);
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, at);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!a || !b) return;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const zoomed = zoomAt(g.camera, size, (Math.hypot(a.x - b.x, a.y - b.y) || 1) / g.distance, g.mid);
      setCamera(
        clampCamera({ ...zoomed, x: zoomed.x - (mid.x - g.mid.x) / zoomed.scale, y: zoomed.y - (mid.y - g.mid.y) / zoomed.scale }, size),
      );
      return;
    }
    const moved = Math.hypot(at.x - g.start.x, at.y - g.start.y) > TAP_SLOP;
    if (g.kind === "tap" && moved) {
      // Pressed on a star or a label, then moved: that's a pan.
      gesture.current = { kind: "pan", start: g.start, camera, moved: true };
      return;
    }
    if (g.kind === "pan" && (g.moved || moved)) {
      g.moved = true;
      setCamera(
        clampCamera({ ...g.camera, x: g.camera.x - (at.x - g.start.x) / g.camera.scale, y: g.camera.y - (at.y - g.start.y) / g.camera.scale }, size),
      );
    }
    if (g.kind === "drag" && (g.moved || moved)) {
      g.moved = true;
      setDrag({ star: g.star, at: inSky(toSky(camera, at)) });
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const g = gesture.current;
    if (g?.kind === "pinch") {
      // One finger left: start over from it rather than jumping.
      gesture.current = null;
      return;
    }
    gesture.current = null;
    if (!g || event.type === "pointercancel") {
      setDrag(null);
      return;
    }
    if (g.kind === "drag") {
      if (g.moved && drag?.star === g.star) {
        sky.addOp({ t: "place", star: g.star, x: drag.at.x, y: drag.at.y });
        sky.choose(g.star);
      } else if (!g.moved) {
        tapStar(g.star);
      }
      setDrag(null);
    } else if (g.kind === "tap") {
      tapTarget(g.target, event.target instanceof Element ? event.target.closest("[data-star],[data-constellation],[data-celestial]") : null);
    } else if (g.kind === "pan" && !g.moved) {
      tapSky(point(event));
    }
  };

  /* -------------------------------------------------------- keyboard */

  const onStarKey = (event: KeyboardEvent<SVGGElement>, id: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      tapStar(id, event.currentTarget);
      return;
    }
    if (tool !== "move") return;
    const step = event.shiftKey ? 400 : 100;
    const delta: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const d = delta[event.key];
    const at = positionOf(id);
    if (!d || !at) return;
    event.preventDefault();
    const next = inSky({ x: at.x + d.x, y: at.y + d.y });
    sky.addOp({ t: "place", star: id, x: next.x, y: next.y });
    sky.choose(id);
  };

  /* --------------------------------------------------------- drawing */

  const placed = view.stars.filter((s) => s.x !== null && s.y !== null);
  const screen = new Map(placed.map((s) => [s.id, toScreen(camera, positionOf(s.id)!)]));
  const fromAt = from ? screen.get(from) : undefined;
  const labelFor = view.constellations.flatMap((c) => {
    const members = placed.filter((s) => s.constellation_id === c.id).map((s) => screen.get(s.id)!);
    if (members.length < 2) return [];
    const xs = members.map((p) => p.x);
    const top = Math.min(...members.map((p) => p.y));
    return [{ id: c.id, name: nameOfConstellation.get(c.id) ?? c.name, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: top - 26 * zoom, hue: c.hue }];
  });
  const parallax = (factor: number) => `${(-camera.x * camera.scale * factor).toFixed(1)}px ${(-camera.y * camera.scale * factor).toFixed(1)}px`;

  return (
    <div
      ref={root}
      className={styles.canvas}
      data-tool={tool ?? "look"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setHover(null)}
    >
      <div aria-hidden className={styles.field} style={{ backgroundImage: STARFIELD.far.image, backgroundPosition: parallax(0.04) }} />
      <div aria-hidden className={styles.field} style={{ backgroundImage: STARFIELD.near.image, backgroundPosition: parallax(0.12) }} />
      <div aria-hidden className={styles.shootingStars}>
        <span />
        <span />
      </div>
      <svg width={size.width} height={size.height} className={styles.map} role="group" aria-label={w.sky.sceneLabel}>
        <g aria-hidden>
          {view.links.map((link) => {
            const a = screen.get(link.a);
            const b = screen.get(link.b);
            if (!a || !b) return null;
            const hue = HUES[(hueOf.get(link.constellation_id) ?? "gold") as keyof typeof HUES] ?? HUES.gold;
            return (
              <g key={`${link.a}:${link.b}`}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={hue.glow} strokeOpacity={0.18} strokeWidth={5} strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={hue.line} strokeOpacity={0.75} strokeWidth={1.1} strokeLinecap="round" />
              </g>
            );
          })}
          {fromAt && hover ? (
            <line x1={fromAt.x} y1={fromAt.y} x2={hover.x} y2={hover.y} stroke="#e2c98a" strokeOpacity={0.55} strokeWidth={1} strokeDasharray="4 5" />
          ) : null}
        </g>

        {labelFor.map((label) => (
          <text
            key={label.id}
            data-constellation={label.id}
            x={label.x}
            y={label.y}
            textAnchor="middle"
            role={arranging ? undefined : "button"}
            tabIndex={arranging ? undefined : 0}
            aria-label={arranging ? undefined : interpolate(w.sky.constellation.label, { name: label.name })}
            onKeyDown={(event) => {
              if (!arranging && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                sky.select({ kind: "constellation", id: label.id }, event.currentTarget);
              }
            }}
            className={cn(styles.label, selection?.kind === "constellation" && selection.id === label.id && styles.labelSelected)}
            fill={HUES[label.hue as keyof typeof HUES]?.line ?? HUES.gold.line}
          >
            {label.name}
          </text>
        ))}

        {celestial && !celestial.found ? (
          (() => {
            const at = toScreen(camera, { x: celestial.x, y: celestial.y });
            const item = w.celestials[celestial.id];
            return (
              <g
                data-celestial=""
                role="button"
                tabIndex={arranging ? -1 : 0}
                aria-label={interpolate(w.sky.celestial.label, { Item: item.name })}
                transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`}
                className={styles.celestial}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    tapTarget({ kind: "celestial" });
                  }
                }}
              >
                <circle r={44 * zoom} fill="transparent" />
                <g className={styles.drift}>
                  <CelestialGlyph id={celestial.id} size={92 * zoom} />
                </g>
              </g>
            );
          })()
        ) : null}

        {placed.map((s) => {
          const info = metaById.get(s.id);
          const at = screen.get(s.id)!;
          if (!info) return null;
          const px = (info.special ? 8 : 5) * zoom;
          const marked =
            (selection?.kind === "star" && selection.id === s.id && !arranging) || chosen === s.id || from === s.id;
          return (
            <g
              key={s.id}
              data-star={s.id}
              role="button"
              tabIndex={0}
              aria-label={interpolate(w.sky.star.label, { name: starName(w, info), kind: starKind(w, info) })}
              aria-pressed={arranging ? chosen === s.id || from === s.id : undefined}
              transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`}
              className={cn(styles.star, drag?.star === s.id && styles.dragging)}
              onKeyDown={(event) => onStarKey(event, s.id)}
            >
              <circle r={Math.max(22, px * 2.6)} fill="transparent" />
              <circle r={px * 2.9} className={cn(styles.ring, marked && styles.ringOn)} />
              <StarGlyph style={info.special ? info.style : "ordinary"} size={px} twinkle={styles.twinkle} delay={hashUnit(s.id) * -6} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
