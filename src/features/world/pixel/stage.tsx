"use client";

/**
 * Our Little World in pixel art: the stage (docs/PIXEL_ART_STYLE_GUIDE.md §3, §11, §12, §16).
 *
 * - Pixel-perfect scale: the scene's native size times a whole number of
 *   *device* pixels (so it stays crisp at 2× and 3× screens), as large as
 *   fits; phones fit the height and pan sideways, as the Meadow does now.
 *   `--px` is the size of one art pixel in CSS px; everything is placed in
 *   art pixels times `--px`, so nothing lands between pixels.
 * - Day, evening and night are three renders of the same indexed picture
 *   (palette swaps), cross-faded.
 * - What moves is a handful of small CSS sprite sheets stepped with
 *   `steps()`, and a few motes moved one art pixel at a time. Nothing runs
 *   a frame loop; all of it pauses in a hidden tab and stops under reduced
 *   motion.
 * - The picture is one `role="img"` with the scene's label; interactive
 *   things are real buttons beside it (PixelTarget), placed in art pixels
 *   and never smaller than a 44 px touch target.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LAYERS, fitScale, minTouchArt, shouldPan as panFor, type Layer } from "./core";
import { NAMES, PHASES, cssOf, type Phase } from "./palette";
import { Pix, type Mote, type Overlay } from "./pix";
import type { Box, ComposedScene } from "./scene";
import styles from "./pixel.module.css";

export type StageScene = Pick<ComposedScene, "base" | "overlays" | "motes"> & Partial<Pick<ComposedScene, "stars" | "moon" | "boxes">>;

type StageValue = { px: number; phase: Phase };
const StageContext = createContext<StageValue>({ px: 1, phase: "day" });
export const useStage = () => useContext(StageContext);

function paint(canvas: HTMLCanvasElement | null, pix: Pix, phase: Phase) {
  if (!canvas) return;
  canvas.width = pix.w;
  canvas.height = pix.h;
  canvas.getContext("2d")?.putImageData(pix.render(phase), 0, 0);
}

export function PixelStage({
  scene,
  phase,
  width,
  height,
  focusX,
  label,
  bleed,
  children,
  native = false,
  showLayers = false,
}: {
  scene: StageScene | null;
  phase: Phase;
  width: number;
  height: number;
  focusX: number;
  label: string;
  /** The colour beyond the scene's edges when it is letterboxed. */
  bleed: string;
  children?: ReactNode;
  /** Show at 1 art pixel = 1 device pixel (for inspection). */
  native?: boolean;
  /** Outline every drawable's box, coloured by layer (for review). */
  showLayers?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [px, setPx] = useState(0);
  const [pan, setPan] = useState(false);
  const [hidden, setHidden] = useState(false);

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      const dpr = window.devicePixelRatio || 1;
      const r = el.getBoundingClientRect();
      // Phones (portrait, narrow): fit the height and pan, as the Meadow does.
      const pans = panFor(r.width, r.height, width, height);
      setPan(pans);
      setPx(native ? 1 / dpr : fitScale(r.width, r.height, width, height, dpr, pans));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq.addEventListener("change", measure);
    return () => {
      ro.disconnect();
      mq.removeEventListener("change", measure);
    };
  }, [width, height, native]);

  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  // Phones: start the pan at the heart of the scene.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !pan || !px) return;
    el.scrollLeft = focusX * px - el.clientWidth / 2;
  }, [pan, px, focusX]);

  const value = useMemo(() => ({ px, phase }), [px, phase]);

  return (
    <div
      ref={frame}
      className={styles.frame}
      style={{ background: bleed, "--pixel-select": cssOf("cream2") } as CSSProperties}
      data-phase={phase}
      data-paused={hidden ? "" : undefined}
    >
      <div ref={scroller} className={pan ? styles.scrollerPan : styles.scrollerFit}>
        {px ? (
          <div className={styles.stage} style={{ "--px": px, width: width * px, height: height * px } as CSSProperties}>
            <StageContext.Provider value={value}>
              <div className={styles.layer} role="img" aria-label={label}>
                {scene ? <Scene scene={scene} phase={phase} /> : null}
              </div>
              {showLayers && scene?.boxes ? <LayerView boxes={scene.boxes} /> : null}
              {children}
            </StageContext.Provider>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Scene({ scene, phase }: { scene: StageScene; phase: Phase }) {
  return (
    <>
      {PHASES.map((ph) => (
        <BaseLayer key={ph} pix={scene.base} phase={ph} on={ph === phase} />
      ))}
      {scene.stars ? <Sky scene={scene} phase={phase} /> : null}
      {scene.overlays.map((o) => (!o.phases || o.phases.includes(phase) ? <Sheet key={o.id} overlay={o} phase={phase} /> : null))}
      {scene.motes.map((m, i) => ((m.phases ?? ["evening", "night"]).includes(phase) ? <MoteDot key={i} mote={m} phase={phase} /> : null))}
    </>
  );
}

function BaseLayer({ pix, phase, on }: { pix: Pix; phase: Phase; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => paint(ref.current, pix, phase), [pix, phase]);
  return <canvas ref={ref} className={styles.layer} style={{ opacity: on ? 1 : 0 }} />;
}

/** Stars and the moon: only where the base picture is sky. */
function Sky({ scene, phase }: { scene: StageScene; phase: Phase }) {
  const sky = useMemo(() => {
    const { base } = scene;
    const isSky = (x: number, y: number) => NAMES[base.get(x, y) - 1]?.startsWith("sky");
    const still = new Pix(base.w, base.h);
    const twinkle = new Pix(base.w, base.h);
    (scene.stars ?? []).forEach(([x, y, size], i) => {
      if (!isSky(x, y)) return;
      const target = i % 7 === 0 ? twinkle : still;
      target.set(x, y, size > 1 ? "moon1" : i % 3 ? "cream1" : "white2");
      if (size > 1) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isSky(x + dx, y + dy)) target.set(x + dx, y + dy, "white1");
      }
    });
    if (scene.moon) {
      const { x, y } = scene.moon;
      still.ellipse(x, y, 6, 6, (px, py, nx, ny) => (isSky(px, py) ? (Math.hypot(nx + 0.55, ny + 0.1) < 0.82 ? null : nx > 0.2 && ny < 0 ? "moon1" : "moon0") : null));
    }
    return { still, twinkle };
  }, [scene]);
  const a = useRef<HTMLCanvasElement>(null);
  const b = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    paint(a.current, sky.still, "night");
    paint(b.current, sky.twinkle, "night");
  }, [sky]);
  const opacity = phase === "night" ? 1 : phase === "evening" ? 0.35 : 0;
  return (
    <>
      <canvas ref={a} className={styles.layer} style={{ opacity }} />
      <div className={styles.layer} style={{ opacity }}>
        <canvas ref={b} className={`${styles.layer} ${styles.twinkle}`} />
      </div>
    </>
  );
}

