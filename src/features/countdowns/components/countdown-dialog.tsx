"use client";

/**
 * Creating or changing a countdown: what, when (as it is where it happens,
 * in that place's time zone), an optional note and last day, and how it
 * looks (a symbol and a colour). Either of you can change or delete any
 * countdown; the database enforces it.
 */
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/choice";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { ZoneSelect } from "@/features/home/components/zone-select";
import { instantToZoned } from "@/features/home/time";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { deleteCountdown, saveCountdown } from "../actions";
import {
  CATEGORY_ICON,
  COUNTDOWN_ACCENTS,
  COUNTDOWN_CATEGORIES,
  COUNTDOWN_DESCRIPTION_MAX,
  COUNTDOWN_ICONS,
  COUNTDOWN_TITLE_MAX,
  type CountdownCategory,
  type CountdownIcon as IconKey,
} from "../constants";
import type { CountdownError, CountdownView } from "../types";
import { CountdownIcon } from "./countdown-icon";

type Draft = {
  title: string;
  description: string;
  category: CountdownCategory;
  date: string;
  time: string;
  timeZone: string;
  endDate: string;
  icon: IconKey | null;
  accent: string | null;
  repeatsYearly: boolean;
  main: boolean;
};

/** Occasions that come back every year: new ones repeat unless unticked. */
const YEARLY: readonly CountdownCategory[] = ["birthday", "anniversary", "christmas"];

function draftFrom(countdown: CountdownView | null, zone: string, category: CountdownCategory): Draft {
  if (!countdown) {
    return {
      title: "",
      description: "",
      category,
      date: "",
      time: "",
      timeZone: zone,
      endDate: "",
      icon: null,
      accent: null,
      repeatsYearly: YEARLY.includes(category),
      main: false,
    };
  }
  const start = instantToZoned(countdown.startAt, countdown.timeZone);
  return {
    title: countdown.title,
    description: countdown.description ?? "",
    category: countdown.category,
    date: start.date,
    time: countdown.allDay ? "" : start.time,
    timeZone: countdown.timeZone,
    endDate: countdown.endAt ? instantToZoned(countdown.endAt, countdown.timeZone).date : "",
    icon: countdown.icon,
    accent: countdown.accent,
    repeatsYearly: countdown.repeatsYearly,
    main: countdown.main,
  };
}

const isCategory = (value: string): value is CountdownCategory =>
  (COUNTDOWN_CATEGORIES as readonly string[]).includes(value);

