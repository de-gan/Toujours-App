"use client";

import { useLayoutEffect } from "react";

/**
 * While the tree is on screen, a phone's page holds still: no scrolling and no
 * rubber band in any direction (globals.css, `data-still`). An effect, not a
 * `:has()` rule, because a page kept in the background must not hold others.
 */
export function useStillPage() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    window.scrollTo(0, 0);
    root.dataset.still = "";
    return () => {
      delete root.dataset.still;
    };
  }, []);
}
