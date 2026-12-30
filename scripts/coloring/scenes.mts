/**
 * The built-in illustrations, drawn for colouring: layered shapes, back to
 * front. Whatever stays visible of each shape becomes one area (or more).
 * Drawn on 900 × 1200 or 1000 × 1000. Change a drawing here, then run
 * `npm run coloring:build` and look at every one again.
 */
import { arc, blob, each, ellipse, halfLeaf, heart, land, leaf, petal, poly, polar, rect, star, stroke, twoTone, type Scene, type Shape } from "./shapes.mts";

const s = (color: string, d: string): Shape => ({ color, d });

function flower(cx: number, cy: number, r: number, count: number, petals: [string, string], heartOf: [string, string], turn = 0): Shape[] {
  return [
    ...each(count, (i) => s(petals[0], petal(cx, cy, r, (r * 5.2) / count, turn + (i * 360) / count))),
    ...each(count, (i) => s(petals[1], petal(cx, cy, r * 0.58, (r * 2.6) / count, turn + (i * 360) / count))),
    s(heartOf[0], ellipse(cx, cy, r * 0.26)),
    s(heartOf[1], ellipse(cx, cy, r * 0.13)),
  ];
}

const peony: Scene = {
  w: 900, h: 1200,
  palette: { paper: "#f6ead9", glow: "#f1d9c0", blush: "#f6cfc9", rose: "#e9a3a4", deep: "#cf6f7b", wine: "#9c3b4e", gold: "#e3b45c", amber: "#b97f34", leaf: "#9db98a", moss: "#6d8f63", pine: "#456a50" },
  shapes: [
    s("paper", rect(0, 0, 900, 1200)),
    s("glow", ellipse(450, 470, 420)),
    s("pine", stroke([[455, 640], [470, 820], [440, 1010], [455, 1210]], 26, 32)),
    ...twoTone("leaf", "moss", 462, 900, 330, 150, -28), ...twoTone("moss", "pine", 452, 960, 340, 150, 205),
    ...twoTone("moss", "pine", 446, 1080, 330, 130, 12), ...twoTone("leaf", "moss", 446, 1110, 300, 130, 172),
    ...twoTone("leaf", "moss", 250, 640, 230, 120, 150), ...twoTone("moss", "pine", 650, 640, 230, 120, 32),
    ...each(9, (i) => s(i % 2 ? "blush" : "rose", petal(450, 470, 360, 215, i * 40 - 90, 0.05))),
    ...each(8, (i) => s(i % 2 ? "rose" : "blush", petal(450, 470, 275, 190, i * 45 - 68, 0.05))),
    ...each(7, (i) => s(i % 2 ? "deep" : "rose", petal(450, 470, 200, 160, (i * 360) / 7 - 90, 0.05))),
    ...each(6, (i) => s(i % 2 ? "wine" : "deep", petal(450, 470, 128, 116, i * 60 - 60))),
    ...each(8, (i) => s("gold", ellipse(...polar(450, 470, 56, i * 45), 19))),
    s("amber", ellipse(450, 470, 38)),
    ...twoTone("moss", "pine", 120, 250, 150, 70, -60), ...twoTone("leaf", "moss", 780, 230, 150, 70, -110),
  ],
};

const posy: Scene = {
  w: 900, h: 1200,
  palette: { sky: "#eaf0ea", mist: "#d5e2d8", white: "#fdf8ee", butter: "#f3d27a", amber: "#d99a3d", coral: "#ee9c82", brick: "#c9604c", lilac: "#bfa9d6", violet: "#8468a8", blue: "#86aed0", navy: "#46709b", leaf: "#a5bf86", moss: "#6f9365", pine: "#47704f", ribbon: "#d9788a", wine: "#9b3e55" },
  shapes: [
    s("sky", rect(0, 0, 900, 1200)), s("mist", ellipse(450, 460, 400, 420)),
    ...([[250, 400], [330, 260], [450, 330], [580, 250], [670, 390], [350, 560], [560, 560]] as const).map(([x, y]) => s("moss", stroke([[x, y], [(x + 450) / 2 + (x - 450) * 0.12, (y + 860) / 2], [450 + (x - 450) * 0.06, 860], [450 - (x - 450) * 0.45, 1130]], 17))),
    ...twoTone("leaf", "moss", 380, 720, 300, 110, 205), ...twoTone("moss", "pine", 520, 720, 300, 110, -25),
    ...twoTone("moss", "pine", 390, 640, 330, 110, 235), ...twoTone("leaf", "moss", 510, 640, 330, 110, -58),
    ...twoTone("leaf", "pine", 450, 420, 330, 110, -90),
    ...flower(230, 400, 140, 8, ["white", "butter"], ["amber", "brick"]),
    ...flower(670, 390, 145, 7, ["lilac", "violet"], ["butter", "amber"], 12),
    ...flower(345, 225, 115, 6, ["blue", "navy"], ["butter", "amber"], 20),
    ...flower(580, 215, 120, 8, ["white", "butter"], ["amber", "brick"], 10),
    ...flower(330, 590, 125, 6, ["lilac", "violet"], ["butter", "amber"], 30),
    ...flower(575, 590, 125, 6, ["blue", "navy"], ["butter", "amber"], 0),
    ...flower(450, 405, 170, 9, ["coral", "brick"], ["butter", "amber"], -90),
    s("ribbon", blob([[340, 830], [450, 812], [560, 830], [566, 880], [450, 900], [334, 880]])),
    s("wine", petal(450, 858, 170, 100, 155)), s("wine", petal(450, 858, 170, 100, 25)),
    s("ribbon", petal(450, 858, 105, 50, 155)), s("ribbon", petal(450, 858, 105, 50, 25)),
    s("ribbon", poly([[430, 870], [330, 1050], [375, 1040], [398, 1075], [462, 880]])), s("ribbon", poly([[470, 870], [570, 1050], [525, 1040], [502, 1075], [438, 880]])),
    s("wine", ellipse(450, 858, 34)),
  ],
};

