"use client";

import { useEffect } from "react";
import type { PluginListenerHandle } from "@capacitor/core";
import { shellFromUserAgent } from "./platform";

/**
 * Fits the iOS app's frame to the page: takes the launch screen away once the
 * page is up, and keeps the status bar's text readable on the theme chosen in
 * Settings, which may not be the phone's, and says when the keyboard is open.
 * Does nothing in a browser, which never downloads Capacitor's code.
 */
export function NativeShell() {
  useEffect(() => {
    if (shellFromUserAgent(navigator.userAgent).kind === "web") return;
    const root = document.documentElement;
    let observer: MutationObserver | null = null;
    const listeners: PluginListenerHandle[] = [];
    let gone = false;

    void (async () => {
      const [{ Capacitor, SystemBars, SystemBarsStyle }, { SplashScreen }, { Keyboard }] = await Promise.all([
        import("@capacitor/core"),
        import("@capacitor/splash-screen"),
        import("@capacitor/keyboard"),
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

      for (const added of [
        Keyboard.addListener("keyboardWillShow", () => void (root.dataset.keyboard = "open")),
        Keyboard.addListener("keyboardWillHide", () => delete root.dataset.keyboard),
      ]) {
        void added.then((listener) => (gone ? void listener.remove() : listeners.push(listener))).catch(() => undefined);
      }
    })();

    return () => {
      gone = true;
      observer?.disconnect();
      for (const listener of listeners) void listener.remove();
      delete root.dataset.keyboard;
    };
  }, []);
  return null;
}
