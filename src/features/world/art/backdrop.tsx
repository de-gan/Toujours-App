/**
 * The Meadow's fixed scenery, drawn once to the geometry of
 * scene/meadow.ts: far hills and woods, the hedge, the lawn and its path,
 * the cottage, the old oak and the pond. No state and no hooks, so the page
 * renders it on the server and the browser gets markup, not code. What
 * changes (beds, plants, decorations, finds) is drawn over it by the garden.
 *
 * Layers, back to front: MeadowBackdrop (everything behind the garden),
 * MeadowForeground (grass at the very front, over the garden, never over a
 * tap area's middle), MeadowNightLights (windows and moonlight, shown after
 * dark above the night tint). Light from the upper left.
 */
import { SCENE } from "../scene/meadow";

const W = SCENE.width;
const H = SCENE.height;
const r1 = (v: number) => Math.round(v * 10) / 10;

/* ------------------------------------------------------------ the path */

type Point = [number, number];

/** A ribbon along a smooth curve through `points`, `widths` wide at each. */
function ribbon(points: Point[], widths: number[], steps = 10): string {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  const samples: { p: Point; w: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const c = (a: number, b: number, d: number, e: number) =>
        0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (-a + 3 * b - 3 * d + e) * t3);
      samples.push({ p: [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])], w: widths[i] + (widths[i + 1] - widths[i]) * t });
    }
  }
  samples.push({ p: points[points.length - 1], w: widths[widths.length - 1] });
  const left: string[] = [];
  const right: string[] = [];
  samples.forEach(({ p, w }, i) => {
    const q = samples[Math.min(samples.length - 1, i + 1)].p;
    const o = samples[Math.max(0, i - 1)].p;
    const dx = q[0] - o[0];
    const dy = q[1] - o[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (w / 2);
    const ny = (dx / len) * (w / 2);
    left.push(`${r1(p[0] + nx)},${r1(p[1] + ny)}`);
    right.push(`${r1(p[0] - nx)},${r1(p[1] - ny)}`);
  });
  return `M${left.join("L")}L${right.reverse().join("L")}Z`;
}

const PATH_POINTS: Point[] = [[748, 906], [652, 792], [560, 668], [452, 562], [330, 500], [232, 478]];
const PATH_WIDTHS = [132, 112, 92, 74, 58, 46];
const PATH = ribbon(PATH_POINTS, PATH_WIDTHS);
const PATH_INNER = ribbon(PATH_POINTS, PATH_WIDTHS.map((w) => w - 12));

/* ------------------------------------------------------- shared shapes */

const HEDGE: [number, number, number][] = Array.from({ length: 22 }, (_, i) => {
  const x = 410 + i * 36;
  return [x, 424 + ((i * 7) % 5) - 2, 24 + ((i * 11) % 7)];
});

const FAR_TREES: [number, number, number][] = [
  [452, 392, 22], [490, 386, 26], [530, 394, 20], [846, 384, 26], [884, 392, 20], [916, 382, 28], [958, 392, 22],
  [1010, 386, 26], [1050, 394, 20], [1092, 388, 24], [1130, 396, 18], [24, 380, 26], [1580, 372, 30],
];

const WILDFLOWERS: [number, number, string][] = [
  [440, 452, "#f2e8d2"], [470, 458, "#e9a3b3"], [512, 450, "#f2e8d2"], [828, 456, "#e9a3b3"], [862, 450, "#f2e8d2"],
  [900, 458, "#cdb4e2"], [1040, 452, "#f2e8d2"], [1116, 458, "#e9a3b3"], [36, 486, "#f2e8d2"], [62, 494, "#cdb4e2"],
  [1236, 520, "#f2e8d2"], [1190, 640, "#e9a3b3"], [1210, 660, "#f2e8d2"], [880, 870, "#f2e8d2"], [1490, 548, "#cdb4e2"],
  [1566, 640, "#f2e8d2"], [1584, 760, "#e9a3b3"], [470, 760, "#f2e8d2"], [190, 700, "#e9a3b3"], [176, 760, "#f2e8d2"],
];

const POND_SHAPE =
  "M930,758C934,712 1008,688 1092,684C1176,680 1262,676 1336,692C1400,706 1424,736 1414,768C1404,804 1352,832 1270,840" +
  "C1188,848 1084,846 1016,830C960,816 928,790 930,758Z";
