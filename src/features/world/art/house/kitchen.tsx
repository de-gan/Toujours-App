/**
 * The kitchen and its dining nook: a half-glazed door to the garden, the
 * old range under its flue, a tiled worktop, an enamel lamp, the window
 * over the sink, the plate shelves, and a table with its bench. Restored,
 * the table, its chairs and the plate rack are furnishings, moved freely.
 */
import { SHELL } from "../../scene/house";
import styles from "./house.module.css";
import { resolveLooks, type TextileLook } from "./looks";
import { Casement, EnamelLamp, FabricDefs, Flames, Geranium, Glow, Part, PlankDoor, fabricFill, type RoomArtProps } from "./parts";
import { Cobweb, Flags, Floor, FloorShadow, Walls } from "./shell";


export function Kitchen({ look, burning, kettle, fresh, uid = "", windowOpen = false }: RoomArtProps) {
  const ID = `kitchen${uid}`;
  const s = look.steps;
  const c = resolveLooks("kitchen", s, look.finishes);
  const isFresh = (k: keyof typeof s) => !!fresh?.has(k);
  const fabric = fabricFill(`${ID}-fabric`, c.textile);
  return (
    <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <FabricDefs id={`${ID}-fabric`} look={c.textile} />
      </defs>
      <Part fresh={isFresh("walls")} step={s.walls}>
        <path d={`M0,0H1600L${SHELL.right},${SHELL.top}H${SHELL.left}Z`} fill={c.ceiling} />
        <Walls prefix={ID} step={s.walls} look={c.wall} trim={c.trim} />
        <Worktop step={s.walls} wood={c.wood} />
      </Part>
      <Part fresh={isFresh("floor")} step={s.floor}>
        <Floor
          step={s.floor}
          found={<Flags a="#8f8a7c" b="#878274" line="#6d685c" cracks />}
          mended={<Flags a="#a5a092" b="#9c9789" line="#827d70" />}
          look={c.floor}
        />
      </Part>

      <Part fresh={isFresh("door")} step={s.door}>
        <PlankDoor id={`${ID}-door`} x0={204} y0={322} x1={318} y1={SHELL.floor} restored={s.door >= 1} color="#c9a65a" shade="#b28f47" glazed />
      </Part>

      <Part fresh={isFresh("fixtures")} step={s.fixtures}>
        <Range step={s.fixtures} burning={burning || s.fixtures >= 2} kettle={!!kettle} />
      </Part>

      <Part fresh={isFresh("window")} step={s.window}>
        <Casement
          id={`${ID}-window`}
          x0={1030}
          y0={186}
          x1={1220}
          y1={396}
          cols={2}
          rows={2}
          restored={s.window >= 1}
          open={windowOpen}
          glass={c.glass}
          sill={<Geranium x={1190} y={396} color="#e0b04a" />}
        />
        <Sink restored={s.window >= 1} curtain={s.window >= 1 ? c.textile : null} fabric={fabric} />
      </Part>

      <Part fresh={isFresh("details")} step={s.details}>
        {/* restored, the rack is a furnishing (world_house_projects.gives) */}
        {s.details === 0 ? <PlateShelves /> : null}
      </Part>

      <Part fresh={isFresh("lighting")} step={s.lighting}>
        <EnamelLamp x={854} top={SHELL.top} y={300} hung={s.lighting >= 1} on={look.lampOn} />
      </Part>

      <Part fresh={isFresh("furniture")} step={s.furniture}>
        {/* restored, the table and chairs are furnishings */}
        {s.furniture === 0 ? <Table /> : null}
      </Part>
    </svg>
  );
}

export function KitchenLights({ look, uid = "" }: RoomArtProps) {
  const ID = `kitchen${uid}`;
  return (
    <svg viewBox="0 0 1600 900" className="absolute inset-0 h-full w-full" aria-hidden>
      {look.steps.lighting >= 1 && look.lampOn ? <Glow id={`${ID}-lamp`} cx={854} cy={330} r={400} /> : null}
      {look.steps.fixtures >= 2 ? <Glow id={`${ID}-range`} cx={515} cy={540} r={220} strength={0.55} /> : null}
    </svg>
  );
}

/* ---------------------------------------------------------- the range */

