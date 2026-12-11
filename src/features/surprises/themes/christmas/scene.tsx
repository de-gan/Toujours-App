"use client";

/**
 * The Christmas room. One environment, composed twice: a wide 16:9 scene
 * from lg up (fireplace, tree, window) and a portrait scene for phones and
 * tablets (the tree above three rows of presents, the fire and the window
 * glimpsed at the edges). The wall and floor run full-bleed in CSS, so the
 * room never ends at the drawing's edge.
 *
 * Only the presents are interactive: real <button>s placed over the
 * drawing, each at least 44px wide, none overlapping. Everything else is
 * aria-hidden decoration with pointer-events: none.
 */
import { Lock } from "lucide-react";
import type { CSSProperties } from "react";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { PresentView } from "../../types";
import type { SceneProps } from "../types";
import styles from "./christmas.module.css";
import { Fireplace, FireplaceDefs } from "./art/fireplace";
import { onCurve, r1, seeded } from "./art/random";
import { Tree, TreeDefs } from "./art/tree";
import { Window, WindowDefs } from "./art/window";
import { DESKTOP, MOBILE, placement, type Composition } from "./layout";
import { PresentArt } from "./present-art";

const vars = (value: Record<string, string>) => value as CSSProperties;

const WALL =
  "bg-[#2a1b13] [background-image:linear-gradient(180deg,rgb(12_7_4/0.55),rgb(12_7_4/0)_35%),repeating-linear-gradient(90deg,#2d1e15_0_76px,#23160e_76px_79px,#2a1b13_79px_158px,#21150e_158px_161px)]";
const FLOOR =
  "bg-[#3a2618] [background-image:linear-gradient(180deg,rgb(0_0_0/0.25),rgb(0_0_0/0)_18%,rgb(0_0_0/0.35)),repeating-linear-gradient(180deg,transparent_0_34px,rgb(16_9_5/0.45)_34px_36px)]";

/** String lights along the top of the wall. */
function ceilingLights(width: number, swoops: number, seed: number) {
  const rand = seeded(seed);
  const span = width / swoops;
  const wires: string[] = [];
  const bulbs: { x: number; y: number; delay: number; duration: number }[] = [];
  for (let i = 0; i < swoops; i++) {
    const a: [number, number] = [i * span, 18];
    const b: [number, number] = [(i + 1) * span, 18];
    const c: [number, number] = [(i + 0.5) * span, 96];
    wires.push(`M${r1(a[0])},${a[1]}Q${r1(c[0])},${c[1]} ${r1(b[0])},${b[1]}`);
    const count = Math.round(span / 34);
    for (let k = 1; k < count; k++) {
      const [x, y] = onCurve(a, c, b, k / count);
      bulbs.push({ x: r1(x), y: r1(y + 7), delay: r1(rand() * 4), duration: r1(2.6 + rand() * 2.4) });
    }
  }
  return { wires, bulbs };
}

const DESKTOP_LIGHTS = ceilingLights(1600, 3, 9);
const MOBILE_LIGHTS = ceilingLights(600, 2, 10);

function Lights({ lights }: { lights: ReturnType<typeof ceilingLights> }) {
  return (
    <g aria-hidden>
      {lights.wires.map((d, i) => (
        <path key={i} d={d} stroke="#120b07" strokeWidth={1.5} fill="none" />
      ))}
      {lights.bulbs.map((bulb, i) => (
        <g key={i}>
          <circle
            cx={bulb.x}
            cy={bulb.y}
            r={14}
            fill="url(#tj-bulb)"
            className={styles.twinkle}
            style={vars({ "--tw-delay": `${bulb.delay}s`, "--tw-duration": `${bulb.duration}s` })}
          />
          <ellipse cx={bulb.x} cy={bulb.y} rx={3} ry={4.2} fill="#fff2d2" />
        </g>
      ))}
    </g>
  );
}

function Rug({ cx, cy, rx, ry }: { cx: number; cy: number; rx: number; ry: number }) {
  return (
    <g aria-hidden>
      <ellipse cx={cx} cy={cy + 8} rx={rx + 10} ry={ry + 6} fill="#0d0805" opacity={0.45} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#d9cdb6" />
      <ellipse cx={cx} cy={cy - 3} rx={rx - 14} ry={ry - 8} fill="#e9dfcb" />
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx - 2}
        ry={ry - 1}
        fill="none"
        stroke="#f4ecdd"
        strokeWidth={6}
        strokeDasharray="1 9"
        strokeLinecap="round"
      />
    </g>
  );
}

