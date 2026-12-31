"use client";

/**
 * The distance between you, as a strip at the top of Together: the number,
 * the two cities at either end of a small arc, and the time it is in each.
 * Your city, and whether you share it, are set in the "Your city" dialog. A location is a
 * city centre, chosen by hand or, in the iOS app, found by the iPhone when Toujours is opened. The partner's city and the distance arrive only
 * while you both share (get_together_distance); coordinates never leave
 * their owner's row.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { MapPin } from "lucide-react";
import type { PartnerInk } from "@/components/brand/partner-ink";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import type { DistanceUnit } from "@/features/settings/constants";
import { useI18n } from "@/i18n/client";
import { intlLocale, type Locale } from "@/i18n/config";
import { formatNumber, interpolate } from "@/i18n/format";
import { findPlaces, removeLocation, saveLocation, setLocationSharing } from "../actions";
import { rememberAutoCity } from "../client/auto-city";
import { useMinute } from "../client/use-minute";
import type { DistanceView, Place } from "../types";
import { IphoneCity } from "./iphone-city";

type Person = { name: string; ink: PartnerInk };

const inkVar: Record<PartnerInk, string> = { 1: "var(--color-ink-1)", 2: "var(--color-ink-2)" };


/** Minutes east of UTC for a zone at a moment. */
export function offsetMinutes(timeZone: string, at: number): number | null {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value;
    const match = name?.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!match) return 0;
    return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0));
  } catch {
    return null;
  }
}

export function clock(timeZone: string | null, at: number, locale: Locale): string | null {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(intlLocale[locale], { timeZone, hour: "2-digit", minute: "2-digit" }).format(at);
  } catch {
    return null;
  }
}

export const KM_TO_MI = 0.621371;

export function DistanceStrip({
  distance,
  me,
  partner,
  unit,
}: {
  distance: DistanceView;
  me: Person;
  partner: Person;
  /** The space's unit (Settings, owner). */
  unit: DistanceUnit;
}) {
  const { t, locale } = useI18n();
  const td = t.together.distance;
  const router = useRouter();
  const now = useMinute();
  const [open, setOpen] = useState(false);

  const mine = distance.mine;
  const theirs = distance.partner;
  const together = mine?.sharing && theirs?.sharing && theirs.label && theirs.km !== null;

  let gap: string | null = null;
  if (together && now !== null && mine?.timezone && theirs?.timezone) {
    const a = offsetMinutes(mine.timezone, now);
    const b = offsetMinutes(theirs.timezone, now);
    if (a !== null && b !== null) {
      const diff = b - a;
      const hours = `${formatNumber(Math.abs(diff) / 60, locale)} h`;
      gap =
        diff === 0
          ? td.timeApart.same
          : interpolate(diff > 0 ? td.timeApart.ahead : td.timeApart.behind, { name: partner.name, hours });
    }
  }

  return (
    <section
      aria-label={td.yourCity}
      className="flex flex-col gap-4 border-y border-line py-5 md:flex-row md:items-center md:justify-between md:gap-10"
    >
      {together && theirs && mine ? (
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-8">
          <p className="type-numeral shrink-0 text-[clamp(2.25rem,1.8rem+1.6vw,3.25rem)] leading-none text-ink">
            {unit === "mi"
              ? interpolate(td.mi, { value: formatNumber(Math.round((theirs.km ?? 0) * KM_TO_MI), locale) })
              : interpolate(td.km, { value: formatNumber(theirs.km ?? 0, locale) })}
          </p>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-ink">
              <End person={me} label={mine.label} zone={mine.timezone} now={now} />
              {/* The arc between you: decorative. */}
              <svg aria-hidden viewBox="0 0 64 16" className="h-4 w-12 shrink-0 sm:w-16">
                <path
                  d="M 2 14 Q 32 -6 62 14"
                  fill="none"
                  stroke="var(--color-stone)"
                  strokeWidth="1.5"
                  strokeDasharray="2 4"
                  strokeLinecap="round"
                />
              </svg>
              <End person={partner} label={theirs.label ?? ""} zone={theirs.timezone} now={now} />
            </p>
            <p className="text-caption text-ink-soft">
              {(theirs.km ?? 0) < 25 ? td.near : gap}
            </p>
          </div>
        </div>
      ) : (
        <p className="flex max-w-measure items-start gap-3 text-ink-soft">
          <MapPin aria-hidden strokeWidth={1.5} className="mt-1 size-4 shrink-0" />
          {!mine ? td.setPrompt : !mine.sharing ? td.notSharing : interpolate(td.waitingPartner, { name: partner.name })}
        </p>
      )}
      <Button variant="secondary" size="sm" className="self-start md:self-auto" onClick={() => setOpen(true)}>
        <MapPin aria-hidden strokeWidth={1.5} />
        {mine ? td.manage : td.set}
      </Button>

      <CityDialog
        open={open}
        onOpenChange={setOpen}
        mine={mine}
        partnerName={partner.name}
        onChanged={(message) => {
          if (message) toast(message);
          router.refresh();
        }}
      />
    </section>
  );
}