const owl: Scene = {
  w: 900, h: 1200,
  palette: { night: "#2f3d5c", dusk: "#4a5a80", haze: "#7584a6", moon: "#f7e6b0", glow: "#e9cf86", cream: "#f3e4cc", sand: "#dcb98d", tawny: "#b98253", bark: "#83583c", dark: "#4d3529", gold: "#eaa73c", black: "#2a2220", leaf: "#7f9f7a", pine: "#4d7257" },
  shapes: [
    s("night", rect(0, 0, 900, 1200)), s("dusk", ellipse(450, 470, 430)), s("haze", ellipse(450, 470, 350)), s("moon", ellipse(450, 440, 285)), s("glow", ellipse(350, 330, 44)), s("glow", ellipse(590, 280, 32)),
    ...([[90, 120, 30], [800, 150, 34], [760, 60, 22], [120, 900, 22], [830, 850, 26], [60, 480, 22]] as const).map(([x, y, r]) => s("moon", star(x, y, r, r * 0.45, 5))),
    s("tawny", blob([[450, 250], [600, 300], [668, 480], [660, 740], [560, 920], [450, 960], [340, 920], [240, 740], [232, 480], [300, 300]])),
    s("tawny", poly([[270, 380], [262, 205], [420, 285]])), s("tawny", poly([[630, 380], [638, 205], [480, 285]])),
    s("bark", poly([[288, 330], [280, 240], [360, 290]])), s("bark", poly([[612, 330], [620, 240], [540, 290]])),
    s("cream", blob([[450, 560], [570, 610], [590, 740], [530, 880], [450, 920], [370, 880], [310, 740], [330, 610]])),
    ...each(4, (row) => each(row === 3 ? 3 : 4 - (row % 2), (i) => { const k = row === 3 ? 3 : 4 - (row % 2); return s(row % 2 ? "sand" : "tawny", petal(450 + (i - (k - 1) / 2) * 66, 600 + row * 68, 62, 52, 90)); })),
    ...[-1, 1].flatMap((side) => [
      s("bark", blob([[450 + side * 185, 500], [450 + side * 245, 600], [450 + side * 240, 790], [450 + side * 150, 930], [450 + side * 128, 760], [450 + side * 130, 600]])),
      ...each(3, (i) => s(i % 2 ? "tawny" : "dark", petal(450 + side * (196 - i * 6), 580 + i * 92, 118, 72, 90 + side * 12))),
    ]),
    s("sand", ellipse(360, 430, 118)), s("sand", ellipse(540, 430, 118)), s("cream", ellipse(360, 430, 88)), s("cream", ellipse(540, 430, 88)),
    s("gold", ellipse(360, 430, 60)), s("gold", ellipse(540, 430, 60)), s("black", ellipse(360, 430, 34)), s("black", ellipse(540, 430, 34)), s("cream", ellipse(372, 418, 11)), s("cream", ellipse(552, 418, 11)),
    s("bark", poly([[450, 330], [492, 400], [450, 440], [408, 400]])), s("gold", poly([[418, 460], [482, 460], [450, 535]])),
    s("dark", stroke([[-20, 985], [250, 960], [560, 975], [930, 930]], 74, 60)), s("bark", stroke([[-20, 968], [250, 944], [560, 958], [930, 915]], 26, 20)),
    ...[375, 525].flatMap((x) => each(3, (i) => s("gold", ellipse(x + (i - 1) * 27, 950, 14, 30)))),
    ...twoTone("leaf", "pine", 120, 985, 190, 84, 70), ...twoTone("pine", "leaf", 210, 985, 170, 78, 105), ...twoTone("leaf", "pine", 740, 965, 190, 84, 75), ...twoTone("pine", "leaf", 660, 970, 170, 78, 110), ...twoTone("leaf", "pine", 820, 930, 150, 70, -70), ...twoTone("pine", "leaf", 70, 945, 150, 70, -100),
  ],
};

function koi(x: number, y: number, size: number, turn: number, body: string, mark: string, fin: string): Shape[] {
  const at = (u: number, v: number): [number, number] => { const [c, q] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]; return [x + size * (u * c - v * q), y + size * (u * q + v * c)]; };
  return [
    s(fin, blob([at(-1.0, 0.05), at(-1.5, -0.42), at(-1.72, -0.3), at(-1.45, 0.02), at(-1.72, 0.42), at(-1.45, 0.45)])),
    s(fin, petal(...at(0.42, 0.2), size * 0.62, size * 0.38, turn + 118)), s(fin, petal(...at(0.42, -0.2), size * 0.62, size * 0.38, turn - 118)),
    s(fin, petal(...at(-0.45, 0.12), size * 0.36, size * 0.24, turn + 130)), s(fin, petal(...at(-0.45, -0.12), size * 0.36, size * 0.24, turn - 130)),
    s(body, blob([at(1, 0), at(0.8, 0.22), at(0.3, 0.33), at(-0.4, 0.22), at(-1.1, 0.06), at(-1.1, -0.06), at(-0.4, -0.22), at(0.3, -0.33), at(0.8, -0.22)])),
    s(mark, blob([at(0.62, 0.1), at(0.42, 0.24), at(0.12, 0.2), at(0.08, -0.1), at(0.4, -0.22), at(0.62, -0.12)])),
    s(mark, blob([at(-0.18, 0.18), at(-0.5, 0.14), at(-0.62, -0.08), at(-0.3, -0.16), at(-0.12, -0.04)])),
  ];
}
const pad = (x: number, y: number, r: number, turn: number, a: string, b: string): Shape[] => [
  s(a, arc(x, y, 0.1, r, turn + 18, turn + 342)),
  ...each(3, (i) => s(b, arc(x, y, r * 0.2, r * 0.86, turn + 50 + i * 95, turn + 95 + i * 95))),
];
const koiPond: Scene = {
  w: 900, h: 1200,
  palette: { deep: "#3f7f8c", water: "#66a5a8", light: "#98c8c2", foam: "#c9e3da", leaf: "#a9c483", moss: "#759a62", pine: "#4c7550", white: "#fdf3e6", coral: "#ee8a5f", red: "#cc4f3d", peach: "#f8cda9", gold: "#efbd58", pink: "#f3bcc2", rose: "#dd8396" },
  shapes: [
    s("water", rect(0, 0, 900, 1200)),
    s("deep", blob([[0, 300], [260, 220], [520, 340], [920, 230], [930, 620], [600, 700], [260, 600], [-20, 700]])),
    s("deep", blob([[-20, 900], [300, 860], [620, 960], [930, 860], [930, 1220], [-20, 1220]])),
    ...([[300, 420, 215], [610, 830, 225]] as const).flatMap(([x, y, r]) => [s("light", ellipse(x, y, r)), s("water", ellipse(x, y, r - 34)), s("foam", ellipse(x, y, r - 76)), s("light", ellipse(x, y, r - 104))]),
    ...koi(330, 440, 215, 38, "white", "red", "peach"), ...koi(590, 800, 225, 215, "coral", "white", "gold"), ...koi(700, 330, 135, 118, "gold", "coral", "peach"), ...koi(215, 940, 145, -52, "white", "coral", "peach"),
    ...pad(120, 150, 135, 40, "moss", "leaf"), ...pad(760, 120, 120, 150, "leaf", "moss"), ...pad(800, 1060, 150, 215, "moss", "leaf"), ...pad(90, 1130, 120, -40, "leaf", "pine"), ...pad(440, 1110, 95, 270, "pine", "moss"), ...pad(60, 660, 100, 0, "leaf", "moss"),
    ...flower(175, 125, 92, 8, ["pink", "rose"], ["gold", "coral"], 10), ...flower(785, 1035, 105, 9, ["pink", "rose"], ["gold", "coral"], 0), ...flower(745, 120, 70, 7, ["white", "pink"], ["gold", "coral"], 8),
  ],
};