function WindowSeat() {
  return (
    <g aria-hidden>
      <rect x={1168} y={600} width={400} height={64} fill="#3e2818" />
      <rect x={1168} y={600} width={400} height={6} fill="#5c3b25" />
      <path d="M1190,615 h160 v40 h-160 Z M1380,615 h160 v40 h-160 Z" fill="none" stroke="#2c1b10" strokeWidth={3} />
      <rect x={1160} y={580} width={416} height={24} rx={10} fill="#e7dcc6" />
      <g transform="translate(1230 520) rotate(-8)">
        <rect width={92} height={70} rx={16} fill="#efe5d1" />
        <path d="M14,35 h64 M46,8 v54" stroke="#c9a45c" strokeOpacity={0.5} strokeWidth={2} />
      </g>
      <g transform="translate(1440 528) rotate(6)">
        <rect width={84} height={64} rx={16} fill="#7a2433" />
        <path
          d="M12,32 h60"
          stroke="#efe5d1"
          strokeOpacity={0.35}
          strokeWidth={6}
          strokeDasharray="2 8"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

/** Shared gradients for both compositions, rendered once. */
function Defs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <TreeDefs />
      <FireplaceDefs />
      <WindowDefs />
    </svg>
  );
}

const STOCKING_CUFFS: [string, string] = ["#efe5d1", "#efe5d1"];

function DesktopRoom() {
  return (
    <svg viewBox="0 0 1600 900" className={cn("absolute inset-0 size-full", styles.room)} aria-hidden focusable="false">
      <Lights lights={DESKTOP_LIGHTS} />
      <Window transform="translate(1210 120) scale(0.94)" />
      <WindowSeat />
      <Fireplace transform="translate(84 245) scale(0.72)" stockings={STOCKING_CUFFS} />
      <Rug cx={800} cy={790} rx={440} ry={74} />
      <Tree transform="translate(500 -2)" />
    </svg>
  );
}

function MobileRoom() {
  return (
    <svg viewBox="0 0 600 1060" className={cn("absolute inset-0 size-full", styles.room)} aria-hidden focusable="false">
      <Lights lights={MOBILE_LIGHTS} />
      <Window transform="translate(430 130) scale(0.6)" />
      <Fireplace transform="translate(-96 318) scale(0.66)" stockings={null} />
      <Rug cx={300} cy={870} rx={300} ry={150} />
      <Tree transform="translate(39 64) scale(0.87)" />
    </svg>
  );
}

function presentName(present: PresentView, fallback: string) {
  return present.label ?? fallback;
}

