/**
 * The bedroom, under the eaves: a low door, the wardrobe, a round window
 * with ivy round it, the brass bed and its quilt, a bedside table with its
 * lamp, beams overhead. Restored, the bed is a furnishing, moved freely.
 */
import { SHELL } from "../../scene/house";
import { resolveLooks } from "./looks";
import { ButterflyGlass, DustSheet, Glow, Part, PlankDoor, type RoomArtProps } from "./parts";
import { Cobweb, Floor, FloorShadow, FoundBoards, Ivy, MendedBoards, OutsideView, Walls, r1 } from "./shell";
import type { GlassLook } from "./looks";

const WIN = { cx: 800, cy: 230, r: 96 };

export function Bedroom({ look, fresh, uid = "", windowOpen = false }: RoomArtProps) {
  const ID = `bedroom${uid}`;
  const s = look.steps;
  const c = resolveLooks("bedroom", s, look.finishes);
  const isFresh = (k: keyof typeof s) => !!fresh?.has(k);
  return (
    <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" aria-hidden>
      <Part fresh={isFresh("walls")} step={s.walls}>
        <AtticCeiling color={c.ceiling} />
        <Walls prefix={ID} step={s.walls} look={c.wall} trim={c.trim} attic />
      </Part>
      <Part fresh={isFresh("floor")} step={s.floor}>
        <Floor
          step={s.floor}
          found={
            <g>
              <FoundBoards missing={false} />
              {/* a threadbare rug, rucked up */}
              <path d="M520,690C600,670 980,668 1060,690L1120,800C960,820 640,822 470,800Z" fill="#a1877a" opacity={0.8} />
              <path d="M600,720c40,-10 60,10 90,0M860,760c30,10 60,-6 90,4" stroke="#8a6f62" strokeWidth={4} fill="none" />
            </g>
          }
          mended={<MendedBoards a="#d1b48a" b="#c8aa80" line="#ad9068" />}
          look={c.floor}
        />
      </Part>
      <Part fresh={isFresh("details")} step={s.details}>
        <Purlins color={c.wood} shade={c.woodShade} dusty={s.details === 0} />
        {s.details >= 1 ? <PaperStars /> : null}
      </Part>

      <Part fresh={isFresh("door")} step={s.door}>
        <PlankDoor id={`${ID}-door`} x0={212} y0={352} x1={312} y1={SHELL.floor} restored={s.door >= 1} color="#8e99bd" shade="#7a85aa" />
      </Part>

      <Part fresh={isFresh("window")} step={s.window}>
        <RoundWindow id={`${ID}-window`} restored={s.window >= 1} glass={c.glass} open={windowOpen} />
      </Part>

      <Part fresh={isFresh("fixtures")} step={s.fixtures}>
        <g transform="translate(10 0)">
          <Wardrobe step={s.fixtures} wood={c.wood} shade={c.woodShade} />
        </g>
      </Part>

      <Part fresh={isFresh("lighting")} step={s.lighting}>
        <g transform="translate(-14 0)">
          <Bedside lit={s.lighting >= 1} on={look.lampOn} wood={c.wood} />
        </g>
      </Part>

      <Part fresh={isFresh("furniture")} step={s.furniture}>
        {/* restored, the bed is a furnishing (world_house_projects.gives) */}
        {s.furniture === 0 ? <Bed /> : null}
      </Part>
    </svg>
  );
}

export function BedroomLights({ look, uid = "" }: RoomArtProps) {
  const ID = `bedroom${uid}`;
  return (
    <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" aria-hidden>
      {look.steps.lighting >= 1 && look.lampOn ? <Glow id={`${ID}-lamp`} cx={1078} cy={450} r={340} /> : null}
    </svg>
  );
}

/* ---------------------------------------------------------- the roof */

function AtticCeiling({ color }: { color: string }) {
  return (
    <g>
      <path d={`M0,0H1600L${SHELL.right},310L1130,${SHELL.top}H470L${SHELL.left},310Z`} fill={color} />
      <path d={`M0,0L${SHELL.left},310M1600,0L${SHELL.right},310`} stroke="#000" strokeOpacity={0.08} strokeWidth={3} />
      <path d={`M${SHELL.left},310L470,${SHELL.top}H1130L${SHELL.right},310`} stroke="#000" strokeOpacity={0.12} strokeWidth={4} fill="none" />
    </g>
  );
}

