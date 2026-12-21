"use client";

/**
 * Seed sorting: eight seed packets, four pots. Each packet shows its seed
 * (a tulip bulb, a striped sunflower seed, a rose hip…) and a band of its
 * flower's colour; each pot shows the grown flower. Choose a packet, then
 * its pot; a packet in a pot can be chosen again to move it. When every
 * seed is in a pot, check: the answer is where each seed went.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { SpeciesId } from "../../constants";
import { PLANT_LOOKS, type PlantForm } from "../../art/looks";
import { PlantPortrait } from "../../art/plants";
import type { GameCommon } from "./minigame";

type Board = { kinds: SpeciesId[]; seeds: SpeciesId[] };

/** What each kind of plant's seed looks like, drawn around (0, 0) in a 24-unit box. */
function SeedGlyph({ form }: { form: PlantForm }) {
  switch (form) {
    case "tulip":
      return (
        <g>
          <path d="M0,-9C5,-4 7,2 5,6C3,9 -3,9 -5,6C-7,2 -5,-4 0,-9Z" fill="#c9a77b" />
          <path d="M0,-9C2,-4 2,4 0,8" stroke="#a58357" strokeWidth={1} fill="none" />
          <path d="M-3,8L-4,10M0,8L0,10.5M3,8L4,10" stroke="#8d7150" strokeWidth={0.9} />
        </g>
      );
    case "rose":
      return (
        <g>
          <ellipse cy={1} rx={5.5} ry={7} fill="#d0613d" />
          <path d="M-3,-6L0,-9L3,-6" stroke="#5f7d4f" strokeWidth={1.4} fill="none" strokeLinecap="round" />
          <circle cx={-2} cy={-1} r={1.2} fill="#ec9477" />
        </g>
      );
    case "sunflower":
      return (
        <g transform="rotate(20)">
          <path d="M0,-9C4,-5 4,5 0,9C-4,5 -4,-5 0,-9Z" fill="#3b3631" />
          <path d="M-1.5,-6L-1.5,6M1.5,-6L1.5,6" stroke="#e8e2d4" strokeWidth={0.9} />
        </g>
      );
    case "daisy":
      return (
        <g>
          {[-5, 0, 5].map((x, i) => (
            <ellipse key={x} cx={x} cy={i === 1 ? -2 : 2} rx={1.8} ry={3.6} fill="#a39778" transform={`rotate(${x * 4} ${x} 0)`} />
          ))}
        </g>
      );
    case "lavender":
      return (
        <g>
          {[[-4, -3], [0, -5], [4, -2], [-2, 2], [3, 3], [-5, 5], [1, 6]].map(([x, y]) => (
            <circle key={`${x},${y}`} cx={x} cy={y} r={1.5} fill="#4a3e33" />
          ))}
        </g>
      );
    case "hydrangea":
      return (
        <g>
          {[[-4, -2], [3, -4], [0, 2], [5, 3], [-4, 5]].map(([x, y]) => (
            <path key={`${x},${y}`} d={`M${x},${y - 2.6}L${x + 2},${y}L${x},${y + 2.6}L${x - 2},${y}Z`} fill="#8a7a62" />
          ))}
        </g>
      );
    case "lotus":
      return (
        <g>
          <circle r={7} fill="#8a9a6a" />
          {[[-3, -2], [2, -3], [3, 2], [-2, 3], [0, 0]].map(([x, y]) => (
            <circle key={`${x},${y}`} cx={x} cy={y} r={1.2} fill="#4f5d3a" />
          ))}
        </g>
      );
    default:
      return <ellipse rx={4} ry={6} fill="#8d7150" />;
  }
}

