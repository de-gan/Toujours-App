"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { saveNotifications } from "../actions";
import { NOTIFICATION_KEYS, type NotificationKey } from "../constants";
import { useSave } from "./use-save";

/** One switch per kind of news; each change saves at once. */
export function NotificationChoices({
  notifications,
  partnerName,
}: {
  notifications: Record<NotificationKey, boolean>;
  partnerName: string | null;
}) {
  const { t } = useI18n();
  const tn = t.settings.notifications;
  const [values, setValues] = useState(notifications);
  const { pending, save } = useSave();
  const name = partnerName ?? tn.partnerFallback;

  const toggle = (key: NotificationKey, on: boolean) => {
    const previous = values;
    const next = { ...values, [key]: on };
    setValues(next);
    save(() => saveNotifications(next), { onError: () => setValues(previous) });
  };

  return (
    <fieldset className="flex flex-col gap-4" disabled={pending}>
      <legend className="sr-only">{t.settings.sections.notifications}</legend>
      {NOTIFICATION_KEYS.map((key) => (
        <label
          key={key}
          // Surprises isn't in the iOS app. Its choice is still kept and saved with the others.
          data-native-hidden={key === "surprises" || undefined}
          className="flex min-h-11 cursor-pointer items-start gap-3"
        >
          <input
            type="checkbox"
            checked={values[key]}
            onChange={(event) => toggle(key, event.target.checked)}
            className="mt-1 size-4 accent-[var(--color-primary)]"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-ink">{tn.options[key].label}</span>
            <span className="text-caption text-ink-soft">{interpolate(tn.options[key].hint, { name })}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
