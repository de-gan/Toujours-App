/**
 * Words for the garden: history lines, unlock requirements, relative times.
 * Only formatting: what happened and what is needed come from the database.
 */
import { intlLocale, type Locale } from "@/i18n/config";
import { interpolate } from "@/i18n/format";
import type { Requirement } from "../../catalog";
import {
  isAchievementId,
  isCelestialId,
  isChallengeId,
  isCosmeticId,
  isDecorId,
  isDiscoveryId,
  isFurnishingId,
  isBouquetId,
  isKeepsakeId,
  isMinigameId,
  isProjectId,
  isRoomId,
  isHeartwoodMilestoneId,
  isGroveCreatureId,
  isGroveMomentId,
  isGroveSecretId,
  HEARTWOOD_STAGES,
  isSpeciesId,
  LEDGER_REASONS,
  STAGES,
} from "../../constants";
import type { WorldDictionary } from "../../i18n/en";
import type { LedgerEntry, WorldEvent } from "../../model";

const isHeartwoodStage = (value: string): value is `${(typeof HEARTWOOD_STAGES)[number]}` =>
  (HEARTWOOD_STAGES as readonly number[]).map(String).includes(value);

const capitalize = (text: string) => (text ? text[0].toLocaleUpperCase() + text.slice(1) : text);

/** The thing an event is about, with its article ("a white rose"), or its name. */
function subjectOf(w: WorldDictionary, event: WorldEvent): string {
  const subject = event.subject ?? "";
  if (event.kind === "level_up") return subject;
  if (event.kind === "achievement" && isAchievementId(subject)) return w.achievements[subject].name;
  if (event.kind === "heartwood_milestone" && isHeartwoodMilestoneId(subject)) return w.heartwoodMilestones[subject].news;
  if (event.kind === "heartwood_stage" && isHeartwoodStage(subject)) return w.heartwoodStages[subject].name;
  if (event.kind === "grove_moment" && isGroveMomentId(subject)) return w.groveMoments[subject].did;
  if (event.kind === "grove_moment" && isGroveCreatureId(subject)) return w.groveCreatures[subject].did;
  if (event.kind === "grove_secret" && isGroveSecretId(subject)) return w.groveSecrets[subject].a;
  if (event.kind === "challenge_completed" && isChallengeId(subject)) return w.challenges[subject].name;
  if (isProjectId(subject)) {
    const project = w.projects[subject] as { done: string; started?: string };
    return event.kind === "renovation_started" ? (project.started ?? project.done) : project.done;
  }
  if (isRoomId(subject)) return w.rooms[subject].the;
  if (isSpeciesId(subject)) return w.species[subject].a;
  if (isDecorId(subject)) return w.decorations[subject].a;
  if (isDiscoveryId(subject)) return w.discoveries[subject].a;
  if (isCelestialId(subject)) return w.celestials[subject].a;
  if (isMinigameId(subject)) return w.minigames[subject].a;
  if (isCosmeticId(subject)) return w.cosmetics[subject].a;
  if (isFurnishingId(subject)) return w.furnishings[subject].a;
  if (event.kind === "bouquet_found" && isBouquetId(subject)) return w.bouquets[subject].a;
  if (event.kind === "keepsake_found" && isKeepsakeId(subject)) return w.keepsakes[subject].a;
  return "";
}

/** Actions that repeat (watering every plant, planting a bed) read as one line, with a count. */
const GROUPED = ["watered", "planted", "bloomed", "grove_moment"] as const;
type Grouped = (typeof GROUPED)[number];
const isGrouped = (kind: string): kind is Grouped => (GROUPED as readonly string[]).includes(kind);

/**
 * Edits that are saved again and again (arranging, writing, repainting):
 * a run of them reads as its latest line. Those about one thing (a star, a
 * constellation) only merge with edits to that same thing.
 */
const MERGED = new Set(["arranged", "sky_saved", "cosmetic_used", "star_updated", "constellation_updated", "moved", "house_arranged", "flowers_arranged"]);
const BY_SUBJECT = new Set(["star_updated", "constellation_updated", "moved", "house_arranged", "flowers_arranged"]);

export type HistoryLine = { key: number; event: WorldEvent; count: number };

/**
 * Consecutive events of the same repeating kind, by the same person, on the
 * same calendar day (the world's time zone), become one line.
 */
export function groupEvents(events: WorldEvent[], timeZone: string): HistoryLine[] {
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const lines: HistoryLine[] = [];
  for (const event of events) {
    const last = lines.at(-1);
    if (
      last &&
      (isGrouped(event.kind) || MERGED.has(event.kind)) &&
      last.event.kind === event.kind &&
      last.event.actor_id === event.actor_id &&
      (!BY_SUBJECT.has(event.kind) || last.event.subject === event.subject) &&
      day(last.event.created_at) === day(event.created_at)
    ) {
      last.count += 1;
      continue;
    }
    lines.push({ key: event.id, event, count: 1 });
  }
  return lines;
}

