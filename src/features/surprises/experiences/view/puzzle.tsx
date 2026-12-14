"use client";

/**
 * A photo cut into square-ish pieces, shuffled into a tray below the
 * board. Drag a piece to where it belongs (mouse, pen or finger): close
 * enough and it snaps in with a little glint; elsewhere it slips back.
 * Without dragging, tap (or Enter on) a piece, then its place. When the
 * last one is in, the seams melt away and the owner's message appears.
 */
import { motion, useReducedMotion } from "motion/react";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { puzzleGrid, shuffled } from "../play";
import type { PuzzleConfig } from "../schemas";
import type { MediaView } from "../types";
import { Caption, Celebration, Ending } from "./shared";

/** The board's shape: the photo's own, kept between 3:4 and 4:3 so pieces stay holdable. */
const clampAspect = (ratio: number) => Math.min(4 / 3, Math.max(3 / 4, ratio));

type Drag = { id: number; x: number; y: number; dx: number; dy: number; moved: boolean };

function useNaturalSize(src: string | undefined, known: { width: number | null; height: number | null }) {
  const [size, setSize] = useState(known.width && known.height ? { width: known.width, height: known.height } : null);
  useEffect(() => {
    if (size || !src) return;
    const image = new Image();
    image.onload = () => setSize({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = src;
  }, [size, src]);
  return size;
}

function useWide() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const onChange = () => setWide(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return wide;
}

export function PuzzleExperience({ config, media }: { config: PuzzleConfig; media: MediaView | null }) {
  const { t } = useI18n();
  const src = media?.urls.display ?? media?.urls.original;
  const natural = useNaturalSize(src, { width: media?.width ?? null, height: media?.height ?? null });
  const wide = useWide();
  if (!media || !src) return <p className="text-center text-[#6b5847] italic">{t.surprises.contents.unavailable}</p>;
  if (!natural) return <Caption>{t.surprises.play.loading}</Caption>;
  const size = puzzleGrid(config.difficulty, wide);
  // A new grid (turning a tablet) starts a fresh board.
  return <Board key={size} src={src} natural={natural} size={size} message={config.message} />;
}

function Board({
  src,
  natural,
  size,
  message,
}: {
  src: string;
  natural: { width: number; height: number };
  size: number;
  message: string | null;
}) {
  const { t } = useI18n();
  const tp = t.surprises.play.puzzle;
  const reduce = useReducedMotion();
  const count = size * size;
  const aspect = clampAspect(natural.width / natural.height);

  const boardRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [placed, setPlaced] = useState<ReadonlySet<number>>(() => new Set());
  const [tray, setTray] = useState<number[]>(() => shuffled(Array.from({ length: count }, (_, i) => i)));
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [miss, setMiss] = useState<{ id: number; at: number } | null>(null);
  const [glint, setGlint] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const dragged = useRef(false);

  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(board);
    setWidth(board.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);

  const height = width / aspect;
  const pw = width / size;
  const ph = height / size;
  // How the photo covers the board (centred crop), in board pixels.
  const cover = useMemo(() => {
    const scale = Math.max(width / natural.width, height / natural.height);
    const dw = natural.width * scale;
    const dh = natural.height * scale;
    return { dw, dh, ox: (width - dw) / 2, oy: (height - dh) / 2 };
  }, [width, height, natural]);

  /** The slice of the photo a piece shows, at a scale (1 = board size). */
  const pieceStyle = (id: number, scale = 1) => {
    const row = Math.floor(id / size);
    const col = id % size;
    return {
      backgroundImage: `url("${src}")`,
      backgroundSize: `${cover.dw * scale}px ${cover.dh * scale}px`,
      backgroundPosition: `${(cover.ox - col * pw) * scale}px ${(cover.oy - row * ph) * scale}px`,
      width: pw * scale,
      height: ph * scale,
    };
  };

  const trayWidth = Math.min(96, Math.max(44, pw * 0.65));
  const trayScale = pw > 0 ? trayWidth / pw : 0.6;
  const done = placed.size === count;

  const place = (id: number) => {
    setPlaced((previous) => new Set(previous).add(id));
    setTray((previous) => previous.filter((piece) => piece !== id));
    setSelected(null);
    setGlint(id);
    const left = count - placed.size - 1;
    setStatus(left === 0 ? tp.solved : interpolate(tp.placed, { left }));
  };
  const reject = (id: number) => {
    setMiss((previous) => ({ id, at: (previous?.at ?? 0) + 1 }));
    setStatus(tp.notThere);
  };

  const tryPlace = (id: number, slot: number) => (slot === id ? place(id) : reject(id));

  /* Dragging: the piece follows the pointer at board size; dropped near its place, it snaps in. */
  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, id: number) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragged.current = false;
    setDrag({
      id,
      x: event.clientX,
      y: event.clientY,
      dx: ((event.clientX - rect.left) / rect.width) * pw,
      dy: ((event.clientY - rect.top) / rect.height) * ph,
      moved: false,
    });
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6;
    if (moved) dragged.current = true;
    setDrag({ ...drag, x: event.clientX, y: event.clientY, moved });
  };
  const onPointerUp = () => {
    if (!drag) return;
    const current = drag;
    setDrag(null);
    if (!current.moved) return;
    const board = boardRef.current?.getBoundingClientRect();
    if (!board) return;
    const cx = current.x - current.dx + pw / 2 - board.left;
    const cy = current.y - current.dy + ph / 2 - board.top;
    const row = Math.floor(current.id / size);
    const col = current.id % size;
    const distance = Math.hypot(cx - (col + 0.5) * pw, cy - (row + 0.5) * ph);
    const onBoard = cx >= 0 && cy >= 0 && cx <= width && cy <= height;
    if (distance <= Math.min(pw, ph) * 0.42) place(current.id);
    else if (onBoard) reject(current.id);
  };

  return (
    <div className="relative flex flex-col items-center gap-5">
      <div
        ref={boardRef}
        className={cn(
          "relative w-full max-w-[min(100%,34rem)] overflow-hidden rounded-[2px] bg-[#e7dccb] shadow-[0_24px_48px_-24px_rgb(20_10_5/0.7)]",
          !done && "ring-1 ring-[#2a1b13]/10",
        )}
        style={{ aspectRatio: aspect }}
      >
        {/* A faint ghost of the picture, as on the box lid. */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.12] grayscale"
          style={{ backgroundImage: `url("${src}")`, backgroundSize: "cover", backgroundPosition: "center" }}
        />
        {width > 0 ? (
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${size}, 1fr)`, gridTemplateRows: `repeat(${size}, 1fr)` }}>
            {Array.from({ length: count }, (_, slot) => {
              const filled = placed.has(slot);
              if (filled) {
                return (
                  <motion.div
                    key={slot}
                    aria-hidden
                    initial={reduce ? false : { scale: 1.08 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 500, damping: 28 }}
                    onAnimationComplete={() => setGlint((value) => (value === slot ? null : value))}
                    className={cn(
                      "relative transition-shadow duration-700",
                      done ? "shadow-none" : "shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.5)]",
                      glint === slot && "z-10 shadow-[0_0_0_2px_#ecd394,0_0_18px_rgb(236_211_148/0.9)]",
                    )}
                    style={pieceStyle(slot)}
                  />
                );
              }
              const row = Math.floor(slot / size) + 1;
              const col = (slot % size) + 1;
              return (
                <button
                  key={slot}
                  type="button"
                  disabled={selected === null}
                  onClick={() => selected !== null && tryPlace(selected, slot)}
                  aria-label={interpolate(tp.slot, { row, col })}
                  className={cn(
                    "border-[0.5px] border-dashed border-[#2a1b13]/15 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#6e1f2c]",
                    selected !== null ? "cursor-pointer hover:bg-[#ecd394]/30" : "cursor-default",
                  )}
                />
              );
            })}
          </div>
        ) : null}
        {done ? <Celebration /> : null}
      </div>

      <div aria-live="polite" className="sr-only">
        {status}
      </div>

      {done ? (
        <div className="flex flex-col items-center gap-3">
          <p className="font-serif text-[1.3rem] text-[#6e1f2c] italic">{tp.solved}</p>
          {message ? <Ending>{message}</Ending> : null}
        </div>
      ) : (
        <>
          <Caption>{selected === null ? tp.instructions : tp.choosePlace}</Caption>
          <div role="group" aria-label={tp.tray} className="flex w-full max-w-[34rem] flex-wrap justify-center gap-2">
            {tray.map((id) => {
              const lifted = drag?.id === id && drag.moved;
              const shaking = miss?.id === id;
              return (
                <motion.button
                  key={id}
                  type="button"
                  layout={!reduce}
                  aria-label={interpolate(tp.piece, { n: id + 1 })}
                  aria-pressed={selected === id}
                  onPointerDown={(event) => onPointerDown(event, id)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={() => setDrag(null)}
                  onClick={() => {
                    if (dragged.current) {
                      dragged.current = false;
                      return;
                    }
                    setSelected((value) => (value === id ? null : id));
                  }}
                  animate={shaking && !reduce ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }}
                  transition={{ duration: 0.35 }}
                  onAnimationComplete={() => setMiss((value) => (value?.id === id ? null : value))}
                  className={cn(
                    "shrink-0 cursor-grab touch-none rounded-[1px] shadow-[0_3px_8px_-2px_rgb(20_10_5/0.45)] ring-1 ring-black/10 transition-[opacity,box-shadow] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6e1f2c] active:cursor-grabbing",
                    lifted && "opacity-25",
                    selected === id && "ring-2 ring-[#b8893b] shadow-[0_0_0_3px_rgb(236_211_148/0.6)]",
                  )}
                  style={pieceStyle(id, trayScale)}
                />
              );
            })}
          </div>
        </>
      )}

      {/* The piece in hand, at board size, under the pointer. */}
      {drag?.moved
        ? createPortal(
        <div
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-[70] shadow-[0_18px_30px_-8px_rgb(20_10_5/0.6)] ring-1 ring-white/40"
          style={{ ...pieceStyle(drag.id), transform: `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px) scale(1.04)` }}
        />,
            document.body,
          )
        : null}
    </div>
  );
}