function Purlins({ color, shade, dusty }: { color: string; shade: string; dusty: boolean }) {
  return (
    <g>
      {/* the ridge beam, and the rafters down the slopes */}
      <path d="M470,74H1130L1180,90H420Z" fill={color} />
      <path d="M420,90H1180V100H420Z" fill={shade} />
      {[0.2, 0.45, 0.7].map((t) => {
        const lx = 150 + 320 * t;
        const ly = 310 - 220 * t;
        const rx = 1450 - 320 * t;
        return (
          <g key={t}>
            <path d={`M${r1(lx - 40 * (1 - t))},${r1(ly - 300 * (1 - t) * 0.2)}L${r1(lx)},${r1(ly)}`} stroke={color} strokeWidth={16} />
            <path d={`M${r1(rx + 40 * (1 - t))},${r1(ly - 300 * (1 - t) * 0.2)}L${r1(rx)},${r1(ly)}`} stroke={color} strokeWidth={16} />
          </g>
        );
      })}
      {dusty ? (
        <>
          <Cobweb x={470} y={100} size={60} />
          <Cobweb x={1130} y={100} size={60} flip />
        </>
      ) : null}
    </g>
  );
}

function PaperStars() {
  return (
    <g>
      {[
        [610, 60, "#d8bb76"],
        [700, 78, "#f4efe3"],
        [800, 52, "#a6b7d9"],
        [900, 74, "#d8bb76"],
        [990, 58, "#f4efe3"],
      ].map(([x, len, f], i) => {
        const xn = Number(x);
        const l = Number(len);
        return (
          <g key={i}>
            <path d={`M${xn},100V${100 + l - 12}`} stroke="#8a7a5c" strokeWidth={1.2} />
            <path
              d={`M${xn},${100 + l - 14}l4,9l10,1l-7,7l2,10l-9,-5l-9,5l2,-10l-7,-7l10,-1Z`}
              fill={String(f)}
              stroke="#b39465"
              strokeWidth={0.8}
            />
          </g>
        );
      })}
    </g>
  );
}

/** Restored, curtains can hang here: a furnishing (the room's window slot). */
function RoundWindow({ id, restored, glass, open = false }: { id: string; restored: boolean; glass: GlassLook; open?: boolean }) {
  const { cx, cy, r } = WIN;
  const inner = r - 14;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 10} fill="#000" opacity={0.08} />
      <circle cx={cx} cy={cy} r={r} fill={restored ? "#efe8da" : "#d0c7b2"} />
      <OutsideView id={id} clip={<circle cx={cx} cy={cy} r={inner} />} left={cx - inner} right={cx + inner} top={cy - inner} bottom={cy + inner} />
      {restored && open ? (
        /* pivoted open on its vertical bar: the glass seen nearly edge-on */
        <g>
          <ellipse cx={cx} cy={cy} rx={inner * 0.22} ry={inner} fill="#dfeaf0" opacity={0.7} />
          <ellipse cx={cx} cy={cy} rx={inner * 0.22} ry={inner} fill="none" stroke="#efe8da" strokeWidth={7} />
          <path d={`M${cx},${cy - inner}V${cy + inner}`} stroke="#efe8da" strokeWidth={6} />
        </g>
      ) : null}
      {restored && !open && glass === "leaded" ? (
        <g clipPath={`url(#${id}-clip)`} stroke="#5b5b60" strokeWidth={1.6} opacity={0.75} fill="none">
          {[-60, -30, 0, 30, 60].map((d) => (
            <path key={d} d={`M${cx + d - 90},${cy - 90}l180,180M${cx + d + 90},${cy - 90}l-180,180`} />
          ))}
        </g>
      ) : null}
      {restored && !open && glass === "butterfly" ? (
        <g clipPath={`url(#${id}-clip)`}>
          <ButterflyGlass cx={cx} cy={cy + 6} s={1.3} />
        </g>
      ) : null}
      {/* the cross of the glazing bars */}
      {restored && open ? null : <path d={`M${cx - inner},${cy}H${cx + inner}M${cx},${cy - inner}V${cy + inner}`} stroke={restored ? "#efe8da" : "#c4bba6"} strokeWidth={8} />}
      {restored && open ? null : restored ? (
        <g>
          <path d={`M${cx - 50},${cy - 30}l26,-24`} stroke="#fff" strokeWidth={3} opacity={0.35} strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <circle cx={cx} cy={cy} r={inner} fill="#cfc6b0" opacity={0.55} />
          <path d={`M${cx + 20},${cy - 60}l12,26l-8,20l16,24`} stroke="#f5f2ea" strokeWidth={1.4} fill="none" />
          <Ivy x={cx - r + 6} y={cy - r + 20} length={8} seed={21} />
          <Ivy x={cx + r - 10} y={cy - 20} length={5} dir={-1} seed={5} />
          <Cobweb x={cx - 18} y={cy + 6} size={30} flip />
        </g>
      )}
    </g>
  );
}

