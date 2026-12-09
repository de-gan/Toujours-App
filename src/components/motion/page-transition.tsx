"use client";

/**
 * Gentle page transition, used by app/[lang]/(space)/template.tsx, which
 * re-mounts on every navigation.
 *
 * The first, server-rendered page is never hidden: content is visible before
 * JavaScript loads. Only client-side navigations animate in.
 */
import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { duration, ease } from "@/lib/motion";

let hasHydrated = false;

export function PageTransition({ children }: { children: ReactNode }) {
  // Decided once per mount: false for the very first render (SSR + hydration).
  const [animate] = useState(() => hasHydrated);

  useEffect(() => {
    hasHydrated = true;
  }, []);

  return (
    <motion.div
      initial={animate ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.page, ease: ease.outSoft }}
    >
      {children}
    </motion.div>
  );
}
