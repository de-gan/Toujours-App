"use client";

/**
 * "Kept in the wood" (F-4): a few dated firsts in the Heartwood's story, in
 * the tree's panel. The day the Grove opened, each stage it grew into, the
 * first visitor you met, the first secret found, and the special changes
 * (those your other achievements brought). Each with who and when; never
 * counts or tallies. All of it comes from the snapshot: nothing new is stored.
 */
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { HEARTWOOD_MILESTONE_STAGE, HEARTWOOD_SPECIAL_MILESTONES, type HeartwoodStage } from "../../constants";
import { useWorldI18n } from "../../i18n/client";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldHeartwood } from "../../model";

type Kept = { key: string; text: string; by: string | null; at: string };

/** The story so far, oldest first. */
export function keptInTheWood(w: WorldDictionary, h: WorldHeartwood): Kept[] {
  const kept: Kept[] = [{ key: "opened", text: w.grove.kept.opened, by: h.opened_by, at: h.opened_at }];

  // A stage arrives with its first change: the earliest one reached at that stage.
  const firstAt = new Map<HeartwoodStage, { by: string | null; at: string }>();
  for (const m of h.milestones) {
    if (HEARTWOOD_SPECIAL_MILESTONES.includes(m.id)) continue;
    const stage = HEARTWOOD_MILESTONE_STAGE[m.id];
    const known = firstAt.get(stage);
    if (!known || m.at < known.at) firstAt.set(stage, { by: m.by, at: m.at });
  }
  for (const [stage, first] of firstAt) {
    if (stage > 1) kept.push({ key: `stage:${stage}`, text: interpolate(w.grove.kept.stage, { name: w.heartwoodStages[stage].name }), ...first });
  }

  const visitor = [...h.creatures].sort((a, b) => a.at.localeCompare(b.at))[0];
  if (visitor) kept.push({ key: "visitor", text: interpolate(w.grove.kept.visitor, { name: w.groveCreatures[visitor.id].name }), by: visitor.by, at: visitor.at });

  const secret = h.secrets.filter((s) => s.found && s.found_at).sort((a, b) => a.found_at!.localeCompare(b.found_at!))[0];
  if (secret) kept.push({ key: "secret", text: interpolate(w.grove.kept.secret, { name: w.groveSecrets[secret.id].name }), by: secret.found_by, at: secret.found_at! });

  for (const m of h.milestones) {
    if (HEARTWOOD_SPECIAL_MILESTONES.includes(m.id)) kept.push({ key: m.id, text: w.heartwoodMilestones[m.id].name, by: m.by, at: m.at });
  }
  return kept.sort((a, b) => a.at.localeCompare(b.at));
}

export function KeptInTheWood({ heartwood, timeZone, nameOf }: { heartwood: WorldHeartwood; timeZone: string; nameOf: (id: string | null) => string }) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const kept = keptInTheWood(w, heartwood);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="type-label text-ink-soft">{w.grove.kept.title}</h3>
      <ol className="flex flex-col gap-2 border-l border-line pl-3">
        {kept.map((k) => (
          <li key={k.key} className="flex flex-col">
            <span className="font-serif text-body text-ink">{k.text}</span>
            <span className="text-caption text-ink-soft">
              {interpolate(w.grove.kept.when, { name: nameOf(k.by), date: formatDate(k.at, locale, "long", timeZone) })}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
