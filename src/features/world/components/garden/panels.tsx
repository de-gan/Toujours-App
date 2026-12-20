"use client";

/**
 * What the panel shows for each selection. Every number here (prices,
 * care, rewards, progress) is the database's, from the last world state or
 * the catalog; buttons send actions through `run`, which takes the
 * database's answer.
 */
import { Check, DoorOpen, Droplet, Lock, Move, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber, interpolate, plural } from "@/i18n/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import {
  buyDecoration,
  collectDew,
  loadHistory,
  plantSeed,
  removePlant,
  restoreProject,
  waterPlant,
} from "../../actions";
import { useWorld } from "../../client/store";
import { LIMITS, type DecorId, type PlotId, type SpeciesId } from "../../constants";
import type { WorldEvent, WorldState } from "../../model";
import { PLOTS, type PlaceId } from "../../scene/meadow";
import { DecorPortrait } from "../../art/decor";
import { DiscoveryArt } from "../../art/discoveries";
import { PlantPortrait } from "../../art/plants";
import { metSets, stepsOf } from "../../house/look";
import { StepRow } from "../house/step-row";
import { capitalized, groupEvents, historyLine, relativeTime, requirementText, stageName } from "./format";
import { useEditor } from "./editor";
import { CottagePaints, DewPanel, LevelPanel, PastWeeks, PuzzlePanel } from "./progress-panels";
import { useGarden } from "./garden-context";
import { Fact, Progress, ScenePanel } from "./panel";

const selectState = (s: WorldState) => s;

/** A dewdrop and an amount, the way the garden writes prices. */
export function Dew({ amount, className }: { amount: number; className?: string }) {
  const { locale } = useGarden();
  return (
    <span className={cn("inline-flex items-center gap-1 numerals-tabular", className)}>
      <Droplet aria-hidden className="size-[0.95em] fill-[#8cbccc] text-[#4f7f8f]" strokeWidth={1.6} />
      {formatNumber(amount, locale)}
    </span>
  );
}

function useClose() {
  const { select } = useGarden();
  return () => select(null);
}

/* ---------------------------------------------------------------- plant */

