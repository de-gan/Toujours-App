"use client";

/**
 * The distance between you: the number, the two cities at either end of an
 * arc, and the time it is in each. Locations are set by hand (a city
 * centre), never tracked. The partner's city and the distance arrive only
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
import { cn } from "@/lib/utils";
import { findPlaces, removeLocation, saveLocation, setLocationSharing } from "../actions";
import { useMinute } from "../client/use-minute";
import type { DistanceView, Place } from "../types";

type Person = { name: string; ink: PartnerInk };

const inkVar: Record<PartnerInk, string> = { 1: "var(--color-ink-1)", 2: "var(--color-ink-2)" };

/** Minutes east of UTC for a zone at a moment. */
function offsetMinutes(timeZone: string, at: number): number | null {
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

function clock(timeZone: string | null, at: number, locale: Locale): string | null {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(intlLocale[locale], { timeZone, hour: "2-digit", minute: "2-digit" }).format(at);
  } catch {
    return null;
  }
}

const KM_TO_MI = 0.621371;

export function DistancePanel({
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
  const [choosing, setChoosing] = useState(false);
  const [pending, startTransition] = useTransition();

  const mine = distance.mine;
  const theirs = distance.partner;
  const together = mine?.sharing && theirs?.sharing && theirs.label && theirs.km !== null;

  const run = (action: () => Promise<{ ok: boolean; error?: keyof typeof t.together.errors }>, message?: string) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(t.together.errors[result.error ?? "failed"]);
        return;
      }
      if (message) toast(message);
      router.refresh();
    });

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
    <div className="flex flex-col gap-10">
      {together && theirs && mine ? (
        <figure className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <p className="type-numeral text-[clamp(4rem,3rem+6vw,9rem)] text-ink">
              {unit === "mi"
                ? interpolate(td.mi, { value: formatNumber(Math.round((theirs.km ?? 0) * KM_TO_MI), locale) })
                : interpolate(td.km, { value: formatNumber(theirs.km ?? 0, locale) })}
            </p>
            <figcaption className="type-standfirst text-ink-soft">
              {(theirs.km ?? 0) < 25 ? td.near : interpolate(td.between, { a: mine.label, b: theirs.label ?? "" })}
            </figcaption>
          </div>

          {/* The two ends: decorative; the names and times are the text below. */}
          <svg aria-hidden viewBox="0 0 600 120" preserveAspectRatio="none" className="h-20 w-full sm:h-28">
            <path
              d="M 12 108 Q 300 -36 588 108"
              fill="none"
              stroke="var(--color-stone)"
              strokeWidth="1.5"
              strokeDasharray="2 7"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <circle cx="12" cy="108" r="6" fill={inkVar[me.ink]} stroke="var(--color-paper)" strokeWidth="2" />
            <circle cx="588" cy="108" r="6" fill={inkVar[partner.ink]} stroke="var(--color-paper)" strokeWidth="2" />
          </svg>
          <div className="-mt-4 flex justify-between gap-6">
            {[
              { person: me, label: mine.label, zone: mine.timezone, align: "items-start text-left" },
              { person: partner, label: theirs.label ?? "", zone: theirs.timezone, align: "items-end text-right" },
            ].map(({ person, label, zone, align }) => (
              <div key={person.name} className={cn("flex flex-col gap-1", align)}>
                <span className="type-label text-ink-soft">{person.name}</span>
                <span className="font-serif text-subheading text-ink">{label}</span>
                {now !== null && clock(zone, now, locale) ? (
                  <span className="text-small text-ink-soft numerals-tabular">{clock(zone, now, locale)}</span>
                ) : null}
              </div>
            ))}
          </div>
          {gap ? <p className="text-small text-ink-soft">{gap}</p> : null}
        </figure>
      ) : (
        <p className="max-w-measure type-standfirst text-ink-soft">
          {!mine
            ? td.setPrompt
            : !mine.sharing
              ? td.notSharing
              : interpolate(td.waitingPartner, { name: partner.name })}
        </p>
      )}

      {/* Your side of it */}
      <div className="flex max-w-content flex-col gap-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="flex items-center gap-2 text-ink">
            <MapPin aria-hidden strokeWidth={1.5} className="size-4 text-ink-soft" />
            <span className="text-small text-ink-soft">{td.yourCity}</span>
            <span className="font-serif text-subheading">{mine?.label ?? td.notSet}</span>
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" size="sm" onClick={() => setChoosing(true)}>
              {mine ? td.change : td.set}
            </Button>
            {mine ? (
              <Button variant="quiet" size="sm" disabled={pending} onClick={() => run(removeLocation, td.removed)}>
                {td.remove}
              </Button>
            ) : null}
          </div>
        </div>
        {mine ? (
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={mine.sharing}
              disabled={pending}
              onChange={(event) => {
                const next = event.target.checked;
                run(() => setLocationSharing(next));
              }}
              className="mt-1 size-4 accent-[var(--color-primary)]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-ink">{interpolate(td.sharing, { name: partner.name })}</span>
              <span className="text-caption text-ink-soft">{interpolate(td.sharingHint, { name: partner.name })}</span>
            </span>
          </label>
        ) : null}
      </div>

      <CityDialog
        open={choosing}
        onOpenChange={setChoosing}
        sharing={mine?.sharing ?? true}
        onSaved={() => {
          setChoosing(false);
          toast(td.saved);
          router.refresh();
        }}
      />
    </div>
  );
}

function CityDialog({
  open,
  onOpenChange,
  sharing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sharing: boolean;
  onSaved: () => void;
}) {
  const { t, locale } = useI18n();
  const td = t.together.distance;
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const latest = useRef(0);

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
      setQuery("");
      setPlaces(null);
      onSaved();
    });

  const showResults = query.trim().length >= 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={td.dialogTitle} description={td.dialogBody}>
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
