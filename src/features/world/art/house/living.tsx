/**
 * The living room: the door in from the garden, a bookshelf and an
 * armchair, the fireplace, a paper lantern, the big window over the
 * meadow. Drawn to its tap areas in scene/house.ts.
 */
import type { ReactNode } from "react";
import { SHELL } from "../../scene/house";
import { resolveLooks } from "./looks";
import { Ash, Casement, DustSheet, FabricDefs, Flames, Geranium, Glow, Logs, PaperLamp, Part, PlankDoor, fabricFill, type RoomArtProps } from "./parts";
import { Beams, Ceiling, Cobweb, Floor, FloorShadow, FoundBoards, MendedBoards, Walls } from "./shell";


export function LivingRoom({ look, burning, fresh, uid = "", windowOpen = false }: RoomArtProps) {
  const ID = `living${uid}`;
  const s = look.steps;
  const c = resolveLooks("living", s, look.finishes);
  const isFresh = (k: keyof typeof s) => !!fresh?.has(k);
  const fabric = fabricFill(`${ID}-fabric`, c.textile);
  return (
    <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <FabricDefs id={`${ID}-fabric`} look={c.textile} />
      </defs>
      <Part fresh={isFresh("walls")} step={s.walls}>
        <Ceiling color={c.ceiling} />
        <Walls prefix={ID} step={s.walls} look={c.wall} trim={c.trim} />
      </Part>
      <Part fresh={isFresh("floor")} step={s.floor}>
        <Floor step={s.floor} found={<FoundBoards />} mended={<MendedBoards />} look={c.floor} />
      </Part>
      <Part fresh={isFresh("details")} step={s.details}>
        <Beams color={c.wood} shade={c.woodShade} dusty={s.details === 0} />
        {s.details >= 1 ? <DriedFlowers /> : null}
      </Part>

      <Part fresh={isFresh("door")} step={s.door}>
        <PlankDoor id={`${ID}-door`} x0={204} y0={322} x1={318} y1={SHELL.floor} restored={s.door >= 1} color="#5f7d68" shade="#526d58" />
      </Part>

      <Part fresh={isFresh("fixtures")} step={s.fixtures}>
        <Hearth step={s.fixtures} burning={burning} wood={c.wood} />
      </Part>

      <Part fresh={isFresh("window")} step={s.window}>
        <Casement
          id={`${ID}-window`}
          x0={1036}
          y0={172}
          x1={1316}
          y1={462}
          cols={3}
          rows={2}
          restored={s.window >= 1}
          open={windowOpen}
          glass={c.glass}
          sill={
            <>
              <Geranium x={1100} y={462} />
              <Geranium x={1250} y={462} color="#e08b9b" />
            </>
          }
        />
      </Part>

      <Part fresh={isFresh("lighting")} step={s.lighting}>
        <PaperLamp x={945} top={SHELL.top} y={280} hung={s.lighting >= 1} on={look.lampOn} />
      </Part>

      <Part fresh={isFresh("furniture")} step={s.furniture}>
        {/* restored, the bookshelf and armchair are furnishings (world_house_projects.gives) */}
        {s.furniture < 2 ? (
          <>
            <Bookshelf step={s.furniture} wood={c.wood} shade={c.woodShade} />
            <Armchair step={s.furniture} fabric={fabric} shade={c.textile.shade} accent={c.textile.accent} wood={c.wood} />
          </>
        ) : null}
      </Part>
    </svg>
  );
}

/** Lamplight and firelight, drawn above the room's evening tint. */
export function LivingLights({ look, burning, uid = "" }: RoomArtProps) {
  const ID = `living${uid}`;
  return (
    <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" aria-hidden>
      {look.steps.lighting >= 1 && look.lampOn ? <Glow id={`${ID}-lamp`} cx={945} cy={290} r={380} /> : null}
      {burning ? <Glow id={`${ID}-fire`} cx={748} cy={560} r={420} strength={0.9} /> : null}
    </svg>
  );
}

/* ------------------------------------------------------------ the hearth */

