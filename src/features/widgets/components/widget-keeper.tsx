"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { safeNextPath } from "@/features/auth/paths";
import { useI18n } from "@/i18n/client";
import { clearWidgets, connectWidgets, onWidgetTap } from "@/lib/native/widgets";
import { makeWidgetKey } from "../actions";

/**
 * In the iOS app: lets the Home Screen widgets ask for this person's news by
 * themselves, and opens the page a tapped widget names. Does nothing in a browser.
 */
export function WidgetKeeper({ userId }: { userId: string }) {
  const { locale } = useI18n();
  const router = useRouter();

  useEffect(() => {
    const keep = () => {
      if (document.visibilityState !== "visible") return;
      void connectWidgets(userId, async () => {
        const made = await makeWidgetKey();
        return made.ok ? made.data.key : null;
      });
    };
    keep();
    document.addEventListener("visibilitychange", keep);
    return () => document.removeEventListener("visibilitychange", keep);
  }, [userId]);

  const open = useEffectEvent((path: string) => router.push(safeNextPath(`/${locale}${path === "/" ? "" : path}`, locale)));
  useEffect(() => onWidgetTap((path) => open(path)), []);
  return null;
}

/** On the sign-in page: nobody is signed in here, so the widgets show nobody's news. */
export function WidgetsSignedOut() {
  useEffect(() => void clearWidgets(), []);
  return null;
}