/** One overlay: its frames side by side on one canvas, stepped through by CSS. */
function Sheet({ overlay, phase }: { overlay: Overlay; phase: Phase }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frames = useMemo(() => (overlay.alternate ? [...overlay.frames, ...overlay.frames.slice(1, -1).reverse()] : overlay.frames), [overlay]);
  const fw = frames[0].w;
  const fh = frames[0].h;
  useEffect(() => {
    const sheet = new Pix(fw * frames.length, fh);
    frames.forEach((f, i) => sheet.blit(f, i * fw, 0));
    paint(ref.current, sheet, phase);
  }, [frames, fw, fh, phase]);
  return (
    <div className={styles.sheet} style={{ "--x": overlay.x, "--y": overlay.y, "--w": fw, "--h": fh } as CSSProperties}>
      <canvas
        ref={ref}
        className={styles.sheetStrip}
        style={{ "--n": frames.length, animationDuration: `${overlay.duration}s`, animationTimingFunction: `steps(${frames.length})`, animationDelay: `${overlay.delay ?? 0}s` } as CSSProperties}
      />
    </div>
  );
}

/** A firefly or a wisp: one bright pixel and a faint halo, moving a pixel at a time. */
function MoteDot({ mote, phase }: { mote: Mote; phase: Phase }) {
  const { px } = useStage();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !px || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // every whole-pixel point along the path, held for its share of the time
    const pts: [number, number][] = [];
    const path = [...mote.path, mote.path[0]];
    for (let i = 0; i < path.length - 1; i += 1) {
      const [ax, ay] = path[i];
      const [bx, by] = path[i + 1];
      const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
      for (let k = 0; k < n; k += 1) pts.push([Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n)]);
    }
    const anim = el.animate(
      pts.map(([x, y]) => ({ transform: `translate(${x * px}px, ${y * px}px)`, easing: "steps(1, end)" })),
      { duration: mote.duration * 1000, delay: mote.delay * 1000, iterations: Infinity },
    );
    const onVis = () => (document.hidden ? anim.pause() : anim.play());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      anim.cancel();
    };
  }, [mote, px]);
  const colour = useMemo(() => {
    const t = new Pix(1, 1);
    t.set(0, 0, mote.colour);
    const d = t.render(phase).data;
    return `rgb(${d[0]} ${d[1]} ${d[2]})`;
  }, [mote.colour, phase]);
  return (
    <span className={styles.mote} style={{ "--x": mote.x, "--y": mote.y, "--c": colour, animationDelay: `${mote.delay}s` } as CSSProperties}>
      <span ref={ref} className={styles.moteDot} />
    </span>
  );
}

