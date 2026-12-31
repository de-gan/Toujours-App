"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { safeNextPath } from "@/features/auth/paths";
import { useI18n } from "@/i18n/client";
import { onPushTap } from "@/lib/native/push";
import { registerThisPhone } from "../client/register";

const AGAIN_AFTER = 12 * 3_600_000;
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * In the iOS app: keeps this iPhone registered (its address and time zone can
 * change), and opens the page a tapped notification names. Never asks for
 * permission: Settings does. Does nothing in a browser.
 */
export function PushPhone() {
  const { locale } = useI18n();
  const router = useRouter();

  useEffect(() => {
    let last = { at: 0, zone: "" };
    const register = () => {
      if (document.visibilityState !== "visible" || (Date.now() - last.at < AGAIN_AFTER && last.zone === zone())) return;
      last = { at: Date.now(), zone: zone() };
      void registerThisPhone();
    };
    register();
    document.addEventListener("visibilitychange", register);
    return () => document.removeEventListener("visibilitychange", register);
  }, []);

  // Only a page of ours, whatever the notification says.
  const open = useEffectEvent((path: unknown) => router.push(safeNextPath(path, locale)));
  useEffect(() => onPushTap((path) => open(path)), []);
  return null;
}
