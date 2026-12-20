/**
 * The furnishings' materials: each curated swatch as a main colour, a shade
 * (the side away from the light, upper left) and a light edge. Pieces are
 * drawn in their parts' colours (art/house/furniture.tsx), never filtered,
 * so every swatch reads as the material it is. Which swatches exist and
 * which are open is the database's (world_swatches).
 */
import type { FurnishingId, MaterialPart, SwatchId } from "../../constants";

export type Swatch = { main: string; shade: string; light: string };

export const SWATCHES: Record<SwatchId, Swatch> = {
  // wood
  oak: { main: "#a87a4c", shade: "#8c633b", light: "#c39566" },
  "honey-pine": { main: "#c99a5b", shade: "#ad8045", light: "#ddb47a" },
  walnut: { main: "#6e4c33", shade: "#573a26", light: "#8a6447" },
  "limed-ash": { main: "#d6c8ac", shade: "#bfb091", light: "#e8dcc4" },
  ebony: { main: "#3b3330", shade: "#2a2422", light: "#544a45" },
  // fabric
  oat: { main: "#d8c9a8", shade: "#c2b290", light: "#e8dcc0" },
  rose: { main: "#d9a3a4", shade: "#c38c8d", light: "#ecd2cd" },
  moss: { main: "#6f8a5c", shade: "#5c7549", light: "#a9be98" },
  cornflower: { main: "#8fa8c8", shade: "#7891b3", light: "#b9cbe0" },
  mustard: { main: "#d3a446", shade: "#b98b34", light: "#e6c278" },
  midnight: { main: "#34406b", shade: "#283358", light: "#5a6694" },
  plum: { main: "#7d5476", shade: "#684462", light: "#b892ad" },
  starlight: { main: "#2c3a63", shade: "#202b50", light: "#d8bb76" },
  // paint
  cream: { main: "#ece3cf", shade: "#d8cdb4", light: "#f6f0e2" },
  sage: { main: "#a9be98", shade: "#93a983", light: "#c4d4b6" },
  "duck-egg": { main: "#b7cfc9", shade: "#9fbab3", light: "#d2e2dd" },
  blush: { main: "#e2bdb2", shade: "#cda69a", light: "#f0d6cd" },
  charcoal: { main: "#4b4a4c", shade: "#3a393b", light: "#69686a" },
  twilight: { main: "#6566a5", shade: "#53548f", light: "#8e8fc4" },
  // metal
  brass: { main: "#c49a4a", shade: "#a47d36", light: "#e0bd72" },
  iron: { main: "#3f3e42", shade: "#2e2d31", light: "#5c5b60" },
  copper: { main: "#c07148", shade: "#9f5a37", light: "#dd9a72" },
  // ceramic
  white: { main: "#f4f1ea", shade: "#ddd7cb", light: "#ffffff" },
  celadon: { main: "#a9c4b0", shade: "#90ad98", light: "#c8dccd" },
  cobalt: { main: "#4b67a8", shade: "#3b548e", light: "#7d95c8" },
  terracotta: { main: "#c0714f", shade: "#a55c3e", light: "#d8936f" },
};

/** Each piece as it comes: its parts' swatches before you choose others. */
export const DEFAULT_MATERIALS: Record<FurnishingId, Partial<Record<MaterialPart, SwatchId>>> = {
  "settee-linen": { primary: "oat", secondary: "oak" },
  "sofa-camelback": { primary: "moss", secondary: "walnut" },
  "sofa-chesterfield": { primary: "plum", secondary: "walnut" },
  "armchair-wingback": { primary: "oat", secondary: "walnut" },
  "armchair-cane": { primary: "honey-pine", secondary: "oat" },
  "table-coffee": { primary: "oak" },
  "table-side": { primary: "walnut" },
  "bookshelf-tall": { primary: "walnut" },
  "cabinet-record": { primary: "walnut", secondary: "brass" },
  "lamp-floor": { primary: "brass", secondary: "oat" },
  "rug-braided": { primary: "rose", secondary: "oat" },
  "rug-runner": { primary: "cornflower", secondary: "oat" },
  "lamp-sconce": { primary: "brass" },
  "painting-meadow": { primary: "oak" },
  "painting-still-life": { primary: "walnut" },
  "mirror-gilt": { primary: "brass" },
  "clock-wall": { primary: "walnut" },
  "table-farmhouse": { primary: "honey-pine", secondary: "oat" },
  "table-bistro": { primary: "sage" },
  "chair-ladderback": { primary: "honey-pine", secondary: "oat" },
  "chair-spindle": { primary: "duck-egg" },
  "dresser-painted": { primary: "sage", secondary: "white" },
  "cabinet-kitchen": { primary: "cream", secondary: "oak" },
  "shelf-wall": { primary: "oak" },
  "plate-rack": { primary: "honey-pine", secondary: "white" },
  "rail-copper": { primary: "copper" },
  "trolley-herbs": { primary: "iron", secondary: "terracotta" },
  "bed-brass": { primary: "brass", secondary: "oat" },
  "bed-carved": { primary: "oak", secondary: "cornflower" },
  "bedside-table": { primary: "oak" },
  "dresser-chest": { primary: "honey-pine", secondary: "brass" },
  "wardrobe-painted": { primary: "duck-egg", secondary: "brass" },
  "rug-sheepskin": { primary: "oat" },
  "chest-blanket": { primary: "oak", secondary: "rose" },
  "curtains-linen": { primary: "oat" },
  "curtains-velvet": { primary: "midnight", secondary: "brass" },
  "vase-ceramic": { primary: "celadon" },
  "vase-bud": { primary: "white" },
  candles: { primary: "brass" },
  "books-stack": { primary: "rose" },
  "clock-mantel": { primary: "walnut" },
  "lamp-table": { primary: "celadon", secondary: "oat" },
  teapot: { primary: "cobalt" },
  "bowl-fruit": { primary: "white" },
  "table-setting": { primary: "white" },
  kettle: { primary: "copper" },
  canisters: { primary: "white" },
  "plant-trailing": { primary: "terracotta" },
  "plant-fern": { primary: "celadon" },
  "plant-olive": { primary: "terracotta" },
  "wreath-winter": {},
  "garland-summer": { primary: "rose" },
  "lantern-star": { primary: "brass" },
  "frame-butterfly": { primary: "oak" },
  "jar-fireflies": {},
  "music-box": { primary: "walnut" },
  "jug-stoneware": { primary: "terracotta" },
  "vase-crystal": {},
  "bowl-floating": { primary: "white" },
  "board-notes": { primary: "oak" },
};

/** A piece's colours: what you chose for each part, or what it came in. */
export function pieceColours(
  type: FurnishingId,
  chosen: Partial<Record<MaterialPart, SwatchId>>,
): { primary: Swatch; secondary: Swatch } {
  const d = DEFAULT_MATERIALS[type];
  const primary = SWATCHES[chosen.primary ?? d.primary ?? "oak"];
  const secondary = SWATCHES[chosen.secondary ?? d.secondary ?? d.primary ?? "oak"];
  return { primary, secondary };
}
