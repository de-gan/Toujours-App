import type { CapacitorConfig } from "@capacitor/cli";
import { KeyboardResize } from "@capacitor/keyboard";

/**
 * The iOS app: a native shell around the deployed site (docs/mobile/native-plan.md §11).
 * Read by `npx cap sync ios`, which copies it into the app, so nothing secret belongs here.
 *
 * For development, point it at a local server when syncing:
 *   CAPACITOR_SERVER_URL=http://localhost:3000 npx cap sync ios
 * and run a plain `npx cap sync ios` before building anything to distribute.
 */
const config: CapacitorConfig = {
  appId: "toujours.app",
  appName: "Toujours",
  // Only the page shown when the site can't be reached.
  webDir: "mobile/www",
  server: {
    url: process.env.CAPACITOR_SERVER_URL ?? "https://www.toujours.live",
    errorPath: "index.html",
  },
  ios: {
    // How the site knows it is in the app: src/lib/native/platform.ts reads exactly this shape.
    // Keep the version in step with MARKETING_VERSION in the Xcode project.
    appendUserAgent: "ToujoursApp/1.0 (iOS)",
    // The site handles the safe areas itself (viewport-fit=cover).
    contentInset: "never",
  },
  plugins: {
    // The site hides it once it is on screen (src/lib/native/native-shell.tsx); this is the longest it stays.
    SplashScreen: { launchShowDuration: 4000, launchFadeOutDuration: 250 },
    // SwiftUI makes room for the keyboard (ios/App/App/App.swift). The plugin's own resizing has no effect there.
    Keyboard: { resize: KeyboardResize.None },
    // Nothing is shown over the open app: its pages already update themselves.
    PushNotifications: { presentationOptions: [] },
  },
};

export default config;
