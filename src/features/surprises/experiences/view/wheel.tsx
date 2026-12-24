"use client";

/**
 * A wheel of fortune. The result is drawn fairly before the wheel moves
 * (crypto random), then the wheel turns several times and slows onto it;
 * no second spin while it turns. The chosen segment opens a card with what
 * it means; when the card is closed, the owner's closing words appear.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { ease } from "@/lib/motion";
import { randomIndex, wheelTarget } from "../play";
import type { WheelConfig } from "../schemas";
import { Caption, Celebration, Ending, PlayButton } from "./shared";

const FILLS = ["#6e1f2c", "#f3e7cf", "#b8893b", "#2f4a3a", "#8f2f3d", "#e6d3a8"];
const INKS: Record<string, string> = {
  "#6e1f2c": "#f8f2e6",
  "#f3e7cf": "#4f141f",
  "#b8893b": "#2a1b13",
  "#2f4a3a": "#f8f2e6",
  "#8f2f3d": "#f8f2e6",
  "#e6d3a8": "#2a1b13",
};

/** Colours for each segment, never the same twice in a row, nor first and last alike. */
function fills(count: number): string[] {
  const out = Array.from({ length: count }, (_, i) => FILLS[i % FILLS.length]);
  if (count > 1 && out[count - 1] === out[0]) out[count - 1] = FILLS[(count - 1 + 2) % FILLS.length];
  return out;
}

const R = 100;
const point = (degrees: number, radius: number) => {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return { x: R + radius * Math.cos(radians), y: R + radius * Math.sin(radians) };
};

