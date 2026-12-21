"use client";

/**
 * The pixel-art review page (design review only; 404 in production). Scenes
 * are painted on the client, once the assets they need are loaded from the
 * registry, then only re-rendered per phase or when their data changes. The
 * Garden tab is the rendering foundation's demonstration (meadow-demo.tsx);
 * the living room and the Grove are still the prototypes of phases 2 and 3.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { PHASES, RAMP_NAMES, cssOf, rampLength, type Phase } from "@/features/world/pixel/palette";
import { Pix } from "@/features/world/pixel/pix";
import { loadAllAssets, type AssetBook } from "@/features/world/pixel/registry";
import { PixelStage } from "@/features/world/pixel/stage";
import styles from "@/features/world/pixel/pixel.module.css";
import { GH, GW, heartwood } from "./heartwood";
import { AssetGallery } from "./asset-gallery";
import { HouseEditor } from "./house-editor";
import { FABRICS, WOODS, armchair, drawPiece, type Fabric } from "./house";
import { LABELS } from "./labels";
import { MeadowDemo } from "./meadow-demo";

const SCENES = ["garden", "house", "grove", "assets", "system"] as const;
type SceneId = (typeof SCENES)[number];
const GROVE_BLEED: Record<Phase, string> = { day: "#26454a", evening: "#283846", night: "#141b2a" };

export function PixelReview({ locale }: { locale: Locale }) {
  const l = LABELS[locale];
  const [scene, setScene] = useState<SceneId>("garden");
  const [phase, setPhase] = useState<Phase>("day");
  const [native, setNative] = useState(false);
  const [boxes, setBoxes] = useState(false);
  const [book, setBook] = useState<AssetBook | null>(null);
  const grove = useMemo(() => (book ? heartwood(book) : null), [book]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const s = q.get("scene");
    const ph = q.get("phase");
    /* eslint-disable react-hooks/set-state-in-effect -- read once from the URL, and paint on the client */
    if ((SCENES as readonly string[]).includes(s ?? "")) setScene(s as SceneId);
    if ((PHASES as readonly string[]).includes(ph ?? "")) setPhase(ph as Phase);
    if (q.get("native") === "1") setNative(true);
    if (q.get("boxes") === "1") setBoxes(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    let live = true;
    void loadAllAssets().then((b) => live && setBook(b));
    return () => {
      live = false;
    };
  }, []);

  const compare = { garden: `/${locale}/design/world?phase=${phase}`, house: `/${locale}/design/house?phase=${phase}`, grove: `/${locale}/design/heartwood?stage=5&phase=${phase}`, assets: `/${locale}/design/world`, system: `/${locale}/design/world` }[scene];

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1680px] flex-col gap-4 bg-paper px-gutter py-6">
      <header className="flex flex-col gap-1">
        <h1 className="type-heading text-ink">{l.title}</h1>
        <p className="max-w-measure text-small text-ink-soft">{l.intro}</p>
      </header>
      <nav className="flex flex-wrap items-center gap-2" aria-label={l.title}>
        {SCENES.map((s) => (
          <Tab key={s} on={scene === s} onClick={() => setScene(s)}>{l.scenes[s]}</Tab>
        ))}
        <span className="mx-2 h-6 w-px bg-line" aria-hidden />
        {PHASES.map((p) => (
          <Tab key={p} on={phase === p} onClick={() => setPhase(p)}>{l.phases[p]}</Tab>
        ))}
        <span className="mx-2 h-6 w-px bg-line" aria-hidden />
        <Tab on={native} onClick={() => setNative((n) => !n)}>{l.native}</Tab>
        {scene === "garden" ? <Tab on={boxes} onClick={() => setBoxes((b) => !b)}>{l.boxes}</Tab> : null}
        <Link href={compare} className="ml-auto text-small text-brand underline underline-offset-4">{l.compare}</Link>
      </nav>

      {!book ? <p className="text-small text-ink-soft" role="status">…</p> : null}
      {scene === "garden" && book ? <MeadowDemo book={book} phase={phase} native={native} l={l} tapAreas={boxes} /> : null}
      {scene === "house" && book ? <HouseEditor phase={phase} native={native} l={l} book={book} /> : null}
      {scene === "grove" ? (
        <div className="h-[64dvh] w-full sm:aspect-video sm:h-auto sm:max-h-[78dvh]">
          <PixelStage scene={grove} phase={phase} width={GW} height={GH} focusX={200} label={l.groveLabel} bleed={GROVE_BLEED[phase]} native={native} />
        </div>
      ) : null}
      {scene === "assets" && book ? <AssetGallery l={l} book={book} /> : null}
      {scene === "system" && book ? <System locale={locale} book={book} /> : null}
    </main>
  );
}

