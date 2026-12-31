"use client";

import { useState } from "react";
import { Check } from "@/components/ui/choice";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { saveNotifications, saveReminderTime } from "../actions";
import { NEWS_KEYS, REMINDER_KEYS, type NotificationKey } from "../constants";
import { useSave } from "./use-save";

/** One switch per kind of news and per reminder, and the reminders' time. Each change saves at once. */
export function NotificationChoices({
  notifications,
  reminderTime,
  partnerName,
}: {
  notifications: Record<NotificationKey, boolean>;
  /** HH:MM, in whatever time zone their iPhone is. */
  reminderTime: string;
  partnerName: string | null;
}) {
  const { t } = useI18n();
  const tn = t.settings.notifications;
  const [values, setValues] = useState(notifications);
  const [time, setTime] = useState(reminderTime);
  const [savedTime, setSavedTime] = useState(reminderTime);
  const { pending, save } = useSave();
  const name = partnerName ?? tn.partnerFallback;

  const toggle = (key: NotificationKey, on: boolean) => {
    const previous = values;
    const next = { ...values, [key]: on };
    setValues(next);
    save(() => saveNotifications(next), { onError: () => setValues(previous) });
  };
  // On leaving the field: the iPhone's wheel reports every hour it passes.
  const keepTime = () => {
    if (!time) return setTime(savedTime);
    if (time === savedTime) return;
    save(() => saveReminderTime(time), { onDone: () => setSavedTime(time), onError: () => setTime(savedTime) });
  };

  const group = (legend: string, keys: readonly NotificationKey[]) => (
    <fieldset className="flex flex-col gap-4" disabled={pending}>
      <legend className="mb-3 type-label text-ink-soft">{legend}</legend>
      {keys.map((key) => (
        <Check
          key={key}
          label={tn.options[key].label}
          hint={interpolate(tn.options[key].hint, { name })}
          checked={values[key]}
          onChange={(on) => toggle(key, on)}
        />
      ))}
    </fieldset>
  );

  return (
    <>
      {group(interpolate(tn.news, { name }), NEWS_KEYS)}
      <div className="flex flex-col gap-4">
        {group(tn.reminders, REMINDER_KEYS)}
        <p className="max-w-measure text-caption text-ink-soft">{tn.remindersHint}</p>
        {REMINDER_KEYS.some((key) => values[key]) ? (
          <Field label={tn.time} className="max-w-40">
            {(control) => <Input {...control} type="time" value={time} onChange={(event) => setTime(event.target.value)} onBlur={keepTime} />}
          </Field>
        ) : null}
      </div>
    </>
  );
}