function PlantPanel({ id }: { id: string }) {
  const { store, w, locale, run, pending, setMode, select, error, effects, nameOf, me, catalog } = useGarden();
  const state = useWorld(store, selectState);
  const close = useClose();
  const [confirming, setConfirming] = useState(false);
  // Panels open only in the browser, so the server time is never used.
  const now = useNow(60_000, 0);
  const plant = state.plants.find((p) => p.id === id);
  if (!plant) return null;
  const species = w.species[plant.species_id];
  const info = catalog.speciesById[plant.species_id];
  const next = plant.next;
  const careMet = next ? plant.effective_care >= next.care : true;
  const ageMet = next ? new Date(next.ready_at).getTime() <= now : true;

  return (
    <ScenePanel
      title={species.name}
      eyebrow={`${info ? w.rarities[info.rarity] : ""}${info ? " · " : ""}${stageName(w, plant.stage)}`}
      art={<PlantPortrait species={plant.species_id} stage={plant.stage} className="size-full" />}
      onClose={close}
      error={error}
    >
      <p className="text-small text-ink-soft">{species.description}</p>
      {next ? (
        <div className="flex flex-col gap-1">
          <p className="type-label text-ink-soft">{interpolate(w.garden.plant.next, { stage: stageName(w, next.stage) })}</p>
          <Fact label={w.garden.plant.care}>
            {careMet ? <Check aria-hidden className="mr-1 inline size-3.5 text-[#526d58]" /> : null}
            {interpolate(w.garden.plant.careOf, { care: Math.min(plant.effective_care, next.care), need: next.care })}
          </Fact>
          <Progress value={plant.effective_care} max={next.care} label={w.garden.plant.care} />
          <Fact label={w.garden.plant.age}>
            {ageMet ? (
              <>
                <Check aria-hidden className="mr-1 inline size-3.5 text-[#526d58]" />
                {w.garden.plant.ageReady}
              </>
            ) : (
              interpolate(w.garden.plant.ageFrom, { date: `${formatDate(next.ready_at, locale, "short")}, ${formatDate(next.ready_at, locale, "time")}` })
            )}
          </Fact>
          {careMet && ageMet ? <p className="text-small text-[#526d58]">{w.garden.plant.readySoon}</p> : null}
        </div>
      ) : (
        <p className="text-small">{w.garden.plant.fullyGrown}</p>
      )}
      {plant.stage >= 2 ? <p className="text-caption text-ink-soft">{w.garden.plant.indoors}</p> : null}

      <p className="text-small text-ink-soft">
        {plant.watered_today
          ? plant.watered_by === me.id
            ? w.garden.plant.wateredYou
            : interpolate(w.garden.plant.wateredBy, { name: nameOf(plant.watered_by) })
          : null}
        {plant.watered_today ? ` ${w.garden.plant.again}` : null}
      </p>

      {confirming ? (
        <div className="flex flex-col gap-3 rounded-control bg-ivory p-3">
          <p className="text-small">{interpolate(w.garden.plant.removeConfirm, { item: species.a })}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              size="sm"
              disabled={pending !== null}
              onClick={() => void run("remove", () => removePlant(plant.id), () => close())}
            >
              {pending === "remove" ? w.garden.plant.removing : w.garden.plant.removeYes}
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setConfirming(false)}>
              {w.garden.plant.removeNo}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={plant.watered_today || pending !== null}
            onClick={() => void run("water", () => waterPlant(plant.id), () => effects.emit(plant.id, "water"))}
          >
            <Droplet aria-hidden />
            {pending === "water" ? w.garden.plant.watering : w.garden.plant.water}
          </Button>
          <Button
            variant="secondary"
            disabled={pending !== null}
            onClick={() => {
              setMode({ kind: "move", plant: plant.id });
              select(null);
            }}
          >
            <Move aria-hidden />
            {w.garden.plant.move}
          </Button>
          <Button variant="quiet" size="sm" disabled={pending !== null} onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden />
            {w.garden.plant.remove}
          </Button>
        </div>
      )}
      <p className="text-caption text-ink-soft">
        {plant.planted_by === me.id
          ? interpolate(w.garden.plant.plantedYou, { date: formatDate(plant.planted_at, locale, "long") })
          : interpolate(w.garden.plant.plantedBy, { name: nameOf(plant.planted_by), date: formatDate(plant.planted_at, locale, "long") })}
      </p>
    </ScenePanel>
  );
}

/* ---------------------------------------------------------------- seeds */