function Hearth({ step, burning, wood }: { step: number; burning: boolean; wood: string }) {
  const brick = step === 0 ? "#9c7a68" : "#b5826a";
  const brickShade = step === 0 ? "#86685a" : "#9b6c57";
  return (
    <g>
      {/* the chimney breast, up to the ceiling */}
      <rect x={624} y={SHELL.top} width={248} height={SHELL.floor - SHELL.top} fill="#000" opacity={0.06} />
      <rect x={636} y={SHELL.top} width={224} height={SHELL.floor - SHELL.top} fill={brick} opacity={0.35} />
      {/* the surround */}
      <rect x={622} y={420} width={252} height={180} fill={brick} />
      <g stroke={brickShade} strokeWidth={2}>
        {[440, 462, 484, 506, 528, 550, 572].map((y, i) => (
          <path key={y} d={`M622,${y}H874${i % 2 ? "M660," + (y - 22) + "v22M740," + (y - 22) + "v22M820," + (y - 22) + "v22" : "M700," + (y - 22) + "v22M780," + (y - 22) + "v22M860," + (y - 22) + "v22"}`} />
        ))}
      </g>
      {/* the opening */}
      <path d="M682,600V500Q748,454 814,500V600Z" fill={step === 0 ? "#2f2a26" : "#2a201b"} />
      <path d="M690,600V506Q748,466 806,506V600Z" fill="#000" opacity={0.35} />
      {/* the hearthstone */}
      <path d="M600,600H896L912,624H584Z" fill={step === 0 ? "#8f897e" : "#a9a295"} />
      {step === 0 ? (
        <g>
          {/* soot, a fallen nest, rubble, the mantel board split and askew */}
          <path d="M700,460C720,440 780,440 796,462C770,452 730,452 700,460Z" fill="#3d3530" opacity={0.6} />
          <path d="M716,598C724,584 772,584 780,598Z" fill="#8a7a5c" />
          <path d="M720,592q28,-12 56,0" stroke="#6f6046" strokeWidth={2} fill="none" />
          {[640, 856, 610, 880].map((x, i) => (
            <rect key={x} x={x} y={598 + (i % 2) * 6} width={14} height={9} rx={2} fill={brickShade} transform={`rotate(${i * 20} ${x} 600)`} />
          ))}
          <g transform="rotate(5 748 410)">
            <rect x={606} y={404} width={280} height={18} fill="#8b7a66" />
            <path d="M740,404l10,18" stroke="#5b4a3a" strokeWidth={2} />
          </g>
          <Cobweb x={682} y={500} size={34} />
        </g>
      ) : (
        <g>
          {/* the mantel: a shelf for small things (world_rooms.grid) */}
          <rect x={600} y={402} width={296} height={20} fill={wood} />
          <rect x={600} y={418} width={296} height={6} fill="#000" opacity={0.15} />
          {step === 1 ? (
            <Ash x={748} y={598} w={84} />
          ) : (
            <g>
              {/* a grate, logs, a brass fender */}
              <path d="M704,598h88M712,598v-10M784,598v-10" stroke="#3d3a38" strokeWidth={3} />
              {burning ? <Flames x={748} y={588} w={70} /> : null}
              <Logs x={748} y={596} w={84} burnt={burning} />
              <path d="M672,616H824" stroke="#c49a4a" strokeWidth={5} strokeLinecap="round" />
              {/* a basket of logs beside it */}
              <path d="M840,600l6,-34h40l6,34Z" fill="#9c7f55" />
              <Logs x={866} y={570} w={40} />
            </g>
          )}
        </g>
      )}
    </g>
  );
}

/* ---------------------------------------------------------- furniture */

function Bookshelf({ step, wood, shade }: { step: number; wood: string; shade: string }) {
  if (step === 0) {
    return (
      <DustSheet
        d="M352,592C348,520 352,380 362,300C380,288 500,286 520,300C530,380 534,520 530,592Z"
        folds="M392,310C384,400 388,500 380,588M470,304C482,400 476,500 488,588M430,300C428,360 436,420 430,470"
      />
    );
  }
  const shelves = [330, 400, 470, 540];
  const books = step >= 2 ? 1 : 0.4;
  const colours = ["#7d5476", "#526d58", "#b78d67", "#6566a5", "#a0634a", "#d8bb76", "#3f5f47"];
  return (
    <g>
      <rect x={360} y={300} width={162} height={292} fill={wood} />
      <rect x={372} y={312} width={138} height={272} fill="#3d2f24" />
      {shelves.map((y, i) => {
        let x = 376;
        const items: ReactNode[] = [];
        let n = 0;
        while (x < 500 && n < 12 * books) {
          const w = 9 + ((i * 7 + n * 5) % 8);
          const h = 46 + ((i * 3 + n * 11) % 16);
          items.push(<rect key={n} x={x} y={y + 64 - h} width={w} height={h} fill={colours[(i * 3 + n) % colours.length]} />);
          x += w + 1;
          n++;
        }
        if (step < 2 && i % 2 === 1) items.push(<rect key="lean" x={x + 4} y={y + 22} width={10} height={44} fill="#8a7a5c" transform={`rotate(-18 ${x + 4} ${y + 66})`} />);
        return (
          <g key={y}>
            {items}
            <rect x={372} y={y + 64} width={138} height={8} fill={shade} />
          </g>
        );
      })}
      {step >= 2 ? (
        <g>
          {/* a trailing plant on top */}
          <path d="M420,300l4,-20h28l4,20Z" fill="#b96a4c" />
          <path d="M424,290c-20,10 -26,40 -30,70M452,290c16,14 22,40 26,64" stroke="#47664a" strokeWidth={2} fill="none" />
          {[0, 1, 2, 3, 4].map((i) => (
            <ellipse key={i} cx={398 - i * 1.4} cy={300 + i * 14} rx={6} ry={3.4} fill="#5f8a55" />
          ))}
          <circle cx={438} cy={278} r={16} fill="#5f8a55" />
        </g>
      ) : (
        <Cobweb x={510} y={312} size={30} flip />
      )}
      <FloorShadow cx={441} cy={600} rx={96} ry={8} />
    </g>
  );
}