export function CountdownDialog({
  open,
  onOpenChange,
  countdown,
  defaultZone,
  defaultCategory = "reunion",
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The countdown being changed, or null to add one. */
  countdown: CountdownView | null;
  /** The zone a new countdown starts in: the viewer's own. */
  defaultZone: string;
  defaultCategory?: CountdownCategory;
  /** After a save or a delete, to re-read what's shown. */
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const tc = t.countdowns;
  const tf = tc.form;
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState(() => draftFrom(countdown, defaultZone, defaultCategory));
  const [error, setError] = useState<CountdownError | null>(null);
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
      const result = await saveCountdown({
        id: countdown?.id ?? null,
        title: draft.title,
        description: draft.description,
        category: draft.category,
        date: draft.date,
        time: draft.time || null,
        timeZone: draft.timeZone,
        endDate: draft.endDate || null,
        icon: draft.icon,
        accent: draft.accent,
        repeatsYearly: draft.repeatsYearly,
        main: draft.main,
      });
      if (!result.ok) {
        setError(result.error);
        if (!["titleRequired", "endBeforeStart", "badTimeZone"].includes(result.error)) {
          toast.error(tc.errors[result.error]);
        }
        return;
      }
      toast.success(tf.saved);
      close();
      onSaved();
    });
  };

  const remove = () => {
    if (!countdown) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    startTransition(async () => {
      const result = await deleteCountdown(countdown.id);
      if (!result.ok) {
        toast.error(tc.errors[result.error]);
        return;
      }
      toast.success(tf.removed);
      close();
      onSaved();
    });
  };

  const fieldError = (code: CountdownError) => (error === code ? tc.errors[code] : undefined);
  const shownIcon = draft.icon ?? CATEGORY_ICON[draft.category];

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent title={countdown ? tf.editTitle : tf.addTitle} description={tf.description}>
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
          <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <Field label={tf.title} error={fieldError("titleRequired")}>
              {(control) => (
                <Input
                  {...control}
                  value={draft.title}
                  maxLength={COUNTDOWN_TITLE_MAX}
                  placeholder={tc.suggestions[draft.category]}
                  required
                  onChange={(change) => set("title", change.target.value)}
                />
              )}
            </Field>
            <Field label={tf.category}>
              {(control) => (
                <Select
                  {...control}
                  value={draft.category}
                  onChange={(change) => {
                    const value = change.target.value;
                    if (!isCategory(value)) return;
                    set("category", value);
                    // A new countdown follows the occasion until "Every year" is touched.
                    if (!countdown && !yearlyTouched) set("repeatsYearly", YEARLY.includes(value));
                  }}
                >
                  {COUNTDOWN_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {t.home.types[category]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>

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

          <div className="grid gap-6 sm:grid-cols-2">
            <Field label={tf.timeZone} hint={tf.timeZoneHint} error={fieldError("badTimeZone")}>
              {(control) => (
                <ZoneSelect {...control} value={draft.timeZone} onValueChange={(zone) => set("timeZone", zone)} />
              )}
            </Field>
            <Field label={tf.endDate} hint={tf.endDateHint} error={fieldError("endBeforeStart")}>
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

          <Field label={tf.note} hint={tf.noteHint}>
            {(control) => (
              <Textarea
                {...control}
                value={draft.description}
                maxLength={COUNTDOWN_DESCRIPTION_MAX}
                className="min-h-20"
                onChange={(change) => set("description", change.target.value)}
              />
            )}
          </Field>

          <div className="flex flex-col gap-1">
            <Check
              label={tf.yearly}
              hint={tf.yearlyHint}
              checked={draft.repeatsYearly}
              onChange={(checked) => {
                setYearlyTouched(true);
                set("repeatsYearly", checked);
              }}
            />
            <Check label={tf.main} hint={tf.mainHint} checked={draft.main} onChange={(checked) => set("main", checked)} />
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 type-label text-ink-soft">{tf.icon}</legend>
            <div role="radiogroup" aria-label={tf.icon} className="flex flex-wrap gap-1.5">
              {COUNTDOWN_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  role="radio"
                  aria-checked={shownIcon === icon}
                  aria-label={tc.icons[icon]}
                  title={tc.icons[icon]}
                  onClick={() => set("icon", icon === CATEGORY_ICON[draft.category] && !draft.icon ? null : icon)}
                  className={cn(
                    "grid size-11 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors duration-200 hover:bg-ivory hover:text-ink",
                    shownIcon === icon && "bg-ivory text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)]",
                  )}
                >
                  <CountdownIcon icon={icon} />
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 type-label text-ink-soft">{tf.accent}</legend>
            <div role="radiogroup" aria-label={tf.accent} className="flex flex-wrap items-center gap-2">
              <Swatch
                label={tf.defaultAccent}
                color="var(--color-brand)"
                checked={draft.accent === null}
                onSelect={() => set("accent", null)}
                dashed
              />
              {COUNTDOWN_ACCENTS.map((accent, index) => (
                <Swatch
                  key={accent}
                  label={tc.accents[index]}
                  color={accent}
                  checked={draft.accent === accent}
                  onSelect={() => set("accent", accent)}
                />
              ))}
              <label
                className={cn(
                  "relative grid size-11 cursor-pointer place-items-center rounded-full",
                  draft.accent !== null &&
                    !(COUNTDOWN_ACCENTS as readonly string[]).includes(draft.accent) &&
                    "shadow-[0_0_0_2px_var(--color-paper),0_0_0_3.5px_var(--color-ink)]",
                )}
                title={tf.customAccent}
              >
                <span
                  aria-hidden
                  className="size-7 rounded-full"
                  style={{
                    background:
                      draft.accent && !(COUNTDOWN_ACCENTS as readonly string[]).includes(draft.accent)
                        ? draft.accent
                        : "conic-gradient(#c08a92, #b39a70, #879080, #6f8296, #8e819e, #c08a92)",
                  }}
                />
                <input
                  type="color"
                  aria-label={tf.customAccent}
                  value={draft.accent ?? "#713d46"}
                  onChange={(change) => set("accent", change.target.value.toLowerCase())}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            </div>
          </fieldset>

          <DialogActions>
            {countdown ? (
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

function Swatch({
  label,
  color,
  checked,
  onSelect,
  dashed = false,
}: {
  label: string;
  color: string;
  checked: boolean;
  onSelect: () => void;
  dashed?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={onSelect}
      className={cn(
        "grid size-11 cursor-pointer place-items-center rounded-full",
        checked && "shadow-[0_0_0_2px_var(--color-paper),0_0_0_3.5px_var(--color-ink)]",
      )}
    >
      <span
        aria-hidden
        className={cn("size-7 rounded-full", dashed && "border border-dashed border-ink-soft")}
        style={{ background: dashed ? `color-mix(in oklab, ${color} 18%, transparent)` : color }}
      />
    </button>
  );
}