const POND_WATER =
  "M944,758C948,720 1012,700 1094,697C1176,694 1258,690 1330,704C1388,716 1404,740 1398,766C1390,796 1344,820 1268,827" +
  "C1188,834 1088,832 1022,818C970,806 942,784 944,758Z";

/* -------------------------------------------------------------- cottage */

function Cottage() {
  return (
    <g>
      <ellipse cx={232} cy={476} rx={170} ry={14} fill="#3e5236" opacity={0.28} />
      {/* chimney behind the roof */}
      <rect x={292} y={132} width={34} height={90} fill="#a49886" />
      <rect x={292} y={132} width={11} height={90} fill="#bdb2a0" />
      <rect x={288} y={126} width={42} height={10} rx={2} fill="#8c8170" />
      {/* walls */}
      <rect x={92} y={296} width={276} height={176} fill="#eee3cb" />
      <rect x={290} y={296} width={78} height={176} fill="#dccfb2" />
      <rect x={92} y={452} width={276} height={20} fill="#b5aa96" />
      {[[100, 458], [134, 462], [170, 456], [262, 460], [300, 456], [338, 462]].map(([x, y], i) => (
        <rect key={i} x={x} y={y} width={26} height={8} rx={3} fill="#9f9481" />
      ))}
      {/* roof: thatch in rows, the eaves deep over the walls */}
      <path d="M66,312L232,168L398,312Z" fill="#9b7448" />
      <path d="M232,168L398,312L300,312Z" fill="#82603a" />
      {[204, 236, 268, 300].map((y, i) => {
        const half = ((y - 168) / 144) * 166;
        return <path key={y} d={`M${r1(232 - half)},${y}Q232,${y + 6 + i} ${r1(232 + half)},${y}`} stroke="#6f5233" strokeWidth={2.2} fill="none" opacity={0.65} />;
      })}
      <path d="M60,314C120,322 344,322 404,314L398,302C340,310 124,310 66,302Z" fill="#6f5233" />
      <path d="M232,168L66,312" stroke="#b58c5a" strokeWidth={4} strokeLinecap="round" />
      {/* the round window in the gable */}
      <circle cx={232} cy={258} r={17} fill="#5b4632" />
      <circle cx={232} cy={258} r={13} fill="#41546a" />
      <path d="M219,258h26M232,245v26" stroke="#5b4632" strokeWidth={2.4} />
      {/* windows with shutters and flower boxes */}
      {[122, 288].map((x) => (
        <g key={x}>
          <rect x={x - 10} y={346} width={10} height={52} style={{ fill: "var(--cottage-shutter, #6f8a73)" }} />
          <rect x={x + 50} y={346} width={10} height={52} style={{ fill: "var(--cottage-shutter-shade, #5c7660)" }} />
          <rect x={x} y={346} width={50} height={52} fill="#5b4632" />
          <rect x={x + 4} y={350} width={42} height={44} fill="#41546a" />
          <path d={`M${x + 4},372h42M${x + 25},350v44`} stroke="#5b4632" strokeWidth={3} />
          <path d={`M${x + 8},354l12,0l-12,12Z`} fill="#8fa3b8" opacity={0.5} />
          <rect x={x - 4} y={398} width={58} height={12} rx={2} fill="#8a5f3e" />
          {[6, 16, 26, 36, 46].map((dx, i) => (
            <circle key={dx} cx={x + dx} cy={396} r={5} fill={i % 2 ? "#e48aa0" : "#f2e3b4"} />
          ))}
          {[2, 12, 22, 32, 42, 52].map((dx) => (
            <ellipse key={`l${dx}`} cx={x + dx} cy={400} rx={5} ry={3} fill="#5f8a55" />
          ))}
        </g>
      ))}
      {/* door */}
      <path d="M206,472L206,414C206,396 258,396 258,414L258,472Z" style={{ fill: "var(--cottage-door, #7d5034)" }} />
      <path d="M232,398C248,398 258,404 258,414L258,472L236,472Z" style={{ fill: "var(--cottage-door-shade, #6a4329)" }} />
      <path d="M214,472L214,418M224,472L224,410M240,472L240,410M250,472L250,418" stroke="#5e3b25" strokeWidth={1.4} />
      <circle cx={250} cy={442} r={2.6} fill="#c49a4a" />
      <rect x={198} y={470} width={68} height={8} rx={2} fill="#a49886" />
      {/* climbing roses on the corner */}
      <path d="M96,470C90,430 104,400 98,360C94,334 104,318 112,312" stroke="#4f6e4a" strokeWidth={3} fill="none" />
      {[[94, 448], [102, 420], [94, 392], [102, 364], [98, 338], [110, 318]].map(([x, y], i) => (
        <g key={i}>
          <ellipse cx={x - 6} cy={y + 4} rx={7} ry={4} fill="#5f8a55" transform={`rotate(-30 ${x - 6} ${y + 4})`} />
          <circle cx={x} cy={y} r={5.4} fill={i % 2 ? "#e48aa0" : "#c9473f"} />
        </g>
      ))}
    </g>
  );
}