/**
 * The line for one history entry. `me` is the reader: a language whose verb
 * changes with "you" (French: « vous avez ») has its own lines for them.
 */
export function historyLine(w: WorldDictionary, line: HistoryLine, nameOf: (id: string | null) => string, me?: string): string {
  const mine = !!me && line.event.actor_id === me;
  if (line.count > 1 && isGrouped(line.event.kind)) {
    const template = (mine && w.eventsGroupedYou[line.event.kind]) || w.eventsGrouped[line.event.kind];
    return interpolate(template, { actor: nameOf(line.event.actor_id), count: line.count });
  }
  return eventLine(w, line.event, nameOf, me);
}

/** What a ledger row was for: "Daily activity · Flower pairs", "Bought · Rose arch". */
export function ledgerLine(w: WorldDictionary, entry: LedgerEntry): string {
  const reason = (LEDGER_REASONS as readonly string[]).includes(entry.reason)
    ? w.ledgerReasons[entry.reason as (typeof LEDGER_REASONS)[number]]
    : entry.reason;
  const ref = entry.ref ?? "";
  const thing = isSpeciesId(ref)
    ? w.species[ref].name
    : isDecorId(ref)
      ? w.decorations[ref].name
      : isCosmeticId(ref)
        ? w.cosmetics[ref].name
        : isMinigameId(ref)
          ? w.minigames[ref].name
          : isDiscoveryId(ref)
            ? w.discoveries[ref].name
            : isCelestialId(ref)
              ? w.celestials[ref].name
              : isAchievementId(ref)
                ? w.achievements[ref].name
                : isChallengeId(ref)
                  ? w.challenges[ref].name
                  : isProjectId(ref)
                    ? w.projects[ref].name
                    : isRoomId(ref)
                      ? w.rooms[ref].name
                      : isFurnishingId(ref)
                        ? w.furnishings[ref].name
                        : isGroveMomentId(ref)
                          ? w.groveMoments[ref].name
                          : isGroveCreatureId(ref)
                            ? w.groveCreatures[ref].name
                            : isGroveSecretId(ref)
                              ? w.groveSecrets[ref].name
                  : entry.reason === "level" && /^\d+$/.test(ref)
                    ? interpolate(w.units.level, { level: ref })
                    : "";
  return thing ? `${reason} · ${thing}` : reason;
}

export function eventLine(w: WorldDictionary, event: WorldEvent, nameOf: (id: string | null) => string, me?: string): string {
  const item = subjectOf(w, event);
  const template = (!!me && event.actor_id === me && w.eventsYou[event.kind]) || w.events[event.kind];
  return interpolate(template, { actor: nameOf(event.actor_id), item, Item: capitalize(item) });
}

export function stageName(w: WorldDictionary, stage: number): string {
  return w.stages[STAGES[Math.max(0, Math.min(STAGES.length - 1, stage))]];
}

/**
 * "Opens at level 3", or "Earn “First bloom” first", for what isn't unlocked.
 * Renovation steps read as their names; a find stays a hint, so it isn't
 * spoiled. With `met`, only what is still missing is listed.
 */
export function requirementText(
  w: WorldDictionary,
  requirement: Requirement | undefined,
  met?: { level: number; projects: ReadonlySet<string>; achievements: ReadonlySet<string>; discoveries: ReadonlySet<string> },
): string {
  if (!requirement) return w.garden.locked.title;
  const parts: string[] = [];
  if (requirement.level && !(met && met.level >= requirement.level)) parts.push(interpolate(w.garden.locked.level, { level: requirement.level }));
  for (const id of requirement.achievements ?? []) {
    if (isAchievementId(id) && !met?.achievements.has(id)) parts.push(interpolate(w.garden.locked.achievement, { name: w.achievements[id].name }));
  }
  for (const id of requirement.projects ?? []) {
    if (isProjectId(id) && !met?.projects.has(id)) parts.push(interpolate(w.house.project.after, { name: w.projects[id].name }));
  }
  if ((requirement.discoveries ?? []).some((id) => !met?.discoveries.has(id))) parts.push(w.house.project.afterFind);
  return parts.length ? parts.join(" · ") : w.garden.locked.title;
}

/** A line that may begin with a name ("you" mid-sentence), with its first letter capitalised. */
export function sentence(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/** "3 hours ago", "yesterday", "just now", in the page's language. */
export function relativeTime(iso: string, locale: Locale, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat(intlLocale[locale], { numeric: "auto" });
  const abs = Math.abs(seconds);
  if (abs < 45) return format.format(0, "second");
  if (abs < 3600) return format.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return format.format(Math.round(seconds / 3600), "hour");
  return format.format(Math.round(seconds / 86_400), "day");
}

export const capitalized = capitalize;
