/**
 * How each plant and decoration is drawn: its form, its colours and the box
 * it is drawn in (scene units, the foot at the bottom centre). The drawing
 * code (plants.tsx, decor.tsx) is shared by many species; this table is
 * where a species gets its own look. One light (upper left), one palette:
 * the garden colours of the spec, adapted.
 *
 * Only type imports: the unit tests check every id has a look.
 */
import type { DecorId, DiscoveryId, SpeciesId } from "../constants";

export type PlantForm = "tulip" | "rose" | "lotus" | "lavender" | "daisy" | "sunflower" | "hydrangea" | "camellia" | "cherry";

/** A flower's colours: body, shade (away from the light), light (towards it). */
export type Petal = { body: string; shade: string; light: string };

export type PlantLook = {
  form: PlantForm;
  petal: Petal;
  /** Glows softly after dark once it blooms. */
  glows: boolean;
  /** Where its flowers are, above the foot, at full bloom (for the night glow). */
  bloomHeight: number;
};

const petal = (body: string, shade: string, light: string): Petal => ({ body, shade, light });

export const PLANT_LOOKS: Record<SpeciesId, PlantLook> = {
  "tulip-red": { form: "tulip", petal: petal("#c9473f", "#9c3029", "#e9776b"), glows: false, bloomHeight: 78 },
  "tulip-pink": { form: "tulip", petal: petal("#e58fa3", "#c76b82", "#f6bccb"), glows: false, bloomHeight: 78 },
  "tulip-yellow": { form: "tulip", petal: petal("#ecc24c", "#c99a2b", "#f8e08c"), glows: false, bloomHeight: 78 },
  "tulip-white": { form: "tulip", petal: petal("#f4efe3", "#d6cdb8", "#ffffff"), glows: true, bloomHeight: 78 },
  "tulip-purple": { form: "tulip", petal: petal("#7b4f98", "#5a3574", "#a37ac0"), glows: false, bloomHeight: 78 },
  daisy: { form: "daisy", petal: petal("#f7f3ea", "#d9d2c2", "#ffffff"), glows: false, bloomHeight: 52 },
  lavender: { form: "lavender", petal: petal("#9a85c8", "#76619f", "#bcaee0"), glows: false, bloomHeight: 70 },
  sunflower: { form: "sunflower", petal: petal("#f0b93a", "#d4952a", "#f8d670"), glows: false, bloomHeight: 112 },
  hydrangea: { form: "hydrangea", petal: petal("#93a8da", "#6f84bb", "#bccbec"), glows: false, bloomHeight: 52 },
  "rose-white": { form: "rose", petal: petal("#f4eee4", "#d8cdbb", "#ffffff"), glows: true, bloomHeight: 66 },
  "rose-blue": { form: "rose", petal: petal("#5f80c6", "#3f5d9e", "#93aee6"), glows: true, bloomHeight: 66 },
  "lotus-white": { form: "lotus", petal: petal("#f6f1e8", "#dcd2c2", "#ffffff"), glows: true, bloomHeight: 28 },
  "lotus-pink": { form: "lotus", petal: petal("#eea3b6", "#d07893", "#f9cfda"), glows: true, bloomHeight: 28 },
  camellia: { form: "camellia", petal: petal("#c84f64", "#9e3449", "#e47f90"), glows: false, bloomHeight: 70 },
  "cherry-tree": { form: "cherry", petal: petal("#f3bccb", "#e294ab", "#fde3ea"), glows: false, bloomHeight: 170 },
};

/** Greens shared by every plant, so the garden reads as one planting. */
export const LEAF = {
  dark: "#47664a",
  body: "#638a55",
  light: "#8db270",
  stem: "#5a7f4b",
} as const;

/** Each decoration's drawing box: width and height in scene units, the foot at the bottom centre. */
export const DECOR_BOX: Record<DecorId, { width: number; height: number }> = {
  "bench-garden": { width: 104, height: 64 },
  "bench-carved": { width: 108, height: 72 },
  "swing-oak": { width: 70, height: 152 },
  "lantern-brass": { width: 36, height: 96 },
  "lantern-paper": { width: 54, height: 104 },
  "fountain-stone": { width: 104, height: 112 },
  "arch-roses": { width: 108, height: 156 },
  "stones-mossy": { width: 96, height: 30 },
  "birdhouse-cottage": { width: 44, height: 100 },
  "statue-hare": { width: 54, height: 64 },
  "fence-picket": { width: 176, height: 56 },
  "pond-lilypads": { width: 88, height: 28 },
  "pond-footbridge": { width: 120, height: 48 },
  "table-bistro": { width: 76, height: 62 },
  "chair-wicker": { width: 56, height: 66 },
};

/** Decorations that give light after dark, and where the light is (above the foot). */
export const DECOR_LIGHTS: Partial<Record<DecorId, { y: number; radius: number }>> = {
  "lantern-brass": { y: 80, radius: 70 },
  "lantern-paper": { y: 78, radius: 76 },
};

/** Night-only discoveries glow on their own. */
export const DISCOVERY_SIZE: Record<DiscoveryId, number> = {
  "four-leaf-clover": 34,
  "robin-feather": 38,
  "snail-shell": 34,
  "blue-butterfly": 40,
  "golden-acorn": 30,
  "message-bottle": 46,
  "rare-seed": 34,
  "shooting-star": 70,
  "moon-moth": 42,
  "fairy-ring": 46,
  "glow-mushroom": 36,
  "firefly-jar": 38,
  moonstone: 30,
  "heart-leaf": 34,
  dragonfly: 34,
  "star-chart": 44,
  meteorite: 36,
};

/** Cottage paints: shutters and door, each with its shaded side. */
export const COTTAGE_PAINTS: Record<import("../constants").CottageColourId | "original", { shutter: string; shutterShade: string; door: string; doorShade: string }> = {
  original: { shutter: "#6f8a73", shutterShade: "#5c7660", door: "#7d5034", doorShade: "#6a4329" },
  "cottage-sky": { shutter: "#7d9fbd", shutterShade: "#68899f", door: "#5f7f9c", doorShade: "#4e6b85" },
  "cottage-rose": { shutter: "#c48d93", shutterShade: "#a8777d", door: "#9b5f63", doorShade: "#844f53" },
  "cottage-honey": { shutter: "#d2ab5a", shutterShade: "#b8924a", door: "#8a6235", doorShade: "#75532c" },
  "cottage-plum": { shutter: "#7a5a7c", shutterShade: "#664a68", door: "#e6d8b8", doorShade: "#cdbd9c" },
};