/* ------------------------------------------------------------- the oak */

const OAK_CROWN: [number, number, number, string][] = [
  [1400, 150, 92, "#4e6b4f"], [1300, 196, 78, "#4e6b4f"], [1500, 196, 80, "#47634a"], [1236, 262, 56, "#4e6b4f"],
  [1546, 270, 52, "#47634a"], [1360, 92, 66, "#58775a"], [1462, 96, 62, "#526f55"], [1406, 250, 80, "#58775a"],
  [1186, 300, 34, "#526f55"], [1288, 286, 50, "#58775a"],
];
const OAK_LIGHT: [number, number, number][] = [
  [1338, 120, 40], [1252, 214, 32], [1404, 86, 30], [1306, 166, 34], [1210, 286, 18], [1446, 182, 28], [1368, 220, 30],
];

function Oak() {
  return (
    <g>
      <ellipse cx={1392} cy={474} rx={150} ry={18} fill="#3e5236" opacity={0.3} />
      {/* trunk and roots */}
      <path d="M1356,476C1366,440 1370,380 1366,300L1420,300C1418,380 1424,440 1440,476C1416,470 1380,470 1356,476Z" fill="#6b5039" />
      <path d="M1396,300L1420,300C1418,380 1424,440 1440,476C1426,472 1414,470 1404,470C1408,420 1404,360 1396,300Z" fill="#574030" />
      <path d="M1356,476C1340,478 1326,482 1318,486M1440,476C1460,478 1474,484 1482,488" stroke="#6b5039" strokeWidth={8} strokeLinecap="round" fill="none" />
      <path d="M1378,330C1380,370 1376,420 1372,460M1390,350C1392,390 1390,430 1388,462" stroke="#857059" strokeWidth={2} fill="none" opacity={0.6} />
      {/* the long low branch the swing hangs from */}
      <path d="M1380,342C1320,322 1250,314 1156,320C1220,306 1300,304 1372,322Z" fill="#6b5039" />
      <path d="M1156,320C1220,306 1300,304 1372,322" stroke="#857059" strokeWidth={2} fill="none" />
      <path d="M1404,306C1440,270 1480,250 1520,240M1384,300C1360,260 1330,236 1296,226" stroke="#6b5039" strokeWidth={12} strokeLinecap="round" fill="none" />
      {/* crown */}
      {OAK_CROWN.map(([x, y, r, c], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={c} />
      ))}
      {OAK_LIGHT.map(([x, y, r], i) => (
        <circle key={`l${i}`} cx={x} cy={y} r={r} fill="#6f9068" opacity={0.85} />
      ))}
      {OAK_LIGHT.slice(0, 4).map(([x, y, r], i) => (
        <circle key={`h${i}`} cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.45} fill="#8fae7a" opacity={0.7} />
      ))}
      {/* leaves hanging over the branch */}
      {[[1176, 312], [1204, 300], [1236, 306], [1262, 296]].map(([x, y], i) => (
        <ellipse key={`b${i}`} cx={x} cy={y} rx={16} ry={10} fill={i % 2 ? "#58775a" : "#4e6b4f"} />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------ the pond */

function Pond() {
  return (
    <g>
      <path d={POND_SHAPE} fill="#c9d2b4" />
      <path d={POND_WATER} fill="url(#tj-meadow-water)" />
      <path d="M990,724C1060,708 1150,704 1230,706" stroke="#d7e8ea" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.6} />
      <path d="M1060,742C1120,734 1190,734 1250,738M1120,800C1180,806 1250,804 1300,796" stroke="#b7d3d8" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.5} />
      {/* the far bank's reflection */}
      <path d="M980,712C1060,700 1200,696 1320,708L1316,716C1200,706 1060,710 984,720Z" fill="#4d7380" opacity={0.25} />
      {/* stones on the bank */}
      {[[934, 772, 14, 8], [952, 796, 11, 7], [1412, 752, 13, 8], [1400, 786, 10, 6], [1320, 838, 14, 7], [1046, 840, 12, 6]].map(([x, y, rx, ry], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#a39b8b" />
          <ellipse cx={x - rx * 0.25} cy={y - ry * 0.3} rx={rx * 0.6} ry={ry * 0.5} fill="#cbc4b5" />
        </g>
      ))}
      {/* reeds and cattails at the near left */}
      {[[936, 864, -8, 70], [948, 868, -3, 84], [962, 866, 2, 64], [976, 870, 6, 78], [990, 866, 10, 58], [922, 862, -12, 54]].map(([x, y, lean, h], i) => (
        <g key={`r${i}`}>
          <path d={`M${x},${y}Q${x + lean / 2},${y - h / 2} ${x + lean},${y - h}`} stroke={i % 2 ? "#6f8a4e" : "#5d7a44"} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          {i % 2 === 0 ? <rect x={x + lean - 3} y={y - h - 2} width={6} height={16} rx={3} fill="#7a5638" /> : null}
        </g>
      ))}
      {[[928, 870, -40], [1000, 870, 40], [956, 874, -10]].map(([x, y, a], i) => (
        <path key={`g${i}`} d={`M${x},${y}q${a / 4},-22 ${a / 2},-34`} stroke="#7e9a58" strokeWidth={3} fill="none" strokeLinecap="round" />
      ))}
    </g>
  );
}

/* ---------------------------------------------------------- edge trees */

function EdgeTrees() {
  return (
    <g>
      {/* a birch behind the cottage, on the left edge */}
      <path d="M30,480L36,120L46,120L52,480Z" fill="#ece6da" />
      {[180, 240, 300, 370, 430].map((y) => (
        <path key={y} d={`M36,${y}h8`} stroke="#4a4742" strokeWidth={2.4} />
      ))}
      {[[40, 120, 52], [10, 170, 40], [74, 166, 42], [40, 210, 44], [-4, 236, 30], [86, 240, 32]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? "#6f9068" : "#7f9f72"} />
      ))}
      {/* a young tree on the right edge, past the oak */}
      <path d="M1584,484L1588,330L1596,330L1600,484Z" fill="#6b5039" />
      {[[1592, 300, 34], [1566, 334, 26], [1606, 340, 28]].map(([x, y, r], i) => (
        <circle key={`r${i}`} cx={x} cy={y} r={r} fill={i % 2 ? "#5f7f58" : "#6f9068"} />
      ))}
    </g>
  );
}

