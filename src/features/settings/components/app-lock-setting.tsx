"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check } from "@/components/ui/choice";
import { useI18n } from "@/i18n/client";
import { readAppLock, setAppLock, type LockStatus } from "@/lib/native/app-lock";
import { SettingsGroup } from "./settings-group";

/** The Face ID lock: a group of its own, only in the iOS app. Kept on that iPhone, never on the server. */
export function AppLockSetting() {
  const { t } = useI18n();
  const tl = t.settings.lock;
  const [status, setStatus] = useState<LockStatus | null>(null);
  const [asking, setAsking] = useState(false);

  // Read again on coming back: a passcode may have been set in the iPhone's Settings meanwhile.
  useEffect(() => {
    let current = true;
    const read = () => {
      if (document.visibilityState === "visible") void readAppLock().then((next) => current && setStatus(next));
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", read);
    };
  }, []);

  if (!status) return null;

  const change = async (on: boolean) => {
    setAsking(true);
    const done = await setAppLock(on);
    setAsking(false);
    if (done) setStatus({ ...status, on });
    else toast.error(tl.unchanged);
  };

  return (
    <SettingsGroup id="settings-lock" title={tl.title}>
      <Check
        label={tl.labels[status.method]}
        hint={status.method === "none" ? tl.noPasscode : tl.hint}
        checked={status.on}
        disabled={asking || (status.method === "none" && !status.on)}
        onChange={(on) => void change(on)}
      />
    </SettingsGroup>
  );
}
