import type { PushNotificationsPlugin } from "@capacitor/push-notifications";
import { shellFromUserAgent } from "./platform";

/** What iOS says: not asked yet, refused, or allowed. */
export type PushPermission = "prompt" | "denied" | "granted";
export type PhoneAddress = { token: string; environment: "sandbox" | "production" };

/** The app's own plugin (ios/App/App/PushInfo.swift). */
type PushInfoPlugin = {
  /** Which of Apple's servers knows this build: Xcode's builds have their own. */
  environment: () => Promise<{ environment: PhoneAddress["environment"] }>;
  openSettings: () => Promise<void>;
};
type App = { push: PushNotificationsPlugin; info: PushInfoPlugin };

let app: App | null = null;

/** Null in a browser, or in a version of the app from before notifications. */
async function connect(): Promise<App | null> {
  if (app) return app;
  if (shellFromUserAgent(navigator.userAgent).kind === "web") return null;
  const { Capacitor, registerPlugin } = await import("@capacitor/core");
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PushNotifications") || !Capacitor.isPluginAvailable("PushInfo")) return null;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  return (app ??= { push: PushNotifications, info: registerPlugin<PushInfoPlugin>("PushInfo") });
}

const permission = (receive: string): PushPermission => (receive === "granted" || receive === "denied" ? receive : "prompt");

export async function readPushPermission(): Promise<PushPermission | null> {
  const native = await connect().catch(() => null);
  return native ? native.push.checkPermissions().then(({ receive }) => permission(receive), () => null) : null;
}

/** iOS asks once. After that, only its Settings can change the answer. */
export async function askForPush(): Promise<PushPermission | null> {
  const native = await connect().catch(() => null);
  return native ? native.push.requestPermissions().then(({ receive }) => permission(receive), () => null) : null;
}

export async function openPushSettings(): Promise<void> {
  const native = await connect().catch(() => null);
  await native?.info.openSettings().catch(() => undefined);
}

/** Where Apple reaches this iPhone. Only once allowed; null if Apple doesn't answer. */
export async function readPhoneAddress(): Promise<PhoneAddress | null> {
  const native = await connect().catch(() => null);
  if (!native) return null;
  let settle: (token: string | null) => void = () => undefined;
  const answer = new Promise<string | null>((resolve) => (settle = resolve));
  const timer = setTimeout(() => settle(null), 20_000);
  const listeners = await Promise.all([
    native.push.addListener("registration", ({ value }) => settle(value.toLowerCase())),
    native.push.addListener("registrationError", () => settle(null)),
  ]);
  try {
    const { environment } = await native.info.environment();
    await native.push.register();
    const token = await answer;
    return token ? { token, environment } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    for (const listener of listeners) void listener.remove();
  }
}

let receiver: ((path: unknown) => void) | null = null;
let tapped: { path: unknown } | null = null;
let listening = false;

function deliver() {
  if (!tapped || !receiver) return;
  const { path } = tapped;
  tapped = null;
  receiver(path);
}

/**
 * Calls back with the page a tapped notification names, also when the tap is
 * what opened the app. One listener for good: iOS gives a tap once, and one
 * removed as it arrives would lose it. A tap nobody is there for waits (say,
 * until the person has signed in).
 */
export function onPushTap(open: (path: unknown) => void): () => void {
  receiver = open;
  deliver();
  if (!listening) {
    listening = true;
    void connect()
      .then((native) =>
        native?.push.addListener("pushNotificationActionPerformed", ({ actionId, notification }) => {
          if (actionId !== "tap") return;
          tapped = { path: (notification.data as { path?: unknown } | undefined)?.path };
          deliver();
        }),
      )
      .catch(() => void (listening = false));
  }
  return () => {
    if (receiver === open) receiver = null;
  };
}