const pine = (x: number, base: number, h: number, a: string, b: string): Shape[] => each(3, (i) => [
  s(a, poly([[x, base - h + i * h * 0.24], [x + h * (0.15 + i * 0.06), base - h * 0.52 + i * h * 0.25], [x - h * (0.15 + i * 0.06), base - h * 0.52 + i * h * 0.25]])),
  s(b, poly([[x, base - h + i * h * 0.24], [x + h * (0.15 + i * 0.06), base - h * 0.52 + i * h * 0.25], [x, base - h * 0.52 + i * h * 0.25]])),
]).reverse().flatMap((_, i, all) => (i % 2 ? [] : [all[i + 1], all[i]]));
const lake: Scene = {
  w: 900, h: 1200,
  palette: { cream: "#fbe9cf", peach: "#f7cda5", coral: "#eda184", sun: "#fbe08a", snow: "#fbf7f0", ice: "#d6dfe8", slate: "#93a6bd", steel: "#64799a", navy: "#42557a", water: "#a9cbd2", teal: "#74a7b3", deep: "#4c8093", pine: "#4f7a5e", forest: "#315646", grass: "#a9bd74", sand: "#dcc08d" },
  shapes: [
    s("coral", rect(0, 0, 900, 1200)), s("peach", land([[0, 170], [220, 130], [470, 190], [700, 120], [900, 170]], 1200)), s("cream", land([[0, 330], [240, 290], [500, 350], [720, 290], [900, 340]], 1200)),
    s("sun", ellipse(650, 270, 78)),
    s("snow", blob([[60, 130], [130, 85], [210, 100], [290, 80], [350, 130], [250, 155], [130, 155]])), s("snow", blob([[600, 90], [680, 55], [760, 70], [850, 60], [880, 105], [740, 120]])),
    s("slate", poly([[-10, 640], [140, 400], [250, 520], [330, 450], [470, 640]])), s("ice", poly([[140, 400], [190, 455], [160, 480], [130, 462], [98, 468]])),
    s("steel", poly([[200, 660], [450, 250], [700, 660]])), s("navy", poly([[450, 250], [700, 660], [480, 660], [505, 520], [440, 430]])),
    s("snow", poly([[450, 250], [350, 414], [400, 398], [425, 440], [440, 430]])), s("ice", poly([[450, 250], [550, 414], [508, 400], [480, 455], [440, 430]])),
    s("slate", poly([[560, 660], [760, 370], [920, 600], [920, 660]])), s("steel", poly([[760, 370], [920, 600], [920, 660], [780, 660], [800, 520]])), s("snow", poly([[760, 370], [700, 457], [740, 445], [765, 480], [785, 440], [818, 454]])),
    s("pine", land([[-10, 600], [120, 640], [260, 620], [420, 655], [600, 640], [760, 620], [910, 600]], 720)),
    s("water", rect(0, 690, 900, 520)),
    s("teal", poly([[250, 690], [650, 690], [560, 800], [450, 930], [330, 800]])), s("deep", poly([[420, 690], [610, 690], [520, 790], [450, 880]])),
    s("sun", blob([[600, 760], [650, 740], [700, 760], [650, 785]])), s("sun", blob([[610, 830], [650, 812], [690, 830], [650, 850]])), s("sun", blob([[620, 895], [650, 880], [680, 895], [650, 912]])),
    s("deep", blob([[-20, 800], [120, 780], [230, 800], [120, 830], [-20, 835]])), s("teal", blob([[720, 880], [830, 860], [930, 880], [930, 920], [820, 915]])), s("teal", blob([[60, 930], [200, 905], [320, 930], [200, 960]])),
    s("sand", land([[-10, 985], [180, 1010], [420, 1060], [660, 1030], [910, 970]], 1210)), s("grass", land([[-10, 1040], [200, 1070], [430, 1120], [680, 1085], [910, 1020]], 1210)),
    ...pine(90, 1080, 400, "pine", "forest"), ...pine(230, 1130, 300, "pine", "forest"), ...pine(810, 1090, 440, "pine", "forest"), ...pine(680, 1140, 290, "pine", "forest"),
  ],
};

