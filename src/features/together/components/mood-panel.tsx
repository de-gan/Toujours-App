"use client";

/**
 * Moods: say how you feel, see each other's latest, and the history.
 * Your own moods are always yours to see; your partner sees the ones you
 * share. RLS enforces both, on the page and in Realtime.
 */
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Lock, Trash2 } from "lucide-react";
import { Byline, InkDot, type PartnerInk } from "@/components/brand/partner-ink";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { deleteMood, recordMood } from "../actions";
import { MOODS, MOOD_NOTE_MAX, MOOD_RANGES, type Mood, type MoodRange, type Visibility } from "../constants";
import type { MoodEntry } from "../types";
import { MoodChart } from "./mood-chart";

type Person = { id: string; name: string; ink: PartnerInk };
const DAY_MS = 86_400_000;

export function MoodPanel({
  entries,
  until,
  me,
  partner,
  timeZone,
}: {
  entries: MoodEntry[];
  until: number;
  me: Person;
  partner: Person | null;
  timeZone: string;
}) {
  const { t, locale } = useI18n();
  const tm = t.together.moods;
  const router = useRouter();
  const ids = useId();
  const [mood, setMood] = useState<Mood | null>(null);
  const [note, setNote] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("shared");
  const [range, setRange] = useState<MoodRange>(30);
  const [pending, startTransition] = useTransition();
  const partnerName = partner?.name ?? t.together.someone;

  const when = (iso: string) =>
    `${formatDate(iso, locale, "short", timeZone)}, ${formatDate(iso, locale, "time", timeZone)}`;
  const inRange = entries.filter((entry) => Date.parse(entry.createdAt) >= until - range * DAY_MS);
  const latest = (person: Person | null) => (person ? entries.find((entry) => entry.userId === person.id) : undefined);

  const save = () => {
    if (!mood) return;
    startTransition(async () => {
      const result = await recordMood({ mood, note, visibility });
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      setMood(null);
      setNote("");
      toast(tm.saved);
      router.refresh();
    });
  };

  const remove = (id: string) =>
    startTransition(async () => {
      const result = await deleteMood(id);
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      toast(tm.deleted);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-14">
      {/* Latest, side by side */}
      <dl className="grid gap-6 sm:grid-cols-2">
        {[me, partner].map((person) => {
          if (!person) return null;
          const entry = latest(person);
          return (
            <div
              key={person.id}
              className="flex flex-col gap-1.5 border-l-2 pl-4"
              style={{ borderColor: `var(--color-ink-${person.ink})` }}
            >
              <dt>
                <Byline ink={person.ink}>{person.id === me.id ? t.together.you : person.name}</Byline>
              </dt>
              <dd className="font-serif text-[1.75rem] leading-tight text-ink">
                {entry ? tm.labels[entry.mood] : <span className="text-ink-soft italic">{tm.noneYet}</span>}
              </dd>
              {entry ? (
                <dd className="flex items-center gap-2 text-caption text-ink-soft numerals-tabular">
                  {when(entry.createdAt)}
                  {entry.visibility === "private" ? (
                    <span className="inline-flex items-center gap-1">
                      <Lock aria-hidden className="size-3" strokeWidth={1.75} />
                      {tm.onlyYou}
                    </span>
                  ) : null}
                </dd>
              ) : null}
            </div>
          );
        })}
      </dl>

      {/* Check in */}
      <form
        className="flex max-w-content flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <fieldset className="flex flex-col gap-4">
          <legend className="type-heading text-ink">{tm.prompt}</legend>
          <div className="flex flex-wrap gap-2">
            {MOODS.map((key) => (
              <label
                key={key}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center rounded-control px-4 text-small font-medium transition-[background-color,color,box-shadow] duration-200",
                  "has-[:focus-visible]:outline has-[:focus-visible]:outline-[1.5px] has-[:focus-visible]:outline-brand",
                  mood === key
                    ? "bg-ink text-paper"
                    : "bg-ivory text-ink shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-stone",
                )}
              >
                <input
                  type="radio"
                  name={`${ids}-mood`}
                  value={key}
                  checked={mood === key}
                  onChange={() => setMood(key)}
                  className="sr-only"
                />
                {tm.labels[key]}
              </label>
            ))}
          </div>
        </fieldset>

        {mood ? (
          <>
            <Field label={tm.noteLabel}>
              {(control) => (
                <Textarea
                  {...control}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={MOOD_NOTE_MAX}
                  placeholder={tm.notePlaceholder}
                  className="min-h-24"
                />
              )}
            </Field>
            <div role="radiogroup" className="flex flex-col gap-1 sm:flex-row sm:gap-8">
              {(
                [
                  { value: "shared", label: interpolate(tm.shareWith, { name: partnerName }) },
                  { value: "private", label: tm.keepPrivate },
                ] as const
              ).map((option) => (
                <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-3 text-ink">
                  <input
                    type="radio"
                    name={`${ids}-visibility`}
                    checked={visibility === option.value}
                    onChange={() => setVisibility(option.value)}
                    className="size-4 accent-[var(--color-primary)]"
                  />
                  {option.label}
                </label>
              ))}
            </div>
            <Button type="submit" className="self-start" disabled={pending} aria-busy={pending}>
              {tm.save}
            </Button>
          </>
        ) : null}
      </form>

      {/* History */}
      <section aria-labelledby={`${ids}-history`} className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 id={`${ids}-history`} className="type-heading text-ink">
            {tm.history}
          </h3>
          <div role="group" aria-label={tm.range} className="flex gap-1">
            {MOOD_RANGES.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={range === days}
                onClick={() => setRange(days)}
                className={cn(
                  "min-h-11 cursor-pointer rounded-control px-3 text-small font-semibold transition-colors duration-200",
                  range === days
                    ? "bg-ivory text-ink shadow-[inset_0_0_0_1px_var(--color-ink)]"
                    : "text-ink-soft hover:text-ink",
                )}
              >
                {tm.ranges[String(days) as "30" | "90"]}
              </button>
            ))}
          </div>
        </div>

        {inRange.length === 0 ? (
          <p className="text-ink-soft italic">{tm.empty}</p>
        ) : (
          <>
            <MoodChart
              entries={inRange}
              lanes={[me, ...(partner ? [partner] : [])].map((person) => ({
                id: person.id,
                name: person.id === me.id ? t.together.you : person.name,
                ink: person.ink,
              }))}
              days={range}
              until={until}
              timeZone={timeZone}
            />
            <div className="flex flex-col gap-2">
              <h4 className="type-label text-ink-soft">{tm.entries}</h4>
              <ul className="flex max-w-content flex-col">
                {inRange.map((entry) => {
                  const person = entry.userId === me.id ? me : partner;
                  return (
                    <li key={entry.id} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
                      <InkDot ink={person?.ink ?? 2} className="mt-2" />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <p className="flex flex-wrap items-baseline gap-x-3">
                          <span className="font-serif text-subheading text-ink">{tm.labels[entry.mood]}</span>
                          <span className="text-caption text-ink-soft">
                            {entry.mine ? t.together.you : partnerName}
                          </span>
                          <span className="text-caption text-ink-soft numerals-tabular">{when(entry.createdAt)}</span>
                          {entry.visibility === "private" ? (
                            <span className="inline-flex items-center gap-1 text-caption text-ink-soft">
                              <Lock aria-hidden className="size-3" strokeWidth={1.75} />
                              {tm.onlyYou}
                            </span>
                          ) : null}
                        </p>
                        {entry.note ? <p className="text-small whitespace-pre-line text-ink">{entry.note}</p> : null}
                      </div>
                      {entry.mine ? (
                        <button
                          type="button"
                          aria-label={tm.deleteLabel}
                          title={tm.delete}
                          disabled={pending}
                          onClick={() => remove(entry.id)}
                          className="-my-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors duration-200 hover:bg-ivory hover:text-danger"
                        >
                          <Trash2 aria-hidden strokeWidth={1.5} className="size-4" />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
