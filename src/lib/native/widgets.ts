import type { AppPlugin } from "@capacitor/app";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import { shellFromUserAgent } from "./platform";

/** The app's own plugin (ios/App/App/WidgetBridge.swift). */
type WidgetBridgePlugin = {
  /** Whose key the widgets have, if any. */
  status: () => Promise<{ user: string | null }>;
  connect: (access: { url: string; publishableKey: string; key: string; user: string }) => Promise<void>;
  clear: () => Promise<void>;
};
type App = { bridge: WidgetBridgePlugin; app: AppPlugin };

let native: App | null = null;

/** Null in a browser, or in a version of the app from before the widgets. */
async function connect(): Promise<App | null> {
  if (native) return native;
  if (shellFromUserAgent(navigator.userAgent).kind === "web") return null;
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("WidgetBridge")) return null;
  const { App } = await import("@capacitor/app");
  return (native ??= { bridge: registerPlugin<WidgetBridgePlugin>("WidgetBridge"), app: App });
}

let connecting: Promise<void> | null = null;

/** Gives this iPhone's widgets a key of this person's, unless they have one. Asked twice at once, it makes one. */
export function connectWidgets(user: string, makeKey: () => Promise<string | null>): Promise<void> {
  return (connecting ??= give(user, makeKey)
    .catch(() => undefined)
    .finally(() => (connecting = null)));
}

async function give(user: string, makeKey: () => Promise<string | null>) {
  const app = await connect();
  if (!app || (await app.bridge.status()).user === user) return;
  // Someone else's news goes first, even if a new key can't be made now.
  await app.bridge.clear();
  const key = await makeKey();
  if (key) await app.bridge.connect({ ...requireSupabaseEnv(), key, user });
}

/** Signed out: the widgets forget everything. */
export async function clearWidgets(): Promise<void> {
  const app = await connect().catch(() => null);
  await app?.bridge.clear().catch(() => undefined);
}

let receiver: ((path: string) => void) | null = null;
let tapped: string | null = null;
let listening = false;

function deliver() {
  if (tapped === null || !receiver) return;
  const path = tapped;
  tapped = null;
  receiver(path);
}

/**
 * Calls back with the page a tapped widget names (toujours://open?path=/together),
 * also when the tap is what opened the app. One listener for good, like
 * onPushTap. Any app can open such a link: the path is checked before use.
 */
export function onWidgetTap(open: (path: string) => void): () => void {
  receiver = open;
  deliver();
  if (!listening) {
    listening = true;
    void connect()
      .then((app) =>
        app?.app.addListener("appUrlOpen", ({ url }) => {
          if (!URL.canParse(url)) return;
          const link = new URL(url);
          if (link.protocol !== "toujours:") return;
          tapped = link.searchParams.get("path") ?? "/";
          deliver();
        }),
      )
      .catch(() => void (listening = false));
  }
  return () => {
    if (receiver === open) receiver = null;
  };
}