const lavender: Scene = {
  w: 900, h: 1200,
  palette: { gold: "#fbdc93", apricot: "#f7bd86", rose: "#ea9b8f", mauve: "#c98aa3", sun: "#fff3c4", hill: "#a78fb8", far: "#8878ab", lilac: "#c3a5dc", violet: "#9a78c2", purple: "#6f5199", green: "#8fae72", olive: "#64865a", wall: "#f5e4c8", shade: "#d9b88f", roof: "#c8674a", cypress: "#416450" },
  shapes: [
    s("mauve", rect(0, 0, 900, 1200)), s("rose", land([[0, 130], [250, 90], [520, 150], [900, 90]], 1200)), s("apricot", land([[0, 260], [260, 220], [560, 290], [900, 230]], 1200)), s("gold", land([[0, 380], [300, 340], [600, 400], [900, 350]], 1200)),
    s("sun", ellipse(290, 400, 95)),
    s("far", land([[0, 500], [180, 420], [380, 490], [600, 400], [900, 480]], 1200)), s("hill", land([[0, 550], [250, 500], [500, 560], [720, 490], [900, 540]], 1200)), s("olive", land([[0, 610], [300, 590], [600, 610], [900, 580]], 1200)),
    ...each(11, (i) => { const top = 450 + (i - 5) * 46; const next = top + 46; const spread = (x: number) => 450 + (x - 450) * 6.2; return [s(["violet", "lilac", "purple"][i % 3], poly([[top + 4, 612], [next - 12, 612], [spread(next - 12), 1210], [spread(top + 4), 1210]])), s(i % 2 ? "green" : "olive", poly([[next - 12, 612], [next + 4, 612], [spread(next + 4), 1210], [spread(next - 12), 1210]]))]; }),
    s("wall", poly([[560, 500], [730, 500], [730, 620], [560, 620]])), s("shade", poly([[730, 500], [810, 520], [810, 615], [730, 620]])), s("roof", poly([[540, 504], [600, 430], [745, 430], [735, 504]])), s("roof", poly([[745, 430], [828, 524], [735, 504]])),
    s("shade", rect(588, 535, 36, 44)), s("roof", rect(660, 545, 40, 75)),
    ...([[500, 330, 48], [855, 300, 52], [448, 400, 38]] as const).flatMap(([x, y, w]) => [s("cypress", blob([[x, y], [x + w * 0.6, y + 130], [x + w * 0.5, 620], [x - w * 0.5, 620], [x - w * 0.6, y + 130]])), s("olive", blob([[x + 2, y + 25], [x + w * 0.45, y + 140], [x + w * 0.35, 610], [x + 4, 610]]))]),
    // Sprigs up close.
    ...([[95, 1010, -6], [215, 1070, 4], [700, 1070, -4], [815, 1000, 6]] as const).flatMap(([x, y, t]) => [
      s("cypress", stroke([[x, y], [x + t, y + 110], [x, 1230]], 18)),
      ...each(3, (i) => [s("lilac", petal(x, y + 40 - i * 62, 82, 54, -152)), s("violet", petal(x, y + 40 - i * 62, 82, 54, -28))]),
      s("purple", petal(x, y - 70, 92, 58, -90)),
    ]),
  ],
};

const tree: Scene = {
  w: 900, h: 1200,
  palette: { night: "#2c3460", dusk: "#48528a", violet: "#7a6bab", moon: "#fbeec0", halo: "#c9b9dc", teal: "#5fa39a", mint: "#9ccfb4", jade: "#37766f", glow: "#f8d374", amber: "#e39a45", bark: "#8a6554", dark: "#573d42", ground: "#3f5f5c", moss: "#6f9a6c", cap: "#cf6277", spot: "#f7e4d4" },
  shapes: [
    s("night", rect(0, 0, 900, 1200)), s("dusk", ellipse(450, 470, 500)), s("violet", ellipse(450, 450, 415)), s("halo", ellipse(735, 190, 130)), s("moon", ellipse(735, 190, 95)),
    ...([[70, 90, 34], [70, 860, 26], [845, 850, 28], [215, 70, 26], [560, 50, 26], [845, 400, 26]] as const).map(([x, y, r]) => s("moon", star(x, y, r, r * 0.4, 4))),
    s("ground", land([[0, 960], [230, 920], [450, 900], [680, 925], [900, 960]], 1210)), s("moss", land([[0, 1050], [220, 1010], [480, 1040], [700, 1000], [900, 1050]], 1210)),
    s("dark", blob([[360, 1010], [400, 880], [385, 740], [300, 600], [345, 590], [430, 690], [440, 540], [480, 540], [485, 690], [580, 580], [620, 600], [525, 750], [510, 880], [560, 1015], [640, 1060], [500, 1040], [450, 1070], [400, 1040], [270, 1065]])),
    s("bark", blob([[425, 1010], [440, 880], [432, 740], [462, 700], [478, 760], [470, 890], [500, 1015], [452, 1035]])),
    s("glow", blob([[430, 960], [455, 905], [482, 960], [478, 1005], [434, 1005]])),
    ...([[210, 560, 135, "jade"], [690, 560, 135, "jade"], [450, 480, 150, "jade"], [140, 440, 115, "teal"], [760, 440, 115, "teal"], [310, 400, 135, "teal"], [590, 400, 135, "teal"], [220, 310, 110, "mint"], [680, 310, 110, "mint"], [450, 300, 130, "mint"], [350, 215, 100, "teal"], [550, 215, 100, "teal"], [450, 160, 90, "mint"]] as const).flatMap(([x, y, r, c], k) => [s(c, blob(each(18, (i) => [polar(x, y, r * (i % 2 ? 1.04 : 0.9), i * 20 + k * 17)]))), s(c === "mint" ? "teal" : c === "teal" ? "mint" : "teal", blob([polar(x, y, r * 0.62, 200 + k * 13), polar(x, y, r * 0.5, 260 + k * 13), polar(x, y, r * 0.62, 320 + k * 13), polar(x, y, r * 0.22, 270 + k * 13)]))]),
    ...([[190, 720, 46], [318, 800, 40], [598, 800, 40], [715, 720, 46], [450, 640, 0]] as const).filter(([, , r]) => r).flatMap(([x, y, r]) => [s("amber", rect(x - 10, y - 190, 20, 150)), s("amber", ellipse(x, y, r, r * 1.25)), s("glow", ellipse(x, y + 3, r * 0.62, r * 0.84))]),
    ...([[130, 1060, 1], [215, 1105, 0.7], [745, 1040, 0.85], [820, 1090, 1.1]] as const).flatMap(([x, y, k]) => [s("spot", blob([[x - 20 * k, y], [x + 20 * k, y], [x + 26 * k, y + 90 * k], [x - 26 * k, y + 90 * k]])), s("cap", blob([[x - 75 * k, y + 8 * k], [x - 45 * k, y - 55 * k], [x, y - 75 * k], [x + 45 * k, y - 55 * k], [x + 75 * k, y + 8 * k], [x, y + 20 * k]])), s("spot", ellipse(x - 28 * k, y - 22 * k, 14 * k)), s("spot", ellipse(x + 26 * k, y - 32 * k, 15 * k))]),
  ],
};

