"use client";

/**
 * The drawing itself: an SVG that fills its frame, moved by a camera.
 *
 * - While a finger moves, only a CSS transform changes. When it rests, the
 *   viewBox catches up, so lines and numbers are sharp at every zoom and the
 *   layer never grows with it. The SVG is twice the frame each way, so
 *   panning has something to show.
 * - Filling touches the one area that changed (store.onPaint). React renders
 *   the drawing once.
 */
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from "react";
import { haptic } from "@/lib/native/haptics";
import { cn } from "@/lib/utils";
import { Camera } from "../client/camera";
import type { ColoringStore } from "../client/store";
import { useColoring } from "../client/use-coloring";
import { useGestures } from "../client/use-gestures";
import type { Page } from "../geometry";
import styles from "./coloring.module.css";

/** Numbers smaller than this on screen are left out until you zoom in. */
const LEGIBLE = 6.5;
const NUMBER_MAX = 17;
/** How far a fingertip may miss a marked area, in pixels. */
const FORGIVENESS = [9, 17];

/** Zoom until the tightest area takes a fingertip and its number can be read. */
export const zoomLimit = (page: Page) => {
  const tightest = Math.min(...page.regions.map((region) => region.r));
  return (fit: number) => Math.max(fit * 4, Math.min(fit * 14, 13 / tightest));
};

export type SheetHandle = { fit: () => void; find: () => void; replay: () => void };

const Drawing = memo(function Drawing({ page }: { page: Page }) {
  return (
    <>
      {page.regions.map((region, i) => (
        <path key={i} data-area={i} d={region.d} fillRule="evenodd" className={styles.area} />
      ))}
      {page.regions.map((region, i) => (
        <text key={i} x={region.x} y={region.y} className={styles.number}>
          {region.c + 1}
        </text>
      ))}
    </>
  );
});

