"use client";

/**
 * Check In: how each of you is, and what would help. Two cards side by side,
 * yours and your partner's latest; a new check-in replaces yours on the card
 * and the earlier ones stay in the history. What you want, need or would
 * like is optional and reads as a wish, never a demand.
 *
 * `CheckInCard` also renders the entries of the history page, and
 * `CheckInDialog` (in its quick form: mood and a few words) the mood card
 * on Home.
 *
 * Moods start afresh each day: once the day has turned, a card says you
 * haven't checked in today and shows the last mood, smaller, with its date.
 * The check-ins themselves are kept (history); only what the cards show
 * resets.
 */
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { formatDate, formatRelativeDays, interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { tintedSurface } from "@/components/brand/character";
import { cn } from "@/lib/utils";
import { useNow } from "@/lib/use-now";
import { useTimeZone } from "@/lib/use-time-zone";
import { recordCheckIn } from "../actions";
import { useTogetherTable } from "../client/use-together-live";
import { MOODS, MOOD_NOTE_MAX, NEEDS, NEED_MAX, type Mood, type NeedKind } from "../constants";
import type { CheckIn } from "../types";
import { MoodIcon } from "./mood-icon";
import { inkText, type People, type Person } from "./people";

/**
 * The newer of the check-in the page was rendered with and one just saved
 * here, so a new mood shows at once, before the page re-reads.
 */
export function useLatestCheckIn(fromPage: CheckIn | null) {
  const [saved, setSaved] = useState<CheckIn | null>(null);
  const latest = saved && (!fromPage || saved.createdAt >= fromPage.createdAt) ? saved : fromPage;
  return [latest, setSaved] as const;
}

/** "Today, 21:40", "Yesterday, 08:15", "12 Dec, 21:40", in the viewer's zone. */
export function checkInTime(at: string, locale: Locale, zone: string): string {
  const day = (value: Date) => formatDate(value, "en", "long", zone);
  const now = new Date();
  const time = formatDate(at, locale, "time", zone);
  const date = new Date(at);
  const diff =
    day(date) === day(now) ? 0 : day(date) === day(new Date(now.getTime() - 86_400_000)) ? -1 : null;
  const when = diff === null ? formatDate(at, locale, "short", zone) : formatRelativeDays(diff, locale);
  return `${when.charAt(0).toUpperCase()}${when.slice(1)}, ${time}`;
}

/** The calendar day (YYYY-MM-DD) of a moment in `zone`. */
const dayIn = (at: string | number, zone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(at),
  );

/**
 * Whether a check-in is today's: on the viewer's calendar day, in the same
 * zone as the times shown beside it ("Today, 21:40"). The server renders with
 * `checkedAt` (when it read the page); the clock is re-read every minute, so
 * an open card resets at midnight.
 */
export function useCheckedInToday(entry: CheckIn | null, zone: string, checkedAt: number): boolean {
  const now = useNow(60_000, checkedAt);
  return entry !== null && dayIn(entry.createdAt, zone) === dayIn(now, zone);
}

/** The last mood, once it is no longer today's: small, with when it was. */
export function LastMood({
  entry,
  zone,
  ink,
  className,
}: {
  entry: CheckIn;
  zone: string;
  ink: Person["ink"];
  className?: string;
}) {
  const { t, locale } = useI18n();
  return (
    <span className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-caption text-ink-soft", className)}>
      <span>{t.together.checkIn.last}</span>
      <span className="inline-flex items-center gap-1 text-ink">
        <MoodIcon mood={entry.mood} className={cn("size-3.5 shrink-0", inkText[ink])} />
        {t.together.moods.labels[entry.mood]}
      </span>
      <span aria-hidden>·</span>
      <time dateTime={entry.createdAt} className="numerals-tabular" suppressHydrationWarning>
        {checkInTime(entry.createdAt, locale, zone)}
      </time>
    </span>
  );
}

const needValue = (entry: CheckIn, kind: NeedKind) =>
  kind === "want" ? entry.want : kind === "need" ? entry.need : entry.wouldLike;

export function CheckInPanel({
  mine,
  partner,
  spaceId,
  people,
  timeZone: fallbackZone,
  checkedAt,
}: {
  mine: CheckIn | null;
  partner: CheckIn | null;
  spaceId: string;
  people: People;
  timeZone: string | null;
  /** When the server read the page (ms): the first frame of the day check. */
  checkedAt: number;
}) {
  const { t, locale } = useI18n();
  const tc = t.together.checkIn;
  const zone = useTimeZone(fallbackZone);
  const [open, setOpen] = useState(false);
  const [latest, setSaved] = useLatestCheckIn(mine);
  useTogetherTable("checkins", spaceId, "mood_checkins", [latest?.id, partner?.id].filter((id): id is string => !!id));
  const partnerName = people.partner?.name ?? t.together.someone;
  const mineToday = useCheckedInToday(latest, zone, checkedAt);
  const partnerToday = useCheckedInToday(partner, zone, checkedAt);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <CheckInCard
          entry={mineToday ? latest : null}
          last={mineToday ? null : latest}
          person={people.me}
          heading={t.together.you}
          empty={latest ? tc.notToday : tc.notYet}
          zone={zone}
          action={
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <Button size="sm" onClick={() => setOpen(true)}>
                {mineToday ? tc.again : tc.button}
              </Button>
              <Button asChild variant="quiet" size="sm" className="-mx-1">
                <Link href={`/${locale}/together/check-ins`}>
                  {tc.historyLink}
                  <ArrowRight aria-hidden strokeWidth={1.5} />
                </Link>
              </Button>
            </div>
          }
          wishesNote
        />
        <CheckInCard
          entry={partnerToday ? partner : null}
          last={partnerToday ? null : partner}
          person={people.partner}
          heading={partnerName}
          empty={interpolate(partner ? tc.notTodayPartner : tc.notYetPartner, { name: partnerName })}
          zone={zone}
          wishesNote
          tilt
        />
      </div>
      <CheckInDialog open={open} onOpenChange={setOpen} partnerName={partnerName} onSaved={setSaved} />
    </>
  );
}

