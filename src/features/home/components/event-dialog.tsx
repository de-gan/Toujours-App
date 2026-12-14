"use client";

/**
 * Adding or changing an event on the shared calendar: a title, a category,
 * a day with optional start and end times, and optionally a location, a
 * description and a colour. The day and times are written as they are where
 * it happens, in that place's time zone; the server turns them into
 * instants. Either of you can change or delete any event (the database
 * enforces it). Countdowns have their own form.
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/choice";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { AccentPicker } from "@/features/countdowns/components/accent-picker";
import { useI18n } from "@/i18n/client";
import { deleteEvent, saveEvent } from "../actions";
import {
  CALENDAR_CATEGORIES,
  EVENT_DESCRIPTION_MAX,
  EVENT_LOCATION_MAX,
  EVENT_TITLE_MAX,
  TYPE_COLOR,
  YEARLY_TYPES,
  isEventType,
  type EventType,
} from "../constants";
import { instantToZoned } from "../time";
import type { EventView, HomeError } from "../types";
import { ZoneSelect } from "./zone-select";

type Draft = {
  type: EventType;
  title: string;
  description: string;
  location: string;
  date: string;
  startTime: string;
  endTime: string;
  timeZone: string;
  accent: string | null;
  repeatsYearly: boolean;
};

function draftFrom(event: EventView | null, date: string, zone: string): Draft {
  if (!event) {
    return {
      type: "custom",
      title: "",
      description: "",
      location: "",
      date,
      startTime: "",
      endTime: "",
      timeZone: zone,
      accent: null,
      repeatsYearly: false,
    };
  }
  const start = instantToZoned(event.startAt, event.timeZone);
  const end = event.endAt ? instantToZoned(event.endAt, event.timeZone) : null;
  return {
    type: event.type,
    title: event.title,
    description: event.description ?? "",
    location: event.location ?? "",
    date: start.date,
    startTime: event.allDay ? "" : start.time,
    endTime: !event.allDay && end && end.date === start.date ? end.time : "",
    timeZone: event.timeZone,
    accent: event.accent,
    repeatsYearly: event.repeatsYearly,
  };
}

export function EventDialog({
  open,
  onOpenChange,
  event,
  date,
  defaultZone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The event being changed, or null to add one. */
  event: EventView | null;
  /** The day a new event starts on ("YYYY-MM-DD"), or "" to choose. */
  date: string;
  /** The zone a new event starts in: the viewer's own. */
  defaultZone: string;
}) {
  const { t } = useI18n();
  const tf = t.home.form;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState(() => draftFrom(event, date, defaultZone));
  const [error, setError] = useState<HomeError | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [yearlyTouched, setYearlyTouched] = useState(false);

  // An event of a kind the calendar no longer offers (e.g. Christmas) keeps it.
  const categories: readonly EventType[] = (CALENDAR_CATEGORIES as readonly EventType[]).includes(draft.type)
    ? CALENDAR_CATEGORIES
    : [...CALENDAR_CATEGORIES, draft.type];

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
        description: draft.description,
        location: draft.location,
        date: draft.date,
        startTime: draft.startTime || null,
        endTime: draft.endTime || null,
        timeZone: draft.timeZone,
        accent: draft.accent,
        repeatsYearly: draft.repeatsYearly,
      });
      if (!result.ok) {
        setError(result.error);
        if (!inline.includes(result.error)) toast.error(t.home.errors[result.error]);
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

  const fieldError = (...codes: HomeError[]) => (error && codes.includes(error) ? t.home.errors[error] : undefined);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent title={event ? tf.editTitle : tf.addTitle} description={tf.description}>
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
          <Field label={tf.title} error={fieldError("titleRequired")}>
            {(control) => (
              <Input
                {...control}
                name="title"
                value={draft.title}
                maxLength={EVENT_TITLE_MAX}
                required
                autoComplete="off"
                onChange={(change) => set("title", change.target.value)}
              />
            )}
          </Field>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field label={tf.category}>
              {(control) => (
                <Select
                  {...control}
                  name="category"
                  value={draft.type}
                  onChange={(change) => {
                    const value = change.target.value;
                    if (!isEventType(value)) return;
                    set("type", value);
                    // A new event follows the category until "Every year" is touched.
                    if (!event && !yearlyTouched) set("repeatsYearly", YEARLY_TYPES.includes(value));
                  }}
                >
                  {categories.map((type) => (
                    <option key={type} value={type}>
                      {t.home.types[type]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={tf.date}>
              {(control) => (
                <Input
                  {...control}
                  type="date"
                  name="date"
                  value={draft.date}
                  required
                  onChange={(change) => set("date", change.target.value)}
                />
              )}
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:gap-6">
            <Field label={tf.startTime} hint={tf.timeHint} error={fieldError("startTimeRequired")}>
              {(control) => (
                <Input
                  {...control}
                  type="time"
                  name="startTime"
                  value={draft.startTime}
                  onChange={(change) => set("startTime", change.target.value)}
                />
              )}
            </Field>
            <Field label={tf.endTime} hint={tf.optional} error={fieldError("endBeforeStart")}>
              {(control) => (
                <Input
                  {...control}
                  type="time"
                  name="endTime"
                  value={draft.endTime}
                  onChange={(change) => set("endTime", change.target.value)}
                />
              )}
            </Field>
          </div>

          <Field label={tf.location} hint={tf.optional}>
            {(control) => (
              <Input
                {...control}
                name="location"
                value={draft.location}
                maxLength={EVENT_LOCATION_MAX}
                autoComplete="off"
                onChange={(change) => set("location", change.target.value)}
              />
            )}
          </Field>

          <Field label={tf.notes} hint={tf.optional}>
            {(control) => (
              <Textarea
                {...control}
                name="description"
                value={draft.description}
                maxLength={EVENT_DESCRIPTION_MAX}
                className="min-h-24"
                onChange={(change) => set("description", change.target.value)}
              />
            )}
          </Field>

          <AccentPicker
            legend={tf.color}
            defaultLabel={tf.defaultColor}
            customLabel={tf.customColor}
            defaultColor={TYPE_COLOR[draft.type]}
            value={draft.accent}
            onChange={(accent) => set("accent", accent)}
          />

          <Field
            label={tf.timeZone}
            hint={tf.timeZoneHint}
            error={fieldError("badTimeZone")}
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
              {pending ? tf.saving : tf.save}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Errors shown beside their field rather than as a toast. */
const inline: HomeError[] = ["titleRequired", "endBeforeStart", "startTimeRequired", "badTimeZone"];