export function Sheet({
  store,
  label,
  onWrong,
  className,
  ref,
}: {
  store: ColoringStore;
  label: string;
  /** A tap on an area that takes another colour. */
  onWrong?: (color: number) => void;
  className?: string;
  ref?: Ref<SheetHandle>;
}) {
  const { page } = store;
  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const camera = useMemo(() => new Camera({ width: page.w, height: page.h }, "contain", zoomLimit(page), 14, 64), [page]);
  const color = useColoring(store, (s) => s.color);
  const finished = useColoring(store, (s) => s.completedAt !== null);
  const parts = useRef<{ areas: SVGPathElement[]; numbers: SVGTextElement[] }>({ areas: [], numbers: [] });

  /* -------------------------------------------------------------- camera */

  useLayoutEffect(() => {
    parts.current = {
      areas: [...svg.current!.querySelectorAll("path")],
      numbers: [...svg.current!.querySelectorAll("text")],
    };
    let drawn = { x: 0, y: 0, zoom: 0 };
    let size = { width: 0, height: 0 };
    let rest: ReturnType<typeof setTimeout> | undefined;

    const redraw = () => {
      const { x, y, zoom } = camera.view;
      const { width, height } = camera.frame;
      const rezoomed = zoom !== drawn.zoom;
      drawn = { x, y, zoom };
      size = { width, height };
      layer.current!.style.transform = "";
      svg.current!.setAttribute("viewBox", `${(-width / 2 - x) / zoom} ${(-height / 2 - y) / zoom} ${(2 * width) / zoom} ${(2 * height) / zoom}`);
      if (!rezoomed) return;
      page.regions.forEach((region, i) => {
        const wide = region.c >= 9 ? 0.95 : 1.2;
        const units = Math.min(region.r * wide, NUMBER_MAX / zoom);
        const number = parts.current.numbers[i];
        number.style.fontSize = `${units}px`;
        number.style.visibility = units * zoom >= LEGIBLE ? "" : "hidden";
      });
    };
    const follow = () => {
      const { x, y, zoom } = camera.view;
      const { width, height } = camera.frame;
      clearTimeout(rest);
      if (!drawn.zoom || size.width !== width || size.height !== height) return redraw();
      const scale = zoom / drawn.zoom;
      const dx = x - drawn.x * scale;
      const dy = y - drawn.y * scale;
      // Past what is drawn around the frame (or much blurred): draw again now.
      const left = -width * 0.5 * scale + dx;
      const top = -height * 0.5 * scale + dy;
      const bare = left > 0 || top > 0 || left + 2 * width * scale < width || top + 2 * height * scale < height;
      if (bare || scale > 2.2) return redraw();
      layer.current!.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
      rest = setTimeout(redraw, 140);
    };
    const leave = camera.subscribe(follow);
    return () => {
      clearTimeout(rest);
      leave();
    };
  }, [camera, page]);

  /* ------------------------------------------------------------- filling */

  const dress = useCallback(
    (area: number, chosen: number | null, done: boolean) => {
      const { areas, numbers } = parts.current;
      const { c } = page.regions[area];
      const filled = store.isFilled(area);
      const marked = !filled && !done && c === chosen;
      areas[area].style.fill = filled || done ? page.palette[c] : "";
      areas[area].classList.toggle(styles.marked, marked);
      numbers[area].classList.toggle(styles.numberMarked, marked);
      numbers[area].style.display = filled ? "none" : "";
    },
    [page, store],
  );

  useLayoutEffect(() => {
    page.regions.forEach((region, i) => {
      parts.current.areas[i].style.setProperty("--own", page.palette[region.c]);
      dress(i, color, finished);
    });
  }, [page, color, finished, dress]);

  useEffect(
    () => store.onPaint(({ areas }) => areas.forEach((area) => dress(area, store.snapshot.color, store.snapshot.completedAt !== null))),
    [store, dress],
  );

  const flash = (area: number, name: string) => {
    const element = parts.current.areas[area];
    element.classList.remove(name);
    void element.getBoundingClientRect(); // restarts the animation
    element.classList.add(name);
    element.addEventListener("animationend", () => element.classList.remove(name), { once: true });
  };

  const areaAt = (x: number, y: number) => {
    const hit = document.elementFromPoint(x, y)?.getAttribute("data-area");
    return hit === null || hit === undefined ? null : Number(hit);
  };

  /** Fills an area, and lets the phone answer the touch. */
  const fill = (area: number) => {
    if (!store.fill(area)) return false;
    haptic(store.snapshot.completedAt ? "success" : "tap");
    return true;
  };

  useGestures(frame, camera, (event) => {
    const { clientX: x, clientY: y } = event;
    if (store.snapshot.completedAt) return;
    const hit = areaAt(x, y);
    if (hit !== null && fill(hit)) return;
    // Near a marked area counts as on it: small ones are easy to miss.
    for (const reach of FORGIVENESS) {
      for (let turn = 0; turn < 8; turn++) {
        const near = areaAt(x + reach * Math.cos((turn * Math.PI) / 4), y + reach * Math.sin((turn * Math.PI) / 4));
        if (near !== null && fill(near)) return;
      }
    }
    if (hit !== null && !store.isFilled(hit)) {
      flash(hit, styles.wrong);
      onWrong?.(page.regions[hit].c);
    }
  });

  /* ------------------------------------------------------------ commands */

  const target = useRef<number | null>(null);
  const find = () => {
    const area = store.findNext();
    if (area === null) return;
    target.current = area;
    const region = page.regions[area];
    camera.glideTo(region, Math.max(camera.view.zoom, Math.min(30 / region.r, zoomLimit(page)(camera.fitZoom()))));
    parts.current.areas[area].style.setProperty("--here", page.palette[region.c]);
    flash(area, styles.found);
  };
  const replay = () => {
    camera.glideTo();
    // Colour by colour, in the order of the palette.
    const order = page.regions.map((_, i) => i).sort((a, b) => page.regions[a].c - page.regions[b].c);
    const beat = 2200 / order.length;
    order.forEach((area, turn) => parts.current.areas[area].style.setProperty("--turn", `${Math.round(300 + turn * beat)}ms`));
    const element = svg.current!;
    element.classList.remove(styles.replay);
    void element.getBoundingClientRect();
    element.classList.add(styles.replay);
    window.setTimeout(() => element.classList.remove(styles.replay), 3300);
  };
  useImperativeHandle(ref, () => ({ fit: () => camera.glideTo(), find, replay }));

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = 60;
    const middle = { x: camera.frame.width / 2, y: camera.frame.height / 2 };
    const keys: Record<string, () => void> = {
      ArrowLeft: () => camera.panBy(step, 0),
      ArrowRight: () => camera.panBy(-step, 0),
      ArrowUp: () => camera.panBy(0, step),
      ArrowDown: () => camera.panBy(0, -step),
      "+": () => camera.zoomAbout(middle, middle, 1.3),
      "=": () => camera.zoomAbout(middle, middle, 1.3),
      "-": () => camera.zoomAbout(middle, middle, 1 / 1.3),
      "0": () => camera.glideTo(),
      n: find,
      // Fills the area that N found, then moves on to the next.
      Enter: () => {
        if (target.current !== null && fill(target.current)) {
          target.current = null;
          find();
        } else find();
      },
    };
    const action = keys[event.key];
    if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    action();
  };

  return (
    <div
      ref={frame}
      role="application"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={cn("relative touch-none overflow-hidden select-none focus-visible:-outline-offset-2", styles.sheet, className)}
    >
      <div ref={layer} className="absolute inset-0 origin-top-left will-change-transform">
        <svg
          ref={svg}
          aria-hidden
          preserveAspectRatio="none"
          className={cn("absolute -top-1/2 -left-1/2 h-[200%] w-[200%]", finished && styles.finished)}
        >
          <Drawing page={page} />
        </svg>
      </div>
    </div>
  );
}
