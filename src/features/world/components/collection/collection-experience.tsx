"use client";

/**
 * The shared collection: every flower, decoration, find and sky visitor the
 * world has, the Grove's visitors and secrets, and every achievement, each found or not yet. Found things show
 * who found them first and when; things not yet found show how they come
 * (a shop, a level, an achievement), and finds keep their surprise: until
 * one of you finds it, a find is a silhouette with a hint, never its name.
 * Secret achievements show only their hint until they happen.
 *
 * What counts as found is the database's collection; progress toward an
 * achievement is its counter. The page updates live, like the garden.
 */
import { Award, Moon } from "lucide-react";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Section } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { DecorPortrait } from "../../art/decor";
import { DiscoveryArt } from "../../art/discoveries";
import { CreatureArt, SecretArt } from "../../art/heartwood/moments";
import { PlantPortrait } from "../../art/plants";
import { KeepsakeArt } from "../../art/house/keepsakes";
import { bouquetSample } from "../../house/life";
import { PieceIcon } from "../house/furnishings-layer";
import { isFurnishingId } from "../../constants";
import type { AchievementInfo, Requirement, Reward, WorldCatalog } from "../../catalog";
import { WorldStore, useWorld } from "../../client/store";
import { useWorldLive } from "../../client/use-world-live";
import { ACHIEVEMENT_CATEGORIES, GROVE_CREATURE_IDS, GROVE_SECRET_IDS, type Rarity } from "../../constants";
import { useWorldI18n } from "../../i18n/client";
import type { WorldDictionary } from "../../i18n/en";
import type { WorldState } from "../../model";
import { CelestialGlyph, SkyDefs, StarPortrait } from "../../sky/art";
import { requirementText } from "../garden/format";
import type { Person } from "../garden/garden-context";
import { Fact, Progress } from "../garden/panel";
import { useClock } from "../shared/world-hooks";
import { WorldNav } from "../shared/world-nav";

const TABS = ["flowers", "decorations", "finds", "home", "grove", "sky", "achievements"] as const;
type Tab = (typeof TABS)[number];
const FILTERS = ["all", "found", "missing"] as const;
type Filter = (typeof FILTERS)[number];

/** One thing in the collection, as the grid and its details show it. */
type Entry = {
  key: string;
  tab: Tab;
  found: boolean;
  /** Shown on the tile and as the title of its details. */
  name: string;
  art: ReactNode;
  rarity?: Rarity;
  first?: { at: string; by: string | null; count: number };
  /** Only for things found (or never secret). */
  description?: string;
  /** How it comes, while not found yet. */
  how?: string;
  facts?: { label: string; value: string }[];
  /** Achievements: their group, progress and reward. */
  category?: (typeof ACHIEVEMENT_CATEGORIES)[number];
  progress?: { value: number; threshold: number };
  reward?: string;
  night?: boolean;
  /** Drawn on the night sky (sky visitors, stars). */
  dark?: boolean;
};

const selectAll = (s: WorldState) => s;

const RARITY_DOT: Record<Rarity, string> = {
  common: "bg-[#a9be98]",
  uncommon: "bg-[#7fa3dc]",
  rare: "bg-[#8b6cc4]",
  legendary: "bg-[#d8bb76]",
};

function rewardText(w: WorldDictionary, reward: Reward, locale: Parameters<typeof plural>[2]): string {
  const parts: string[] = [];
  if (reward.dew) parts.push(plural(w.units.dewdrops, reward.dew, locale));
  if (reward.xp) parts.push(interpolate(w.units.xp, { count: reward.xp }));
  if (reward.star) parts.push(reward.star.special ? w.collection.rewardSpecial : w.collection.rewardStar);
  return parts.join(" · ");
}

