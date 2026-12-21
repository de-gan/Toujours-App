/**
 * The Grove's moments, visitors and secrets: small drawings, each in its own
 * 80 × 80 box (scene units, centred on its place: scene/heartwood.ts
 * grovePlace), so they scale with the scene. A moment is drawn waiting (a bud,
 * dew still on the leaf, a curled leaf) or done (open, gathered, unfurled);
 * the change between the two is a short CSS transition. A secret is a glimmer
 * until it is found, then what it was, for good.
 *
 * Only shapes and the scene palette (W-3); motion lives in heartwood.module.css
 * and stops when the tab is hidden or motion is reduced.
 *
 * Each id has its drawing in a registry (MOMENT_ART, CREATURE_ART,
 * SECRET_ART), typed over every id in constants.ts: a new moment, visitor or
 * secret doesn't typecheck until it is drawn (docs/HEARTWOOD.md, "Adding
 * content").
 */
import type { ReactNode } from "react";
import type { GroveCreatureId, GroveMomentId, GroveSecretId } from "../../constants";
import hw from "./heartwood.module.css";

const VIEW = "-40 -40 80 80";

type Svg = { className?: string };

function Frame({ className, children }: Svg & { children: ReactNode }) {
  return (
    <svg viewBox={VIEW} className={className} aria-hidden focusable="false" overflow="visible">
      {children}
    </svg>
  );
}

/* ------------------------------------------------------------- moments */

const BLOOM: Partial<Record<GroveMomentId, { petal: string; deep: string; centre: string }>> = {
  "violet-bud": { petal: "#a993cc", deep: "#7d63a8", centre: "#f1e3a6" },
  "root-flower-bud": { petal: "#f0c9d2", deep: "#d99aab", centre: "#f6e6a4" },
  "rare-bloom-bud": { petal: "#e8f1fb", deep: "#b9cce6", centre: "#f7e9a8" },
};

function Stem({ h = 22 }: { h?: number }) {
  return (
    <g>
      <path d={`M0,24Q-2,${24 - h / 2} 0,${24 - h}`} stroke="#4f7046" strokeWidth={2} fill="none" strokeLinecap="round" />
      <ellipse cx={-6} cy={14} rx={7} ry={2.8} fill="#5f8a54" transform="rotate(-28 -6 14)" />
      <ellipse cx={6} cy={18} rx={6} ry={2.4} fill="#6f9a5e" transform="rotate(24 6 18)" />
    </g>
  );
}

function Bloom({ id, done }: { id: GroveMomentId; done: boolean }) {
  const c = BLOOM[id]!;
  return (
    <g>
      <Stem />
      {/* the bud, closing over as it opens */}
      <g className={hw.momentBud} data-done={done ? "" : undefined}>
        <path d="M0,2C-5,-2 -5,-10 0,-14C5,-10 5,-2 0,2Z" fill={c.deep} />
        <path d="M0,2C-2,-3 -2,-9 0,-13" stroke={c.petal} strokeWidth={1.6} fill="none" />
      </g>
      <g className={hw.momentOpen} data-done={done ? "" : undefined} style={{ transformOrigin: "0px -4px" }}>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx={0} cy={-11} rx={4.2} ry={7} fill={c.petal} transform={`rotate(${a} 0 -4)`} />
        ))}
        <circle cx={0} cy={-4} r={3} fill={c.centre} />
      </g>
    </g>
  );
}

