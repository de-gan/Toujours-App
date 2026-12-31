"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/choice";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { findCity, openLocationSettings, readLocationPermission, type LocationPermission } from "@/lib/native/city";
import { saveLocation } from "../actions";
import { readAutoCity, rememberAutoCity, toCity } from "../client/auto-city";

/** In the "Your city" dialog, in the iOS app only: let the iPhone find the city, and keep it up to date. */
export function IphoneCity({
  sharing,
  disabled,
  onSaved,
}: {
  sharing: boolean;
  disabled: boolean;
  onSaved: (message: string) => void;
}) {
  const { t, locale } = useI18n();
  const ti = t.together.distance.iphone;
  const [permission, setPermission] = useState<LocationPermission | null>(null);
  const [on, setOn] = useState(false);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read again on coming back from the iPhone's Settings.
  useEffect(() => {
    let current = true;
    const read = () => {
      if (document.visibilityState !== "visible") return;
      void readLocationPermission().then((next) => {
        if (!current) return;
        setPermission(next);
        setOn(readAutoCity() !== null);
      });
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", read);
    };
  }, []);

  const toggle = async (next: boolean) => {
    setError(null);
    if (!next) {
      rememberAutoCity(null);
      setOn(false);
      return;
    }
    setFinding(true);
    const found = await findCity(locale);
    if (found === "denied") setPermission("denied");
    else if (found === "failed") setError(ti.failed);
    else {
      const city = toCity(found);
      const result = await saveLocation({ ...city, sharing }).catch(() => null);
      if (result?.ok) {
        rememberAutoCity(city.label);
        setPermission("granted");
        setOn(true);
        onSaved(interpolate(ti.saved, { city: city.label }));
      } else setError(t.together.errors[result?.error ?? "failed"]);
    }
    setFinding(false);
  };

  if (permission === null) return null;
  return (
    <div className="flex flex-col items-start gap-3 border-b border-line pb-6">
      <Check
        label={ti.label}
        hint={ti.hint}
        checked={on && permission === "granted"}
        disabled={disabled || finding || permission === "denied"}
        onChange={(next) => void toggle(next)}
      />
      <div aria-live="polite" className="flex flex-col items-start gap-3 empty:hidden">
        {finding ? <p className="text-small text-ink-soft">{ti.finding}</p> : null}
        {error ? <p className="text-small text-danger">{error}</p> : null}
        {permission === "denied" ? (
          <>
            <p className="text-small text-ink-soft">{ti.denied}</p>
            <Button variant="secondary" size="sm" onClick={() => void openLocationSettings()}>
              {ti.openSettings}
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