function Range({ step, burning, kettle }: { step: number; burning: boolean; kettle: boolean }) {
  const iron = step === 0 ? "#6a5a4e" : "#2f2e30";
  const ironLight = step === 0 ? "#7d6b5c" : "#454448";
  return (
    <g>
      {/* the alcove and its flue */}
      <rect x={392} y={SHELL.top} width={246} height={SHELL.floor - SHELL.top} fill="#000" opacity={0.07} />
      <rect x={496} y={SHELL.top} width={38} height={300} fill={iron} />
      <rect x={490} y={380} width={50} height={16} fill={ironLight} />
      {/* the range */}
      <rect x={410} y={396} width={210} height={204} fill={iron} />
      <rect x={410} y={396} width={210} height={14} fill={ironLight} />
      <rect x={428} y={430} width={80} height={70} rx={4} fill={ironLight} />
      <rect x={522} y={430} width={80} height={70} rx={4} fill={ironLight} />
      <rect x={428} y={516} width={174} height={64} rx={4} fill={ironLight} />
      {[468, 562].map((x) => (
        <circle key={x} cx={x} cy={465} r={8} fill={step === 0 ? "#8a6a4a" : "#c49a4a"} />
      ))}
      <path d="M440,548h150" stroke={step === 0 ? "#8a6a4a" : "#c49a4a"} strokeWidth={5} strokeLinecap="round" />
      {step === 0 ? (
        <g>
          {/* rust, a pan left behind, a web over the hob */}
          {[
            [430, 412, 40],
            [560, 520, 30],
            [470, 560, 24],
          ].map(([x, y, r], i) => (
            <ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.4} fill="#a0634a" opacity={0.55} />
          ))}
          <ellipse cx={560} cy={394} rx={30} ry={7} fill="#5b4a3e" />
          <rect x={586} y={390} width={40} height={6} fill="#5b4a3e" />
          <Cobweb x={410} y={396} size={36} />
        </g>
      ) : (
        <g>
          {/* a rail with a cloth; when lit, the firebox glows */}
          <path d="M404,596H626" stroke="#c49a4a" strokeWidth={4} />
          {/* a tea towel folded over the rail, at the side, clear of the firebox */}
          <path d="M590,590h24v14l-3,4h-18l-3,-4Z" fill="#e6dccb" />
          <path d="M590,596h24" stroke="#cfc3ad" strokeWidth={2} />
          {burning ? (
            <g>
              <rect x={444} y={524} width={142} height={48} rx={3} fill="#2a201b" />
              {/* low flames behind the firebox door, kept inside it */}
              <g transform="translate(514 570) scale(0.46 0.44) translate(-514 -570)">
                <Flames x={514} y={570} w={150} />
              </g>
            </g>
          ) : null}
          {/* the kettle */}
          <path d="M440,394C440,360 496,360 496,394Z" fill={step >= 2 ? "#c9603f" : "#7c7a74"} />
          <path d="M496,380l18,-10" stroke={step >= 2 ? "#c9603f" : "#7c7a74"} strokeWidth={5} strokeLinecap="round" />
          <path d="M452,364c4,-14 28,-14 32,0" stroke="#3d3a38" strokeWidth={3} fill="none" />
          {kettle ? (
            <g className={styles.steam}>
              {[0, 1, 2].map((i) => (
                <path key={i} d={`M${514 + i * 4},366c-8,-12 8,-20 0,-32`} stroke="#f4f1ea" strokeWidth={4} fill="none" strokeLinecap="round" />
              ))}
            </g>
          ) : null}
        </g>
      )}
      <FloorShadow cx={515} cy={604} rx={120} ry={8} />
    </g>
  );
}

/* --------------------------------------------------- worktop and sink */

/**
 * The worktop and its splashback, between the range and the sink: the
 * walls' step. Its board is a shelf for small things (world_rooms.grid).
 */