/** One end of the arc: a city in its person's ink, with the time there. */
function End({ person, label, zone, now }: { person: Person; label: string; zone: string | null; now: number | null }) {
  const { locale } = useI18n();
  const time = now !== null ? clock(zone, now, locale) : null;
  return (
    <span className="flex min-w-0 items-baseline gap-2">
      <span aria-hidden className="size-2 shrink-0 translate-y-[-1px] rounded-full" style={{ background: inkVar[person.ink] }} />
      <span className="sr-only">{person.name}: </span>
      <span className="font-serif text-subheading">{label}</span>
      {time ? <span className="shrink-0 text-caption text-ink-soft numerals-tabular">{time}</span> : null}
    </span>
  );
}

export function CityDialog({
  open,
  onOpenChange,
  mine,
  partnerName,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mine: DistanceView["mine"];
  partnerName: string;
  onChanged: (message?: string) => void;
}) {
  const { t, locale } = useI18n();
  const td = t.together.distance;
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const latest = useRef(0);
  const sharing = mine?.sharing ?? true;

  const run = (action: () => Promise<{ ok: boolean; error?: keyof typeof t.together.errors }>, message?: string) =>
    startSaving(async () => {
      const result = await action();
      if (!result.ok) {
        setError(t.together.errors[result.error ?? "failed"]);
        return;
      }
      onChanged(message);
    });

  // Search as the person types, after a short pause; only the newest answer counts.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return;
    const ticket = ++latest.current;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const result = await findPlaces(text, locale);
      if (ticket !== latest.current) return;
      setSearching(false);
      if (result.ok) {
        setPlaces(result.data);
        setError(null);
      } else {
        setPlaces(null);
        setError(t.together.errors[result.error]);
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query, locale, t]);

  const choose = (place: Place) =>
    startSaving(async () => {
      const label = place.country ? `${place.name}, ${place.country}` : place.name;
      const result = await saveLocation({
        label,
        latitude: place.latitude,
        longitude: place.longitude,
        timezone: place.timezone,
        sharing,
      });
      if (!result.ok) {
        setError(t.together.errors[result.error]);
        return;
      }
      // Chosen by hand: the iPhone no longer decides.
      rememberAutoCity(null);
      setQuery("");
      setPlaces(null);
      onOpenChange(false);
      onChanged(td.saved);
    });

  const showResults = query.trim().length >= 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={td.dialogTitle} description={td.dialogBody}>
        {mine ? (
          <div className="flex flex-col gap-4 border-b border-line pb-6">
            <p className="flex flex-wrap items-baseline justify-between gap-3">
              <span className="font-serif text-subheading text-ink">{mine.label}</span>
              <Button variant="quiet" size="sm" disabled={saving} onClick={() => {
                  rememberAutoCity(null);
                  run(removeLocation, td.removed);
                }}>
                {td.remove}
              </Button>
            </p>
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={mine.sharing}
                disabled={saving}
                onChange={(event) => {
                  const next = event.target.checked;
                  run(() => setLocationSharing(next));
                }}
                className="mt-1 size-4 accent-[var(--color-primary)]"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-ink">{interpolate(td.sharing, { name: partnerName })}</span>
                <span className="text-caption text-ink-soft">{interpolate(td.sharingHint, { name: partnerName })}</span>
              </span>
            </label>
          </div>
        ) : null}
        <IphoneCity
          key={mine ? "set" : "none"}
          sharing={sharing}
          disabled={saving}
          onSaved={(message) => {
            onOpenChange(false);
            onChanged(message);
          }}
        />
        <Field label={td.searchLabel}>
          {(control) => (
            <Input
              {...control}
              type="search"
              autoComplete="off"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={td.searchPlaceholder}
            />
          )}
        </Field>
        <div aria-live="polite" className="min-h-6">
          {error ? (
            <p role="alert" className="text-small text-danger">
              {error}
            </p>
          ) : showResults && searching ? (
            <p className="text-small text-ink-soft">{td.searching}</p>
          ) : showResults && places && places.length === 0 ? (
            <p className="text-small text-ink-soft">{td.noResults}</p>
          ) : null}
        </div>
        {showResults && places && places.length > 0 ? (
          <ul aria-label={td.results} className="-mt-4 flex flex-col">
            {places.map((place) => (
              <li key={place.id} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => choose(place)}
                  className="flex min-h-14 w-full cursor-pointer flex-col items-start justify-center gap-0.5 px-1 py-2 text-left transition-colors duration-200 hover:bg-ivory disabled:opacity-50"
                >
                  <span className="font-serif text-subheading text-ink">{place.name}</span>
                  <span className="text-caption text-ink-soft">
                    {[place.region, place.country].filter(Boolean).join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
