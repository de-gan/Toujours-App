"use client";

/** Slide through the days to come, and spend what they would bring. Labels are for development and stay in English. */
import { Droplet, Footprints, Pause, Play } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { STAGE_IDS } from "@/features/tree/constants";
import { TreeCanvas } from "@/features/tree/components/tree-canvas";
import type { Phase } from "@/features/tree/pixel/palette";
import { PixPortrait } from "@/features/tree/pixel/stage";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { FROM, GROWTH } from "../sample";
import { ITEMS, nextSpot, portraitOf, priceOf, SPOTS, spotsOf, type Item, type Size } from "./items";
import { balanceAt, canBuy, dayOf, PACES, wateredBy, type Bought } from "./ledger";
import { HAIR, LOOKS, POSES, SKIN, TOP, WORN, type Look, type Pair } from "./people";
import { arrange, type Placed } from "./visit";
import type { Wish } from "./visitors";

const LAST = 3650;
const JUMPS: [string, number][] = [["Planting", 0], ["1 week", 7], ["1 month", 30], ["3 months", 91], ["6 months", 182], ["1 year", 365], ["2 years", 730], ["5 years", 1825], ["10 years", LAST]];
const GROUPS = ["Flora", "Around the tree", "Magic", "On the tree"] as const;
const PACE_NAMES: Record<(typeof PACES)[number], string> = { 7: "every day", 5: "5 days a week", 3: "3 days a week" };
/** The slider gives the first months as much room as the later years. */
const toDay = (v: number) => Math.round(LAST * (v / 1000) ** 2.4);
const toSlider = (day: number) => Math.round(1000 * (day / LAST) ** (1 / 2.4));

const never = () => () => {};
const midnight = () => new Date().setHours(12, 0, 0, 0);

