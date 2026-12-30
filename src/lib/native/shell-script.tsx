"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { APP_USER_AGENT, shellFromUserAgent } from "./platform";

/** The same as applyShell, as a string to run before React loads. */
const inline = `if(new RegExp(${JSON.stringify(APP_USER_AGENT)}).test(navigator.userAgent))document.documentElement.dataset.shell="ios"`;

function applyShell() {
  const shell = shellFromUserAgent(navigator.userAgent);
  if (shell.kind !== "web") document.documentElement.dataset.shell = shell.kind;
}

/**
 * Sets `data-shell="ios"` on <html> before the first paint in the iOS app.
 * The navigation is prerendered, the same for everyone, so what the app leaves
 * out carries `data-native-hidden` and is hidden by globals.css, with no flash.
 *
 * Sent and re-applied the way ThemeScript is, for the reasons given there.
 */
export function ShellScript() {
  const sent = useRef(false);
  useServerInsertedHTML(() => {
    if (sent.current) return null;
    sent.current = true;
    return <script id="shell" dangerouslySetInnerHTML={{ __html: inline }} />;
  });
  useLayoutEffect(applyShell, []);
  return null;
}
