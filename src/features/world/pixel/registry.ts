/**
 * Our Little World in pixel art: the one place that knows where art lives
 * (docs/PIXEL_ART_STYLE_GUIDE.md §16).
 *
 * Every hand-finished sprite is reached through here, by category and id.
 * Components never import a generated module or name a file. Each category
 * is its own chunk, loaded when a scene asks for it.
 */
import { CATEGORIES, type Category } from "./core";
import type { SpriteAsset } from "./asset";
import { LOADERS } from "./sprites/loaders.gen";

const none = async () => ({ SPRITES: {} as Record<string, SpriteAsset> });
const loader = (c: Category) => LOADERS[c] ?? none;

/** The assets a scene loaded: look one up by category and id. */
export class AssetBook {
  private readonly byCategory: Partial<Record<Category, Record<string, SpriteAsset>>>;

  constructor(byCategory: Partial<Record<Category, Record<string, SpriteAsset>>>) {
    this.byCategory = byCategory;
  }

  /** The drawn asset, or null when it isn't drawn yet (the scene then uses its generated stand-in). */
  get(category: Category, id: string): SpriteAsset | null {
    return this.byCategory[category]?.[id] ?? null;
  }

  /** Every loaded asset, for review pages. */
  all(): SpriteAsset[] {
    return Object.values(this.byCategory).flatMap((m) => Object.values(m ?? {}));
  }

  has(category: Category) {
    return category in this.byCategory;
  }
}

const cache = new Map<Category, Promise<Record<string, SpriteAsset>>>();

/** Load the categories a scene needs (each once per page), as one book. */
export async function loadAssets(categories: readonly Category[]): Promise<AssetBook> {
  const entries = await Promise.all(
    categories.map(async (c) => {
      let p = cache.get(c);
      if (!p) {
        p = loader(c)().then((m) => m.SPRITES as Record<string, SpriteAsset>);
        cache.set(c, p);
      }
      return [c, await p] as const;
    }),
  );
  return new AssetBook(Object.fromEntries(entries));
}

/** Every category, for the asset review page. */
export const loadAllAssets = () => loadAssets(CATEGORIES);
