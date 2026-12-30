"use client";

import { useEffect } from "react";
import { shellFromUserAgent } from "./platform";

/**
 * Fits the iOS app's frame to the page: takes the launch screen away once the
 * page is up, and keeps the status bar's text readable on the theme chosen in
 * Settings, which may not be the phone's. Does nothing in a browser, which
 * never downloads Capacitor's code.
 */
export function NativeShell() {
  useEffect(() => {
    if (shellFromUserAgent(navigator.userAgent).kind === "web") return;
    const root = document.documentElement;
    let observer: MutationObserver | null = null;
    let gone = false;

    void (async () => {
      const [{ Capacitor, SystemBars, SystemBarsStyle }, { SplashScreen }] = await Promise.all([
        import("@capacitor/core"),
        import("@capacitor/splash-screen"),
      ]);
      // The user agent alone proves nothing: without the app there is no bridge to call.
      if (gone || !Capacitor.isNativePlatform()) return;

      const matchTheme = () => {
        const { theme } = root.dataset;
        // Capacitor names the style after the background it suits.
        const style =
          theme === "dark" ? SystemBarsStyle.Dark : theme === "light" ? SystemBarsStyle.Light : SystemBarsStyle.Default;
        void SystemBars.setStyle({ style }).catch(() => undefined);
      };
      matchTheme();
      observer = new MutationObserver(matchTheme);
      observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
      void SplashScreen.hide().catch(() => undefined);
    })();

    return () => {
      gone = true;
      observer?.disconnect();
    };
  }, []);
  return null;
}
