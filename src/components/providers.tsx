"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { ease, duration } from "@/lib/motion";

/**
 * App-wide client providers.
 * - MotionConfig: shared easing, and honours the OS reduced-motion setting.
 * - Toaster: notifications styled with the Toujours tokens.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: ease.outSoft, duration: duration.base }}>
      {children}
      <Toaster
        position="top-center"
        gap={8}
        // Clear of the clock in the iOS app, where the page runs to the top of the screen.
        mobileOffset={{ top: "calc(1rem + env(safe-area-inset-top))" }}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast:
              "flex w-full items-center gap-3 rounded-control bg-ink px-5 py-3.5 text-small font-medium text-paper shadow-float",
            title: "font-medium",
            description: "text-paper/80",
            actionButton: "ml-auto px-2 py-1 font-semibold text-paper underline underline-offset-4",
            error: "bg-wine text-on-wine",
          },
        }}
      />
    </MotionConfig>
  );
}
