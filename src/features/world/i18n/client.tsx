"use client";

/**
 * The world dictionary for Client Components, passed down once by the world
 * page (alongside the app's own <I18nProvider>). Read it with useWorldI18n().
 */
import { createContext, use, type ReactNode } from "react";
import type { WorldDictionary } from "./en";

const WorldI18nContext = createContext<WorldDictionary | null>(null);

export function WorldI18nProvider({ dictionary, children }: { dictionary: WorldDictionary; children: ReactNode }) {
  return <WorldI18nContext value={dictionary}>{children}</WorldI18nContext>;
}

export function useWorldI18n(): WorldDictionary {
  const value = use(WorldI18nContext);
  if (!value) throw new Error("useWorldI18n must be used inside <WorldI18nProvider>");
  return value;
}