function Worktop({ step, wood }: { step: number; wood: string }) {
  const tile = step === 0 ? "#cfc7b1" : step === 1 ? "#ece6d6" : "#f6f2e8";
  return (
    <g>
      <rect x={700} y={404} width={200} height={100} fill={tile} />
      <g stroke={step === 0 ? "#b2a88f" : "#d6cfbe"} strokeWidth={1.5}>
        {[429, 454, 479].map((y) => (
          <path key={y} d={`M700,${y}H900`} />
        ))}
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d={`M${712 + i * 24},${404 + (i % 2) * 25}v25M${712 + i * 24},${454 + (i % 2) * 25}v25`} />
        ))}
      </g>
      {step === 0 ? (
        <g>
          <rect x={730} y={430} width={24} height={24} fill="#8f8775" />
          <rect x={850} y={455} width={24} height={24} fill="#8f8775" />
          <ellipse cx={800} cy={480} rx={50} ry={16} fill={"#b29e7a"} opacity={0.5} />
        </g>
      ) : (
        <g>
          {/* hooks and a few utensils */}
          <path d="M716,424H884" stroke="#7a5a3c" strokeWidth={4} />
          {[734, 760, 786].map((x, i) => (
            <path key={x} d={`M${x},424v${22 + i * 6}`} stroke="#5b5b60" strokeWidth={3} strokeLinecap="round" />
          ))}
          <circle cx={850} cy={450} r={18} fill="#c49a4a" />
          <rect x={847} y={424} width={6} height={9} fill="#5b5b60" />
        </g>
      )}
      {/* the worktop and the cupboard under it */}
      <rect x={694} y={500} width={212} height={16} fill={wood} />
      <rect x={702} y={516} width={196} height={84} fill={step === 0 ? "#9b8f7c" : "#a9be98"} />
      <path d="M800,516v84" stroke="#000" strokeOpacity={0.15} strokeWidth={2} />
      {[786, 814].map((x) => (
        <circle key={x} cx={x} cy={556} r={4} fill="#c49a4a" />
      ))}
    </g>
  );
}

function Sink({ restored, curtain, fabric }: { restored: boolean; curtain: TextileLook | null; fabric: string }) {
  return (
    <g>
      <rect x={1016} y={410} width={218} height={16} fill={restored ? "#e6dccb" : "#b8ad96"} />
      <rect x={1044} y={426} width={160} height={56} fill={restored ? "#f4f1ea" : "#c9c1ae"} />
      <rect x={1054} y={426} width={140} height={12} fill="#000" opacity={0.12} />
      <path d="M1124,410v-24h20" stroke={restored ? "#c49a4a" : "#7b6f5c"} strokeWidth={6} fill="none" strokeLinecap="round" />
      {curtain ? (
        <g>
          {/* a café curtain under the sink, on its wire */}
          <path d="M1020,482H1230" stroke="#5b5b60" strokeWidth={2} />
          <path d="M1024,482H1226V600H1024Z" fill={fabric} />
          {[1056, 1094, 1132, 1170, 1208].map((x) => (
            <path key={x} d={`M${x},486V600`} stroke={curtain.shade} strokeWidth={4} opacity={0.6} />
          ))}
        </g>
      ) : (
        <g>
          <rect x={1024} y={482} width={202} height={118} fill="#8c8170" />
          <path d="M1124,482V600" stroke="#6d6354" strokeWidth={3} />
          <path d="M1034,560l40,40" stroke="#6d6354" strokeWidth={2} />
        </g>
      )}
    </g>
  );
}

/* ----------------------------------------------------- plate shelves */

/** The broken shelves as you found them; restored, the rack is a furnishing. */
function PlateShelves() {
  return (
    <g>
      <rect x={1290} y={262} width={140} height={10} fill="#8b7a66" transform="rotate(-7 1290 262)" />
      <rect x={1290} y={360} width={140} height={10} fill="#8b7a66" />
      <path d="M1300,372l-10,30M1418,372l8,30" stroke="#6d5f4e" strokeWidth={4} />
      <path d="M1320,350l20,10l-24,0Z" fill="#e6dccb" />
      <Cobweb x={1430} y={210} size={40} flip />
    </g>
  );
}

/* ---------------------------------------------------- table and bench */

/** The table as you found it; restored, it and its chairs are furnishings. */
function Table() {
  return (
    <g>
      {/* a table on its side, a broken chair, a crate */}
      <FloorShadow cx={810} cy={850} rx={220} ry={16} />
      <rect x={640} y={700} width={300} height={34} fill="#8b7a66" transform="rotate(-82 790 760)" />
      <rect x={700} y={790} width={200} height={20} fill="#7a6a58" />
      <path d="M710,810l-8,50M890,810l8,50" stroke="#6d5f4e" strokeWidth={8} />
      <path d="M940,846h100l-10,-70h-80Z" fill="#a08868" />
      <path d="M950,800h80M948,820h86" stroke="#86704f" strokeWidth={3} />
      <path d="M620,860l40,-90l20,8l-34,84Z" fill="#8b7a66" />
    </g>
  );
}