function GlowingDew({ done }: { done: boolean }) {
  return (
    <g>
      {/* a fern frond, bent under the drops */}
      <path d="M-22,22C-12,4 6,-6 24,-10" stroke="#4f7046" strokeWidth={2} fill="none" strokeLinecap="round" />
      {[-14, -6, 2, 10, 18].map((x, i) => (
        <ellipse key={x} cx={x} cy={14 - i * 5.4} rx={6} ry={2.4} fill={i % 2 ? "#6f9a5e" : "#5f8a54"} transform={`rotate(${-30 + i * 4} ${x} ${14 - i * 5.4})`} />
      ))}
      <g className={hw.momentDrops} data-done={done ? "" : undefined}>
        {[[-12, 6, 3.6], [0, -1, 4.2], [12, -6, 3.2]].map(([x, y, r], i) => (
          <g key={i} className={hw.dewDrop} style={{ animationDelay: `${i * 0.7}s` }}>
            <circle cx={x} cy={y} r={r * 2.2} fill="#bfe8ef" opacity={0.28} />
            <path d={`M${x},${y - r * 1.5}C${x + r},${y - r * 0.3} ${x + r},${y + r} ${x},${y + r}C${x - r},${y + r} ${x - r},${y - r * 0.3} ${x},${y - r * 1.5}Z`} fill="#dff4f7" />
            <circle cx={x - r * 0.3} cy={y} r={r * 0.3} fill="#ffffff" />
          </g>
        ))}
      </g>
      <g className={hw.momentOpen} data-done={done ? "" : undefined}>
        {[[-4, -14], [8, -20], [-12, -22]].map(([x, y], i) => (
          <path key={i} d={`M${x - 3},${y}L${x + 3},${y}M${x},${y - 3}L${x},${y + 3}`} stroke="#fffdf2" strokeWidth={1.4} strokeLinecap="round" />
        ))}
      </g>
    </g>
  );
}

function Sprig({ id, done }: { id: GroveMomentId; done: boolean }) {
  if (id === "moss-sprout") {
    return (
      <g>
        <ellipse cx={0} cy={18} rx={24} ry={7} fill="#5f7f45" />
        <ellipse cx={-6} cy={15} rx={10} ry={4} fill="#7a9a55" />
        <g className={hw.momentOpen} data-done={done ? "" : undefined} style={{ transformOrigin: "4px 16px" }}>
          <ellipse cx={6} cy={10} rx={11} ry={7} fill="#86a85c" />
          <ellipse cx={3} cy={7} rx={5} ry={2.6} fill="#a3c27a" />
        </g>
        <g className={hw.momentBud} data-done={done ? "" : undefined}>
          <circle cx={6} cy={13} r={3.6} fill="#9cbc6e" />
        </g>
      </g>
    );
  }
  if (id === "mushroom-cap") {
    return (
      <g>
        <ellipse cx={0} cy={22} rx={16} ry={4} fill="#3f5a3a" opacity={0.5} />
        <g className={hw.momentBud} data-done={done ? "" : undefined}>
          <ellipse cx={0} cy={19} rx={5} ry={3.6} fill="#c9875a" />
        </g>
        <g className={hw.momentOpen} data-done={done ? "" : undefined} style={{ transformOrigin: "0px 22px" }}>
          <rect x={-3} y={6} width={6} height={16} rx={2.6} fill="#efe3cc" />
          <path d="M-14,8C-12,-6 12,-6 14,8Z" fill="#b7533f" />
          {[[-6, 2], [4, 0], [9, 5]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={1.6} fill="#f6ead2" />
          ))}
        </g>
      </g>
    );
  }
  if (id === "reed-shoot") {
    return (
      <g>
        <ellipse cx={0} cy={24} rx={18} ry={4} fill="#7fb0bb" opacity={0.6} />
        <g className={hw.momentBud} data-done={done ? "" : undefined}>
          <path d="M0,24L0,12" stroke="#6f8f52" strokeWidth={2.6} strokeLinecap="round" />
        </g>
        <g className={hw.momentOpen} data-done={done ? "" : undefined} style={{ transformOrigin: "0px 24px" }}>
          <path d="M0,24Q-2,0 2,-22" stroke="#5d7a45" strokeWidth={2.6} fill="none" strokeLinecap="round" />
          <rect x={-2.4} y={-26} width={7} height={15} rx={3.4} fill="#7a5a3c" />
        </g>
      </g>
    );
  }
  // A twig with a new leaf (low branch) or a new bud (high branch).
  const leaf = id === "new-leaf";
  return (
    <g>
      <path d="M-26,14C-12,8 4,4 22,-6" stroke="#6b4b33" strokeWidth={4} fill="none" strokeLinecap="round" />
      <path d="M-4,6C-2,-2 2,-6 6,-10" stroke="#6b4b33" strokeWidth={2} fill="none" strokeLinecap="round" />
      <g className={hw.momentBud} data-done={done ? "" : undefined}>
        <ellipse cx={7} cy={-12} rx={3.2} ry={5} fill={leaf ? "#8fbf6a" : "#c8d98c"} transform="rotate(30 7 -12)" />
      </g>
      <g className={hw.momentOpen} data-done={done ? "" : undefined} style={{ transformOrigin: "6px -10px" }}>
        {leaf ? (
          <path d="M6,-10C10,-26 26,-28 28,-22C24,-14 14,-8 6,-10Z" fill="#8fbf6a" />
        ) : (
          <g>
            {[0, 90, 180, 270].map((a) => (
              <ellipse key={a} cx={8} cy={-20} rx={3.2} ry={6} fill="#f3e7f0" transform={`rotate(${a} 8 -14)`} />
            ))}
            <circle cx={8} cy={-14} r={2.4} fill="#f1d77a" />
          </g>
        )}
        <path d="M8,-11L22,-22" stroke="#6f9a5e" strokeWidth={1} opacity={leaf ? 1 : 0} />
      </g>
    </g>
  );
}