export function TreeDemo() {
  const { t } = useI18n();
  const today = useSyncExternalStore(never, midnight, () => 0);
  const [day, setDay] = useState(0);
  const [pace, setPace] = useState<(typeof PACES)[number]>(7);
  const [phase, setPhase] = useState<Phase>("evening");
  const [seed, setSeed] = useState(7);
  const [bought, setBought] = useState<Bought[]>([]);
  const [trying, setTrying] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [visit, setVisit] = useState(1);
  const [animals, setAnimals] = useState<Wish>("chance");
  const [people, setPeople] = useState("chance");
  const [pair, setPair] = useState<Pair>(LOOKS);

  // Ten years in about a minute, quicker as the days begin to look alike.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setDay((d) => Math.min(LAST, d + 1 + Math.floor(d / 60))), 160);
    return () => window.clearInterval(timer);
  }, [playing]);
  const running = playing && day < LAST;

  const watered = wateredBy(day, pace);
  const dew = balanceAt(watered, bought, priceOf);
  const stage = STAGE_IDS[FROM.findLastIndex((from) => from <= watered)];
  const date = today ? new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date(new Date(today).setDate(new Date(today).getDate() + day))) : "";

  /** Places in use by others of its size, at any time, so nothing ever lands on something else. */
  const taken = (item: Item) => new Set(bought.filter((b) => b.id !== item.id && !b.away && ITEMS.find((i) => i.id === b.id)?.size === item.size).map((b) => b.spot));
  const pondBought = bought.find((b) => b.id === "pond" && b.at <= watered && !b.away);
  const pond = pondBought ? SPOTS.large[pondBought.spot] : null;
  const change = (id: string, patch: Partial<Bought>) => setBought((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const buy = (item: Item) => {
    if (!canBuy(item.id, watered, bought, priceOf)) return;
    setBought((list) => [...list, { id: item.id, at: watered, spot: nextSpot(item, -1, taken(item), pond), away: false }]);
    setTrying(null);
  };

  const shown = useDeferredValue(watered);
  const { extras, who } = useMemo(() => {
    const used: Record<Size, number> = { small: 0, large: 0, water: 0, seat: 0, shade: 0, tree: 0 };
    const placed = ITEMS.flatMap((item): Placed[] => {
      const own = bought.find((b) => b.id === item.id);
      const here = own && own.at <= shown && !own.away;
      if (all) return [{ item, spot: used[item.size]++, age: 90 }];
      if (here) return [{ item, spot: own.spot, age: shown - own.at }];
      if (trying !== item.id) return [];
      const busy = new Set(bought.filter((b) => !b.away && ITEMS.find((i) => i.id === b.id)?.size === item.size).map((b) => b.spot));
      return [{ item, spot: Math.max(0, nextSpot(item, -1, busy)), age: 90 }];
    });
    return arrange({ seed, cycles: shown, phase, growth: GROWTH, placed, visit: { number: visit, animals, people, pair } });
  }, [bought, trying, all, shown, seed, phase, visit, animals, people, pair]);
  const tree = useMemo(() => ({ seed, cycles: shown, damp: false }), [seed, shown]);

  const field = "h-11 rounded-control bg-ivory px-3 text-small text-ink";
  return (
    <div className="flex flex-col gap-4 p-4 lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-6 lg:overflow-hidden lg:p-6">
      <div className="z-10 -mx-4 -mt-4 flex flex-col gap-3 bg-paper pb-3 max-lg:sticky max-lg:top-0 lg:m-0 lg:min-h-0 lg:p-0">
        <section aria-label="The tree" className="relative h-[58svh] overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1 lg:rounded-sheet">
          <div role="img" aria-label={`The tree after ${watered} watered days`} className="absolute inset-0">
            <TreeCanvas className="size-full" growth={GROWTH} tree={tree} phase={phase} extras={extras} />
          </div>
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
            <p className="rounded-control bg-paper/92 px-3.5 py-2 shadow-float">
              <span className="block font-serif text-body leading-tight text-ink">{t.tree.stages[stage]}</span>
              <span className="text-caption text-ink-soft">{date}</span>
            </p>
            <p className="flex min-h-11 items-center gap-2 rounded-control bg-paper/92 px-3.5 text-small text-ink shadow-float numerals-tabular">
              <Droplet aria-hidden strokeWidth={1.5} className="size-[1.125rem] text-ink-soft" />
              <span className="sr-only">Dewdrops left:</span> <span data-dew>{dew}</span>
            </p>
          </div>
        </section>
        <div className="flex items-center justify-between gap-3 px-4 lg:px-0">
          <p aria-live="polite" data-who className="min-w-0 text-small text-ink-soft text-pretty">{sentence(who)}</p>
          <Button size="sm" variant="secondary" className="min-h-11 shrink-0" onClick={() => setVisit((v) => v + 1)}><Footprints aria-hidden />Visit again</Button>
        </div>
        <div className="flex items-center gap-3 px-4 lg:px-0">
          <Button size="icon" aria-label={running ? "Pause" : "Play the years"} onClick={() => { if (day >= LAST) setDay(0); setPlaying(!running); }}>
            {running ? <Pause aria-hidden /> : <Play aria-hidden />}
          </Button>
          <label className="flex min-w-0 flex-1 flex-col text-small text-ink">
            <span className="flex justify-between gap-3 numerals-tabular"><span>Day {day}</span><span className="text-ink-soft">{watered} watered</span></span>
            <input type="range" min={0} max={1000} value={toSlider(day)} aria-label="Day" aria-valuetext={`Day ${day}, ${date}`} onChange={(e) => { setPlaying(false); setDay(toDay(Number(e.target.value))); }} className="h-11 w-full accent-(--color-primary)" />
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:min-h-0 lg:overflow-y-auto lg:pr-2">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-serif text-subheading text-ink">Our tree, in the days to come</h1>
          <p className="text-small text-ink-soft text-pretty">A preview only: nothing here is saved, and the shop is a proposal. Each watered day brings one Dewdrop.</p>
        </header>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Jump to">
            {JUMPS.map(([name, to]) => (
              <button key={to} type="button" aria-pressed={day === to} onClick={() => { setPlaying(false); setDay(to); }} className={cn("min-h-11 cursor-pointer rounded-control px-3 text-small", day === to ? "bg-primary text-on-primary" : "bg-ivory text-ink")}>{name}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 text-caption text-ink-soft">
            <label className="flex flex-col gap-1">You water it<select value={pace} onChange={(e) => {
              const next = Number(e.target.value) as (typeof PACES)[number];
              setPace(next);
              // the same moment in the tree's life, reached sooner or later
              setDay(Math.min(LAST, dayOf(watered, next)));
            }} className={field}>{PACES.map((p) => <option key={p} value={p}>{PACE_NAMES[p]}</option>)}</select></label>
            <label className="flex flex-col gap-1">Light<select value={phase} onChange={(e) => setPhase(e.target.value as Phase)} className={field}><option>day</option><option>evening</option><option>night</option></select></label>
            <label className="flex flex-col gap-1">Exact day<input type="number" min={0} max={LAST} value={day} onChange={(e) => { setPlaying(false); setDay(Math.max(0, Math.min(LAST, Math.floor(Number(e.target.value)) || 0))); }} className={field} /></label>
            <label className="flex flex-col gap-1">Tree shape<input type="number" min={1} value={seed} onChange={(e) => setSeed(Math.max(1, Math.floor(Number(e.target.value)) || 1))} className={field} /></label>
          </div>
        </div>

        <section aria-labelledby="visits" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="visits" className="font-serif text-[1.375rem] text-ink">Who comes by</h2>
            <p className="text-small text-ink-soft text-pretty">Every visit is a little different. Animals come more often as the tree grows, and about one visit in four finds the two of you there.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-caption text-ink-soft">
            <label className="flex flex-col gap-1">Animals<select value={animals} onChange={(e) => setAnimals(e.target.value as Wish)} className={field}><option value="chance">As they come</option><option value="all">All of them</option><option value="none">None</option></select></label>
            <label className="flex flex-col gap-1">The two of you<select value={people} onChange={(e) => {
              const id = e.target.value;
              setPeople(id);
              // some of it needs a grown tree: go to the first day it can be
              const pose = POSES.find((q) => q.id === id);
              const from = Math.max(pose?.from ?? 0, 60);
              if (pose && watered < from) { setPlaying(false); setDay(Math.min(LAST, dayOf(from, pace))); }
            }} className={field}><option value="chance">Now and then</option>{POSES.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}<option value="none">Not there</option></select></label>
          </div>
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer items-center text-small text-ink underline decoration-stone underline-offset-4">What you two look like</summary>
            <div className="grid grid-cols-2 gap-3 pt-2 text-caption text-ink-soft">
              {([0, 1] as const).map((i) => <LookFields key={i} name={i ? "The other" : "One of you"} look={pair[i]} field={field} onChange={(look) => setPair(i ? [pair[0], look] : [look, pair[1]])} />)}
            </div>
          </details>
        </section>

        <section aria-labelledby="shop" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="shop" className="font-serif text-[1.375rem] text-ink">What Dewdrops could bring</h2>
            <label className="flex min-h-11 items-center gap-2 text-small text-ink"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-4 accent-(--color-primary)" />Show everything</label>
          </div>
          {GROUPS.map((group) => (
            <div key={group} className="flex flex-col">
              <h3 className="text-small text-ink-soft">{group}</h3>
              <ul className="flex flex-col divide-y divide-stone/60">
                {ITEMS.filter((i) => i.group === group).map((item) => {
                  const own = bought.find((b) => b.id === item.id);
                  return (
                    <ShopRow
                      key={item.id}
                      item={item}
                      note={note(item, own, watered, bought, pace)}
                      trying={trying === item.id}
                      onTry={() => setTrying(trying === item.id ? null : item.id)}
                      onBuy={canBuy(item.id, watered, bought, priceOf) && watered >= (item.from ?? 0) ? () => buy(item) : null}
                      owned={own && own.at <= watered ? { away: own.away } : own ? "later" : null}
                      onMove={own && spotsOf(item, pond).length ? () => change(item.id, { spot: nextSpot(item, own.spot, taken(item), pond) }) : null}
                      onAway={() => own && change(item.id, own.away ? { away: false, spot: item.size === "tree" ? own.spot : nextSpot(item, own.spot - 1, taken(item), pond) } : { away: true })}
                    />
                  );
                })}
              </ul>
            </div>
          ))}
          {bought.length ? <Button variant="quiet" className="self-start" onClick={() => setBought([])}>Start the shop again</Button> : null}
        </section>
      </div>
    </div>
  );
}

/** "A stag and a doe, and frogs by the water." */
function sentence(who: readonly string[]) {
  if (!who.length) return "Nobody is here just now.";
  const [first, ...rest] = who;
  const people = /^The two|^One of/.test(first);
  const others = people ? rest : who;
  const list = others.length > 1 ? `${others.slice(0, -1).join(", ")} and ${others.at(-1)}` : (others[0] ?? "");
  const said = list && `${list[0].toUpperCase()}${list.slice(1)}.`;
  return people ? `${first}. ${said}`.trim() : said;
}

function LookFields({ name, look, field, onChange }: { name: string; look: Look; field: string; onChange: (look: Look) => void }) {
  const pick = <K extends "hair" | "skin" | "top">(key: K, label: string, options: Record<Look[K], unknown>) => (
    <label className="flex flex-col gap-1">{label}<select value={look[key]} onChange={(e) => onChange({ ...look, [key]: e.target.value })} className={field}>{Object.keys(options).map((o) => <option key={o}>{o}</option>)}</select></label>
  );
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="pb-1 text-small text-ink">{name}</legend>
      {pick("hair", "Hair", HAIR)}
      <label className="flex flex-col gap-1">Worn<select value={look.worn} onChange={(e) => onChange({ ...look, worn: e.target.value as Look["worn"] })} className={field}>{WORN.map((w) => <option key={w}>{w}</option>)}</select></label>
      {pick("skin", "Skin", SKIN)}
      {pick("top", "Top", TOP)}
    </fieldset>
  );
}

function note(item: Item, own: Bought | undefined, watered: number, bought: readonly Bought[], pace: number): string {
  if (own) return own.at <= watered ? (own.away ? "Yours, put away" : "Yours") : `Yours from day ${dayOf(own.at, pace)}`;
  if (item.from && watered < item.from) return `Once the tree has been watered ${item.from} days`;
  if (canBuy(item.id, watered, bought, priceOf)) return "You could have it today";
  const short = item.price - balanceAt(watered, bought, priceOf);
  return short > 0 ? `In ${short} more watered ${short === 1 ? "day" : "days"}` : "Spent on something you buy later";
}

function ShopRow({ item, note, trying, owned, onTry, onBuy, onMove, onAway }: { item: Item; note: string; trying: boolean; owned: { away: boolean } | "later" | null; onTry: () => void; onBuy: (() => void) | null; onMove: (() => void) | null; onAway: () => void }) {
  const pix = useMemo(() => portraitOf(item), [item]);
  return (
    <li data-item={item.id} className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 py-3">
      <span className="flex size-15 items-center justify-center rounded-control bg-ivory p-1"><PixPortrait pix={pix} className="size-full" /></span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex items-baseline justify-between gap-2 text-body text-ink">
          <span>{item.name}</span>
          <span className="flex shrink-0 items-center gap-1 text-small numerals-tabular"><Droplet aria-hidden strokeWidth={1.5} className="size-3.5 text-ink-soft" />{item.price}<span className="sr-only"> Dewdrops</span></span>
        </p>
        <p className="text-caption text-ink-soft">{note}</p>
        <div className="flex flex-wrap gap-2">
          {owned === "later" ? null : owned ? (
            <>
              {onMove && !owned.away ? <Button size="sm" variant="secondary" className="min-h-11" onClick={onMove} aria-label={`Move ${item.name}`}>Move</Button> : null}
              <Button size="sm" variant="quiet" className="min-h-11" onClick={onAway} aria-label={`${owned.away ? "Put back" : "Put away"} ${item.name}`}>{owned.away ? "Put back" : "Put away"}</Button>
            </>
          ) : (
            <>
              <Button size="sm" className="min-h-11" disabled={!onBuy} onClick={() => onBuy?.()} aria-label={`Buy ${item.name}`}>Buy</Button>
              <Button size="sm" variant="quiet" className="min-h-11" aria-pressed={trying} onClick={onTry} aria-label={`${trying ? "Stop trying" : "Try"} ${item.name}`}>{trying ? "Stop trying" : "Try it"}</Button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