const tower = (x: number, top: number, w: number, base: number, wall: string, shade: string, roof: string, dark: string): Shape[] => [
  s(wall, rect(x - w / 2, top, w, base - top)), s(shade, rect(x + w * 0.12, top, w * 0.38, base - top)),
  s(roof, poly([[x - w * 0.68, top + 4], [x, top - w * 1.7], [x + w * 0.68, top + 4]])), s(dark, poly([[x + w * 0.1, top + 4], [x, top - w * 1.7], [x + w * 0.68, top + 4]])),
  s("glow", blob([[x - w * 0.16, top + w * 0.75], [x - w * 0.16, top + w * 0.45], [x, top + w * 0.28], [x + w * 0.16, top + w * 0.45], [x + w * 0.16, top + w * 0.75]])),
];
const castle: Scene = {
  w: 900, h: 1200,
  palette: { night: "#39406f", dusk: "#6a6aa3", lilac: "#a596c6", blush: "#e5b9c4", moon: "#fdf0cb", cloud: "#f8e3e0", wall: "#efdcd3", shade: "#cdaebb", roof: "#8f5a8d", dark: "#64417a", glow: "#f7c85f", cliff: "#8c7f9f", rock: "#665c80", tree: "#6f9f94", pine: "#44736f" },
  shapes: [
    s("night", rect(0, 0, 900, 1200)), s("dusk", land([[0, 230], [260, 180], [560, 250], [900, 170]], 1200)), s("lilac", land([[0, 430], [280, 370], [600, 440], [900, 360]], 1200)), s("blush", land([[0, 620], [300, 570], [620, 630], [900, 560]], 1200)),
    s("moon", ellipse(690, 210, 120)), s("cloud", blob([[560, 270], [640, 235], [720, 255], [800, 235], [870, 275], [760, 300], [640, 300]])),
    ...([[100, 90, 30], [280, 120, 22], [430, 70, 26], [150, 280, 22], [840, 60, 22]] as const).map(([x, y, r]) => s("moon", star(x, y, r, r * 0.42, 4))),
    ...tower(250, 520, 90, 840, "wall", "shade", "roof", "dark"), ...tower(650, 500, 90, 840, "wall", "shade", "roof", "dark"), ...tower(450, 400, 130, 850, "wall", "shade", "roof", "dark"),
    s("wall", rect(190, 690, 520, 170)), s("shade", rect(190, 690, 520, 34)),
    ...tower(345, 610, 78, 860, "wall", "shade", "dark", "roof"), ...tower(555, 610, 78, 860, "wall", "shade", "dark", "roof"),
    s("dark", blob([[410, 860], [408, 790], [450, 745], [492, 790], [490, 860]])), s("glow", blob([[428, 862], [428, 800], [450, 775], [472, 800], [472, 862]])),
    s("glow", rect(228, 760, 34, 46)), s("glow", rect(640, 760, 34, 46)),
    s("cliff", blob([[130, 850], [450, 840], [780, 850], [740, 960], [640, 1080], [450, 1150], [260, 1070], [170, 950]])), s("rock", blob([[470, 850], [780, 850], [740, 960], [640, 1080], [470, 1140], [520, 980]])), s("rock", poly([[230, 870], [330, 870], [290, 1010]])),
    ...([[90, 960, 180, 60], [330, 1010, 210, 62], [620, 1000, 230, 66], [850, 960, 180, 60]] as const).map(([x, y, w, h]) => s("cloud", blob([[x - w, y + 20], [x - w * 0.6, y - h * 0.7], [x - w * 0.1, y - h * 0.5], [x + w * 0.4, y - h], [x + w, y + 10], [x + w * 0.5, y + h], [x - w * 0.5, y + h]]))),
    s("lilac", land([[0, 1060], [220, 1020], [480, 1080], [700, 1030], [900, 1070]], 1210)), s("blush", land([[0, 1130], [250, 1100], [520, 1150], [900, 1110]], 1210)),
    ...pine(150, 860, 150, "tree", "pine"), ...pine(745, 860, 160, "tree", "pine"),
  ],
};