/** Every moment's drawing, waiting or done. */
const MOMENT_ART: Record<GroveMomentId, (done: boolean) => ReactNode> = {
  "glowing-dew": (done) => <GlowingDew done={done} />,
  "new-leaf": (done) => <Sprig id="new-leaf" done={done} />,
  "new-bud": (done) => <Sprig id="new-bud" done={done} />,
  "violet-bud": (done) => <Bloom id="violet-bud" done={done} />,
  "root-flower-bud": (done) => <Bloom id="root-flower-bud" done={done} />,
  "moss-sprout": (done) => <Sprig id="moss-sprout" done={done} />,
  "mushroom-cap": (done) => <Sprig id="mushroom-cap" done={done} />,
  "reed-shoot": (done) => <Sprig id="reed-shoot" done={done} />,
  "rare-bloom-bud": (done) => <Bloom id="rare-bloom-bud" done={done} />,
};

/** One of the day's moments; `done` once you have done it today. */
export function MomentArt({ id, done, className }: Svg & { id: GroveMomentId; done: boolean }) {
  return <Frame className={className}>{MOMENT_ART[id](done)}</Frame>;
}

/* ------------------------------------------------------------ visitors */

function Butterfly() {
  return (
    <g className={hw.creatureFloat}>
      <g data-wing="left" className={hw.flap} style={{ transformOrigin: "0px 0px" }}>
        <path d="M0,0C-10,-16 -24,-12 -20,-2C-18,4 -8,4 0,0Z" fill="#7aa7d9" />
        <path d="M0,0C-8,8 -16,12 -14,4Z" fill="#5d8ac2" />
      </g>
      <g data-wing="right" className={hw.flap} style={{ transformOrigin: "0px 0px" }}>
        <path d="M0,0C10,-16 24,-12 20,-2C18,4 8,4 0,0Z" fill="#8fb7e2" />
        <path d="M0,0C8,8 16,12 14,4Z" fill="#6b97cc" />
      </g>
      <path d="M0,-6L0,8" stroke="#3e3328" strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}

function Squirrel() {
  return (
    <g>
      <path d="M10,18C26,16 30,-6 18,-14C12,-18 8,-8 14,-4C18,0 14,10 6,12Z" fill="#b4693a" />
      <ellipse cx={-2} cy={14} rx={10} ry={9} fill="#c27a45" />
      <circle cx={-8} cy={2} r={6.4} fill="#c27a45" />
      <path d="M-10,-4L-8,-10L-5,-4Z" fill="#a75f33" />
      <circle cx={-10} cy={1} r={1.3} fill="#2b2118" />
      <ellipse cx={-4} cy={20} rx={9} ry={2.6} fill="#2e3a26" opacity={0.3} />
    </g>
  );
}

function Wren() {
  return (
    <g>
      <path d="M8,26Q6,10 4,-2" stroke="#4f7046" strokeWidth={2} fill="none" />
      <g className={hw.creatureHop}>
        <ellipse cx={0} cy={-6} rx={9} ry={7} fill="#9a6e48" />
        <circle cx={-7} cy={-11} r={5} fill="#a87a52" />
        <path d="M-12,-11L-16,-10L-12,-9Z" fill="#3e3328" />
        <path d="M8,-8L16,-18L12,-6Z" fill="#7f5a3a" />
        <circle cx={-8} cy={-12} r={1.1} fill="#1e1914" />
        <path d="M-2,-4C2,-2 4,-4 6,-6" stroke="#c7a37a" strokeWidth={1.2} fill="none" />
      </g>
    </g>
  );
}

function Frog() {
  return (
    <g className={hw.creatureBreathe} style={{ transformOrigin: "0px 18px" }}>
      <ellipse cx={0} cy={20} rx={20} ry={5} fill="#5f8f99" opacity={0.6} />
      <ellipse cx={0} cy={12} rx={14} ry={9} fill="#6f9a4a" />
      <circle cx={-7} cy={3} r={4.6} fill="#7fae55" />
      <circle cx={7} cy={3} r={4.6} fill="#7fae55" />
      <circle cx={-7} cy={2.4} r={2} fill="#1e1914" />
      <circle cx={7} cy={2.4} r={2} fill="#1e1914" />
      <path d="M-6,13Q0,16 6,13" stroke="#3f5a2e" strokeWidth={1.2} fill="none" />
      <ellipse cx={-14} cy={18} rx={5} ry={2.4} fill="#5f8a3e" />
      <ellipse cx={14} cy={18} rx={5} ry={2.4} fill="#5f8a3e" />
    </g>
  );
}

function Songbird() {
  return (
    <g className={hw.creatureHop}>
      <ellipse cx={0} cy={4} rx={11} ry={8} fill="#c9734f" />
      <ellipse cx={2} cy={8} rx={7} ry={4} fill="#e9c6a2" />
      <circle cx={-8} cy={-3} r={6} fill="#8c5a3c" />
      <path d="M-14,-3L-19,-2L-14,-1Z" fill="#e0b040" />
      <circle cx={-9} cy={-4} r={1.3} fill="#1e1914" />
      <path d="M10,2L20,-4L16,6Z" fill="#7a4a32" />
    </g>
  );
}

function Owl() {
  return (
    <g>
      <path d="M-14,20L14,20" stroke="#5a4130" strokeWidth={4} strokeLinecap="round" />
      <ellipse cx={0} cy={4} rx={12} ry={15} fill="#8a6a4e" />
      <ellipse cx={0} cy={8} rx={8} ry={10} fill="#b39376" />
      <path d="M-12,-8L-8,-16L-4,-9Z M12,-8L8,-16L4,-9Z" fill="#8a6a4e" />
      <g className={hw.blink} style={{ transformOrigin: "0px -4px" }}>
        <circle cx={-5} cy={-4} r={4.4} fill="#f6e3a0" />
        <circle cx={5} cy={-4} r={4.4} fill="#f6e3a0" />
        <circle cx={-5} cy={-4} r={2} fill="#1e1914" />
        <circle cx={5} cy={-4} r={2} fill="#1e1914" />
      </g>
      <path d="M-1.6,0L0,3L1.6,0Z" fill="#d8a640" />
    </g>
  );
}

function Fireflies() {
  return (
    <g>
      {[[-14, 4], [6, -10], [16, 10], [-4, 16]].map(([x, y], i) => (
        <g key={i} className={hw.twinkle} style={{ animationDelay: `${i * 0.6}s` }}>
          <circle cx={x} cy={y} r={7} fill="#e9f5a8" opacity={0.3} />
          <circle cx={x} cy={y} r={2.4} fill="#f4fbc9" />
        </g>
      ))}
    </g>
  );
}

function Moth() {
  return (
    <g className={hw.creatureFloat}>
      <g data-wing="left" className={hw.flap} style={{ transformOrigin: "0px 0px" }}>
        <path d="M0,0C-8,-14 -22,-10 -18,0C-16,6 -6,6 0,0Z" fill="#ecebf4" />
      </g>
      <g data-wing="right" className={hw.flap} style={{ transformOrigin: "0px 0px" }}>
        <path d="M0,0C8,-14 22,-10 18,0C16,6 6,6 0,0Z" fill="#f4f3fa" />
      </g>
      <path d="M0,-6L0,8" stroke="#a9a3b8" strokeWidth={2.4} strokeLinecap="round" />
      <path d="M-1,-6L-5,-12M1,-6L5,-12" stroke="#a9a3b8" strokeWidth={0.9} />
    </g>
  );
}

/* The rabbit and the stag, still, for the collection: in the scene they are the ecosystem's own. */
function RabbitPortrait() {
  return (
    <g>
      <ellipse cx={0} cy={24} rx={18} ry={3} fill="#3e3328" opacity={0.18} />
      <ellipse cx={4} cy={12} rx={14} ry={11} fill="#9b7b5c" />
      <circle cx={-10} cy={2} r={7.5} fill="#a6866a" />
      <ellipse cx={-13} cy={-12} rx={2.6} ry={9} fill="#9b7b5c" transform="rotate(-12 -13 -12)" />
      <ellipse cx={-7} cy={-13} rx={2.6} ry={9} fill="#a6866a" transform="rotate(8 -7 -13)" />
      <circle cx={-13} cy={1} r={1.2} fill="#1e1914" />
      <circle cx={17} cy={12} r={3.4} fill="#efe6da" />
    </g>
  );
}

function StagPortrait() {
  return (
    <g>
      <path d="M-8,-16L-14,-30M-11,-23L-18,-25M-14,-30L-12,-36M8,-16L14,-30M11,-23L18,-25M14,-30L12,-36" stroke="#7a5f45" strokeWidth={1.8} strokeLinecap="round" fill="none" />
      <path d="M-6,-14C-8,-4 -6,4 -2,14L2,14C6,4 8,-4 6,-14Z" fill="#8a6a4e" />
      <ellipse cx={-9} cy={-12} rx={4.5} ry={2.2} fill="#8a6a4e" transform="rotate(-25 -9 -12)" />
      <ellipse cx={9} cy={-12} rx={4.5} ry={2.2} fill="#8a6a4e" transform="rotate(25 9 -12)" />
      <circle cx={-3} cy={-6} r={1.2} fill="#1e1914" />
      <circle cx={3} cy={-6} r={1.2} fill="#1e1914" />
      <ellipse cx={0} cy={13} rx={3} ry={2.2} fill="#3e3328" />
      <path d="M-12,30C-12,20 -6,16 0,16C6,16 12,20 12,30Z" fill="#7a5c43" />
    </g>
  );
}

/**
 * A visitor. In the scene the rabbit and the stag are already drawn, so they
 * need only a glint where they stand; `portrait` draws them too (the collection).
 */
export function CreatureArt({ id, className, portrait = false }: Svg & { id: GroveCreatureId; portrait?: boolean }) {
  const art = CREATURE_ART[id];
  return <Frame className={className}>{portrait && art.portrait ? art.portrait() : art.scene?.()}</Frame>;
}

/** Every visitor's drawing: in the scene (none where the scene already draws it), and still, for the collection. */
const CREATURE_ART: Record<GroveCreatureId, { scene: (() => ReactNode) | null; portrait?: () => ReactNode }> = {
  butterfly: { scene: () => <Butterfly /> },
  rabbit: { scene: null, portrait: () => <RabbitPortrait /> },
  squirrel: { scene: () => <Squirrel /> },
  wren: { scene: () => <Wren /> },
  frog: { scene: () => <Frog /> },
  songbird: { scene: () => <Songbird /> },
  owl: { scene: () => <Owl /> },
  firefly: { scene: () => <Fireflies /> },
  moth: { scene: () => <Moth /> },
  stag: { scene: null, portrait: () => <StagPortrait /> },
};

/* ------------------------------------------------------------- secrets */

function StoneConstellation() {
  return (
    <g className={hw.breathe}>
      {/* the pattern of a constellation, glowing on the stone's face */}
      <path d="M-12,4L-4,-4L6,-2L12,-10M6,-2L8,6" stroke="#dff4f7" strokeWidth={1.2} fill="none" opacity={0.8} />
      {[[-12, 4], [-4, -4], [6, -2], [12, -10], [8, 6]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 2 ? 2.4 : 1.8} fill="#f4fbff" />
      ))}
    </g>
  );
}

