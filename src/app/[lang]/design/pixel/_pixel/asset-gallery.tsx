"use client";

/**
 * Every hand-finished sprite, as the registry serves it (design review only).
 * The check after drawing in OpenPixel and running `npm run art:import`:
 * size, scale, anchor, timing, each frame in each phase, loops playing at
 * their OpenPixel timing, grouped by category. Nothing here decides what an
 * asset does.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Labels } from "./labels";
import { evenFrames, pixOf, type SpriteAsset } from "@/features/world/pixel/asset";
import { CATEGORIES } from "@/features/world/pixel/core";
import { PHASES, type Phase } from "@/features/world/pixel/palette";
import { Pix } from "@/features/world/pixel/pix";
import type { AssetBook } from "@/features/world/pixel/registry";
import styles from "@/features/world/pixel/pixel.module.css";

/** What each phase is seen against: the scenes' own ground. */
const GROUND: Record<Phase, string> = { day: "#688d5d", evening: "#4b5140", night: "#1d2433" };

export function AssetGallery({ l, book }: { l: Labels; book: AssetBook }) {
  const groups = useMemo(() => {
    const all = book.all();
    return CATEGORIES.map((category) => ({ category, assets: all.filter((a) => a.category === category) })).filter((g) => g.assets.length > 0);
  }, [book]);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return (
    <div className={`${styles.gallery} flex flex-col gap-8`} data-paused={hidden ? "" : undefined}>
      <p className="max-w-measure text-small text-ink-soft">{l.assetsNote}</p>
      {groups.map(({ category, assets }) => (
        <section key={category} className="flex flex-col gap-3">
          <h2 className="type-title text-ink">{l.categories[category]}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {assets.map((a) => (
              <Card key={a.id} a={a} l={l} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Card({ a, l }: { a: SpriteAsset; l: Labels }) {
  const scale = a.h > 40 ? 3 : a.h > 16 ? 4 : 8;
  const frames = useMemo(() => a.frames.map((s) => pixOf(s)), [a]);
  const timing = a.kind === "loop" ? `${a.durations.join(" / ")} ms` : a.kind === "states" ? (a.states ?? []).join(" · ") : l.still;
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-control border border-line p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="type-heading text-ink">{a.id}</h3>
        <p className="text-small text-ink-soft">
          {a.w} × {a.h} · {l.scales[a.scale]} · {timing}
          {a.swaps ? ` · ${a.swaps.join(", ")}` : ""}
        </p>
      </header>
      <div className="flex flex-col gap-2 overflow-x-auto">
        {PHASES.map((ph) => (
          <div key={ph} className="flex items-end gap-3 rounded-control p-3" style={{ background: GROUND[ph] }}>
            <span className="w-14 shrink-0 self-start text-small text-[#f2e9d6]">{l.phases[ph]}</span>
            {frames.map((f, i) => (
              <Frame key={i} pix={f} phase={ph} scale={scale} anchor={i === 0 ? a.anchor : undefined} />
            ))}
            {a.kind === "loop" ? <Loop a={a} frames={frames} phase={ph} scale={scale} /> : null}
          </div>
        ))}
      </div>
      <p className="text-small text-ink-soft">
        {l.anchor} ({a.anchor.x}, {a.anchor.y})
      </p>
    </article>
  );
}

function useCanvas(pix: Pix, phase: Phase) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = pix.w;
    c.height = pix.h;
    c.getContext("2d")?.putImageData(pix.render(phase), 0, 0);
  }, [pix, phase]);
  return ref;
}

/** One frame; the first carries the anchor, a brass tick under the foot. */
function Frame({ pix, phase, scale, anchor }: { pix: Pix; phase: Phase; scale: number; anchor?: { x: number; y: number } }) {
  const ref = useCanvas(pix, phase);
  return (
    <div className="relative shrink-0" style={{ width: pix.w * scale, height: pix.h * scale }}>
      <canvas ref={ref} className={styles.layer} />
      {anchor ? (
        <span aria-hidden className="absolute bg-[#f3dda0]" style={{ left: anchor.x * scale, top: (anchor.y + 1) * scale + 2, width: scale, height: 2 }} />
      ) : null}
    </div>
  );
}

/** The loop playing, at its OpenPixel timing. */
function Loop({ a, frames, phase, scale }: { a: SpriteAsset; frames: Pix[]; phase: Phase; scale: number }) {
  const { strip, n, seconds } = useMemo(() => {
    const even = evenFrames(a.durations, frames);
    const s = new Pix(a.w * even.frames.length, a.h);
    even.frames.forEach((f, i) => s.blit(f, i * a.w, 0));
    return { strip: s, n: even.frames.length, seconds: even.seconds };
  }, [a, frames]);
  const ref = useCanvas(strip, phase);
  return (
    <div className={styles.sheet} style={{ position: "relative", left: 0, top: 0, "--w": a.w, "--h": a.h, "--px": scale, marginLeft: scale * 2 } as CSSProperties}>
      <canvas ref={ref} className={styles.sheetStrip} style={{ "--n": n, animationDuration: `${seconds}s`, animationTimingFunction: `steps(${n})` } as CSSProperties} />
    </div>
  );
}