export function WheelExperience({ config }: { config: WheelConfig }) {
  const { t } = useI18n();
  const tp = t.surprises.play.wheel;
  const reduce = useReducedMotion();
  const { segments } = config;
  const slice = 360 / segments.length;
  const colours = fills(segments.length);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [spins, setSpins] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const pending = useRef<number | null>(null);

  const spin = () => {
    if (spinning) return;
    const index = randomIndex(segments.length);
    const jitter = randomIndex(1000) / 1000 - 0.5;
    pending.current = index;
    setResult(null);
    setDismissed(false);
    setSpinning(true);
    setRotation((current) => wheelTarget(current, index, segments.length, reduce ? 1 : 5, jitter));
  };

  const settle = () => {
    if (!spinning) return;
    setSpinning(false);
    setResult(pending.current);
    setSpins((value) => value + 1);
  };

  const label = (text: string) => (text.length > 16 ? `${text.slice(0, 15)}…` : text);

  return (
    <div className="relative flex flex-col items-center gap-6">
      <div className="relative w-full max-w-[22rem]">
        {/* The pointer, at the top. */}
        <svg aria-hidden viewBox="0 0 40 44" className="absolute top-[-0.6rem] left-1/2 z-10 w-9 -translate-x-1/2 drop-shadow-[0_3px_4px_rgb(20_10_5/0.45)]">
          <path d="M20 42 L5 10 A16 16 0 1 1 35 10 Z" fill="#ecd394" stroke="#7a5a22" strokeWidth="2" />
          <circle cx="20" cy="14" r="5" fill="#6e1f2c" />
        </svg>
        <div className="rounded-full bg-[#7a5a22] p-2.5 shadow-[0_24px_48px_-20px_rgb(20_10_5/0.75),inset_0_2px_0_rgb(255_240_200/0.5)]">
          <svg
            viewBox="0 0 200 200"
            role="img"
            aria-label={tp.wheelLabel}
            className="block w-full"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? `transform ${reduce ? 0.6 : 4.8}s cubic-bezier(0.15, 0.7, 0.12, 1)` : "none",
            }}
            onTransitionEnd={settle}
          >
            {segments.map((segment, i) => {
              const start = point(i * slice, R);
              const end = point((i + 1) * slice, R);
              const large = slice > 180 ? 1 : 0;
              const middle = (i + 0.5) * slice;
              const text = point(middle, R * 0.6);
              return (
                <g key={i}>
                  <path
                    d={`M${R} ${R} L${start.x} ${start.y} A${R} ${R} 0 ${large} 1 ${end.x} ${end.y} Z`}
                    fill={colours[i]}
                    stroke="#f8f2e6"
                    strokeOpacity={0.35}
                    strokeWidth={0.6}
                  />
                  <text
                    x={text.x}
                    y={text.y}
                    fill={INKS[colours[i]]}
                    fontSize={segments.length > 8 ? 7 : 8.5}
                    fontFamily="ui-serif, Georgia, serif"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    transform={`rotate(${middle - 90 + (middle > 180 ? 180 : 0)} ${text.x} ${text.y})`}
                  >
                    {label(segment.label)}
                  </text>
                </g>
              );
            })}
            <circle cx={R} cy={R} r={13} fill="#ecd394" stroke="#7a5a22" strokeWidth={2} />
            <circle cx={R} cy={R} r={4} fill="#6e1f2c" />
          </svg>
        </div>
      </div>

      <PlayButton onClick={spin} disabled={spinning} aria-disabled={spinning}>
        {spinning ? tp.spinning : spins === 0 ? tp.spin : tp.again}
      </PlayButton>

      <div aria-live="polite" className="relative flex min-h-20 w-full flex-col items-center gap-3 text-center">
        {result !== null && dismissed ? (
          <>
            <p className="type-label text-[#6b5847]">{segments[result].label}</p>
            {config.ending ? <Ending className="text-[1.25rem] text-[#2a1b13]">{config.ending}</Ending> : null}
          </>
        ) : result === null && !spinning ? (
          <Caption>{tp.instructions}</Caption>
        ) : null}
      </div>
      <DialogPrimitive.Root open={result !== null && !dismissed} onOpenChange={(open) => !open && setDismissed(true)}>
        <AnimatePresence>
          {result !== null && !dismissed ? (
            <DialogPrimitive.Portal forceMount>
              <DialogPrimitive.Overlay asChild forceMount>
                <motion.div
                  className="fixed inset-0 z-[60] bg-[#0f0906]/75"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                />
              </DialogPrimitive.Overlay>
              <DialogPrimitive.Content asChild forceMount aria-describedby="wheel-meaning">
                <motion.div
                  className="fixed top-1/2 left-1/2 z-[60] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 outline-none"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5, ease: ease.outSoft }}
                >
                  <div className="relative rounded-[3px] bg-[linear-gradient(135deg,#d9b56a,#a77a32_35%,#f0d58f_55%,#94672a)] p-2 shadow-[0_30px_70px_-20px_rgb(0_0_0/0.7)]">
                    <div className="relative flex flex-col items-center gap-4 bg-[#f8f2e6] px-7 pt-9 pb-7 text-center shadow-[inset_0_0_0_1px_rgb(120_80_30/0.4)]">
                      <Celebration />
                      <DialogPrimitive.Title className="type-label relative text-[#6b5847]">{segments[result].label}</DialogPrimitive.Title>
                      <p id="wheel-meaning" className="relative max-w-[30ch] font-serif text-[1.45rem] leading-snug whitespace-pre-line text-[#2a1b13]">
                        {segments[result].result}
                      </p>
                      <DialogPrimitive.Close asChild>
                        <PlayButton className="relative mt-2">{t.surprises.reveal.close}</PlayButton>
                      </DialogPrimitive.Close>
                      <DialogPrimitive.Close
                        aria-label={t.surprises.reveal.close}
                        className="absolute top-1 right-1 grid size-11 cursor-pointer place-items-center text-[#6b5847] hover:text-[#2a1b13] focus-visible:outline-2 focus-visible:outline-[#6e1f2c]"
                      >
                        <X className="size-5" strokeWidth={1.5} />
                      </DialogPrimitive.Close>
                    </div>
                  </div>
                </motion.div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          ) : null}
        </AnimatePresence>
      </DialogPrimitive.Root>
    </div>
  );
}