/* --------------------------------------------------------- wardrobe */

function Wardrobe({ step, wood, shade }: { step: number; wood: string; shade: string }) {
  if (step === 0) {
    return (
      <g>
        <FloorShadow cx={460} cy={604} rx={120} ry={9} />
        <DustSheet
          d="M356,600C350,520 356,380 366,290C390,280 530,278 552,290C562,380 568,520 564,600Z"
          folds="M396,300C388,400 392,500 384,596M520,296C532,400 526,500 540,596M460,292C456,360 462,420 458,470"
        />
        {/* a hatbox and a pile of old cases beside it */}
        <rect x={548} y={556} width={50} height={44} rx={4} fill="#a08868" />
        <ellipse cx={573} cy={556} rx={25} ry={6} fill="#b8a07e" />
      </g>
    );
  }
  return (
    <g>
      <FloorShadow cx={460} cy={604} rx={120} ry={9} />
      <path d="M360,300Q460,272 560,300V600H360Z" fill={wood} />
      <path d="M520,290Q544,294 560,300V600H520Z" fill={shade} />
      <rect x={378} y={318} width={76} height={226} rx={4} fill={shade} opacity={0.55} />
      <rect x={466} y={318} width={76} height={226} rx={4} fill={shade} opacity={0.55} />
      <rect x={378} y={556} width={164} height={34} fill={shade} opacity={0.55} />
      <circle cx={448} cy={432} r={4.5} fill="#c49a4a" />
      <circle cx={472} cy={432} r={4.5} fill="#c49a4a" />
      <circle cx={460} cy={573} r={4} fill="#c49a4a" />
      {/* a wreath of dried lavender on top, a quilt folded in the open door */}
      <path d="M396,296c10,-26 46,-28 60,-2" stroke="#9a8fbf" strokeWidth={7} fill="none" strokeLinecap="round" />
      <path d="M470,296h60v-16h-60Z" fill="#d8bb76" />
    </g>
  );
}

/* -------------------------------------------------- bedside and lamp */

function Bedside({ lit, on, wood }: { lit: boolean; on: boolean; wood: string }) {
  return (
    <g>
      <FloorShadow cx={1092} cy={604} rx={64} ry={7} />
      <rect x={1042} y={500} width={100} height={100} fill={wood} />
      <rect x={1036} y={494} width={112} height={12} fill={wood} />
      <rect x={1052} y={518} width={80} height={30} rx={3} fill="#000" opacity={0.14} />
      <circle cx={1092} cy={533} r={4} fill="#c49a4a" />
      {lit ? (
        <g>
          {/* a lamp with a pleated shade, a book, a glass */}
          <path d="M1084,494v-14h16v14Z" fill="#c49a4a" />
          <path d="M1090,480v-30" stroke="#c49a4a" strokeWidth={4} />
          <path d="M1062,452L1072,410H1112L1122,452Z" fill={on ? "#fff0c8" : "#efe2c8"} />
          {[1074, 1084, 1094, 1104].map((x) => (
            <path key={x} d={`M${x},412l-2,40`} stroke="#d8c7a6" strokeWidth={1.2} />
          ))}
          <rect x={1112} y={482} width={30} height={10} fill="#6566a5" />
        </g>
      ) : (
        <g>
          {/* a candle stub in a saucer */}
          <ellipse cx={1092} cy={492} rx={18} ry={4} fill="#c8c0ae" />
          <rect x={1086} y={474} width={12} height={18} fill="#efe8d8" />
          <path d="M1092,474v-5" stroke="#3d3a38" strokeWidth={1.5} />
        </g>
      )}
    </g>
  );
}

/* ------------------------------------------------------------- the bed */

/** The bed as you found it; restored, it is a furnishing. */
function Bed() {
  return (
    <g>
      <FloorShadow cx={800} cy={846} rx={220} ry={18} />
      {/* the bare iron frame, a rolled mattress, a box of linen */}
      <path d="M640,600V476M960,600V476M640,500H960M640,540H960" stroke="#5f5a52" strokeWidth={8} />
      <path d="M616,610L984,610L1014,840H586Z" fill="none" stroke="#5f5a52" strokeWidth={8} />
      <path d="M600,820h400" stroke="#5f5a52" strokeWidth={8} />
      <rect x={660} y={680} width={240} height={76} rx={38} fill="#c8bea5" />
      <path d="M700,682v72M760,682v72M820,682v72" stroke="#b0a68c" strokeWidth={3} />
      <ellipse cx={720} cy={710} rx={22} ry={10} fill="#b39f7c" opacity={0.6} />
    </g>
  );
}