function Packet({ species, className }: { species: SpeciesId; className?: string }) {
  const look = PLANT_LOOKS[species];
  return (
    <svg viewBox="-14 -18 28 36" aria-hidden focusable="false" className={className}>
      <path d="M-12,-16L12,-16L12,16L-12,16Z" fill="#efe4c8" />
      <path d="M-12,-16L12,-16L12,-11L-12,-11Z" fill="#e1d3b0" />
      <path d="M-12,-11L12,-11" stroke="#cdbb92" strokeWidth={0.6} strokeDasharray="1.5 1.5" />
      <rect x={-12} y={9} width={24} height={7} fill={look.petal.body} />
      <rect x={-12} y={9} width={24} height={1.4} fill={look.petal.shade} opacity={0.6} />
      <g transform="translate(0,-1) scale(0.8)">
        <SeedGlyph form={look.form} />
      </g>
    </svg>
  );
}

export function SeedSort({ board, w, locale, busy, onAnswer }: GameCommon & {
  board: Board;
  onAnswer: (answer: { pots: string[] }) => void;
}) {
  const [placed, setPlaced] = useState<(SpeciesId | null)[]>(() => board.seeds.map(() => null));
  const [chosen, setChosen] = useState<number | null>(null);
  const left = placed.filter((p) => p === null).length;

  const put = (kind: SpeciesId) => {
    if (chosen === null || busy) return;
    setPlaced((current) => current.map((p, i) => (i === chosen ? kind : p)));
    setChosen(null);
  };

  const packetButton = (i: number, small?: boolean) => (
    <button
      key={i}
      type="button"
      disabled={busy}
      aria-pressed={chosen === i}
      onClick={(event) => {
        event.stopPropagation();
        setChosen(chosen === i ? null : i);
      }}
      aria-label={
        placed[i]
          ? interpolate(w.garden.puzzle.packetIn, { n: i + 1, flower: w.species[placed[i]!].name })
          : interpolate(w.garden.puzzle.packet, { n: i + 1 })
      }
      className={cn(
        "grid cursor-pointer place-items-center rounded-control transition-[box-shadow,transform] duration-200 disabled:cursor-default",
        small ? "size-10" : "h-16 w-12",
        chosen === i ? "-translate-y-1 shadow-[0_0_0_2px_#526d58]" : "hover:-translate-y-0.5",
      )}
    >
      <Packet species={board.seeds[i]} className="size-full" />
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-soft" aria-live="polite">
        {chosen === null ? w.garden.puzzle.choose : interpolate(w.garden.puzzle.chosen, { n: chosen + 1 })} ·{" "}
        {plural(w.garden.puzzle.seedsLeft, left, locale)}
      </p>
      <div className="flex min-h-16 flex-wrap justify-center gap-1.5">
        {placed.map((p, i) => (p === null ? packetButton(i) : null))}
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {board.kinds.map((kind) => {
          const inside = placed.flatMap((p, i) => (p === kind ? [i] : []));
          return (
            <li key={kind}>
              <div
                className={cn(
                  "flex h-full flex-col items-center gap-1 rounded-control bg-ivory p-2 transition-shadow duration-200",
                  chosen !== null && "shadow-[inset_0_0_0_1.5px_#a9be98]",
                )}
              >
                <button
                  type="button"
                  disabled={busy || chosen === null}
                  onClick={() => put(kind)}
                  aria-label={`${interpolate(w.garden.puzzle.pot, { flower: w.species[kind].name })}, ${plural(w.garden.puzzle.potCount, inside.length, locale)}`}
                  className="flex w-full cursor-pointer flex-col items-center rounded-control disabled:cursor-default"
                >
                  <PlantPortrait species={kind} stage={2} className="size-14" />
                  <svg viewBox="0 0 40 14" aria-hidden className="h-4 w-12">
                    <path d="M2,0L38,0L34,14L6,14Z" fill="#b78d67" />
                  </svg>
                  <span className="mt-0.5 text-caption">{w.species[kind].name}</span>
                </button>
                {inside.length ? <div className="flex flex-wrap justify-center gap-1">{inside.map((i) => packetButton(i, true))}</div> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <Button size="sm" className="self-start" disabled={busy || left > 0} onClick={() => onAnswer({ pots: placed.map((p) => p ?? "") })}>
        {busy ? w.garden.puzzle.checking : w.garden.puzzle.check}
      </Button>
    </div>
  );
}
