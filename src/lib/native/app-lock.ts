import { shellFromUserAgent } from "./platform";

/** How the iPhone knows its owner; "none" without a passcode, when it can't lock. */
export type LockMethod = "face" | "touch" | "passcode" | "none";
export type LockStatus = { on: boolean; method: LockMethod };

type AppLockPlugin = {
  status: () => Promise<LockStatus>;
  set: (options: { on: boolean }) => Promise<{ done: boolean; on: boolean }>;
};

let plugin: { lock: AppLockPlugin } | null = null;

/** The app's own plugin (ios/App/App/AppLock.swift). Wrapped: a promise must not resolve to a plugin itself. */
async function connect(): Promise<{ lock: AppLockPlugin } | null> {
  if (plugin) return plugin;
  if (shellFromUserAgent(navigator.userAgent).kind === "web") return null;
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("AppLock")) return null;
  return (plugin ??= { lock: registerPlugin<AppLockPlugin>("AppLock") });
}

/** Null where there is no such lock: a browser, or an older version of the app. */
export async function readAppLock(): Promise<LockStatus | null> {
  const app = await connect().catch(() => null);
  return app ? app.lock.status().catch(() => null) : null;
}

/** Asks for Face ID, then turns the lock on or off. Says whether it did. */
export async function setAppLock(on: boolean): Promise<boolean> {
  const app = await connect().catch(() => null);
  return app ? app.lock.set({ on }).then(({ done }) => done, () => false) : false;
}
