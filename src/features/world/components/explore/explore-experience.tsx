"use client";

/**
 * The world map: the three places, each with a small illustrated view, what
 * it is, whether it is open, what opens it and what can be found and kept
 * there. Everything comes from the world and its catalog: which places are
 * open is the database's answer (world_state's unlocked.locations), the
 * requirements are the catalog's, the finds are the collection's.
 *
 * The Meadow and, once it opens (with the Heartwood in it), the Grove can be
 * walked in. The Sanctuary is shown with its requirements; its scene comes
 * with a later phase. The constellation has its own tab.
 */
import { Check, Circle, Lock, Moon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Section } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { DiscoveryArt } from "../../art/discoveries";
import { PlacePreview } from "../../art/places";
import type { DiscoveryInfo, LocationInfo, WorldCatalog } from "../../catalog";
import { WorldStore, useWorld } from "../../client/store";
import { useWorldLive } from "../../client/use-world-live";
import { isAchievementId, type LocationId } from "../../constants";
import { useWorldI18n } from "../../i18n/client";
import type { WorldState } from "../../model";
import { useClock, usePageHidden } from "../shared/world-hooks";
import { WorldNav } from "../shared/world-nav";

/** What each place keeps, for the map's chips. */
const KEEPS: Record<LocationId, ("flowers" | "decorations" | "finds" | "visitors" | "stars")[]> = {
  meadow: ["flowers", "decorations", "finds"],
  grove: ["finds"],
  sanctuary: ["stars", "visitors", "finds"],
};

const selectAll = (s: WorldState) => s;

