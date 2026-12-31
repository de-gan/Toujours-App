"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useI18n } from "@/i18n/client";
import { findCity, readLocationPermission } from "@/lib/native/city";
import { keepCity } from "../actions";
import { readAutoCity, rememberAutoCity, setAutoCityOwner, toCity } from "../client/auto-city";

const AGAIN_AFTER = 30 * 60_000;

/**
 * In the iOS app, for someone who chose to use their iPhone's location: looks
 * up the city when Toujours is opened, and saves it if it is another one.
 * Never asks for permission, never runs in the background, says nothing if it
 * can't tell: the last city stays.
 */
export function CityKeeper({ userId }: { userId: string }) {
  const { locale } = useI18n();
  const router = useRouter();

  useEffect(() => {
    setAutoCityOwner(userId);
    let at = 0;
    const look = async () => {
      if (document.visibilityState !== "visible" || Date.now() - at < AGAIN_AFTER || !readAutoCity()) return;
      at = Date.now();
      if ((await readLocationPermission()) !== "granted") return;
      const found = await findCity(locale);
      const auto = readAutoCity();
      if (typeof found === "string" || !auto) return;
      const city = toCity(found);
      if (city.label === auto.label) return;
      const result = await keepCity(city).catch(() => null);
      if (result?.ok) {
        rememberAutoCity(city.label);
        router.refresh();
      } else if (result?.error === "notFound") {
        // They removed their city, here or elsewhere.
        rememberAutoCity(null);
      }
    };
    void look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [userId, locale, router]);
  return null;
}