function Tab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="min-h-11 rounded-control border border-line px-3 text-small text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
    >
      {children}
    </button>
  );
}

/* ---------------------------------------------------------------- system */

function System({ locale, book }: { locale: Locale; book: AssetBook }) {
  const l = LABELS[locale];
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr] [&>section]:min-w-0">
      <section className="flex flex-col gap-3">
        <h2 className="type-title text-ink">{l.palette}</h2>
        <p className="max-w-measure text-small text-ink-soft">{l.paletteNote}</p>
        <div className="flex flex-col gap-1.5 overflow-x-auto pb-1">
          {RAMP_NAMES.map((ramp) => (
            <div key={ramp} className="flex items-center gap-3">
              <code className="w-16 text-small text-ink-soft">{ramp}</code>
              {PHASES.map((ph) => (
                <div key={ph} className="flex">
                  {Array.from({ length: rampLength(ramp) }, (_, i) => (
                    <span key={i} title={`${ramp}${i} · ${ph}`} className="h-5 w-5" style={{ background: cssOf(`${ramp}${i}`, ph) }} />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="type-title text-ink">{l.scale}</h2>
          <p className="max-w-measure text-small text-ink-soft">{l.scaleNote} <ScaleReadout /></p>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="type-title text-ink">{l.sprites}</h2>
          <p className="max-w-measure text-small text-ink-soft">{l.spritesNote}</p>
          <div className="flex flex-wrap gap-4 rounded-control bg-[#2b2026] p-4">
            {(Object.keys(FABRICS) as Fabric[]).map((f) => (
              <SpriteAt key={f} pix={drawPiece({ id: f, kind: "armchair-wingback", col: 0, row: 0, flipped: false, fabric: f, wood: "oak", on: false }, book)} scale={3} />
            ))}
          </div>
          <div className="flex flex-wrap gap-4 overflow-x-auto rounded-control bg-[#2b2026] p-4">
            {(["moss", "rose", "midnight"] as const).map((f) => (
              <SpriteAt key={f} pix={drawPiece({ id: f, kind: "sofa-chesterfield", col: 0, row: 0, flipped: false, fabric: f, wood: "walnut", on: false }, book)} scale={2} />
            ))}
          </div>
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="type-title text-ink">{l.handFinished}</h2>
        <p className="max-w-measure text-small text-ink-soft">{l.handFinishedNote}</p>
        <div className="flex flex-wrap items-end gap-6 rounded-control bg-[#2b2026] p-4 text-small text-[#e6e2ec]">
          <figure className="flex flex-col items-center gap-2">
            <SpriteAt pix={armchair(FABRICS.rose, WOODS.oak)} scale={3} />
            <figcaption>{l.codeDrawn}</figcaption>
          </figure>
          <figure className="flex flex-col items-center gap-2">
            <SpriteAt pix={drawPiece({ id: "hf", kind: "armchair-wingback", col: 0, row: 0, flipped: false, fabric: "rose", wood: "oak", on: false }, book)} scale={3} />
            <figcaption>{l.openPixel}</figcaption>
          </figure>
        </div>
        <p className="text-small text-ink-soft">✓ {l.inPalette}</p>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="type-title text-ink">{l.decisions}</h2>
        <ul className="flex max-w-measure flex-col gap-1.5 text-small text-ink">
          {l.decisionList.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ScaleReadout() {
  const [text, setText] = useState("");
  useEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.min(window.innerWidth - 48, 1680);
    const device = Math.max(1, Math.min(Math.floor((w * dpr) / 400), Math.floor((window.innerHeight * 0.78 * dpr) / 225)));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measured in the browser
    setText(`${device} device px per art pixel at ${dpr}× (${400 * (device / dpr)} × ${225 * (device / dpr)} CSS px).`);
  }, []);
  return <span className="font-semibold text-ink">{text}</span>;
}

function SpriteAt({ pix, scale }: { pix: Pix; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const image = useMemo(() => pix.render("day"), [pix]);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = pix.w;
    c.height = pix.h;
    c.getContext("2d")?.putImageData(image, 0, 0);
  }, [pix, image]);
  return <canvas ref={ref} className={styles.layer} style={{ position: "static", width: pix.w * scale, height: pix.h * scale }} />;
}