function Armchair({ step, fabric, shade, accent, wood }: { step: number; fabric: string; shade: string; accent: string; wood: string }) {
  if (step === 0) {
    return (
      <g>
        <FloorShadow cx={390} cy={852} rx={170} ry={16} />
        <DustSheet
          d="M236,850C228,800 240,740 262,700C270,640 300,620 390,618C480,620 512,640 520,700C540,740 552,800 546,850C490,862 300,862 236,850Z"
          folds="M300,640C290,700 300,780 290,850M470,640C486,700 476,790 492,852M390,700C380,760 396,800 388,858"
        />
      </g>
    );
  }
  const worn = step === 1;
  const body = worn ? "#a99a80" : fabric;
  const bodyShade = worn ? "#93856c" : shade;
  return (
    <g>
      <FloorShadow cx={390} cy={856} rx={170} ry={16} />
      {/* legs */}
      {[262, 518].map((x) => (
        <rect key={x} x={x - 6} y={826} width={12} height={30} fill={wood} />
      ))}
      {/* back */}
      <path d="M282,760V672C282,628 330,612 390,612C450,612 498,628 498,672V760Z" fill={body} />
      <path d="M440,616C472,624 498,640 498,672V760H460Z" fill={bodyShade} opacity={0.7} />
      {/* seat */}
      <path d="M270,760H510L522,812H258Z" fill={bodyShade} />
      <path d="M286,744H494C508,744 514,758 510,770H270C266,758 272,744 286,744Z" fill={body} />
      {/* arms */}
      <path d="M244,718C244,700 262,692 280,696C296,700 300,716 300,730V830H252Z" fill={body} />
      <path d="M536,718C536,700 518,692 500,696C484,700 480,716 480,730V830H528Z" fill={bodyShade} />
      <rect x={252} y={810} width={276} height={22} fill={bodyShade} />
      {worn ? (
        <g>
          {/* a split in the back, the stuffing out, a patch */}
          <path d="M350,660q12,18 2,40" stroke="#7d705a" strokeWidth={3} fill="none" />
          <ellipse cx={356} cy={680} rx={10} ry={6} fill="#efe8d8" />
          <rect x={430} y={700} width={28} height={22} fill="#b78d67" transform="rotate(8 444 711)" />
          <path d="M270,804q8,10 18,2" stroke="#efe8d8" strokeWidth={3} fill="none" />
        </g>
      ) : (
        <g>
          {/* buttons, a cushion and a throw */}
          {[330, 390, 450].map((x) => (
            <circle key={x} cx={x} cy={668} r={4} fill={shade} />
          ))}
          <path d="M410,738C404,716 420,700 444,704C468,708 476,728 470,746Z" fill={accent} />
          <path d="M300,700C320,720 330,760 318,800L280,804C290,770 284,730 270,708Z" fill={accent} opacity={0.85} />
        </g>
      )}
    </g>
  );
}

function DriedFlowers() {
  return (
    <g>
      {[
        [640, 70, "#b892ad"],
        [720, 76, "#d8bb76"],
        [800, 66, "#a9be98"],
        [880, 74, "#d9a3a4"],
        [960, 68, "#b892ad"],
      ].map(([x, len, color], i) => {
        const xn = Number(x);
        const l = Number(len);
        return (
          <g key={i}>
            <path d={`M${xn},0V${l - 30}`} stroke="#7a6a50" strokeWidth={1.5} />
            <path d={`M${xn - 6},${l - 30}l6,-6l6,6l-2,8h-8Z`} fill="#8a6847" />
            <path d={`M${xn - 2},${l - 22}l-10,${30}M${xn},${l - 22}v30M${xn + 2},${l - 22}l10,30`} stroke="#7d8a5c" strokeWidth={1.4} />
            {[-11, 0, 11].map((dx) => (
              <circle key={dx} cx={xn + dx} cy={l + 10} r={6} fill={String(color)} />
            ))}
          </g>
        );
      })}
    </g>
  );
}
