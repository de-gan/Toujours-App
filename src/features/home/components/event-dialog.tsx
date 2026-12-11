"use client";

/**
 * Setting a date: the reunion (from the countdown) or any other date (from
 * Coming up). The day and time are written as they are where it happens,
 * in that place's time zone; the server turns them into an instant.
 * Either of you can change a date; only its creator or the space owner can
 * remove it (the database enforces both).
 */
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { deleteEvent, saveEvent } from "../actions";
import { EVENT_TITLE_MAX, OTHER_EVENT_TYPES, PLACE_MAX, type EventType } from "../constants";
import { instantToZoned, timeZones } from "../time";
import type { EventView, HomeError } from "../types";

const selectClass =
  "h-12 w-full cursor-pointer rounded-t-control bg-ivory px-4 text-body text-ink shadow-[inset_0_-1px_0_var(--color-field)] transition-[box-shadow] duration-200 hover:shadow-[inset_0_-1px_0_var(--color-ink-soft)] focus-visible:shadow-[inset_0_-2px_0_var(--color-brand)] focus-visible:outline-none";

type Draft = {
  type: EventType;
  title: string;
  place: string;
  date: string;
  time: string;
  timeZone: string;
  endDate: string;
};

function draftFrom(event: EventView | null, reunion: boolean, zone: string): Draft {
  if (!event) {
    return {
      type: reunion ? "reunion" : "birthday",
      title: "",
      place: "",
      date: "",
      time: "",
      timeZone: zone,
      endDate: "",
    };
  }
  const start = instantToZoned(event.startAt, event.timeZone);
  return {
    type: event.type,
    title: event.type === "reunion" ? "" : event.title,
    place: event.place ?? "",
    date: start.date,
    time: event.allDay ? "" : start.time,
    timeZone: event.timeZone,
    endDate: event.endAt ? instantToZoned(event.endAt, event.timeZone).date : "",
  };
}

export function EventDialog({
  open,
  onOpenChange,
  reunion,
  event,
  defaultZone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The reunion form (place and last day) rather than another date (occasion and title). */
  reunion: boolean;
  /** The date being changed, or null to add one. */
  event: EventView | null;
  /** The zone a new date starts in: the viewer's own. */
  defaultZone: string;
}) {
  const { t, locale } = useI18n();
  const tf = t.home.form;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState(() => draftFrom(event, reunion, defaultZone));
  const [error, setError] = useState<HomeError | null>(null);
  const [confirming, setConfirming] = useState(false);
  const zones = useMemo(() => {
    const all = timeZones();
    return all.includes(draft.timeZone) ? all : [draft.timeZone, ...all];
  }, [draft.timeZone]);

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
    if (!reunion && !draft.title.trim()) {
      setError("titleRequired");
      return;
    }
    startTransition(async () => {
      const result = await saveEvent(
        {
          id: event?.id ?? null,
          type: draft.type,
          title: reunion ? "" : draft.title,
          place: reunion ? draft.place : "",
          date: draft.date,
          time: draft.time || null,
          timeZone: draft.timeZone,
          endDate: reunion && draft.endDate ? draft.endDate : null,
        },
        locale,
      );
      if (!result.ok) {
        setError(result.error);
        if (result.error !== "titleRequired" && result.error !== "endBeforeStart")
          toast.error(t.home.errors[result.error]);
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

  const title = reunion ? tf.reunionTitle : event ? tf.editTitle : tf.addTitle;
  const description = reunion ? tf.reunionDescription : tf.description;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent title={title} description={description}>
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
          {reunion ? null : (
            <>
              <Field label={tf.type}>
                {(control) => (
                  <select
                    {...control}
                    value={draft.type}
                    onChange={(change) => set("type", change.target.value as EventType)}
                    className={selectClass}
                  >
                    {OTHER_EVENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t.home.types[type]}
                      </option>
                    ))}
                  </select>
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
            </>
          )}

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
              <select
                {...control}
                value={draft.timeZone}
                onChange={(change) => set("timeZone", change.target.value)}
                className={selectClass}
              >
                {zones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {reunion ? (
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label={tf.place} hint={tf.placeHint}>
                {(control) => (
                  <Input
                    {...control}
                    value={draft.place}
                    maxLength={PLACE_MAX}
                    onChange={(change) => set("place", change.target.value)}
                  />
                )}
              </Field>
              <Field
                label={tf.endDate}
                hint={tf.endDateHint}
                error={error === "endBeforeStart" ? t.home.errors.endBeforeStart : undefined}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    value={draft.endDate}
                    min={draft.date || undefined}
                    onChange={(change) => set("endDate", change.target.value)}
                  />
                )}
              </Field>
            </div>
          ) : null}

          <DialogActions>
            {event?.canDelete ? (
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
