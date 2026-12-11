/**
 * Christmas wrapping papers. Keys are stored in surprises.wrapping; colours
 * are drawn by present-art.tsx. Order = the order new presents cycle through.
 */
export const CHRISTMAS_WRAPPINGS = [
  "burgundy_gold",
  "ivory_cranberry",
  "evergreen_plaid",
  "gold_foil",
  "kraft_sprig",
  "forest_stars",
  "snow_white",
  "cranberry_stripes",
] as const;

export type ChristmasWrapping = (typeof CHRISTMAS_WRAPPINGS)[number];

export const isChristmasWrapping = (value: string | null): value is ChristmasWrapping =>
  value !== null && (CHRISTMAS_WRAPPINGS as readonly string[]).includes(value);

type Paper = {
  /** Paper base and its shaded side. */
  paper: string;
  shade: string;
  ribbon: string;
  ribbonShade: string;
  /** Decoration drawn over the paper. */
  motif: "none" | "dots" | "plaid" | "sheen" | "fibre" | "stars" | "flakes" | "stripes";
  motifColor: string;
  /** A sprig of holly at the bow. */
  sprig?: boolean;
};

export const PAPERS: Record<ChristmasWrapping, Paper> = {
  burgundy_gold: {
    paper: "#6e1f2c",
    shade: "#561723",
    ribbon: "#d8b56d",
    ribbonShade: "#b48f4c",
    motif: "sheen",
    motifColor: "#8a3442",
  },
  ivory_cranberry: {
    paper: "#efe5d1",
    shade: "#d9cbb0",
    ribbon: "#8f2f3d",
    ribbonShade: "#6f2230",
    motif: "dots",
    motifColor: "#c9a45c",
  },
  evergreen_plaid: {
    paper: "#24402d",
    shade: "#1b3122",
    ribbon: "#efe5d1",
    ribbonShade: "#cdbf9f",
    motif: "plaid",
    motifColor: "#8f2f3d",
  },
  gold_foil: {
    paper: "#cda65e",
    shade: "#a9843f",
    ribbon: "#6e1f2c",
    ribbonShade: "#4f141f",
    motif: "sheen",
    motifColor: "#ecd394",
  },
  kraft_sprig: {
    paper: "#b58a5c",
    shade: "#94704a",
    ribbon: "#8f2f3d",
    ribbonShade: "#6f2230",
    motif: "fibre",
    motifColor: "#a37b4f",
    sprig: true,
  },
  forest_stars: {
    paper: "#1c3326",
    shade: "#14261b",
    ribbon: "#d8b56d",
    ribbonShade: "#b48f4c",
    motif: "stars",
    motifColor: "#d8b56d",
  },
  snow_white: {
    paper: "#f4f1ea",
    shade: "#dcd6ca",
    ribbon: "#27442f",
    ribbonShade: "#1b3122",
    motif: "flakes",
    motifColor: "#b9c3c2",
    sprig: true,
  },
  cranberry_stripes: {
    paper: "#8f2f3d",
    shade: "#74232f",
    ribbon: "#efe5d1",
    ribbonShade: "#cdbf9f",
    motif: "stripes",
    motifColor: "#a9495a",
  },
};