function NestFeather() {
  return (
    <g transform="rotate(-24)">
      <path d="M0,18C-8,6 -8,-10 0,-20C8,-10 8,6 0,18Z" fill="#e7d9c3" />
      <path d="M0,22L0,-18" stroke="#9c8466" strokeWidth={1.2} />
      {[-12, -6, 0, 6].map((y) => (
        <path key={y} d={`M0,${y}L-5,${y - 4}M0,${y + 2}L5,${y - 2}`} stroke="#c9b697" strokeWidth={0.8} />
      ))}
    </g>
  );
}

function MoonflowerOpen() {
  return (
    <g>
      <circle cx={0} cy={-4} r={18} fill="#e9e7f2" opacity={0.18} className={hw.breathe} />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <ellipse key={a} cx={0} cy={-14} rx={5} ry={10} fill="#f4f3fa" transform={`rotate(${a} 0 -4)`} />
      ))}
      <circle cx={0} cy={-4} r={3.6} fill="#f6efc4" />
    </g>
  );
}

function HollowAcorn() {
  return (
    <g>
      <circle cx={0} cy={0} r={14} fill="#f1d77a" opacity={0.22} className={hw.breathe} />
      <ellipse cx={0} cy={4} rx={8} ry={10} fill="#d9a83a" />
      <ellipse cx={-2} cy={2} rx={3} ry={5} fill="#f3d27a" />
      <path d="M-9,-4C-8,-12 8,-12 9,-4Z" fill="#8a6335" />
      <path d="M0,-11L1,-16" stroke="#6b4b33" strokeWidth={1.6} strokeLinecap="round" />
    </g>
  );
}

/** Every secret's drawing, once found. */
const SECRET_ART: Record<GroveSecretId, () => ReactNode> = {
  "stone-constellation": StoneConstellation,
  "nest-feather": NestFeather,
  "moonflower-open": MoonflowerOpen,
  "hollow-acorn": HollowAcorn,
};

/** A secret, once found: kept in the scene for good. */
export function SecretArt({ id, className }: Svg & { id: GroveSecretId }) {
  return <Frame className={className}>{SECRET_ART[id]()}</Frame>;
}

/** A secret waiting to be found: only a glimmer (never what it is). */
export function SecretGlimmer({ className }: Svg) {
  return (
    <Frame className={className}>
      <g className={hw.glimmer}>
        <circle cx={0} cy={0} r={12} fill="#fffbe6" opacity={0.25} />
        <path d="M0,-12L2,-2L12,0L2,2L0,12L-2,2L-12,0L-2,-2Z" fill="#fffdf2" />
      </g>
    </Frame>
  );
}
