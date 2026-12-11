"use client";

/**
 * The Together page body: distance, moods, the bucket list. Keeps itself
 * current while open: a change by either of you (a mood, an item, a
 * completion) refreshes the server-rendered data, which is read under RLS.
 */
import { useMemo } from "react";
import type { PartnerInk } from "@/components/brand/partner-ink";
import type { DistanceUnit } from "@/features/settings/constants";
import { useI18n } from "@/i18n/client";
import { useTimeZone } from "@/lib/use-time-zone";
import { useTogetherLive } from "../client/use-together-live";
import type { BucketItem, DistanceView, MoodEntry } from "../types";
import { BucketPanel } from "./bucket-panel";
import { DistancePanel } from "./distance-panel";
import { MoodPanel } from "./mood-panel";

type Person = { id: string; name: string | null; ink: PartnerInk };

export function TogetherExperience({
  spaceId,
  me,
  partner,
  moods,
  bucket,
  distance,
  distanceUnit,
  timeZone: fallbackZone,
}: {
  spaceId: string;
  me: Person;
  partner: Person | null;
  moods: { entries: MoodEntry[]; until: number };
  bucket: BucketItem[];
  distance: DistanceView;
  distanceUnit: DistanceUnit;
  timeZone: string | null;
}) {
  const { t } = useI18n();
  const tt = t.together;
  const timeZone = useTimeZone(fallbackZone);

  const ids = useMemo(
    () => [...moods.entries.map((entry) => entry.id), ...bucket.map((item) => item.id)],
    [moods.entries, bucket],
  );
  useTogetherLive(spaceId, ids);

  const mine = { id: me.id, name: me.name ?? tt.you, ink: me.ink };
  const theirs = partner ? { id: partner.id, name: partner.name ?? tt.someone, ink: partner.ink } : null;
  const names = Object.fromEntries([mine, ...(theirs ? [theirs] : [])].map((person) => [person.id, person.name]));

  return (
    <div className="flex flex-col gap-section">
      <section aria-labelledby="together-distance" className="flex flex-col gap-8">
        <h2 id="together-distance" className="type-heading text-ink">
          {tt.sections.distance}
        </h2>
        <DistancePanel distance={distance} me={mine} partner={theirs ?? { name: tt.someone, ink: 2 }}
          unit={distanceUnit}
        />
      </section>

      <section aria-labelledby="together-moods" className="flex flex-col gap-8">
        <h2 id="together-moods" className="type-heading text-ink">
          {tt.sections.moods}
        </h2>
        <MoodPanel entries={moods.entries} until={moods.until} me={mine} partner={theirs} timeZone={timeZone} />
      </section>

      <section aria-labelledby="together-bucket" className="flex flex-col gap-8">
        <h2 id="together-bucket" className="type-heading text-ink">
          {tt.sections.bucket}
        </h2>
        <BucketPanel items={bucket} names={names} />
      </section>
    </div>
  );
}
