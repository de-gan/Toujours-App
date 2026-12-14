"use client";

/**
 * A message or a photo under a coat of gold foil. Scratch it off with a
 * finger, the mouse or a pen; once most of it is gone the rest falls away
 * with a shimmer. "Reveal it all" does the same for anyone who would rather
 * not scratch (and for the keyboard). What lies beneath stays hidden from
 * screen readers until it shows.
 */
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { clearedFraction } from "../play";
import type { ScratchConfig } from "../schemas";
import type { MediaView } from "../types";
import { DevelopingImage } from "./photo";
import { Caption, Celebration, PlayButton } from "./shared";

/** Share scratched off after which the rest of the foil lifts by itself. */
const THRESHOLD = 0.55;

function paintFoil(canvas: HTMLCanvasElement, hint: string) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#8c6a2f");
  gradient.addColorStop(0.25, "#e9cf8a");
  gradient.addColorStop(0.5, "#b38a3e");
  gradient.addColorStop(0.75, "#f2dfa6");
  gradient.addColorStop(1, "#94712f");
  context.globalCompositeOperation = "source-over";
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  // Fine brushed grain, so it reads as metal rather than paint.
  context.globalAlpha = 0.08;
  context.fillStyle = "#3b2a12";
  for (let y = 0; y < height; y += 3) context.fillRect(0, y, width, 1);
  context.globalAlpha = 1;
  const scale = window.devicePixelRatio || 1;
  context.font = `600 ${15 * scale}px ui-sans-serif, system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "rgba(60, 40, 12, 0.55)";
  context.fillText(hint, width / 2, height / 2);
}

export function ScratchExperience({ config, media }: { config: ScratchConfig; media: MediaView | null }) {
  const { t } = useI18n();
  const tp = t.surprises.play.scratch;
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const strokes = useRef(0);
  const [revealed, setRevealed] = useState(false);
  const [started, setStarted] = useState(false);

  // Size the foil to its card (in device pixels) and paint it; repaint on resize until revealed.
  useLayoutEffect(() => {
    const element = wrap.current;
    const surface = canvas.current;
    if (!element || !surface) return;
    const fit = () => {
      if (strokes.current > 0) return; // never repaint over someone's scratching
      const rect = element.getBoundingClientRect();
      const scale = window.devicePixelRatio || 1;
      surface.width = Math.max(1, Math.round(rect.width * scale));
      surface.height = Math.max(1, Math.round(rect.height * scale));
      paintFoil(surface, tp.hint);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [tp.hint]);

  useEffect(() => {
    if (revealed) last.current = null;
  }, [revealed]);

  const scratch = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const surface = canvas.current;
    const context = surface?.getContext("2d", { willReadFrequently: true });
    if (!surface || !context) return;
    const rect = surface.getBoundingClientRect();
    const scale = surface.width / rect.width;
    const point = { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale };
    context.globalCompositeOperation = "destination-out";
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = 38 * scale;
    context.beginPath();
    const from = last.current ?? point;
    context.moveTo(from.x, from.y);
    context.lineTo(point.x + 0.01, point.y);
    context.stroke();
    last.current = point;
    strokes.current += 1;
    if (!started) setStarted(true);
    // Measuring the whole foil is not free: every eighth stroke is plenty.
    if (strokes.current % 8 === 0) {
      const { data } = context.getImageData(0, 0, surface.width, surface.height);
      if (clearedFraction(data) >= THRESHOLD) setRevealed(true);
    }
  };

  const hasPhoto = config.content === "photo";
  if (hasPhoto && !media) return <p className="text-center text-[#6b5847] italic">{t.surprises.contents.unavailable}</p>;

  return (
    <div className="relative flex flex-col items-center gap-5">
      <div
        ref={wrap}
        className={cn(
          "relative w-full overflow-hidden rounded-[4px] shadow-[0_24px_48px_-24px_rgb(20_10_5/0.7)]",
          hasPhoto ? "max-w-[30rem]" : "max-w-[28rem]",
        )}
      >
        {/* Beneath the foil. */}
        <div aria-hidden={!revealed}>
          {hasPhoto && media ? (
            <DevelopingImage media={media} alt={config.caption ?? tp.photoAlt} className="w-full" />
          ) : (
            <div className="grid min-h-56 place-items-center bg-[#fffaf0] px-8 py-12 text-center sm:min-h-64">
              <p className="max-w-[30ch] font-serif text-[clamp(1.3rem,1.1rem+1vw,1.7rem)] leading-snug whitespace-pre-line text-[#2a1b13]">
                {config.message}
              </p>
            </div>
          )}
        </div>
        <motion.canvas
          ref={canvas}
          aria-hidden
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            last.current = null;
            scratch(event);
          }}
          onPointerMove={(event) => {
            if (event.buttons !== 0 || event.pointerType === "touch") scratch(event);
          }}
          onPointerUp={() => (last.current = null)}
          initial={false}
          animate={revealed ? { opacity: 0, scale: reduce ? 1 : 1.04, filter: reduce ? "none" : "brightness(1.6)" } : { opacity: 1 }}
          transition={{ duration: reduce ? 0.2 : 0.9, ease: "easeOut" }}
          className={cn("absolute inset-0 size-full touch-none", revealed ? "pointer-events-none" : "cursor-crosshair")}
        />
        {revealed ? <Celebration /> : null}
      </div>

      <div aria-live="polite" className="flex min-h-12 flex-col items-center gap-2">
        {revealed ? (
          hasPhoto && config.caption ? (
            <p className="font-serif text-[1.15rem] text-[#2a1b13] italic">{config.caption}</p>
          ) : (
            <span className="sr-only">{config.message}</span>
          )
        ) : (
          <>
            <Caption>{started ? tp.keepGoing : tp.instructions}</Caption>
            <PlayButton variant="quiet" onClick={() => setRevealed(true)}>
              {tp.revealAll}
            </PlayButton>
          </>
        )}
      </div>
    </div>
  );
}