const swan = (flip: 1 | -1, x: number): Shape[] => {
  const p = (u: number, v: number): [number, number] => [x + flip * u, v];
  return [
    s("white", blob([p(-330, 760), p(-250, 690), p(-130, 680), p(-20, 720), p(20, 800), p(-60, 870), p(-240, 870), p(-320, 820)])),
    s("cream", blob([p(-370, 700), p(-250, 640), p(-120, 670), p(-60, 740), p(-120, 810), p(-240, 820)])), s("shade", blob([p(-330, 730), p(-230, 700), p(-130, 730), p(-150, 790), p(-250, 800)])),
    s("cream", blob([p(-270, 760), p(-200, 745), p(-150, 768), p(-210, 792)])),
    s("white", stroke([p(-20, 790), p(25, 700), p(-30, 600), p(-110, 500), p(-120, 400), p(-50, 335), p(10, 360)], 92, 56)),
    s("white", ellipse(x + flip * 5, 372, 48, 38, flip * 25)), s("coral", poly([p(32, 358), p(92, 420), p(24, 408)])), s("wine", ellipse(x + flip * 12, 362, 10)),
  ];
};
const swans: Scene = {
  w: 900, h: 1200,
  palette: { sky: "#f6d9cf", blush: "#efb9b4", rose: "#dd8f97", sun: "#fdf1dc", white: "#fffaf2", cream: "#f2e3d3", shade: "#d9c3bd", coral: "#ea8a5e", wine: "#7c2f45", water: "#b5cddd", blue: "#8cafca", deep: "#6489ab", leaf: "#a4bd8c", moss: "#6f9268", pink: "#f2a9b8", gold: "#ecbf62" },
  shapes: [
    s("rose", rect(0, 0, 900, 1200)), s("blush", land([[0, 160], [300, 110], [620, 180], [900, 110]], 1200)), s("sky", land([[0, 330], [280, 290], [640, 350], [900, 280]], 1200)), s("sun", ellipse(450, 470, 250)),
    s("moss", land([[0, 610], [160, 560], [330, 625], [560, 625], [740, 560], [900, 600]], 1200)), s("leaf", land([[0, 660], [200, 625], [450, 670], [700, 625], [900, 655]], 1200)),
    s("water", rect(0, 700, 900, 510)), s("blue", blob([[-20, 860], [220, 820], [450, 850], [680, 820], [920, 860], [920, 960], [680, 940], [450, 970], [220, 940], [-20, 960]])), s("deep", blob([[60, 1010], [260, 985], [450, 1010], [640, 985], [840, 1010], [640, 1045], [450, 1070], [260, 1045]])),
    ...([[45, 500], [105, 455], [165, 515], [855, 500], [795, 455], [735, 515]] as const).flatMap(([x, y]) => [s("shade", stroke([[x, y], [x + 4, 600], [x, 720]], 19)), s("coral", ellipse(x, y, 20, 52))]),
    ...swan(1, 385), ...swan(-1, 515),
    s("wine", heart(450, 210, 62)), s("rose", heart(340, 175, 30, -14)), s("rose", heart(560, 175, 30, 14)), s("pink", heart(450, 215, 32)),
    s("water", blob([[90, 905], [270, 885], [420, 905], [270, 930]])), s("water", blob([[480, 905], [630, 885], [810, 905], [630, 930]])),
    ...pad(120, 1100, 105, 30, "moss", "leaf"), ...pad(790, 1100, 105, 130, "moss", "leaf"), ...pad(450, 1160, 85, 270, "leaf", "moss"),
    ...flower(150, 1070, 84, 8, ["pink", "rose"], ["gold", "coral"]), ...flower(755, 1070, 84, 8, ["pink", "rose"], ["gold", "coral"], 20),
  ],
};

const balloon: Scene = {
  w: 900, h: 1200,
  palette: { sky: "#cfe3ea", azure: "#a5c9dc", blue: "#7fa9c8", cloud: "#fffaf1", mist: "#e9eef0", cream: "#f9e7c5", gold: "#efc163", coral: "#ee9279", red: "#cb5759", wine: "#89384b", basket: "#c2915f", dark: "#8a6040", field: "#b5cc8a", grass: "#8bb074", wood: "#5f8a66", sun: "#fbdf8b", hair: "#4f3a36", skin: "#efc3a0" },
  shapes: [
    s("blue", rect(0, 0, 900, 1200)), s("azure", land([[0, 210], [300, 160], [600, 230], [900, 150]], 1200)), s("sky", land([[0, 470], [300, 420], [620, 490], [900, 410]], 1200)), s("mist", land([[0, 740], [300, 700], [600, 750], [900, 690]], 1200)),
    s("sun", ellipse(140, 170, 80)),
    ...([[170, 330, 160], [780, 270, 150], [760, 640, 140], [120, 700, 150]] as const).map(([x, y, w]) => s("cloud", blob([[x - w, y + 20], [x - w * 0.6, y - 45], [x - w * 0.1, y - 30], [x + w * 0.35, y - 70], [x + w * 0.8, y - 20], [x + w, y + 25], [x, y + 45]]))),
    s("wood", land([[0, 930], [180, 880], [400, 940], [640, 890], [900, 930]], 1210)), s("grass", land([[0, 1000], [240, 960], [520, 1010], [900, 960]], 1210)), s("field", land([[0, 1090], [300, 1040], [600, 1100], [900, 1040]], 1210)),
    s("gold", poly([[80, 1015], [240, 975], [330, 1060], [160, 1085]])), s("cream", poly([[600, 1020], [780, 985], [860, 1050], [690, 1090]])),
    ...([[470, 1070], [530, 1100], [420, 1120], [90, 1140], [830, 1140]] as const).flatMap(([x, y]) => [s("wood", ellipse(x, y, 34)), s("grass", ellipse(x - 9, y - 9, 14))]),
    s("wine", rect(346, 640, 24, 230)), s("wine", rect(530, 640, 24, 230)),
    ...(() => {
      const meridian = (k: number): [number, number][] => ([[90, 0.02], [130, 0.52], [220, 0.86], [330, 1], [440, 0.93], [550, 0.68], [660, 0.4]] as const).map(([y, w]) => [450 + 270 * w * k, y]);
      const gore = (a: number, b: number) => blob([...meridian(a), ...meridian(b).reverse()]);
      const colors = ["wine", "red", "coral", "cream", "coral", "red", "wine"];
      const cuts = [-1, -0.76, -0.47, -0.17, 0.17, 0.47, 0.76, 1];
      return colors.map((c, i) => s(c, gore(cuts[i], cuts[i + 1])));
    })(),
    ...each(7, (i) => s(i % 2 ? "cream" : "gold", (() => { const cuts = [-1, -0.76, -0.47, -0.17, 0.17, 0.47, 0.76, 1]; const [a, b] = [cuts[i], cuts[i + 1]]; const y = (k: number) => 405 - 0 * k; return poly([[450 + 268 * a, 330 + 18 * (1 - a * a)], [450 + 268 * b, 330 + 18 * (1 - b * b)], [450 + 254 * b, y(b) + 18 * (1 - b * b)], [450 + 254 * a, y(a) + 18 * (1 - a * a)]]); })())),
    s("red", heart(450, 218, 48)), s("dark", rect(350, 640, 200, 30)),
    s("hair", ellipse(405, 758, 48)), s("skin", ellipse(416, 772, 33)), s("hair", blob([[452, 760], [462, 712], [502, 700], [544, 724], [552, 790], [530, 830], [470, 820]])), s("skin", ellipse(492, 776, 33)),
    s("red", blob([[350, 890], [356, 826], [405, 806], [452, 826], [456, 890]])), s("cream", blob([[450, 890], [456, 830], [498, 810], [545, 830], [552, 890]])),
    s("basket", poly([[352, 868], [548, 868], [528, 1010], [372, 1010]])), s("dark", poly([[342, 858], [558, 858], [558, 890], [342, 890]])), s("dark", poly([[362, 936], [538, 936], [535, 962], [365, 962]])),
  ],
};

