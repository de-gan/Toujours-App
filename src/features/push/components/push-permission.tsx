"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { askForPush, openPushSettings, readPushPermission, type PushPermission as Permission } from "@/lib/native/push";
import { registerThisPhone } from "../client/register";

/** Above the choices: whether this iPhone may show notifications, and the way to allow it. In a browser, where they arrive. */
export function PushPermission() {
  const { t } = useI18n();
  const tp = t.settings.notifications.phone;
  const [permission, setPermission] = useState<Permission | null>(null);
  const [asking, setAsking] = useState(false);

  // Read again on coming back from the iPhone's Settings.
  useEffect(() => {
    let current = true;
    const read = () => {
      if (document.visibilityState === "visible") void readPushPermission().then((next) => current && setPermission(next));
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", read);
    };
  }, []);

  const ask = async () => {
    setAsking(true);
    const next = await askForPush();
    setPermission(next);
    if (next === "granted") {
      if (await registerThisPhone()) toast.success(tp.allowed);
      else toast.error(t.settings.errors.failed);
    }
    setAsking(false);
  };

  return (
    <div className="flex max-w-measure flex-col items-start gap-3">
      <p className="text-small text-ink-soft">{permission === null ? tp.elsewhere : tp[permission]}</p>
      {permission === "prompt" ? <Button onClick={() => void ask()} disabled={asking}>{tp.allow}</Button> : null}
      {permission === "denied" ? <Button variant="secondary" onClick={() => void openPushSettings()}>{tp.openSettings}</Button> : null}
    </div>
  );
}
