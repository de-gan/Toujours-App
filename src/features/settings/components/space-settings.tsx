"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { Field, Input } from "@/components/ui/field";
import { EventDialog } from "@/features/home/components/event-dialog";
import { reunionPhase } from "@/features/home/time";
import type { EventView } from "@/features/home/types";
import { useI18n } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { saveSpaceSettings } from "../actions";
import { DISTANCE_UNITS, SPACE_NAME_MAX, type DistanceUnit } from "../constants";
import type { SettingsError, SettingsView } from "../types";
import { useSave } from "./use-save";

/**
 * What the two of you share. The owner changes the name, "together since"
 * and the distance unit; the partner sees them. Either of you sets the
 * reunion (the same dialog as on Home).
 */
export function SpaceSettings({
  space,
  partnerName,
  reunion,
  checkedAt,
  timeZone,
}: {
  space: SettingsView["space"];
  partnerName: string | null;
  reunion: EventView | null;
  checkedAt: number;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const ts = t.settings.space;
  const day = (value: string) => formatDate(`${value}T12:00:00Z`, locale, "long", "UTC");

  return (
    <div className="flex flex-col gap-10">
      <p className="max-w-measure text-small text-ink-soft">{space.canEdit ? ts.intro : ts.ownerOnly}</p>
      {space.canEdit ? (
        <SpaceForm space={space} />
      ) : (
        <dl className="grid gap-5 sm:grid-cols-2">
          <Item label={ts.name}>{space.name}</Item>
          <Item label={ts.togetherSince}>{space.togetherSince ? day(space.togetherSince) : ts.notSet}</Item>
          <Item label={ts.unit}>{ts.units[space.distanceUnit]}</Item>
        </dl>
      )}
      <dl className="grid gap-5 sm:grid-cols-2">
        <Item label={ts.partner}>{partnerName ?? ts.noPartner}</Item>
        <ReunionItem reunion={reunion} checkedAt={checkedAt} timeZone={timeZone} />
      </dl>
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-ink-soft">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

function SpaceForm({ space }: { space: SettingsView["space"] }) {
  const { t } = useI18n();
  const ts = t.settings.space;
  const [name, setName] = useState(space.name);
  const [since, setSince] = useState(space.togetherSince ?? "");
  const [unit, setUnit] = useState<DistanceUnit>(space.distanceUnit);
  const [error, setError] = useState<SettingsError | null>(null);
  const { pending, save } = useSave();
  const fieldError = (codes: SettingsError[]) =>
    error && codes.includes(error) ? t.settings.errors[error] : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save(() => saveSpaceSettings({ name, togetherSince: since || null, distanceUnit: unit }), {
          onError: (code) => {
            setError(code);
            return ["nameRequired", "nameTooLong", "badDate"].includes(code);
          },
        });
      }}
    >
      <Field label={ts.name} error={fieldError(["nameRequired", "nameTooLong"])}>
        {(control) => (
          <Input
            {...control}
            value={name}
            required
            maxLength={SPACE_NAME_MAX}
            onChange={(change) => {
              setName(change.target.value);
              setError(null);
            }}
          />
        )}
      </Field>
      <Field label={ts.togetherSince} hint={ts.togetherSinceHint} error={fieldError(["badDate"])}>
        {(control) => (
          <Input
            {...control}
            type="date"
            value={since}
            min="1900-01-01"
            onChange={(change) => {
              setSince(change.target.value);
              setError(null);
            }}
          />
        )}
      </Field>
      <Choice
        legend={ts.unit}
        value={unit}
        onChange={setUnit}
        options={DISTANCE_UNITS.map((value) => ({ value, label: ts.units[value] }))}
      />
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        {t.settings.save}
      </Button>
    </form>
  );
}

function ReunionItem({
  reunion,
  checkedAt,
  timeZone,
}: {
  reunion: EventView | null;
  checkedAt: number;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const ts = t.settings.space;
  const viewerZone = useTimeZone(timeZone);
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState(0);
  // As on Home: a reunion that is over is no longer "next".
  const next = reunion && reunionPhase(reunion, checkedAt) !== "past" ? reunion : null;

  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-ink-soft">{ts.reunion}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-4 text-ink">
        <span>{next ? formatDate(next.startAt, locale, "long", next.timeZone) : ts.noReunion}</span>
        <Button
          type="button"
          variant="quiet"
          size="sm"
          onClick={() => {
            setDialog((n) => n + 1);
            setOpen(true);
          }}
        >
          {next ? ts.changeReunion : ts.setReunion}
        </Button>
      </dd>
      <EventDialog key={dialog} open={open} onOpenChange={setOpen} reunion event={next} defaultZone={viewerZone} />
    </div>
  );
}
