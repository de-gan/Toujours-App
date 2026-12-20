"use client";

/**
 * The house's panels, in the garden's ScenePanel: a spot in the room (its
 * steps, and what you can do with it once restored: the lamp, the fire,
 * the kettle, the view, its finish), the restoration book (this room and
 * the outside), decorating the room, and a room that isn't open yet.
 */
import { Flame, Lamp, Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { intlLocale } from "@/i18n/config";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { chooseFinish, lightFire, restoreProject, switchLamp } from "../../actions";
import { useWorld } from "../../client/store";
import { FINISH_SLOTS, type FinishId, type FinishSlot, type HouseArea, type HouseCategory, type RoomId } from "../../constants";
import { areaCount, isBurning, metSets, stepsOf, surfaceProject, surfaceReady, type StepView } from "../../house/look";
import type { WorldState } from "../../model";
import { FLOOR_FINISHES, GLASS_FINISHES, ROOM_DEFAULTS, TEXTILE_FINISHES, WALL_FINISHES } from "../../art/house/looks";
import { relativeTime, requirementText, sentence } from "../garden/format";
import { ScenePanel } from "../garden/panel";
import { useHouse, type HouseSelection } from "./house-context";
import { PieceIcon } from "./furnishings-layer";
import { DewAmount, StepRow } from "./step-row";
import { BooksSection, FlowersSection, KeepsakePanel, MoodControl, MusicSection, NotesSection, PieceActions, PutOutFire, WindowControl } from "./life-panels";

const selectState = (s: WorldState) => s;

/** Which finish slot a category's spot decorates, if any. */
const SLOT_OF: Partial<Record<HouseCategory, FinishSlot>> = { walls: "wall", floor: "floor", window: "window", furniture: "textile" };

export function HousePanel({ selection, now }: { selection: HouseSelection; now: number }) {
  switch (selection.kind) {
    case "spot":
      return <SpotPanel category={selection.category} now={now} />;
    case "book":
      return <BookPanel initial={selection.area} now={now} />;
    case "decorate":
      return <DecoratePanel />;
    case "locked":
      return <LockedPanel room={selection.room} />;
    case "piece":
      return <PiecePanel id={selection.id} now={now} />;
    case "keepsake":
      return <KeepsakePanel id={selection.id} />;
  }
}

/* ------------------------------------------------------------- steps */

function useRestore() {
  const { run, w, note, locale } = useHouse();
  const [busy, setBusy] = useState<string | null>(null);
  const restore = (step: StepView) => {
    setBusy(step.project.id);
    void run("restore", () => restoreProject(step.project.id), (next) => {
      const done = next.house.progress.find((p) => p.project === step.project.id);
      if (done && !done.ready) note(interpolate(w.house.project.started, { time: relativeTime(done.ready_at, locale) }), "news");
      else note(interpolate(w.house.project.done, { name: w.projects[step.project.id].name }), "news");
    }).then(() => setBusy(null));
  };
  return { busy, restore };
}

function Steps({ steps, now }: { steps: StepView[]; now: number }) {
  const { store, w, locale, nameOf, pending, preview } = useHouse();
  const state = useWorld(store, selectState);
  const { busy, restore } = useRestore();
  const met = metSets(state);
  return (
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
          disabled={pending !== null || preview}
          onRestore={() => restore(step)}
          now={now}
        />
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------- spot */

function SpotPanel({ category, now }: { category: HouseCategory; now: number }) {
  const { store, catalog, w, room, select, error } = useHouse();
  const state = useWorld(store, selectState);
  const steps = stepsOf(state, catalog, room, category);
  const slot = SLOT_OF[category];
  const allDone = steps.every((s) => s.status === "done");
  return (
    <ScenePanel title={w.rooms[room].spots[category]} eyebrow={w.house.categories[category]} onClose={() => select(null)} error={error}>
      {category === "lighting" ? <LampControl now={now} /> : null}
      {category === "lighting" ? <MoodControl /> : null}
      {category === "fixtures" && room === "living" ? <FireControl now={now} /> : null}
      {category === "fixtures" && room === "kitchen" ? <KettleControl /> : null}
      {category === "window" ? <WindowControl /> : null}
      {category === "window" && surfaceReady(state, catalog, room, "window") ? (
        <p className="text-small text-ink-soft">
          {interpolate(w.house.window.view, { phase: w.phases[state.time.phase].toLowerCase(), weather: w.weather[state.time.weather?.kind ?? "clear"].toLowerCase() })}
        </p>
      ) : null}
      {slot && allDone && slot in (catalog.roomById[room]?.surfaces ?? {}) ? <FinishPicker slot={slot} compact /> : null}
      {allDone ? <p className="text-small font-medium text-[#3f5f47]">{w.house.project.allDone}</p> : null}
      <Steps steps={steps} now={now} />
    </ScenePanel>
  );
}

function LampControl({ now }: { now: number }) {
  const { store, catalog, w, locale, room, run, pending, nameOf, preview } = useHouse();
  const state = useWorld(store, selectState);
  const info = state.house.rooms.find((r) => r.id === room);
  if (!surfaceReady(state, catalog, room, "lamp")) return <p className="text-small text-ink-soft">{w.house.lamp.needs}</p>;
  const on = info?.lamp_on ?? false;
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant={on ? "secondary" : "primary"}
        className="self-start"
        disabled={pending !== null || preview}
        aria-pressed={on}
        onClick={() => void run("lamp", () => switchLamp({ room, on: !on }))}
      >
        <Lamp aria-hidden className="size-4" strokeWidth={1.7} />
        {on ? w.house.lamp.off : w.house.lamp.on}
      </Button>
      <p className="text-caption text-ink-soft" aria-live="polite">
        {on ? w.house.lamp.isOn : w.house.lamp.isOff}{" "}
        {info?.lamp_at ? sentence(interpolate(on ? w.house.lamp.by : w.house.lamp.byOff, { actor: nameOf(info.lamp_by), time: relativeTime(info.lamp_at, locale, now) })) : null}
      </p>
    </div>
  );
}

function FireControl({ now }: { now: number }) {
  const { store, catalog, w, locale, room, run, pending, nameOf, note, preview } = useHouse();
  const state = useWorld(store, selectState);
  if (!surfaceReady(state, catalog, room, "fire")) return null;
  const info = state.house.rooms.find((r) => r.id === room);
  const burning = isBurning(info?.fire_until ?? null, now);
  const time = (iso: string) => new Intl.DateTimeFormat(intlLocale[locale], { hour: "numeric", minute: "2-digit", timeZone: state.time.timezone }).format(new Date(iso));
  return (
    <div className="flex flex-col gap-2">
      {burning && info?.fire_until ? (
        <p className="text-small">
          {interpolate(w.house.fire.burning, { time: time(info.fire_until) })}{" "}
          <span className="text-ink-soft">{info.fire_by ? sentence(interpolate(w.house.fire.by, { actor: nameOf(info.fire_by) })) : null}</span>
        </p>
      ) : (
        <p className="text-small text-ink-soft">{w.house.fire.cold}</p>
      )}
      <Button
        className="self-start"
        disabled={pending !== null || burning || preview}
        onClick={() => void run("fire", () => lightFire(room), () => note(w.house.fire.lit, "news"))}
      >
        <Flame aria-hidden className="size-4" strokeWidth={1.7} />
        {pending === "fire" ? w.house.fire.lighting : w.house.fire.light}
      </Button>
      <PutOutFire now={now} />
    </div>
  );
}

function KettleControl() {
  const { store, catalog, w, room, kettle } = useHouse();
  const state = useWorld(store, selectState);
  const [sang, setSang] = useState(false);
  useEffect(() => {
    if (!sang) return;
    const t = window.setTimeout(() => setSang(false), 4_000);
    return () => window.clearTimeout(t);
  }, [sang]);
  if (!surfaceReady(state, catalog, room, "stove")) {
    const started = stepsOf(state, catalog, room, "fixtures").some((s) => s.status === "done");
    return started ? <p className="text-small text-ink-soft">{w.house.kettle.cold}</p> : null;
  }
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => {
          kettle();
          setSang(true);
        }}
      >
        {w.house.kettle.put}
      </Button>
      <p className="text-caption text-ink-soft" aria-live="polite">
        {sang ? w.house.kettle.singing : null}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------- book */

function BookPanel({ initial, now }: { initial?: "outside"; now: number }) {
  const { store, catalog, w, room, select, error } = useHouse();
  const state = useWorld(store, selectState);
  const [area, setArea] = useState<HouseArea>(initial === "outside" ? "exterior" : room);
  const tabs: HouseArea[] = [room, "exterior"];
  const count = areaCount(state, catalog, area);
  const steps = stepsOf(state, catalog, area);
  return (
    <ScenePanel title={w.house.book.title} onClose={() => select(null)} error={error}>
      <p className="text-small text-ink-soft">{w.house.book.intro}</p>
      <div role="tablist" aria-label={w.house.book.title} className="flex gap-1 rounded-full bg-ivory p-1">
        {tabs.map((t) => {
          const c = areaCount(state, catalog, t);
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={area === t}
              onClick={() => setArea(t)}
              className={cn(
                "flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full text-small font-medium transition-colors duration-200",
                area === t ? "bg-[#526d58] text-[#f3eedf]" : "text-ink-soft hover:text-ink",
              )}
            >
              {t === "exterior" ? w.house.outside : w.rooms[t].name}
              <span className="text-caption numerals-tabular opacity-80">{interpolate(w.house.book.count, { done: c.done, total: c.total })}</span>
            </button>
          );
        })}
      </div>
      {area === "exterior" ? <p className="text-caption text-ink-soft">{w.house.outsideIntro}</p> : null}
      {count.done === count.total && area !== "exterior" ? (
        <p className="text-small font-medium text-[#3f5f47]">{interpolate(w.house.book.roomDone, { room: w.rooms[area].name })}</p>
      ) : null}
      <div role="tabpanel">
        <Steps steps={order(steps)} now={now} />
      </div>
    </ScenePanel>
  );
}

/** What can be done now first, then what is drying, then what waits, then what is done. */
function order(steps: StepView[]): StepView[] {
  const rank = { available: 0, waiting: 1, locked: 2, done: 3 } as const;
  return [...steps].sort((a, b) => rank[a.status] - rank[b.status] || a.project.sort - b.project.sort);
}

/* ---------------------------------------------------------- decorate */

/** Decorating a room before its furniture is restored: the finishes, and when arranging opens. */
function DecoratePanel() {
  const { catalog, w, room, select, error } = useHouse();
  const info = catalog.roomById[room];
  const surfaces = info?.surfaces ?? {};
  const gate = info?.grid?.project;
  return (
    <ScenePanel title={interpolate(w.house.editor.lockedTitle, { room: w.rooms[room].the })} onClose={() => select(null)} error={error}>
      {gate ? (
        <p className="flex items-start gap-2 text-small text-ink-soft">
          <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} />
          {interpolate(w.house.editor.opensWith, { name: w.projects[gate].name })}
        </p>
      ) : null}
      <p className="text-small text-ink-soft">{w.house.decorate.intro}</p>
      {FINISH_SLOTS.filter((slot) => slot in surfaces).map((slot) => (
        <FinishPicker key={slot} slot={slot} />
      ))}
    </ScenePanel>
  );
}