const rosette: Scene = {
  w: 1000, h: 1000,
  palette: { paper: "#f7efe1", sand: "#ecd9b8", blush: "#f1c4b4", clay: "#dc9179", brick: "#b7574c", wine: "#7f2f42", sage: "#b5c5a5", moss: "#7f9b78", pine: "#4e7261", gold: "#ecc268", sky: "#a9c7cc", teal: "#5e94a0" },
  shapes: [
    s("paper", rect(0, 0, 1000, 1000)),
    ...([[0, 0, 0], [1000, 0, 90], [1000, 1000, 180], [0, 1000, 270]] as const).flatMap(([x, y, t]) => [s("sage", arc(x, y, 0.1, 230, t, t + 90)), s("moss", arc(x, y, 0.1, 165, t, t + 90)), ...each(3, (i) => s("gold", petal(x, y, 145, 60, t + 15 + i * 30))), s("wine", arc(x, y, 0.1, 55, t, t + 90))]),
    s("sand", ellipse(500, 500, 478)),
    ...each(16, (i) => s(i % 2 ? "teal" : "sky", petal(500, 500, 468, 205, i * 22.5))),
    ...each(16, (i) => s("paper", petal(...polar(500, 500, 340, i * 22.5), 95, 52, i * 22.5))),
    ...each(12, (i) => s(i % 2 ? "clay" : "blush", petal(500, 500, 350, 200, i * 30))),
    ...each(12, (i) => s("brick", petal(...polar(500, 500, 215, i * 30), 98, 50, i * 30))),
    s("gold", ellipse(500, 500, 205)), ...each(12, (i) => s(i % 2 ? "moss" : "pine", arc(500, 500, 150, 198, i * 30 + 15, i * 30 + 45))),
    ...each(8, (i) => s(i % 2 ? "wine" : "brick", petal(500, 500, 146, 116, i * 45))), ...each(8, (i) => s("blush", petal(500, 500, 92, 60, i * 45 + 22.5))),
    s("gold", ellipse(500, 500, 40)), s("wine", ellipse(500, 500, 20)),
  ],
};

const waves: Scene = {
  w: 900, h: 1200,
  palette: { cream: "#fbf1dc", butter: "#f5d891", gold: "#e5ad52", coral: "#e98f74", wine: "#8d3c50", foam: "#d7e8e4", aqua: "#a4cdcc", teal: "#68a3aa", blue: "#417c93", navy: "#2d5573" },
  shapes: [
    s("butter", rect(0, 0, 900, 1200)), ...each(14, (i) => s(i % 2 ? "cream" : "butter", poly([[450, 420], polar(450, 420, 1100, 180 + (i * 180) / 14), polar(450, 420, 1100, 180 + ((i + 1) * 180) / 14)]))),
    s("coral", ellipse(450, 400, 220)), s("gold", ellipse(450, 400, 165)), s("wine", ellipse(450, 400, 108)), s("coral", ellipse(450, 400, 58)),
    ...each(8, (row) => each(row % 2 ? 4 : 5, (i) => { const x = i * 225 + (row % 2 ? 112.5 : 0); const y = 520 + row * 92 + 92; const set = [["navy", "aqua", "blue", "foam"], ["blue", "foam", "teal", "cream"], ["teal", "cream", "navy", "aqua"]][(row + i) % 3]; return [118, 88, 58, 30].map((r, k) => s(set[k], ellipse(x, y, r))); })),
  ],
};