/* ------------------------------------------------------------ backdrop */

export function MeadowBackdrop({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden focusable="false" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="tj-meadow-lawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a4b98e" />
          <stop offset="0.35" stopColor="#97b07f" />
          <stop offset="1" stopColor="#7f9b67" />
        </linearGradient>
        <linearGradient id="tj-meadow-hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9c9a6" />
          <stop offset="1" stopColor="#a3b78f" />
        </linearGradient>
        <linearGradient id="tj-meadow-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fb6c0" />
          <stop offset="1" stopColor="#5f8b99" />
        </linearGradient>
      </defs>

      {/* far hills, paler with distance */}
      <path d="M0,330C120,296 260,300 380,322C520,346 640,300 800,292C960,284 1080,318 1220,312C1360,306 1480,280 1600,300L1600,460L0,460Z" fill="url(#tj-meadow-hill)" opacity={0.8} />
      <path d="M0,380C160,350 300,366 460,372C620,378 760,344 940,346C1120,348 1260,372 1420,360C1500,354 1560,350 1600,354L1600,470L0,470Z" fill="#a8bc92" />
      {FAR_TREES.map(([x, y, r], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={r} fill="#86a079" />
          <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.5} fill="#9db58d" />
        </g>
      ))}

      {/* the lawn */}
      <path d="M0,420C200,410 420,414 640,418C900,422 1200,412 1600,416L1600,900L0,900Z" fill="url(#tj-meadow-lawn)" />
      {[[300, 700, 260, 60], [1000, 560, 220, 40], [1300, 860, 260, 50], [140, 520, 140, 30], [820, 880, 200, 30]].map(([cx, cy, rx, ry], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill="#b0c49a" opacity={0.35} />
      ))}

      {/* the hedge along the back, the far woods behind it */}
      {HEDGE.map(([x, y, r], i) => (
        <g key={`h${i}`}>
          <circle cx={x} cy={y} r={r} fill="#5f7d55" />
          <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.55} fill="#749267" />
        </g>
      ))}
      <rect x={390} y={430} width={810} height={18} fill="#5f7d55" />
      {WILDFLOWERS.map(([x, y, c], i) => (
        <circle key={`f${i}`} cx={x} cy={y} r={3} fill={c} />
      ))}

      <EdgeTrees />

      {/* the path, from the gate to the cottage door */}
      <path d={PATH} fill="#cdb98f" />
      <path d={PATH_INNER} fill="#e3d4b2" />
      {[[700, 860], [612, 742], [520, 626], [400, 538], [300, 494]].map(([x, y], i) => (
        <ellipse key={`p${i}`} cx={x} cy={y} rx={10 - i} ry={4 - i * 0.4} fill="#cdb98f" opacity={0.8} />
      ))}

      <Cottage />
      {/* the porch: flagstones by the door */}
      {[[444, 512, 26, 8], [482, 516, 22, 7], [462, 500, 20, 6], [420, 500, 16, 5]].map(([x, y, rx, ry], i) => (
        <ellipse key={`s${i}`} cx={x} cy={y} rx={rx} ry={ry} fill={i % 2 ? "#cbc4b5" : "#bdb5a5"} />
      ))}
      <Pond />
      <Oak />
    </svg>
  );
}