/** A piece of furniture: what it is, who placed it, and arranging the room. */
function PiecePanel({ id, now }: { id: string; now: number }) {
  const { store, catalog, w, locale, room, select, arrange, canArrange, nameOf, error } = useHouse();
  const state = useWorld(store, selectState);
  const f = state.house.furnishings.find((x) => x.id === id);
  if (!f) return null;
  const t = catalog.furnishingById[f.type];
  return (
    <ScenePanel
      title={w.furnishings[f.type].name}
      eyebrow={t ? w.furnishingCategories[t.category] : undefined}
      onClose={() => select(null)}
      error={error}
      art={<PieceIcon type={f.type} t={t} materials={f.materials} flowers={t?.vessel ? f.flowers : undefined} className="size-16" />}
    >
      <p className="text-small text-ink-soft">{w.furnishings[f.type].description}</p>
      {t ? <PieceActions f={f} t={t} now={now} /> : null}
      {t?.vessel ? <FlowersSection f={f} t={t} /> : null}
      {t?.features.includes("music") ? <MusicSection f={f} /> : null}
      {t?.features.includes("books") ? <BooksSection /> : null}
      {t?.features.includes("notes") ? <NotesSection /> : null}
      {f.placed_by ? (
        <p className="text-caption text-ink-soft">
          {interpolate(w.house.editor.placedBy, { actor: nameOf(f.placed_by) })}
          {f.placed_at ? ` · ${relativeTime(f.placed_at, locale)}` : null}
        </p>
      ) : null}
      {canArrange ? (
        <Button
          variant={t && (Object.keys(t.actions).length || t.vessel || t.features.length) ? "secondary" : "primary"}
          className="self-start"
          onClick={() => arrange(id)}
          aria-label={interpolate(w.house.editor.rearrangeLabel, { room: w.rooms[room].the })}
        >
          {w.house.editor.rearrange}
        </Button>
      ) : null}
    </ScenePanel>
  );
}