const cabin: Scene = {
  w: 900, h: 1200,
  palette: { night: "#35466f", dusk: "#5c6f9c", haze: "#93a5c6", moon: "#fbf0cd", snow: "#fdfaf4", ice: "#dbe6ee", shade: "#b6c9dc", wood: "#a86b49", bark: "#7b4a37", dark: "#54342e", glow: "#f8cb63", amber: "#e79a47", red: "#c04a4b", pine: "#5c8a73", forest: "#365f55", smoke: "#c3c8da" },
  shapes: [
    s("night", rect(0, 0, 900, 1200)), s("dusk", land([[0, 260], [300, 210], [600, 280], [900, 200]], 1200)), s("haze", land([[0, 470], [280, 420], [620, 480], [900, 410]], 1200)), s("moon", ellipse(190, 190, 88)),
    ...([[400, 90, 24], [560, 170, 20], [720, 80, 26], [830, 160, 28], [350, 240, 26], [60, 350, 26]] as const).map(([x, y, r]) => s("moon", star(x, y, r, r * 0.5, 6))),
    s("shade", poly([[-10, 700], [170, 470], [330, 640], [420, 560], [600, 720], [600, 800], [-10, 800]])), s("snow", poly([[170, 470], [90, 572], [140, 560], [175, 595], [205, 555], [252, 557]])), s("shade", poly([[520, 720], [740, 480], [920, 690], [920, 800], [520, 800]])), s("snow", poly([[740, 480], [650, 578], [705, 568], [742, 605], [775, 562], [824, 578]])),
    s("ice", land([[0, 740], [240, 700], [560, 740], [900, 690]], 1210)),
    ...pine(90, 850, 330, "pine", "forest"), ...pine(800, 850, 370, "pine", "forest"), ...pine(200, 870, 230, "pine", "forest"), ...pine(700, 860, 240, "pine", "forest"),
    s("smoke", blob([[575, 560], [555, 490], [600, 430], [580, 360], [640, 330], [650, 400], [620, 460], [625, 520], [605, 565]])),
    s("red", rect(560, 560, 58, 110)), s("snow", rect(550, 545, 78, 26)),
    s("wood", rect(300, 700, 320, 230)), ...each(3, (i) => s("bark", rect(300, 740 + i * 66, 320, 26))), s("wood", poly([[300, 702], [460, 560], [620, 702]])),
    s("snow", poly([[245, 730], [460, 535], [675, 730], [645, 762], [460, 598], [275, 762]])), s("ice", poly([[460, 535], [675, 730], [645, 762], [460, 598]])),
    s("amber", ellipse(460, 664, 30)), s("glow", ellipse(460, 664, 17)),
    s("dark", rect(418, 780, 88, 150)), s("red", rect(430, 792, 64, 138)), s("glow", ellipse(462, 838, 17)),
    ...[330, 532].flatMap((x) => [s("dark", rect(x - 4, 772, 74, 84)), s("glow", rect(x + 6, 782, 25, 30)), s("amber", rect(x + 36, 782, 25, 30)), s("amber", rect(x + 6, 818, 25, 30)), s("glow", rect(x + 36, 818, 25, 30))]),
    s("snow", land([[0, 890], [240, 915], [460, 925], [700, 910], [900, 870]], 1210)), s("shade", poly([[430, 930], [495, 930], [560, 1040], [490, 1210], [300, 1210], [410, 1050]])), s("ice", land([[0, 1010], [160, 990], [330, 1070], [390, 1210]], 1210)), s("ice", poly([[900, 980], [760, 1000], [620, 1070], [560, 1210], [900, 1210]])),
    s("snow", ellipse(700, 1075, 78)), s("snow", ellipse(700, 965, 56)), s("snow", ellipse(700, 885, 40)), s("red", blob([[655, 915], [700, 928], [745, 915], [748, 938], [700, 950], [652, 938]])), s("dark", rect(668, 805, 64, 44)), s("dark", rect(650, 843, 100, 18)), s("amber", poly([[700, 882], [752, 892], [700, 902]])), s("dark", ellipse(700, 975, 9)), s("dark", ellipse(700, 1050, 10)),
    ...pine(120, 1160, 250, "pine", "forest"),
  ],
};

const maple = (x: number, y: number, r: number, turn: number, a: string, b: string): Shape[] => [
  s("bark", stroke([[x, y], polar(x, y, r * 0.75, turn + 180), polar(x, y, r * 1.1, turn + 188)], 13)),
  ...([[-128, 0.62], [128, 0.62], [-66, 0.9], [66, 0.9], [0, 1.08]] as const).flatMap(([t, k]) => [s(a, leaf(x, y, r * k, r * 0.72, turn + t)), s(b, halfLeaf(x, y, r * k, r * 0.72, turn + t))]),
];
const autumn: Scene = {
  w: 900, h: 1200,
  palette: { cream: "#fbf0dc", oat: "#f0dbb7", butter: "#f3cf77", gold: "#e3a63f", orange: "#e0813c", rust: "#b9552f", red: "#a83a35", wine: "#722c3a", olive: "#a3a55c", moss: "#6f7f47", bark: "#7d5239", acorn: "#c08c56", blue: "#a8bfc0" },
  shapes: [
    s("cream", rect(0, 0, 900, 1200)), s("oat", blob([[90, 160], [450, 60], [810, 180], [840, 620], [800, 1040], [450, 1140], [100, 1030], [60, 600]])),
    ...maple(300, 330, 230, -112, "orange", "rust"), ...maple(640, 560, 235, -52, "red", "wine"), ...maple(250, 850, 220, 150, "gold", "orange"), ...maple(690, 990, 170, 35, "butter", "gold"),
    ...([[690, 170, 215, 62, "olive", "moss"], [455, 620, 210, 205, "olive", "moss"], [470, 1080, 220, -78, "moss", "olive"], [120, 610, 170, -70, "butter", "olive"]] as const).flatMap(([x, y, l, t, a, b]) => twoTone(a, b, x, y, l, 105, t)),
    ...([[560, 260, 1, 20], [430, 760, 0.95, -30], [150, 1090, 0.9, 15], [820, 780, 0.9, 10], [105, 130, 0.85, -20]] as const).flatMap(([x, y, k, t]) => [s("bark", stroke([polar(x, y, 58 * k, t - 90), polar(x, y, 85 * k, t - 90), polar(x, y, 104 * k, t - 80)], 13)), s("acorn", ellipse(x, y, 44 * k, 58 * k, t)), s("butter", ellipse(...polar(x, y, 18 * k, t + 165), 10 * k, 26 * k, t)), s("bark", ellipse(...polar(x, y, 38 * k, t - 90), 56 * k, 30 * k, t))]),
    ...([[790, 330], [60, 420], [560, 880], [330, 560], [820, 60], [350, 1130]] as const).flatMap(([x, y]) => [s("red", ellipse(x, y, 28)), s("wine", ellipse(x + 38, y + 30, 25)), s("rust", ellipse(x - 14, y + 44, 24))]),
  ],
};

export const SCENES: Record<string, Scene> = {
  peony, posy, owl, "koi-pond": koiPond, lake, lavender, "lantern-tree": tree, castle, swans, balloon, rosette, waves, cabin, autumn,
};
