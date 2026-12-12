"use client";

import { useServerInsertedHTML } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { THEME_COOKIE } from "@/features/settings/constants";

const pattern = `(?:^|; )${THEME_COOKIE}=(light|dark)(?:;|$)`;

/** The same as applyTheme, as a string to run before React loads. */
const inline = `try{var m=document.cookie.match(new RegExp(${JSON.stringify(pattern)}));if(m)document.documentElement.dataset.theme=m[1]}catch(e){}`;

/** Sets `data-theme` on <html> from the cookie Settings writes (light or dark; otherwise the OS decides). */
function applyTheme() {
  try {
    const match = document.cookie.match(new RegExp(pattern));
    if (match) document.documentElement.dataset.theme = match[1];
  } catch {
    // Cookies unavailable: the OS preference applies.
  }
}

/**
 * Applies the theme chosen on this device before the first paint.
 *
 * The script goes only into the HTML the server sends (useServerInsertedHTML),
 * never into React's tree: a <script> React has to create in the browser is
 * never run and React warns about it, which happened whenever the [lang]
 * layout was rebuilt (switching language). That rebuild also clears <html>'s
 * attributes, so the theme is set again when this mounts.
 */
export function ThemeScript() {
  const sent = useRef(false);
  useServerInsertedHTML(() => {
    if (sent.current) return null;
    sent.current = true;
    return <script id="theme" dangerouslySetInnerHTML={{ __html: inline }} />;
  });
  useLayoutEffect(applyTheme, []);
  return null;
}
