/** The watering can, upright and pouring (pixel art doesn't rotate: each is its own drawing). */
import { Pix, type Sprite } from "../pixel/pix";

const key: Sprite["key"] = { o: "ink1", d: "gold0", m: "gold1", b: "gold2", l: "gold3", h: "gold4" };

const UPRIGHT: Sprite = {
  key,
  rows: [
    ".....ooooo..........",
    "....obbbbbo.........",
    "...oboooooboo....oo.",
    "...oo.....obbo..olo.",
    "..obo.oooooobo.oho..",
    "..obo.olllhoboobo...",
    "..obooooooooooobo...",
    "...obollhbbbmoomo...",
    "...oobllhbbbmomo....",
    "....oblhbbbbmoo.....",
    "....oblhbbbmmo......",
    "....oblbbbbmmo......",
    "....obbbbbmmdo......",
    "....ommmmmdddo......",
    ".....ooooooooo......",
  ],
};

const POURING: Sprite = {
  key,
  rows: [
    ".........ooo........",
    ".......oobbbo.......",
    "......obbooobo......",
    ".....obo...obo......",
    "....obo.oooobo......",
    "....obooolhooo......",
    "....obolllhbboo.....",
    ".....oollhbbbmoo....",
    "......olhbbbbmmoo...",
    "......obhbbbmmdobo..",
    ".......obbbmmdoombo.",
    "........obmmdo..omho",
    ".........omdo....oho",
    "..........oo......oo",
  ],
};

const draw = (s: Sprite) => {
  const p = new Pix(20, 15);
  p.sprite(s, 0, 0);
  return p;
};

export const canArt = () => ({ upright: draw(UPRIGHT), pouring: draw(POURING) });
/** Where the water leaves the spout, from the can's top left. */
export const SPOUT = { x: 19, y: 14 } as const;