/** One check-in on a postcard: the mood large, then the few words and the wishes. */
export function CheckInCard({
  entry,
  last = null,
  person,
  heading,
  empty,
  zone,
  action,
  wishesNote = false,
  tilt = false,
  className,
}: {
  entry: CheckIn | null;
  /** With no entry today: the last one, shown small under `empty`. */
  last?: CheckIn | null;
  person: Person | null;
  heading: string;
  empty?: string;
  zone: string;
  action?: ReactNode;
  /** Say, under any wishes, that they are not obligations. */
  wishesNote?: boolean;
  tilt?: boolean;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const tc = t.together.checkIn;
  const reduce = useReducedMotion();
  const ink = person?.ink ?? 2;
  const wishes = entry ? NEEDS.flatMap((kind) => (needValue(entry, kind) ? [kind] : [])) : [];

  return (
    <motion.article
      key={entry?.id ?? "empty"}
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.slow, ease: ease.outSoft }}
      className={cn(
        "relative flex flex-col gap-5 rounded-media p-6 shadow-[0_1px_2px_rgb(60_40_30/0.06),0_14px_34px_-24px_rgb(60_40_30/0.4)] sm:p-8",
        tintedSurface,
        tilt && "md:rotate-[0.6deg]",
        className,
      )}
    >
      {/* The ink edge marks whose card it is. */}
      <span aria-hidden className={cn("absolute inset-y-6 left-0 w-0.5", ink === 1 ? "bg-ink-1" : "bg-ink-2")} />
      <header className="flex items-baseline justify-between gap-4">
        <h3 className={cn("type-label", inkText[ink])}>{heading}</h3>
        {entry ? (
          <time dateTime={entry.createdAt} className="text-caption text-ink-soft numerals-tabular">
            {checkInTime(entry.createdAt, locale, zone)}
          </time>
        ) : null}
      </header>
      {entry ? (
        <>
          <p className="flex items-center gap-3 type-heading text-ink">
            <MoodIcon mood={entry.mood} className={cn("size-7 shrink-0", inkText[ink])} />
            {t.together.moods.labels[entry.mood]}
          </p>
          {entry.note ? <p className="max-w-measure whitespace-pre-line text-ink">{entry.note}</p> : null}
          {wishes.length > 0 ? (
            <dl className="flex flex-col gap-3 border-t border-line pt-4">
              {wishes.map((kind) => (
                <div key={kind} className="flex flex-col gap-0.5">
                  <dt className="text-caption text-ink-soft">{tc.needs[kind].label}</dt>
                  <dd className="font-serif text-subheading text-ink">{needValue(entry, kind)}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {wishesNote && wishes.length > 0 ? <p className="text-caption text-ink-soft italic">{tc.wishes}</p> : null}
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-ink-soft italic">{empty}</p>
          {last ? <LastMood entry={last} zone={zone} ink={ink} /> : null}
        </div>
      )}
      {action ? <div className="mt-auto pt-2">{action}</div> : null}
    </motion.article>
  );
}

/**
 * Recording a check-in. `quick` (Home) asks only for the mood and a few
 * words; what would help stays on Together. Either way it is a new entry in
 * the same history, recorded as the signed-in person only.
 */
export function CheckInDialog({
  open,
  onOpenChange,
  partnerName,
  onSaved,
  quick = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partnerName: string;
  onSaved?: (entry: CheckIn) => void;
  quick?: boolean;
}) {
  const { t } = useI18n();
  const tc = t.together.checkIn;
  const router = useRouter();
  const [mood, setMood] = useState<Mood | null>(null);
  const [note, setNote] = useState("");
  const [wishes, setWishes] = useState<Record<NeedKind, string>>({ want: "", need: "", wouldLike: "" });
  const [moodMissing, setMoodMissing] = useState(false);
  const [pending, startTransition] = useTransition();

  const reset = () => {
    setMood(null);
    setNote("");
    setWishes({ want: "", need: "", wouldLike: "" });
    setMoodMissing(false);
  };

  const submit = () => {
    if (!mood) {
      setMoodMissing(true);
      return;
    }
    startTransition(async () => {
      const result = await recordCheckIn({ mood, note, ...wishes }).catch(() => null);
      if (!result?.ok) {
        toast.error(t.together.errors[result?.error ?? "failed"]);
        return;
      }
      onSaved?.(result.data);
      toast(tc.saved);
      onOpenChange(false);
      reset();
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={quick ? tc.quickTitle : tc.dialogTitle}
        description={interpolate(quick ? tc.quickBody : tc.dialogBody, { name: partnerName })}
      >
        <form
          className="flex flex-col gap-8"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <fieldset className="flex flex-col gap-3" aria-describedby={moodMissing ? "check-in-mood-error" : undefined}>
            <legend className="mb-3 type-label text-ink">{tc.moodLegend}</legend>
            <div role="radiogroup" aria-label={tc.moodLegend} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {MOODS.map((value) => {
                const selected = mood === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setMood(value);
                      setMoodMissing(false);
                    }}
                    className={cn(
                      "flex min-h-20 cursor-pointer flex-col items-center justify-center gap-2 rounded-media px-2 py-3 text-center text-caption transition-[background-color,box-shadow,color] duration-200",
                      selected
                        ? "bg-ivory text-ink shadow-[inset_0_0_0_1.5px_var(--color-brand)]"
                        : "text-ink-soft shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-ivory hover:text-ink",
                    )}
                  >
                    <MoodIcon mood={value} className={cn("size-5", selected ? "text-brand" : "")} />
                    {t.together.moods.labels[value]}
                  </button>
                );
              })}
            </div>
            {moodMissing ? (
              <p id="check-in-mood-error" role="alert" className="text-small text-danger">
                {tc.moodRequired}
              </p>
            ) : null}
          </fieldset>

          <Field label={tc.noteLabel}>
            {(control) => (
              <Textarea
                {...control}
                value={note}
                maxLength={MOOD_NOTE_MAX}
                placeholder={tc.notePlaceholder}
                className="min-h-20"
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </Field>

          {quick ? null : (
            <fieldset className="flex flex-col gap-6">
              <legend className="mb-1 type-label text-ink">{tc.needsLegend}</legend>
              {NEEDS.map((kind) => (
                <div key={kind} className="flex flex-col gap-2.5">
                  <Field label={<span className="font-serif text-subheading normal-case tracking-normal">{tc.needs[kind].label}</span>}>
                    {(control) => (
                      <Input
                        {...control}
                        value={wishes[kind]}
                        maxLength={NEED_MAX}
                        placeholder={tc.needs[kind].placeholder}
                        onChange={(event) => setWishes({ ...wishes, [kind]: event.target.value })}
                      />
                    )}
                  </Field>
                  <ul
                    aria-label={interpolate(tc.suggestionsLabel, { label: tc.needs[kind].label })}
                    className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
                  >
                    {tc.suggestions[kind].map((suggestion) => (
                      <li key={suggestion} className="shrink-0">
                        <button
                          type="button"
                          aria-pressed={wishes[kind] === suggestion}
                          onClick={() => setWishes({ ...wishes, [kind]: suggestion })}
                          className={cn(
                            "min-h-9 cursor-pointer rounded-full px-3.5 text-caption whitespace-nowrap transition-colors duration-200",
                            wishes[kind] === suggestion
                              ? "bg-wine text-on-wine"
                              : "bg-ivory text-ink-soft hover:text-ink",
                          )}
                        >
                          {suggestion}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </fieldset>
          )}

          {quick ? null : <p className="text-caption text-ink-soft italic">{tc.wishes}</p>}
          <DialogActions>
            <Button type="button" variant="quiet" onClick={() => onOpenChange(false)}>
              {t.together.bucket.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? tc.saving : tc.save}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}