function SeedPanel({ plot, slot }: { plot: PlotId; slot: number }) {
  const { store, w, locale, run, pending, select, error, catalog, effects } = useGarden();
  const state = useWorld(store, selectState);
  const close = useClose();
  const [choosing, setChoosing] = useState<SpeciesId | null>(null);
  const kind = PLOTS[plot].kind;
  const owned = (id: SpeciesId) => state.inventory.find((i) => i.species_id === id)?.quantity ?? 0;
  const options = catalog.species
    .filter((s) => s.plot_kinds.includes(kind))
    .map((s) => ({ info: s, owned: owned(s.id), unlocked: state.unlocked.species.includes(s.id) }))
    .sort((a, b) => Number(b.owned > 0) - Number(a.owned > 0) || Number(b.unlocked) - Number(a.unlocked) || a.info.sort - b.info.sort);

  const plant = (species: SpeciesId) => {
    setChoosing(species);
    void run("plant", () => plantSeed({ plot, slot, species }), (next) => {
      const planted = next.plants.find((p) => p.plot_id === plot && p.slot === slot);
      if (planted) {
        effects.emit(planted.id, "planted");
        select({ kind: "plant", id: planted.id });
      }
    }).then(() => setChoosing(null));
  };

  return (
    <ScenePanel title={w.garden.seeds.title} eyebrow={w.plots[plot]} onClose={close} error={error}>
      {options.length === 0 ? <p className="text-small text-ink-soft">{w.garden.seeds.none}</p> : null}
      <ul className="-mx-2 flex flex-col">
        {options.map(({ info, owned: count, unlocked }) => {
          const short = info.seed_cost - state.world.dewdrops;
          const canBuy = count > 0 || short <= 0;
          const disabled = !unlocked || !canBuy || pending !== null;
          return (
            <li key={info.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => plant(info.id)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-control px-2 py-2 text-left transition-colors duration-200",
                  "hover:bg-ivory disabled:cursor-not-allowed disabled:hover:bg-transparent",
                )}
              >
                <span className={cn("size-12 shrink-0", !unlocked && "opacity-40 grayscale")}>
                  <PlantPortrait species={info.id} stage={2} className="size-full" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn("text-small font-medium", !unlocked && "text-ink-soft")}>{w.species[info.id].name}</span>
                  <span className="text-caption text-ink-soft">
                    {w.rarities[info.rarity]}
                    {!unlocked ? (
                      <>
                        {" · "}
                        <Lock aria-hidden className="inline size-3 align-[-1px]" /> {requirementText(w, info.requirement)}
                      </>
                    ) : count > 0 ? (
                      ` · ${plural(w.garden.seeds.owned, count, locale)}`
                    ) : short > 0 ? (
                      ` · ${interpolate(w.garden.seeds.short, { count: short })}`
                    ) : null}
                  </span>
                </span>
                {unlocked ? (
                  <span className={cn("shrink-0 text-small font-semibold", !canBuy && "text-ink-faint")}>
                    {choosing === info.id && pending === "plant" ? (
                      w.garden.seeds.planting
                    ) : count > 0 ? (
                      w.garden.seeds.plant
                    ) : (
                      <Dew amount={info.seed_cost} />
                    )}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </ScenePanel>
  );
}

/* ----------------------------------------------------------- locked plot */

function LockedPlotPanel({ plot }: { plot: PlotId }) {
  const { store, w, catalog } = useGarden();
  const world = useWorld(store, (s: WorldState) => s.world);
  const close = useClose();
  return (
    <ScenePanel title={w.plots[plot]} eyebrow={w.garden.locked.title} onClose={close}>
      <p className="flex items-center gap-2 text-small font-medium">
        <Lock aria-hidden className="size-4" strokeWidth={1.75} />
        {requirementText(w, catalog.plots[plot]?.requirement)}
      </p>
      <p className="text-small text-ink-soft">{w.garden.locked.plot}</p>
      <LevelProgress world={world} />
    </ScenePanel>
  );
}

function LevelProgress({ world }: { world: WorldState["world"] }) {
  const { w } = useGarden();
  if (world.next_level_xp === null) return <p className="text-small text-ink-soft">{w.garden.hud.maxed}</p>;
  const label = interpolate(w.garden.hud.progress, { xp: world.xp - world.level_xp, next: world.next_level_xp - world.level_xp });
  return (
    <div className="flex flex-col gap-1.5">
      <Fact label={interpolate(w.units.level, { level: world.level })}>{label}</Fact>
      <Progress value={world.xp - world.level_xp} max={world.next_level_xp - world.level_xp} label={label} />
    </div>
  );
}

/* ---------------------------------------------------------------- places */

function DewAction() {
  const { store, w, locale, run, pending, me, nameOf, effects } = useGarden();
  const today = useWorld(store, (s: WorldState) => s.today);
  const done = today.activities.find((a) => a.activity === "care");
  if (done) {
    return (
      <p className="text-small text-ink-soft">
        {done.user_id === me.id ? w.garden.places.oak.dewYou : interpolate(w.garden.places.oak.dewBy, { name: nameOf(done.user_id) })}{" "}
        {w.garden.places.oak.dewTomorrow}
      </p>
    );
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-small">{w.garden.places.oak.dewReady}</p>
      <Button disabled={pending !== null} onClick={() => void run("dew", collectDew, () => effects.emit("place:oak", "sparkle"))}>
        <Sparkles aria-hidden />
        {pending === "dew" ? w.garden.places.oak.collecting : plural(w.garden.places.oak.collect, today.dew_available, locale)}
      </Button>
    </div>
  );
}

function PlacePanel({ place }: { place: PlaceId }) {
  const { store, w, locale, select, setMode, catalog } = useGarden();
  const state = useWorld(store, selectState);
  const close = useClose();
  const text = w.garden.places[place];
  return (
    <ScenePanel title={text.name} onClose={close}>
      <p className="text-small text-ink-soft">{text.body}</p>
      {place === "cottage" ? (
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/${locale}/world/house/living`}>
              <DoorOpen aria-hidden strokeWidth={1.7} />
              {w.garden.places.cottage.goInside}
            </Link>
          </Button>
          <Button variant="secondary" onClick={() => select({ kind: "shop" })}>{w.garden.places.cottage.shop}</Button>
          <Button
            variant="secondary"
            onClick={() => {
              select(null);
              setMode({ kind: "edit" });
            }}
          >
            {w.garden.places.cottage.decorate}
          </Button>
        </div>
      ) : null}
      {place === "cottage" ? <CottageOutside /> : null}
      {place === "cottage" ? <CottagePaints /> : null}
      {place === "oak" ? <DewAction /> : null}
      {place === "pond" ? (
        state.unlocked.plots.includes("meadow-pond") ? (
          <p className="text-small">
            {interpolate(w.garden.places.pond.lotuses, {
              count: state.plants.filter((p) => p.plot_id === "meadow-pond").length,
              total: PLOTS["meadow-pond"].slots.length,
            })}
          </p>
        ) : (
          <p className="flex items-center gap-2 text-small font-medium">
            <Lock aria-hidden className="size-4" strokeWidth={1.75} />
            {requirementText(w, catalog.plots["meadow-pond"]?.requirement)}
          </p>
        )
      ) : null}
    </ScenePanel>
  );
}

/** The cottage's outside: its steps, restorable from the garden too. */
function CottageOutside() {
  const { store, w, locale, run, pending, catalog, nameOf, note } = useGarden();
  const state = useWorld(store, selectState);
  const now = useNow(60_000, 0);
  const [busy, setBusy] = useState<string | null>(null);
  const steps = stepsOf(state, catalog, "exterior");
  if (!steps.length) return null;
  const met = metSets(state);
  return (
    <section className="flex flex-col gap-1">
      <h3 className="type-label text-ink-soft">{w.garden.places.cottage.outside}</h3>
      <p className="text-caption text-ink-soft">{w.garden.places.cottage.outsideIntro}</p>
      <ul className="flex flex-col">
        {steps.map((step) => (
          <StepRow
            key={step.project.id}
            step={step}
            w={w}
            locale={locale}
            nameOf={nameOf}
            met={met}
            dewdrops={state.world.dewdrops}
            busy={busy === step.project.id && pending === "restore"}
            disabled={pending !== null}
            now={now}
            onRestore={() => {
              setBusy(step.project.id);
              void run("restore", () => restoreProject(step.project.id), () =>
                note(interpolate(w.house.project.done, { name: w.projects[step.project.id].name }), "news"),
              ).then(() => setBusy(null));
            }}
          />
        ))}
      </ul>
    </section>
  );
}

/* ----------------------------------------------------------- decoration */

function DecorPanel({ id }: { id: string }) {
  const { store, w, setMode, select, nameOf, me } = useGarden();
  const decorations = useWorld(store, (s: WorldState) => s.decorations);
  const close = useClose();
  const decoration = decorations.find((d) => d.id === id);
  if (!decoration) return null;
  const text = w.decorations[decoration.decor_id];
  return (
    <ScenePanel title={text.name} art={<DecorPortrait id={decoration.decor_id} className="size-full" />} onClose={close}>
      <p className="text-small text-ink-soft">{text.description}</p>
      {decoration.placed_by ? (
        <p className="text-caption text-ink-soft">{decoration.placed_by === me.id ? w.garden.decor.placedYou : interpolate(w.garden.decor.placedBy, { name: nameOf(decoration.placed_by) })}</p>
      ) : null}
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => {
          select(null);
          setMode({ kind: "edit" });
        }}
      >
        {w.garden.decor.rearrange}
      </Button>
    </ScenePanel>
  );
}

/* ------------------------------------------------------------------ shop */

function ShopPanel({ bought }: { bought?: string }) {
  const { store, w, locale, run, pending, select, setMode, catalog, error, mode } = useGarden();
  const editor = useEditor();
  const state = useWorld(store, selectState);
  const close = useClose();
  const [buying, setBuying] = useState<DecorId | null>(null);
  const boughtItem = bought ? state.decorations.find((d) => d.id === bought) : undefined;

  const buy = (decor: DecorId) => {
    setBuying(decor);
    const before = new Set(state.decorations.map((d) => d.id));
    void run("buy", () => buyDecoration(decor), (next) => {
      const fresh = next.decorations.find((d) => !before.has(d.id) && d.decor_id === decor);
      select({ kind: "shop", bought: fresh?.id });
    }).then(() => setBuying(null));
  };

  return (
    <ScenePanel title={w.garden.shop.title} onClose={close} error={error}>
      <p className="text-small text-ink-soft">{w.garden.shop.intro}</p>
      {boughtItem ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-ivory p-3" role="status">
          <span className="text-small">
            {interpolate(w.garden.shop.bought, { Item: capitalized(w.decorations[boughtItem.decor_id].a) })}
          </span>
          <Button
            size="sm"
            onClick={() => {
              select(null);
              if (mode.kind !== "edit") setMode({ kind: "edit" });
              editor.choose(boughtItem.id);
            }}
          >
            {w.garden.shop.place}
          </Button>
        </div>
      ) : null}
      <ul className="-mx-2 flex flex-col">
        {catalog.decorations.map((info) => {
          const unlocked = state.unlocked.decorations.includes(info.id);
          const count = state.decorations.filter((d) => d.decor_id === info.id).length;
          const short = info.cost - state.world.dewdrops;
          const disabled = !unlocked || short > 0 || pending !== null;
          return (
            <li key={info.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => buy(info.id)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-control px-2 py-2 text-left transition-colors duration-200 hover:bg-ivory disabled:cursor-not-allowed disabled:hover:bg-transparent"
              >
                <span className={cn("size-12 shrink-0", !unlocked && "opacity-40 grayscale")}>
                  <DecorPortrait id={info.id} className="size-full" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn("text-small font-medium", !unlocked && "text-ink-soft")}>{w.decorations[info.id].name}</span>
                  <span className="text-caption text-ink-soft">
                    {!unlocked ? (
                      <>
                        <Lock aria-hidden className="inline size-3 align-[-1px]" /> {requirementText(w, info.requirement)}
                      </>
                    ) : (
                      <>
                        {w.rarities[info.rarity]}
                        {count > 0 ? ` · ${plural(w.garden.shop.owned, count, locale)}` : null}
                        {short > 0 ? ` · ${interpolate(w.garden.shop.short, { count: short })}` : null}
                      </>
                    )}
                  </span>
                </span>
                {unlocked ? (
                  <span className={cn("shrink-0 text-small font-semibold", short > 0 && "text-ink-faint")}>
                    {buying === info.id && pending === "buy" ? w.garden.shop.buying : <Dew amount={info.cost} />}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </ScenePanel>
  );
}

/* ----------------------------------------------------------------- today */

function Activity({ done, title, detail, action }: { done: boolean; title: string; detail: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
      <span
        aria-hidden
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full",
          done ? "bg-[#526d58] text-[#f3eedf]" : "shadow-[inset_0_0_0_1.5px_var(--color-field)]",
        )}
      >
        {done ? <Check className="size-3.5" strokeWidth={2.4} /> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-small font-medium">{title}</span>
        <span className="text-caption text-ink-soft">{detail}</span>
      </span>
      {action}
    </li>
  );
}

function TodayPanel() {
  const { store, w, locale, me, nameOf, run, pending, effects, error, select } = useGarden();
  const state = useWorld(store, selectState);
  const close = useClose();
  const { activities, discovery } = state.today;
  const doneBy = (activity: string) => activities.find((a) => a.activity === activity);
  const who = (userId: string | null) =>
    userId === me.id ? w.garden.today.doneYou : interpolate(w.garden.today.doneBy, { name: nameOf(userId) });
  const water = doneBy("water");
  const care = doneBy("care");
  const found = doneBy("discovery");
  const solved = doneBy("challenge");
  const puzzle = state.today.minigame;
  const week = state.week;

  return (
    <ScenePanel title={w.garden.today.title} eyebrow={w.phases[state.time.phase]} onClose={close} error={error}>
      <p className="text-small text-ink-soft">{w.garden.today.intro}</p>
      <ul className="flex flex-col">
        <Activity done={Boolean(water)} title={w.garden.today.water} detail={water ? who(water.user_id) : w.garden.today.open} />
        <Activity
          done={Boolean(care)}
          title={w.garden.today.care}
          detail={care ? who(care.user_id) : plural(w.units.dewdrops, state.today.dew_available, locale)}
          action={
            care ? null : (
              <Button size="sm" variant="secondary" disabled={pending !== null} onClick={() => void run("dew", collectDew, () => effects.emit("place:oak", "sparkle"))}>
                {pending === "dew" ? w.garden.places.oak.collecting : w.garden.today.collect}
              </Button>
            )
          }
        />
        <Activity
          done={Boolean(found)}
          title={w.garden.today.discovery}
          detail={
            discovery?.found
              ? discovery.found_by === me.id
                ? interpolate(w.garden.today.foundYou, { item: w.discoveries[discovery.id].a })
                : interpolate(w.garden.today.found, { name: nameOf(discovery.found_by), item: w.discoveries[discovery.id].a })
              : discovery && !discovery.phases.includes(state.time.phase)
                ? w.garden.today.tonight
                : w.garden.today.hidden
          }
        />
        {puzzle ? (
          <Activity
            done={Boolean(solved)}
            title={w.garden.today.puzzle}
            detail={solved ? who(solved.user_id) : w.minigames[puzzle.id].name}
            action={
              <Button size="sm" variant={solved ? "quiet" : "secondary"} onClick={() => select({ kind: "puzzle" })}>
                {solved ? w.garden.puzzle.again : w.garden.today.play}
              </Button>
            }
          />
        ) : null}
      </ul>

      {week ? (
        <section className="flex flex-col gap-2 rounded-control bg-ivory p-4">
          <p className="type-label text-ink-soft">{w.garden.today.week.title}</p>
          <h3 className="font-serif text-lg leading-tight">{w.challenges[week.template_id].name}</h3>
          <p className="text-small text-ink-soft">{interpolate(w.challenges[week.template_id].description, { target: week.target })}</p>
          <Progress value={week.progress} max={week.target} label={interpolate(w.garden.today.week.progress, { progress: week.progress, target: week.target })} />
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-caption text-ink-soft">
            <span>
              {week.completed_at
                ? w.garden.today.week.done
                : interpolate(w.garden.today.week.progress, { progress: week.progress, target: week.target })}
            </span>
            <span>{interpolate(w.garden.today.week.ends, { date: formatDate(new Date(new Date(state.time.week_ends_at).getTime() - 1), locale, "day") })}</span>
          </div>
          {Object.keys(week.contributions).length ? (
            <p className="text-caption">
              {Object.entries(week.contributions)
                .map(([user, count]) => interpolate(w.garden.today.week.share, { name: user === me.id ? w.garden.you : nameOf(user), count }))
                .join(" · ")}
            </p>
          ) : null}
          {!week.completed_at ? (
            <p className="text-caption text-ink-soft">
              {interpolate(w.garden.today.week.reward, { dew: week.reward.dew ?? 0, xp: week.reward.xp ?? 0 })}
            </p>
          ) : null}
        </section>
      ) : null}
      <PastWeeks />
      <p className="text-caption text-ink-soft">{interpolate(w.garden.today.resets, { time: formatDate(state.time.next_day_at, locale, "time") })}</p>
    </ScenePanel>
  );
}

/* --------------------------------------------------------------- history */

function HistoryPanel() {
  const { store, w, locale, nameOf, me } = useGarden();
  const events = useWorld(store, (s: WorldState) => s.events);
  const zone = useWorld(store, (s: WorldState) => s.time.timezone);
  const close = useClose();
  const [earlier, setEarlier] = useState<WorldEvent[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "end">("idle");
  const now = useNow(60_000, 0);
  const known = new Set(events.map((e) => e.id));
  const all = [...events, ...earlier.filter((e) => !known.has(e.id))];

  const more = async () => {
    const last = all.at(-1);
    if (!last) return;
    setState("loading");
    const result = await loadHistory({ before: last.id, limit: LIMITS.historyPage });
    if (result.ok) {
      setEarlier((current) => [...current, ...result.data]);
      setState(result.data.length < LIMITS.historyPage ? "end" : "idle");
    } else {
      setState("idle");
    }
  };

  return (
    <ScenePanel title={w.garden.history.title} onClose={close}>
      {all.length === 0 ? <p className="text-small text-ink-soft">{w.garden.history.empty}</p> : null}
      <ol className="flex flex-col">
        {groupEvents(all, zone).map((line) => (
          <li key={line.key} className="flex items-baseline justify-between gap-4 border-b border-line py-2 last:border-b-0">
            <span className="text-small">{historyLine(w, line, nameOf, me.id)}</span>
            <time dateTime={line.event.created_at} className="shrink-0 text-caption text-ink-soft">
              {relativeTime(line.event.created_at, locale, now)}
            </time>
          </li>
        ))}
      </ol>
      {all.length >= 20 && state !== "end" ? (
        <Button variant="secondary" size="sm" className="self-start" disabled={state === "loading"} onClick={() => void more()}>
          {state === "loading" ? w.garden.history.loading : w.garden.history.more}
        </Button>
      ) : null}
      {state === "end" ? <p className="text-caption text-ink-soft">{w.garden.history.end}</p> : null}
    </ScenePanel>
  );
}

/* ----------------------------------------------------------------- found */

function FoundPanel({ id, seed }: { id: import("../../constants").DiscoveryId; seed: SpeciesId | null }) {
  const { w } = useGarden();
  const close = useClose();
  const text = w.discoveries[id];
  return (
    <ScenePanel
      title={interpolate(w.garden.discovery.found, { item: text.a })}
      art={<DiscoveryArt id={id} className="size-full" />}
      onClose={close}
    >
      <p className="text-small text-ink-soft">{text.description}</p>
      {seed ? <p className="text-small">{interpolate(w.garden.discovery.seed, { item: w.species[seed].name })}</p> : null}
      <Button className="self-start" onClick={close}>
        {w.garden.discovery.keep}
      </Button>
    </ScenePanel>
  );
}

/* ------------------------------------------------------------------ host */

export function PanelContent() {
  const { selection } = useGarden();
  if (!selection) return null;
  switch (selection.kind) {
    case "plant":
      return <PlantPanel key={`plant:${selection.id}`} id={selection.id} />;
    case "slot":
      return <SeedPanel key={`slot:${selection.plot}:${selection.slot}`} plot={selection.plot} slot={selection.slot} />;
    case "lockedPlot":
      return <LockedPlotPanel key={`locked:${selection.plot}`} plot={selection.plot} />;
    case "place":
      return <PlacePanel key={`place:${selection.place}`} place={selection.place} />;
    case "decor":
      return <DecorPanel key={`decor:${selection.id}`} id={selection.id} />;
    case "shop":
      return <ShopPanel key="shop" bought={selection.bought} />;
    case "today":
      return <TodayPanel key="today" />;
    case "history":
      return <HistoryPanel key="history" />;
    case "level":
      return <LevelPanel key="level" />;
    case "dew":
      return <DewPanel key="dew" />;
    case "puzzle":
      return <PuzzlePanel key="puzzle" />;
    case "found":
      return <FoundPanel key={`found:${selection.id}`} id={selection.id} seed={selection.seed} />;
  }
}

export { LevelProgress };
