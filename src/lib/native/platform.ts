/**
 * Which shell Toujours is running in: a browser, or the iOS app.
 *
 * The app adds `ToujoursApp/<version> (iOS)` to the web view's user agent.
 * Anyone can send that text, so it decides presentation only, never access:
 * RLS and the membership checks are the same everywhere.
 *
 * Features ask for a capability, not for the platform. Pure functions, shared
 * by the proxy, server code, the browser and the unit tests.
 */
export type Shell = { kind: "web" } | { kind: "ios"; version: string };

export type ShellCapabilities = {
  /**
   * The Surprises section, and presents wherever they are mentioned. The first
   * iOS release leaves it out; it comes back only with a new version of the
   * app, checked here against `shell.version` (docs/mobile/native-plan.md §10.1).
   */
  surprises: boolean;
};

/** The part of the user agent the app adds, as a pattern both sides can use. */
export const APP_USER_AGENT = String.raw`\bToujoursApp/(\d+(?:\.\d+)*) \(iOS\)`;

export function shellFromUserAgent(userAgent: string | null | undefined): Shell {
  const version = userAgent?.match(new RegExp(APP_USER_AGENT))?.[1];
  return version ? { kind: "ios", version } : { kind: "web" };
}

export function shellCapabilities(shell: Shell): ShellCapabilities {
  return { surprises: shell.kind === "web" };
}