function Presents({ composition, props }: { composition: Composition; props: SceneProps }) {
  const { t, locale } = useI18n();
  const tx = t.surprises.scene;
  const { presents, opened, onOpen, onLocked, peek, timeZone } = props;

  return presents.slice(0, composition.slots.length).map((present, index) => {
    const slot = composition.slots[index];
    const locked = present.contents === null;
    const wasOpened = !locked && (opened.has(present.id) || present.openedAt !== null);
    const name = presentName(present, tx.aPresent);
    const date = present.revealAt ? formatDate(present.revealAt, locale, "short", timeZone) : null;
    const label = locked
      ? interpolate(tx.lockedLabel, {
          name,
          date: present.revealAt ? formatDate(present.revealAt, locale, "long", timeZone) : "",
        })
      : wasOpened
        ? interpolate(tx.openedLabel, { name })
        : interpolate(tx.openLabel, { name });
    const peeking = peek?.id === present.id;

    return (
      <button
        key={present.id}
        type="button"
        aria-label={label}
        onClick={() => (locked ? onLocked(present) : onOpen(present))}
        className={cn("absolute cursor-pointer touch-manipulation", styles.present)}
        style={placement(composition, slot)}
      >
        <span key={peeking ? peek.nonce : 0} className={cn("block", peeking && styles.shake)}>
          <PresentArt wrapping={present.wrapping} shape={slot.shape} opened={wasOpened} className="w-full" />
        </span>
        {present.label || (locked && date) ? (
          // Tag and unlock date hang together at the foot of the present.
          <span
            aria-hidden
            className="absolute bottom-1 -left-[8%] flex w-max max-w-[120%] flex-col items-start gap-1 lg:max-w-[9.5rem]"
          >
            {present.label ? (
              <span className="line-clamp-2 max-w-full -rotate-3 rounded-[2px] text-left text-balance bg-[#f3ead8] px-1.5 py-0.5 font-serif text-[11px] leading-tight text-[#3a2518] italic shadow-[0_2px_4px_rgb(0_0_0/0.35)] sm:text-xs">
                {present.label}
              </span>
            ) : null}
            {locked && date ? (
              <span
                className={cn(
                  "ml-2 flex items-center gap-1 rounded-full bg-[#2a1b13]/90 px-2 py-0.5 text-[11px] whitespace-nowrap text-[#ecd394] ring-1 ring-[#ecd394]/50 sm:text-xs",
                  styles.waiting,
                )}
              >
                <Lock className="size-3" strokeWidth={1.75} />
                {date}
              </span>
            ) : null}
          </span>
        ) : null}
        {peeking ? (
          <span
            aria-hidden
            className="absolute bottom-full left-1/2 mb-3 w-max max-w-[14rem] -translate-x-1/2 rounded-[3px] bg-[#f6efe1] px-3 py-2 text-center font-serif text-sm leading-snug text-[#3a2518] shadow-[0_8px_20px_rgb(0_0_0/0.45)]"
          >
            {peek.message}
          </span>
        ) : null}
      </button>
    );
  });
}

export function ChristmasScene(props: SceneProps) {
  const { title, description, emptyMessage } = props;

  const intro = (className: string) => (
    <div className={cn("flex flex-col gap-3 text-[#f6efe1]", className)}>
      <h1 className="font-serif text-[clamp(1.75rem,1.2rem+1.6vw,2.75rem)] leading-[1.1] font-light text-balance [text-shadow:0_2px_18px_rgb(0_0_0/0.6)]">
        {title}
      </h1>
      {description ? (
        <p className="max-w-[34ch] text-[15px] leading-relaxed text-pretty text-[#e9dcc4]/90 [text-shadow:0_1px_10px_rgb(0_0_0/0.7)] lg:text-base">
          {description}
        </p>
      ) : null}
    </div>
  );

  const empty = emptyMessage ? (
    <p className="absolute inset-x-0 bottom-[6%] z-[2000] text-center font-serif text-[#f6efe1]/90 italic [text-shadow:0_1px_10px_rgb(0_0_0/0.8)]">
      {emptyMessage}
    </p>
  ) : null;

  return (
    <div className={cn("relative isolate overflow-hidden", WALL)}>
      <Defs />

      {/* Wide room. */}
      <div className="relative mx-auto hidden aspect-[16/9] w-full max-w-[1600px] lg:block">
        <div
          aria-hidden
          className={cn("absolute bottom-0 left-1/2 -z-10 w-[100vw] -translate-x-1/2", FLOOR)}
          style={{ top: `${(DESKTOP.horizon / DESKTOP.height) * 100}%` }}
        >
          <div className="h-[14px] bg-[#1f140c] shadow-[0_3px_8px_rgb(0_0_0/0.4)]" />
        </div>
        <DesktopRoom />
        {intro("absolute top-[8%] left-[4%] w-[32%]")}
        <Presents composition={DESKTOP} props={props} />
        {empty}
      </div>

      {/* Portrait room. */}
      <div className="lg:hidden">
        {intro("relative z-10 mx-auto max-w-[560px] px-gutter pt-10 pb-2 text-center items-center")}
        <div className="relative mx-auto aspect-[600/1060] w-full max-w-[560px]">
          <div
            aria-hidden
            className={cn("absolute bottom-0 left-1/2 -z-10 w-[100vw] -translate-x-1/2", FLOOR)}
            style={{ top: `${(MOBILE.horizon / MOBILE.height) * 100}%` }}
          >
            <div className="h-[10px] bg-[#1f140c] shadow-[0_3px_8px_rgb(0_0_0/0.4)]" />
          </div>
          <MobileRoom />
          <Presents composition={MOBILE} props={props} />
          {empty}
        </div>
      </div>
    </div>
  );
}