/** A still sprite placed in art pixels (furniture, a creature), in the stage's current phase. */
export function PixSprite({ pix, x, y, z = 0, className, style }: { pix: Pix; x: number; y: number; z?: number; className?: string; style?: CSSProperties }) {
  const { phase } = useStage();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => paint(ref.current, pix, phase), [pix, phase]);
  return (
    <canvas
      ref={ref}
      className={`${styles.sprite} ${className ?? ""}`}
      style={{ "--x": x, "--y": y, "--w": pix.w, "--h": pix.h, zIndex: z, ...style } as CSSProperties}
    />
  );
}

/**
 * An interactive thing in the scene: a real button over its art box, in art
 * pixels, grown (around its centre) to a 44 px touch target. Its look is
 * the art's; focus and selection are a 1 art-pixel outline (guide §12).
 */
export function PixelTarget({
  box,
  label,
  pressed,
  onPress,
  className,
}: {
  box: Box;
  label: string;
  pressed?: boolean;
  onPress: () => void;
  className?: string;
}) {
  const { px } = useStage();
  const min = minTouchArt(px);
  const w = Math.max(box.w, min);
  const h = Math.max(box.h, min);
  const x = box.x - Math.floor((w - box.w) / 2);
  const y = box.y - Math.floor((h - box.h) / 2);
  return (
    <button
      type="button"
      className={`${styles.target} ${className ?? ""}`}
      style={{ "--x": x, "--y": y, "--w": w, "--h": h } as CSSProperties}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onPress}
    />
  );
}

const LAYER_HUE: Record<Layer, number> = Object.fromEntries(LAYERS.map((l, i) => [l, Math.round((i * 360) / LAYERS.length)])) as Record<Layer, number>;

/** Every drawable's box, outlined in its layer's colour, with its id (review only). */
function LayerView({ boxes }: { boxes: NonNullable<StageScene["boxes"]> }) {
  return (
    <div className={styles.layerView} aria-hidden>
      {Object.entries(boxes).map(([id, b]) => (
        <span key={id} className={styles.layerBox} title={`${id} · ${b.layer}`} style={{ "--x": b.x, "--y": b.y, "--w": b.w, "--h": b.h, "--hue": LAYER_HUE[b.layer] } as CSSProperties} />
      ))}
    </div>
  );
}
