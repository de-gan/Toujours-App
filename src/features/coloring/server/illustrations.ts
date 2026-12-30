import "server-only";
import type { IllustrationId } from "../constants";
import type { Page } from "../geometry";

/** One illustration's drawing. Each is a file of its own, read only when someone colours it. */
export async function loadIllustration(id: IllustrationId): Promise<Page> {
  const file = (await import(`../illustrations/data/${id}.json`)) as { default: Page };
  return file.default;
}