/* ---------------------------------------------------------- foreground */

const TUFTS: [number, number, number][] = [
  [8, 900, 40], [212, 898, 30], [530, 900, 26], [650, 900, 32], [800, 900, 36], [904, 898, 24], [1030, 900, 40],
  [1120, 900, 34], [1220, 900, 42], [1310, 898, 30], [1420, 900, 36], [1596, 900, 34],
];

export function MeadowForeground({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden focusable="false">
      {TUFTS.map(([x, y, w], i) => (
        <g key={i} fill={i % 2 ? "#6c8a55" : "#5f7d4b"}>
          <path d={`M${x - w / 2},${y}Q${x - w / 3},${y - 26} ${x - w / 2.4},${y - 38}Q${x - w / 6},${y - 18} ${x},${y}Z`} />
          <path d={`M${x - w / 4},${y}Q${x},${y - 34} ${x + w / 8},${y - 46}Q${x + w / 6},${y - 20} ${x + w / 4},${y}Z`} />
          <path d={`M${x},${y}Q${x + w / 3},${y - 22} ${x + w / 2},${y - 32}Q${x + w / 2.4},${y - 12} ${x + w / 2},${y}Z`} />
        </g>
      ))}
    </svg>
  );
}

/* ---------------------------------------------------------- night lights */

/** Windows and the moon on the water: drawn above the night tint, faded in after dark. */
export function MeadowNightLights({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden focusable="false">
      <defs>
        <radialGradient id="tj-meadow-window">
          <stop offset="0" stopColor="#ffd98f" stopOpacity={0.55} />
          <stop offset="1" stopColor="#ffd98f" stopOpacity={0} />
        </radialGradient>
      </defs>
      {[147, 313].map((x) => (
        <g key={x}>
          <circle cx={x} cy={372} r={64} fill="url(#tj-meadow-window)" />
          <rect x={x - 21} y={350} width={42} height={44} fill="#f6c46c" opacity={0.92} />
          <path d={`M${x - 21},372h42M${x},350v44`} stroke="#5b4632" strokeWidth={3} />
        </g>
      ))}
      <circle cx={232} cy={258} r={13} fill="#f6c46c" opacity={0.85} />
      <circle cx={232} cy={258} r={40} fill="url(#tj-meadow-window)" />
      <path d="M1080,724C1140,716 1210,716 1270,722" stroke="#cdd9f0" strokeWidth={4} strokeLinecap="round" opacity={0.55} />
      <path d="M1120,744C1160,740 1210,740 1240,744" stroke="#cdd9f0" strokeWidth={2.4} strokeLinecap="round" opacity={0.4} />
    </svg>
  );
}