export function FinishPicker({ slot, compact = false }: { slot: FinishSlot; compact?: boolean }) {
  const { store, catalog, w, locale, room, run, pending, note, preview } = useHouse();
  const state = useWorld(store, selectState);
  const [busy, setBusy] = useState<string | null>(null);
  const ready = surfaceReady(state, catalog, room, slot);
  const project = surfaceProject(catalog, room, slot);
  const current = state.house.finishes.find((f) => f.room === room && f.slot === slot)?.id ?? null;
  const owned = new Set<string>(state.cosmetics_owned);
  const open = new Set<string>(state.house.finishes_open);
  const met = metSets(state);
  const options = catalog.cosmetics.filter((c) => c.slot === slot && (!c.rooms || c.rooms.includes(room)));

  const choose = (id: FinishId | null) => {
    setBusy(id ?? "original");
    void run("finish", () => chooseFinish({ room, slot, id }), () => note(interpolate(w.house.decorate.changed, { room: capital(w.rooms[room].the) }), "news")).then(() => setBusy(null));
  };

  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-label text-ink-soft">{w.rooms[room].slots[slot]}</h3>
      {!ready ? (
        <p className="flex items-center gap-2 text-caption text-ink-soft">
          <Lock aria-hidden className="size-3.5" strokeWidth={1.8} />
          {interpolate(w.house.decorate.lockedSlot, { name: project ? w.projects[project].name : "" })}
        </p>
      ) : (
        <ul className={cn("-mx-2 flex flex-col", compact && "max-h-64 overflow-y-auto")}>
          <FinishRow
            swatch={<FinishSwatch room={room} slot={slot} id={null} />}
            name={w.house.decorate.original}
            description={w.rooms[room].originals[slot]}
            state={current === null ? "inUse" : "owned"}
            disabled={pending !== null || preview}
            busy={busy === "original" && pending === "finish"}
            onClick={() => choose(null)}
            w={w}
          />
          {options.map((o) => {
            const id = o.id as FinishId;
            const has = owned.has(id);
            const isOpen = open.has(id);
            const text = w.cosmetics[id];
            const short = o.cost - state.world.dewdrops;
            return (
              <FinishRow
                key={id}
                swatch={<FinishSwatch room={room} slot={slot} id={id} />}
                name={text.name}
                description={isOpen ? text.description : interpolate(w.house.decorate.notYet, { requirement: requirementText(w, o.requirement, met) })}
                state={current === id ? "inUse" : has ? "owned" : isOpen ? "buy" : "locked"}
                cost={o.cost}
                locale={locale}
                disabled={pending !== null || preview || (!has && short > 0)}
                busy={busy === id && pending === "finish"}
                onClick={() => choose(id)}
                w={w}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

function FinishRow({
  swatch,
  name,
  description,
  state,
  cost = 0,
  locale = "en",
  disabled,
  busy,
  onClick,
  w,
}: {
  swatch: ReactNode;
  name: string;
  description: string;
  state: "inUse" | "owned" | "buy" | "locked";
  cost?: number;
  locale?: "en" | "fr";
  disabled: boolean;
  busy: boolean;
  onClick: () => void;
  w: ReturnType<typeof useHouse>["w"];
}) {
  return (
    <li className="flex items-center gap-3 rounded-control px-2 py-1.5">
      <span className={cn(state === "locked" && "opacity-50 grayscale")}>{swatch}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-small font-medium">{name}</span>
        <span className="text-caption text-ink-soft">
          {state === "locked" ? <Lock aria-hidden className="mr-1 inline size-3 align-[-1px]" /> : null}
          {description}
        </span>
      </span>
      {state === "inUse" ? (
        <span className="shrink-0 text-caption font-semibold text-[#3f5f47]">{w.house.decorate.inUse}</span>
      ) : state === "owned" ? (
        <Button size="sm" variant="secondary" disabled={disabled} onClick={onClick} aria-label={`${name}: ${w.house.decorate.use}`}>
          {w.house.decorate.use}
        </Button>
      ) : state === "buy" ? (
        <Button size="sm" disabled={disabled} onClick={onClick} aria-label={`${name}: ${interpolate(w.house.decorate.buy, { cost: plural(w.units.dewdrops, cost, locale) })}`}>
          {busy ? w.house.decorate.buying : <DewAmount amount={cost} locale={locale} />}
        </Button>
      ) : null}
    </li>
  );
}

/** A small sample of a finish: a patch of wall, a few boards, a fold of cloth, a pane. */
function FinishSwatch({ room, slot, id }: { room: RoomId; slot: FinishSlot; id: FinishId | null }) {
  const d = ROOM_DEFAULTS[room];
  let a = "#ddd";
  let b = "#ccc";
  let mark: ReactNode = null;
  if (slot === "wall") {
    const look = (id && WALL_FINISHES[id]) || d.wall;
    a = look.base;
    b = look.shade;
    if (look.pattern) mark = <circle cx={18} cy={18} r={5} fill={look.ink} />;
  } else if (slot === "floor") {
    const look = (id && FLOOR_FINISHES[id]) || d.floor;
    a = look.a;
    b = look.kind === "chequer" ? look.b : look.line;
    mark =
      look.kind === "chequer" ? (
        <path d="M0,0h18v18h-18ZM18,18h18v18h-18Z" fill={look.b} />
      ) : (
        <path d="M0,12H36M0,24H36" stroke={look.line} strokeWidth={1.5} />
      );
  } else if (slot === "textile") {
    const look = (id && TEXTILE_FINISHES[id]) || d.textile;
    a = look.main;
    b = look.shade;
    mark = look.pattern ? <path d="M0,12H36M0,24H36M12,0V36M24,0V36" stroke={look.accent} strokeWidth={3} opacity={0.6} /> : <path d="M6,30C14,20 22,18 30,6" stroke={look.accent} strokeWidth={4} fill="none" />;
  } else {
    const glass = (id && GLASS_FINISHES[id]) || "clear";
    a = "#cfe0e8";
    b = "#efe8da";
    mark =
      glass === "leaded" ? (
        <path d="M0,0L36,36M36,0L0,36M18,0L36,18L18,36L0,18Z" stroke="#5b5b60" strokeWidth={1.2} fill="none" />
      ) : glass === "butterfly" ? (
        <path d="M18,18C12,6 4,8 6,16C8,22 14,22 18,18C22,22 28,22 30,16C32,8 24,6 18,18Z" fill="#6f9ccf" />
      ) : (
        <path d="M8,22l10,-10" stroke="#fff" strokeWidth={2.5} />
      );
  }
  return (
    <svg viewBox="0 0 36 36" className="size-9 shrink-0 overflow-hidden rounded-[8px] ring-1 ring-line" aria-hidden>
      <rect width={36} height={36} fill={a} />
      <path d="M36,0V36H0Z" fill={b} opacity={0.35} />
      {mark}
    </svg>
  );
}

/* ------------------------------------------------------------ locked */

function LockedPanel({ room }: { room: RoomId }) {
  const { store, catalog, w, locale, select } = useHouse();
  const state = useWorld(store, selectState);
  const info = catalog.roomById[room];
  return (
    <ScenePanel title={w.rooms[room].name} eyebrow={w.house.locked} onClose={() => select(null)}>
      <p className="text-small text-ink-soft">{w.rooms[room].description}</p>
      <p className="flex items-center gap-2 text-small font-medium">
        <Lock aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
        {requirementText(w, info?.requirement, metSets(state))}
      </p>
      {state.house.rooms.find((r) => r.id === room)?.open ? (
        <Button asChild className="self-start">
          <Link href={`/${locale}/world/house/${room}`}>{interpolate(w.house.book.open, { room: w.rooms[room].name.toLowerCase() })}</Link>
        </Button>
      ) : null}
    </ScenePanel>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