export function CollectionExperience({
  initial,
  catalog,
  me,
  partner,
  spaceId,
}: {
  initial: WorldState;
  catalog: WorldCatalog;
  me: Person;
  partner: Person | null;
  spaceId: string;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const [store] = useState(() => new WorldStore(initial));
  useWorldLive(spaceId, store);
  useClock(store);
  const state = useWorld(store, selectAll);
  const [tab, setTab] = useState<Tab>("flowers");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const entries = useMemo(() => buildEntries(w, state, catalog, locale), [w, state, catalog, locale]);
  const inTab = entries.filter((e) => e.tab === tab);
  const shown = inTab.filter((e) => filter === "all" || (filter === "found") === e.found);
  // The dialog keeps showing what it showed while it closes.
  const [lastOpen, setLastOpen] = useState<string | null>(null);
  if (open && open !== lastOpen) setLastOpen(open);
  const detail = entries.find((e) => e.key === (open ?? lastOpen)) ?? null;

  const nameOf = (id: string | null) => (id === me.id ? null : id && partner && id === partner.id ? partner.name : w.garden.partner);
  const firstLine = (entry: Entry, first: NonNullable<Entry["first"]>) => {
    const date = formatDate(first.at, locale, "short", state.time.timezone);
    if (entry.tab === "achievements") return interpolate(w.collection.achieved, { date });
    const name = nameOf(first.by);
    return name === null ? interpolate(w.collection.firstByYou, { date }) : interpolate(w.collection.firstBy, { name, date });
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const groups =
    tab === "achievements"
      ? ACHIEVEMENT_CATEGORIES.map((category) => ({ category, items: shown.filter((e) => e.category === category) })).filter((g) => g.items.length)
      : [{ category: null, items: shown }];

  return (
    <div className="flex flex-col">
      <SkyDefs />
      <WorldNav current="collection" w={w} locale={locale} className="mb-8 self-start lg:mb-10" />
      <PageHeader title={w.collection.title} standfirst={w.collection.intro} titleClassName="type-title" />
      <Section className="flex flex-col gap-6">
        <div className="-mx-gutter overflow-x-auto px-gutter [scrollbar-width:none] sm:mx-0 sm:px-0">
          <div role="tablist" aria-label={w.collection.title} className="flex w-max gap-1 border-b border-line">
            {TABS.map((key) => {
              const all = entries.filter((e) => e.tab === key);
              const selected = key === tab;
              return (
                <button
                  key={key}
                  ref={(node) => {
                    tabRefs.current[key] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`collection-tab-${key}`}
                  aria-selected={selected}
                  aria-controls="collection-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(key)}
                  onKeyDown={onTabKey}
                  className={cn(
                    "-mb-px flex h-11 cursor-pointer items-center gap-2 border-b-2 px-3 text-small font-medium whitespace-nowrap transition-colors duration-200",
                    selected ? "border-[#526d58] text-ink" : "border-transparent text-ink-soft hover:text-ink",
                  )}
                >
                  {w.collection.tabs[key]}
                  <span className="text-ink-soft numerals-tabular">
                    {all.filter((e) => e.found).length}/{all.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div id="collection-panel" role="tabpanel" aria-labelledby={`collection-tab-${tab}`} className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label={w.collection.filter} className="flex gap-1 rounded-full bg-ivory p-1">
              {FILTERS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                  className={cn(
                    "h-9 cursor-pointer rounded-full px-3.5 text-small font-medium transition-colors duration-200",
                    filter === key ? "bg-paper text-ink shadow-[0_1px_3px_rgb(20_24_40/0.12)]" : "text-ink-soft hover:text-ink",
                  )}
                >
                  {w.collection[key]}
                </button>
              ))}
            </div>
            <p className="text-small text-ink-soft numerals-tabular" aria-live="polite">
              {interpolate(w.collection.count, { found: inTab.filter((e) => e.found).length, total: inTab.length })}
            </p>
          </div>

          {shown.length === 0 ? (
            <p className="rounded-media bg-ivory px-5 py-8 text-center text-ink-soft">{w.collection.empty}</p>
          ) : (
            groups.map((group) => (
              <div key={group.category ?? "all"} className="flex flex-col gap-3">
                {group.category ? <h2 className="type-label text-ink-soft">{w.achievementCategories[group.category]}</h2> : null}
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {group.items.map((entry) => (
                    <li key={entry.key}>
                      <Tile entry={entry} timeZone={state.time.timezone} onOpen={() => setOpen(entry.key)} />
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </Section>

      <Dialog open={open !== null} onOpenChange={(next) => (next ? null : setOpen(null))}>
        {detail ? (
          <DialogContent title={detail.name}>
            <div className="flex flex-col gap-4">
              <div className={cn("mx-auto grid size-28 place-items-center rounded-media", detail.dark ? "bg-[#202b50]" : "bg-ivory")}>
                <span className={cn("grid size-full place-items-center", !detail.found && detail.tab !== "achievements" && "opacity-35 grayscale")}>
                  {detail.art}
                </span>
              </div>
              {detail.description ? <p className="text-ink-soft">{detail.description}</p> : null}
              {detail.progress && !detail.found ? (
                <div className="flex flex-col gap-2">
                  <Progress
                    value={detail.progress.value}
                    max={detail.progress.threshold}
                    label={interpolate(w.collection.progress, { value: Math.min(detail.progress.value, detail.progress.threshold), threshold: detail.progress.threshold })}
                  />
                  <p className="text-small text-ink-soft numerals-tabular">
                    {interpolate(w.collection.progress, { value: Math.min(detail.progress.value, detail.progress.threshold), threshold: detail.progress.threshold })}
                  </p>
                </div>
              ) : null}
              <div className="flex flex-col">
                {detail.rarity ? (
                  <Fact label={w.collection.rarity}>
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className={cn("size-2 rounded-full", RARITY_DOT[detail.rarity])} />
                      {w.rarities[detail.rarity]}
                    </span>
                  </Fact>
                ) : null}
                {detail.facts?.map((fact) => (
                  <Fact key={fact.label} label={fact.label}>
                    {fact.value}
                  </Fact>
                ))}
                {detail.reward ? <Fact label={w.collection.reward}>{detail.reward}</Fact> : null}
              </div>
              {detail.first ? (
                <p className="type-label text-ink-soft">
                  {firstLine(detail, detail.first)}
                  {detail.tab !== "achievements" && detail.first.count > 1 ? ` · ${plural(w.collection.times, detail.first.count, locale)}` : null}
                </p>
              ) : null}
              {!detail.found && detail.how ? (
                <p className="rounded-control bg-ivory px-3 py-2 text-small text-ink-soft">
                  <span className="font-medium text-ink">{w.collection.hint}: </span>
                  {detail.how}
                </p>
              ) : null}
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

function Tile({ entry, timeZone, onOpen }: { entry: Entry; timeZone: string; onOpen: () => void }) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className={cn(
        "group flex h-full w-full cursor-pointer flex-col items-center gap-2 rounded-media p-3 pt-4 text-center transition-colors duration-200",
        "shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-ivory focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526d58]",
        entry.found ? "bg-paper" : "bg-paper/60",
      )}
    >
      <span className={cn("relative grid size-16 place-items-center rounded-full", entry.dark ? "bg-[#202b50]" : "bg-ivory")}>
        <span className={cn("grid size-full place-items-center", !entry.found && entry.tab !== "achievements" && "opacity-35 grayscale")}>{entry.art}</span>
        {entry.night ? (
          <Moon aria-hidden className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-[#202b50] p-0.5 text-[#d8bb76]" strokeWidth={2} />
        ) : null}
      </span>
      <span className={cn("text-small leading-snug text-balance", entry.found ? "text-ink" : "text-ink-soft")}>{entry.name}</span>
      {entry.progress && !entry.found ? (
        <span className="w-full px-1">
          <Progress value={entry.progress.value} max={entry.progress.threshold} label={entry.name} />
        </span>
      ) : null}
      <span className="mt-auto flex items-center gap-1.5 text-[0.75rem] text-ink-soft">
        {entry.rarity ? <span aria-hidden className={cn("size-1.5 rounded-full", RARITY_DOT[entry.rarity])} /> : null}
        {entry.rarity
          ? w.rarities[entry.rarity]
          : entry.first
            ? formatDate(entry.first.at, locale, "short", timeZone)
            : w.collection.notYetAchievement}
      </span>
    </button>
  );
}

function howFromShop(w: WorldDictionary, unlocked: boolean, requirement: Requirement, cost: number, locale: Parameters<typeof plural>[2]): string {
  return unlocked ? `${w.collection.shop} · ${plural(w.units.dewdrops, cost, locale)}` : requirementText(w, requirement);
}

function buildEntries(w: WorldDictionary, state: WorldState, catalog: WorldCatalog, locale: Parameters<typeof plural>[2]): Entry[] {
  const kept = new Map(state.collection.map((c) => [`${c.kind}:${c.item_id}`, c]));
  const first = (kind: string, id: string) => {
    const row = kept.get(`${kind}:${id}`);
    return row ? { at: row.first_at, by: row.first_by, count: row.count } : undefined;
  };
  const earned = new Map(state.achievements.map((a) => [a.id, a]));
  const openPlaces = new Set(state.unlocked.locations);
  const list: Entry[] = [];

  for (const species of catalog.species) {
    const found = first("species", species.id);
    const fromFind = catalog.discoveryList.find((d) => d.seed === species.id);
    const unlocked = state.unlocked.species.includes(species.id);
    list.push({
      key: `species:${species.id}`,
      tab: "flowers",
      found: !!found,
      name: w.species[species.id].name,
      art: <PlantPortrait species={species.id} stage={2} className="size-14" />,
      rarity: species.rarity,
      first: found,
      description: w.species[species.id].description,
      how: fromFind && species.seed_cost === 0 ? w.collection.seed : howFromShop(w, unlocked, species.requirement, species.seed_cost, locale),
    });
  }

  for (const decor of catalog.decorations) {
    const found = first("decor", decor.id);
    list.push({
      key: `decor:${decor.id}`,
      tab: "decorations",
      found: !!found,
      name: w.decorations[decor.id].name,
      art: <DecorPortrait id={decor.id} className="size-14" />,
      rarity: decor.rarity,
      first: found,
      description: w.decorations[decor.id].description,
      how: howFromShop(w, state.unlocked.decorations.includes(decor.id), decor.requirement, decor.cost, locale),
    });
  }

  for (const find of catalog.discoveryList) {
    const found = first("discovery", find.id);
    const place = w.locations[find.location_id].name;
    const night = !find.phases.includes("day");
    const needs = (find.requirement.achievements ?? []).find((id) => !earned.has(id as never));
    const needsInfo = needs ? catalog.achievements.find((a) => a.id === needs) : undefined;
    const hints = [
      find.location_id !== "meadow" ? (openPlaces.has(find.location_id) ? place : interpolate(w.collection.laterPlace, { place })) : null,
      needsInfo ? (needsInfo.secret ? w.collection.secretHint : interpolate(w.collection.opensWith, { name: w.achievements[needsInfo.id].name })) : null,
      night ? w.collection.nightOnly : null,
    ].filter((h): h is string => !!h);
    list.push({
      key: `discovery:${find.id}`,
      tab: "finds",
      found: !!found,
      name: found ? w.discoveries[find.id].name : w.collection.notYet,
      art: <DiscoveryArt id={find.id} className={cn("size-12", !found && "brightness-0")} />,
      rarity: find.rarity,
      first: found,
      description: found ? w.discoveries[find.id].description : undefined,
      how: hints.length ? hints.join(" · ") : w.achievements["first-discovery"].hint,
      facts: [{ label: w.collection.where, value: place }],
      night,
    });
  }

  for (const celestial of catalog.celestials) {
    const found = first("celestial", celestial.id);
    list.push({
      key: `celestial:${celestial.id}`,
      tab: "sky",
      found: !!found,
      name: found ? w.celestials[celestial.id].name : w.collection.notYet,
      art: (
        <svg viewBox="-50 -50 100 100" aria-hidden focusable="false" className={cn("size-14", !found && "brightness-0 invert")}>
          <CelestialGlyph id={celestial.id} size={86} />
        </svg>
      ),
      rarity: celestial.rarity,
      first: found,
      description: found ? w.celestials[celestial.id].description : undefined,
      how: `${w.collection.nightOnly} · ${w.achievements["sky-watchers"].hint}`,
      night: true,
      dark: true,
    });
  }

  // The cottage: bouquets made, and keepsakes found. Secret ones keep their surprise.
  for (const bouquet of catalog.bouquets) {
    const found = first("bouquet", bouquet.id);
    const text = w.bouquets[bouquet.id];
    const sample = bouquetSample(bouquet.rule, catalog.species);
    const vessel = isFurnishingId(sample.vessel) ? sample.vessel : "vase-ceramic";
    const hidden = bouquet.secret && !found;
    list.push({
      key: `bouquet:${bouquet.id}`,
      tab: "home",
      found: !!found,
      name: hidden ? w.collection.notYet : text.name,
      art: (
        <PieceIcon
          type={vessel}
          t={catalog.furnishingById[vessel]}
          flowers={sample.stems}
          className={cn("size-14", hidden && "brightness-0 opacity-40")}
        />
      ),
      rarity: bouquet.rarity,
      first: found,
      description: found ? text.description : undefined,
      how: hidden ? `${w.collection.secretHint} ${text.hint}` : `${text.description} ${w.collection.bouquetHow}.`,
    });
  }
  for (const keepsake of catalog.keepsakes) {
    const found = first("keepsake", keepsake.id);
    const text = w.keepsakes[keepsake.id];
    list.push({
      key: `keepsake:${keepsake.id}`,
      tab: "home",
      found: !!found,
      name: found ? text.name : w.collection.notYet,
      art: <KeepsakeArt id={keepsake.id} className={cn("size-12", !found && "brightness-0 opacity-40")} />,
      first: found,
      description: found ? text.description : undefined,
      how: `${w.collection.keepsakeHow} · ${text.hint}`,
      facts: [{ label: w.collection.where, value: keepsake.room ? w.rooms[keepsake.room].name : w.house.books.volumes.herbarium.name }],
    });
  }

  // The Grove: visitors once met, secrets once found. Until then a silhouette and a hint.
  for (const id of GROVE_CREATURE_IDS) {
    const found = first("creature", id);
    const text = w.groveCreatures[id];
    list.push({
      key: `creature:${id}`,
      tab: "grove",
      found: !!found,
      name: found ? text.name : w.collection.notYet,
      art: <CreatureArt id={id} portrait className={cn("size-14", !found && "brightness-0 opacity-40")} />,
      first: found,
      description: found ? text.description : undefined,
      how: w.collection.visitorHow,
      facts: [{ label: w.collection.where, value: w.locations.grove.name }],
    });
  }
  for (const id of GROVE_SECRET_IDS) {
    const found = first("secret", id);
    const text = w.groveSecrets[id];
    list.push({
      key: `secret:${id}`,
      tab: "grove",
      found: !!found,
      name: found ? text.name : w.collection.notYet,
      art: <SecretArt id={id} className={cn("size-14", !found && "brightness-0 opacity-40")} />,
      first: found,
      description: found ? text.description : undefined,
      how: `${w.collection.secretHow} · ${text.hint}`,
      facts: [{ label: w.collection.where, value: w.locations.grove.name }],
    });
  }

  for (const achievement of catalog.achievements) list.push(achievementEntry(w, state, achievement, earned.get(achievement.id), locale));

  return list;
}

function achievementEntry(
  w: WorldDictionary,
  state: WorldState,
  achievement: AchievementInfo,
  earned: WorldState["achievements"][number] | undefined,
  locale: Parameters<typeof plural>[2],
): Entry {
  const text = w.achievements[achievement.id];
  const hidden = achievement.secret && !earned;
  const value = achievement.counter === "level" ? state.world.level : (state.counters[achievement.counter] ?? 0);
  const star = achievement.reward.star;
  return {
    key: `achievement:${achievement.id}`,
    tab: "achievements",
    found: !!earned,
    name: hidden ? w.collection.secret : text.name,
    art: star ? (
      <StarPortrait style={star.style} special={star.special} className={cn("size-14", !earned && "opacity-40 grayscale")} />
    ) : (
      <Award aria-hidden strokeWidth={1.4} className={cn("size-8", earned ? "text-[#b78d67]" : "text-stone")} />
    ),
    category: achievement.category,
    dark: !!star,
    first: earned ? { at: earned.unlocked_at, by: earned.unlocked_by, count: 1 } : undefined,
    description: hidden ? undefined : text.description,
    how: hidden ? `${w.collection.secretHint} ${text.hint}` : text.hint,
    progress: hidden ? undefined : { value, threshold: achievement.threshold },
    reward: hidden ? undefined : rewardText(w, achievement.reward, locale) || undefined,
  };
}
