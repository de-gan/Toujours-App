import { shellFromUserAgent } from "./platform";

/** A city as the iPhone finds it: its centre, never where the phone is. */
export type FoundCity = { name: string; country: string; latitude: number; longitude: number; timezone: string };
export type LocationPermission = "prompt" | "denied" | "granted";

type CityFinderPlugin = {
  status: () => Promise<{ permission: LocationPermission }>;
  find: (options: { locale: string }) => Promise<FoundCity>;
  openSettings: () => Promise<void>;
};

let plugin: { finder: CityFinderPlugin } | null = null;

/** The app's own plugin (ios/App/App/CityFinder.swift). Wrapped: a promise must not resolve to a plugin itself. */
async function connect(): Promise<{ finder: CityFinderPlugin } | null> {
  if (plugin) return plugin;
  if (shellFromUserAgent(navigator.userAgent).kind === "web") return null;
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("CityFinder")) return null;
  return (plugin ??= { finder: registerPlugin<CityFinderPlugin>("CityFinder") });
}

/** Null where a city can only be chosen by hand: a browser, or an older version of the app. */
export async function readLocationPermission(): Promise<LocationPermission | null> {
  const app = await connect().catch(() => null);
  return app ? app.finder.status().then(({ permission }) => permission, () => null) : null;
}

let finding: Promise<FoundCity | "denied" | "failed"> | null = null;

/** The city this iPhone is in. Asks for permission the first time. Asked twice at once, it looks once. */
export function findCity(locale: string): Promise<FoundCity | "denied" | "failed"> {
  return (finding ??= look(locale).finally(() => (finding = null)));
}

async function look(locale: string): Promise<FoundCity | "denied" | "failed"> {
  const app = await connect().catch(() => null);
  if (!app) return "failed";
  return app.finder.find({ locale }).catch((error: { code?: string }) => (error.code === "denied" ? "denied" : "failed"));
}

export async function openLocationSettings(): Promise<void> {
  const app = await connect().catch(() => null);
  await app?.finder.openSettings().catch(() => undefined);
}
