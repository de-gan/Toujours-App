"use client";

/**
 * Setting a date on the shared calendar, from Coming up. The day and time
 * are written as they are where it happens, in that place's time zone; the
 * server turns them into an instant. Either of you can change or remove a
 * date (the database enforces it). Countdowns have their own dialog.
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/choice";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { deleteEvent, saveEvent } from "../actions";
import { EVENT_TITLE_MAX, OTHER_EVENT_TYPES, YEARLY_TYPES } from "../constants";
import { instantToZoned } from "../time";
import type { EventView, HomeError } from "../types";
import { ZoneSelect } from "./zone-select";


type Occasion = (typeof OTHER_EVENT_TYPES)[number];
const isOccasion = (value: string): value is Occasion => (OTHER_EVENT_TYPES as readonly string[]).includes(value);

type Draft = {
  type: Occasion;
  title: string;
  date: string;
  time: string;
  timeZone: string;
  repeatsYearly: boolean;
};

function draftFrom(event: EventView | null, zone: string): Draft {
  if (!event) return { type: "birthday", title: "", date: "", time: "", timeZone: zone, repeatsYearly: true };
  const start = instantToZoned(event.startAt, event.timeZone);
  return {
    type: isOccasion(event.type) ? event.type : "custom",
    title: event.title,
    date: start.date,
    time: event.allDay ? "" : start.time,
    timeZone: event.timeZone,
    repeatsYearly: event.repeatsYearly,
  };
}

export function EventDialog({
  open,
  onOpenChange,
  event,
  defaultZone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The date being changed, or null to add one. */
  event: EventView | null;
  /** The zone a new date starts in: the viewer's own. */
  defaultZone: string;
}) {
  const { t } = useI18n();
  const tf = t.home.form;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState(() => draftFrom(event, defaultZone));
  const [error, setError] = useState<HomeError | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [yearlyTouched, setYearlyTouched] = useState(false);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const close = () => {
    onOpenChange(false);
    setConfirming(false);
  };

  const submit = (formEvent: React.FormEvent) => {
    formEvent.preventDefault();
    if (!draft.title.trim()) {
      setError("titleRequired");
      return;
    }
    startTransition(async () => {
      const result = await saveEvent({
        id: event?.id ?? null,
        type: draft.type,
        title: draft.title,
        date: draft.date,
        time: draft.time || null,
        timeZone: draft.timeZone,
        repeatsYearly: draft.repeatsYearly,
      });
      if (!result.ok) {
        setError(result.error);
        if (result.error !== "titleRequired") toast.error(t.home.errors[result.error]);
        return;
      }
      toast.success(tf.saved);
      close();
      router.refresh();
    });
  };

  const remove = () => {
    if (!event) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    startTransition(async () => {
      const result = await deleteEvent(event.id);
      if (!result.ok) {
        toast.error(t.home.errors[result.error]);
        return;
      }
      toast.success(tf.removed);
      close();
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent title={event ? tf.editTitle : tf.addTitle} description={tf.description}>
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
          <Field label={tf.type}>
            {(control) => (
              <Select
                {...control}
                value={draft.type}
                onChange={(change) => {
                  const value = change.target.value;
                  if (!isOccasion(value)) return;
                  set("type", value);
                  // A new date follows the occasion until "Every year" is touched.
                  if (!event && !yearlyTouched) set("repeatsYearly", YEARLY_TYPES.includes(value));
                }}
              >
                {OTHER_EVENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t.home.types[type]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={tf.title} error={error === "titleRequired" ? t.home.errors.titleRequired : undefined}>
            {(control) => (
              <Input
                {...control}
                value={draft.title}
                maxLength={EVENT_TITLE_MAX}
                required
                onChange={(change) => set("title", change.target.value)}
              />
            )}
          </Field>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field label={tf.date}>
              {(control) => (
                <Input
                  {...control}
                  type="date"
                  value={draft.date}
                  required
                  onChange={(change) => set("date", change.target.value)}
                />
              )}
            </Field>
            <Field label={tf.time} hint={tf.timeHint}>
              {(control) => (
                <Input
                  {...control}
                  type="time"
                  value={draft.time}
                  onChange={(change) => set("time", change.target.value)}
                />
              )}
            </Field>
          </div>

          <Field
            label={tf.timeZone}
            hint={tf.timeZoneHint}
            error={error === "badTimeZone" ? t.home.errors.badTimeZone : undefined}
          >
            {(control) => (
              <ZoneSelect {...control} value={draft.timeZone} onValueChange={(zone) => set("timeZone", zone)} />
            )}
          </Field>

          <Check
            label={tf.yearly}
            hint={tf.yearlyHint}
            checked={draft.repeatsYearly}
            onChange={(checked) => {
              setYearlyTouched(true);
              set("repeatsYearly", checked);
            }}
          />

          <DialogActions>
            {event ? (
              <Button type="button" variant="danger" onClick={remove} disabled={pending} className="sm:mr-auto">
                {confirming ? tf.confirmRemove : tf.remove}
              </Button>
            ) : null}
            <Button type="button" variant="quiet" onClick={close}>
              {tf.cancel}
            </Button>
            <Button type="submit" disabled={pending || !draft.date}>
              {tf.save}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
