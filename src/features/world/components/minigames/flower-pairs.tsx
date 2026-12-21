"use client";

/**
 * Flower pairs: twelve cards face down, each flower twice. Turn two at a
 * time; a matching pair stays face up. Every turn is recorded, and the
 * whole list is the answer the database replays.
 */
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { SpeciesId } from "../../constants";
import { PlantPortrait } from "../../art/plants";
import type { GameCommon } from "./minigame";

type Board = { cards: SpeciesId[] };

export function FlowerPairs({ board, w, locale, busy, onAnswer }: GameCommon & {
  board: Board;
  onAnswer: (answer: { flips: number[] }) => void;
}) {
  const reduce = useReducedMotion();
  const [up, setUp] = useState<boolean[]>(() => board.cards.map(() => false));
  const [open, setOpen] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const flips = useRef<number[]>([]);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const left = up.filter((u) => !u).length / 2;

  const turn = (i: number) => {
    if (busy || up[i] || open.includes(i) || open.length === 2) return;
    flips.current.push(i);
    if (open.length === 0) {
      setOpen([i]);
      return;
    }
    const a = open[0];
    setMoves((m) => m + 1);
    if (board.cards[a] === board.cards[i]) {
      const next = up.map((u, k) => u || k === a || k === i);
      setUp(next);
      setOpen([]);
      if (next.every(Boolean)) onAnswer({ flips: [...flips.current] });
      return;
    }
    setOpen([a, i]);
    timer.current = window.setTimeout(() => setOpen([]), reduce ? 1100 : 850);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between text-caption text-ink-soft" aria-live="polite">
        <span>{plural(w.garden.puzzle.pairsLeft, left, locale)}</span>
        <span className="numerals-tabular">{plural(w.garden.puzzle.moves, moves, locale)}</span>
      </div>
      <ol className="grid grid-cols-4 gap-2" style={{ perspective: "600px" }}>
        {board.cards.map((flower, i) => {
          const faceUp = up[i] || open.includes(i);
          const name = w.species[flower].name;
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => turn(i)}
                disabled={busy || up[i]}
                aria-label={
                  up[i]
                    ? interpolate(w.garden.puzzle.cardFound, { n: i + 1, flower: name })
                    : faceUp
                      ? interpolate(w.garden.puzzle.cardUp, { n: i + 1, flower: name })
                      : interpolate(w.garden.puzzle.card, { n: i + 1 })
                }
                className={cn(
                  "relative block aspect-[3/4] w-full cursor-pointer rounded-control outline-offset-2 disabled:cursor-default",
                  "transition-transform duration-300 ease-out-soft [transform-style:preserve-3d] motion-reduce:transition-none",
                  faceUp && "[transform:rotateY(180deg)]",
                )}
              >
                {/* back */}
                <span
                  aria-hidden
                  className="absolute inset-0 grid place-items-center rounded-control bg-[#526d58] shadow-[inset_0_0_0_3px_#6f8a73] [backface-visibility:hidden]"
                >
                  <svg viewBox="-10 -10 20 20" className="size-7 opacity-70">
                    <path d="M0,-7C4,-3 4,3 0,7C-4,3 -4,-3 0,-7Z" fill="#a9be98" />
                    <path d="M0,-6L0,6" stroke="#526d58" strokeWidth={0.8} />
                  </svg>
                </span>
                {/* face */}
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-0 grid place-items-center rounded-control bg-[#f6f0e1] p-1 [backface-visibility:hidden] [transform:rotateY(180deg)]",
                    up[i] ? "shadow-[inset_0_0_0_2px_#a9be98]" : "shadow-[inset_0_0_0_1px_var(--color-stone)]",
                  )}
                >
                  <PlantPortrait species={flower} stage={2} className="size-full" />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