export function ExploreExperience({ initial, catalog, spaceId }: { initial: WorldState; catalog: WorldCatalog; spaceId: string }) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const [store] = useState(() => new WorldStore(initial));
  const hidden = usePageHidden();
  useWorldLive(spaceId, store);
  useClock(store);
  const state = useWorld(store, selectAll);

  const found = new Set(state.collection.filter((c) => c.kind === "discovery").map((c) => c.item_id));

  return (
    <div data-paused={hidden || undefined} className="flex flex-col">
      <WorldNav current="explore" w={w} locale={locale} className="mb-8 self-start lg:mb-10" />
      <PageHeader title={w.explore.title} standfirst={w.explore.intro} titleClassName="type-title" />
      <Section>
        <ol className="grid gap-6 lg:grid-cols-3 lg:gap-8">
          {catalog.locations.map((location, index) => (
            <li key={location.id} className="contents">
              <Place
                location={location}
                index={index}
                state={state}
                finds={catalog.discoveryList.filter((d) => d.location_id === location.id)}
                found={found}
                catalog={catalog}
              />
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

function Place({
  location,
  index,
  state,
  finds,
  found,
  catalog,
}: {
  location: LocationInfo;
  index: number;
  state: WorldState;
  finds: DiscoveryInfo[];
  found: Set<string>;
  catalog: WorldCatalog;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const open = state.unlocked.locations.includes(location.id);
  const text = w.locations[location.id];
  const status = open ? w.explore.here : w.explore.locked;
  const level = location.requirement.level;
  const achievements = (location.requirement.achievements ?? []).filter(isAchievementId);
  const earned = new Set(state.achievements.map((a) => a.id));
  const secretOf = (id: string) => catalog.achievements.find((a) => a.id === id)?.secret ?? false;
  const foundHere = finds.filter((d) => found.has(d.id)).length;

  return (
    <article
      aria-label={interpolate(w.explore.label, { name: text.name, status })}
      className="flex flex-col overflow-hidden rounded-media bg-paper shadow-[inset_0_0_0_1px_var(--color-line)]"
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden">
        <PlacePreview id={location.id} phase={state.time.phase} locked={!open} paint={state.world.cosmetics.cottage ?? null} className="absolute inset-0 size-full" />
        <span className="absolute top-3 left-3 rounded-full bg-paper/90 px-2.5 py-1 type-label text-ink numerals-tabular backdrop-blur-sm">
          {index + 1}
        </span>
        <span
          className={cn(
            "absolute top-3 right-3 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-small font-medium backdrop-blur-sm",
            open ? "bg-[#526d58]/92 text-[#f3eedf]" : "bg-[#202b50]/80 text-[#dfe6fb]",
          )}
        >
          {open ? <Check aria-hidden className="size-3.5" strokeWidth={2} /> : <Lock aria-hidden className="size-3.5" strokeWidth={1.8} />}
          {status}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-2">
          <h2 className="font-serif text-[1.5rem] leading-tight text-balance">{text.name}</h2>
          <p className="text-ink-soft">{text.description}</p>
        </div>

        {!open && (level || achievements.length) ? (
          <div className="flex flex-col gap-2">
            <h3 className="type-label text-ink-soft">{w.explore.requires}</h3>
            <ul className="flex flex-col gap-1.5 text-small">
              {level ? (
                <Requirement met={state.world.level >= level}>
                  {interpolate(w.explore.level, { level })}
                  {state.world.level < level ? (
                    <span className="block text-ink-soft numerals-tabular">{interpolate(w.explore.now, { level: state.world.level })}</span>
                  ) : null}
                </Requirement>
              ) : null}
              {achievements.map((id) => {
                const met = earned.has(id);
                const secret = secretOf(id) && !met;
                return (
                  <Requirement key={id} met={met}>
                    {secret ? w.explore.secret : interpolate(w.explore.achievement, { name: w.achievements[id].name })}
                    {secret ? <span className="block text-ink-soft italic">{w.achievements[id].hint}</span> : null}
                  </Requirement>
                );
              })}
            </ul>
          </div>
        ) : null}

        {finds.length ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="type-label text-ink-soft">{w.explore.finds}</h3>
              <span className="text-small text-ink-soft numerals-tabular">
                {interpolate(w.explore.found, { found: foundHere, total: finds.length })}
              </span>
            </div>
            <ul className="flex flex-wrap gap-2">
              {finds.map((find) => {
                const has = found.has(find.id);
                const night = !find.phases.includes("day");
                const name = has ? w.discoveries[find.id].name : w.explore.unknown;
                return (
                  <li
                    key={find.id}
                    title={night ? `${name} · ${w.explore.night}` : name}
                    className={cn("relative grid size-12 place-items-center rounded-control", has ? "bg-ivory" : "bg-stone/60")}
                  >
                    <DiscoveryArt id={find.id} className={cn("size-9", !has && "opacity-30 brightness-0")} />
                    <span className="sr-only">{night ? `${name}, ${w.explore.night}` : name}</span>
                    {night ? (
                      <Moon aria-hidden className="absolute -top-1 -right-1 size-4 rounded-full bg-[#202b50] p-0.5 text-[#d8bb76]" strokeWidth={2} />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <h3 className="type-label text-ink-soft">{w.explore.collect}</h3>
          <ul className="flex flex-wrap gap-1.5">
            {KEEPS[location.id].map((key) => (
              <li key={key} className="rounded-full bg-ivory px-2.5 py-1 text-small text-ink-soft">
                {w.explore.categories[key]}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-auto pt-1">
          {location.id === "meadow" ? (
            <Link href={`/${locale}/world`} className={buttonVariants({ variant: "primary", size: "sm" })}>
              {w.explore.go}
            </Link>
          ) : location.id === "sanctuary" && open ? (
            <Link href={`/${locale}/world/sky`} className={buttonVariants({ variant: "primary", size: "sm" })}>
              {w.explore.sky}
            </Link>
          ) : location.id === "grove" && open && state.heartwood ? (
            <Link href={`/${locale}/world/grove`} className={buttonVariants({ variant: "primary", size: "sm" })}>
              {w.explore.enter}
            </Link>
          ) : open ? (
            <p className="rounded-control bg-ivory px-3 py-2 text-small text-ink-soft">{w.explore.soon}</p>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function Requirement({ met, children }: { met: boolean; children: ReactNode }) {
  const w = useWorldI18n();
  return (
    <li className="flex items-start gap-2">
      {met ? (
        <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[#526d58]" strokeWidth={2} />
      ) : (
        <Circle aria-hidden className="mt-0.5 size-4 shrink-0 text-stone" strokeWidth={2} />
      )}
      <span className="min-w-0">
        {children}
        {met ? <span className="sr-only"> · {w.explore.done}</span> : null}
      </span>
    </li>
  );
}
