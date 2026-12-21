import "server-only";

/**
 * The world dictionary, loaded only where the world is shown (decision W-7):
 * other pages don't carry it. World pages pass it to <WorldI18nProvider>.
 */
import type { Locale } from "@/i18n/config";
import { getI18n } from "@/i18n/server";
import type { WorldDictionary } from "./en";

const dictionaries: Record<Locale, () => Promise<WorldDictionary>> = {
  en: () => import("./en").then((m) => m.default),
  fr: () => import("./fr").then((m) => m.default),
};

export async function getWorldDictionary(locale: Locale): Promise<WorldDictionary> {
  return dictionaries[locale]();
}

/** The page's locale with both dictionaries: the app's and the world's. */
export async function getWorldI18n() {
  const { locale, t } = await getI18n();
  return { locale, t, w: await getWorldDictionary(locale) };
}
