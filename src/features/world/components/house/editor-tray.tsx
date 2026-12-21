"use client";

/**
 * The editor's tray: what's in the room, what's stored, the shop, layouts
 * to start from, and the walls and floor; with a piece chosen, its tools
 * (move, turn, colours, replace, put away). Save and Cancel stay at the
 * bottom. A card on the right from sm up; on phones a sheet that shrinks
 * to its tools while you place something, so the room stays in view.
 */
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, FlipHorizontal2, Lock, Package, Palette, Replace, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { interpolate, plural } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { buyFurnishing } from "../../actions";
import type { FurnishingInfo } from "../../catalog";
import { useWorld } from "../../client/store";
import { FINISH_SLOTS, MATERIAL_PARTS, type FurnishingCategory, type FurnishingId, type MaterialPart, type SwatchId } from "../../constants";
import { metSets } from "../../house/look";
import type { WorldState } from "../../model";
import { PRESETS } from "../../scene/house-presets";
import { SWATCH_RAMPS } from "../../pixel/furniture";
import { cssOf } from "../../pixel/palette";
import { requirementText } from "../garden/format";
import { FinishPicker } from "./house-panels";
import { useHouse } from "./house-context";
import { PiecePixel } from "./piece-pixel";
import { DewAmount } from "./step-row";
import type { EditorTab, RoomEditor } from "./use-room-editor";

const selectState = (s: WorldState) => s;

export const SHOP_GROUPS = {
  seating: ["sofa", "armchair", "chair"],
  tables: ["table"],
  storage: ["shelving", "cabinet", "dresser", "wardrobe"],
  beds: ["bed"],
  lighting: ["lamp", "candles"],
  textiles: ["rug", "curtains"],
  walls: ["art", "mirror", "clock"],
  small: ["vase", "books", "tableware", "appliance", "decor"],
  plants: ["plant"],
  seasonal: ["seasonal"],
} as const satisfies Record<string, readonly FurnishingCategory[]>;
export type ShopGroup = keyof typeof SHOP_GROUPS;

const TABS: EditorTab[] = ["room", "stored", "shop", "layouts", "finishes"];

export function EditorTray({ editor }: { editor: RoomEditor }) {
  const { w, room, error, pending, locale, preview } = useHouse();
  const reduce = useReducedMotion();
  const heading = useId();
  const { selected, changes, confirming, banner } = editor;
  const compact = !!selected;

  return (
    <motion.div
      role="dialog"
      aria-modal={false}
      aria-labelledby={heading}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
      transition={{ duration: duration.base, ease: ease.outSoft }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !selected) {
          event.stopPropagation();
          editor.cancel();
        }
      }}
      className={cn(
        "absolute z-[3000] flex flex-col bg-paper/97 text-ink shadow-float outline-none backdrop-blur-sm",
        "inset-x-0 bottom-0 rounded-t-sheet",
        compact ? "h-[46%] sm:h-auto" : "max-h-[60%]",
        "sm:inset-x-auto sm:top-20 sm:right-4 sm:bottom-auto sm:max-h-[calc(100%-6rem)] sm:w-[23.5rem] sm:rounded-media",
      )}
    >
      <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-stone sm:hidden" />
      <div className="flex items-start gap-3 px-5 pt-2 sm:px-6 sm:pt-5">
        <h2 id={heading} className="min-w-0 flex-1 pt-1 font-serif text-[1.25rem] leading-tight text-balance">
          {interpolate(w.house.editor.title, { room: w.rooms[room].the })}
        </h2>
        <button
          type="button"
          onClick={editor.cancel}
          aria-label={w.house.editor.cancel}
          className="-mt-1 -mr-3 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft transition-colors duration-200 hover:bg-ivory hover:text-ink"
        >
          <X aria-hidden strokeWidth={1.5} className="size-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pt-2 pb-3 sm:px-6">
        {banner ? (
          <p role="status" className="flex items-start gap-2 rounded-control bg-[#eef1e6] px-3 py-2 text-small text-[#3f5f47]">
            <span className="flex-1">{banner}</span>
            <button type="button" onClick={() => editor.setBanner(null)} aria-label={w.house.editor.done} className="-m-1 grid size-7 cursor-pointer place-items-center rounded-full hover:bg-paper">
              <X aria-hidden className="size-3.5" />
            </button>
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-control bg-ivory px-3 py-2 text-small text-danger">
            {error}
          </p>
        ) : null}
        {selected ? <PieceTools editor={editor} id={selected} /> : <Browse editor={editor} />}
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t border-line px-5 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-5">
        {confirming ? (
          <div role="alertdialog" aria-labelledby={`${heading}-discard`} className="flex flex-col gap-2">
            <p id={`${heading}-discard`} className="text-small font-medium">
              {w.house.editor.discardTitle} <span className="font-normal text-ink-soft">{w.house.editor.discardBody}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => editor.setConfirming(false)} autoFocus>
                {w.house.editor.discardNo}
              </Button>
              <Button size="sm" variant="danger" onClick={editor.stop}>
                {w.house.editor.discardYes}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <Button size="sm" variant="quiet" onClick={editor.cancel}>
              {w.house.editor.cancel}
            </Button>
            <Button
              size="sm"
              onClick={() => void editor.save()}
              disabled={changes === 0 || pending !== null || preview}
              aria-label={interpolate(w.house.editor.saveLabel, { room: w.rooms[room].the, changes: changes ? plural(w.house.editor.changes, changes, locale) : w.house.editor.noChanges })}
            >
              {pending === "arrange" ? w.house.editor.saving : changes ? `${w.house.editor.save} · ${plural(w.house.editor.changes, changes, locale)}` : w.house.editor.noChanges}
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------ browse */

function Browse({ editor }: { editor: RoomEditor }) {
  const { w } = useHouse();
  const tabsId = useId();
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label={w.house.editor.tabsLabel} className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`${tabsId}-${tab}`}
            aria-selected={editor.tab === tab}
            aria-controls={`${tabsId}-panel`}
            onClick={() => editor.setTab(tab)}
            className={cn(
              "h-9 shrink-0 cursor-pointer rounded-full px-3 text-small font-medium transition-colors duration-200",
              editor.tab === tab ? "bg-[#526d58] text-[#f3eedf]" : "text-ink-soft hover:bg-ivory hover:text-ink",
            )}
          >
            {w.house.editor.tabs[tab]}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-${editor.tab}`}>
        {editor.tab === "room" ? <InRoom editor={editor} /> : null}
        {editor.tab === "stored" ? <Stored editor={editor} /> : null}
        {editor.tab === "shop" ? <Shop editor={editor} /> : null}
        {editor.tab === "layouts" ? <Layouts editor={editor} /> : null}
        {editor.tab === "finishes" ? <Finishes /> : null}
      </div>
    </div>
  );
}

function Row({ icon, name, detail, action, onClick, label }: { icon: ReactNode; name: string; detail?: ReactNode; action?: ReactNode; onClick?: () => void; label?: string }) {
  const body = (
    <>
      {icon}
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="text-small font-medium">{name}</span>
        {detail ? <span className="text-caption text-ink-soft">{detail}</span> : null}
      </span>
      {action}
    </>
  );
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} aria-label={label} className="flex w-full cursor-pointer items-center gap-3 rounded-control px-2 py-1.5 transition-colors duration-200 hover:bg-ivory">
          {body}
        </button>
      ) : (
        <div className="flex items-center gap-3 px-2 py-1.5">{body}</div>
      )}
    </li>
  );
}

function InRoom({ editor }: { editor: RoomEditor }) {
  const { store, catalog, w, nameOf } = useHouse();
  const state = useWorld(store, selectState);
  const byId = new Map(state.house.furnishings.map((f) => [f.id, f]));
  if (!editor.draft.length) return <p className="text-small text-ink-soft">{w.house.editor.roomEmpty}</p>;
  return (
    <ul className="-mx-2 flex flex-col">
      {editor.draft.map((p) => {
        const f = byId.get(p.id);
        if (!f) return null;
        const t = catalog.furnishingById[f.type];
        return (
          <Row
            key={p.id}
            icon={<PiecePixel type={f.type} t={t} materials={p.materials} />}
            name={w.furnishings[f.type].name}
            detail={f.placed_by ? interpolate(w.house.editor.placedBy, { actor: nameOf(f.placed_by) }) : null}
            onClick={() => editor.select(p.id)}
          />
        );
      })}
    </ul>
  );
}

function Stored({ editor }: { editor: RoomEditor }) {
  const { store, catalog, w, room, nameOf } = useHouse();
  const state = useWorld(store, selectState);
  const inDraft = new Set(editor.draft.map((p) => p.id));
  const stored = state.house.furnishings.filter((f) => !inDraft.has(f.id) && (f.room === null || f.room === room));
  if (!stored.length) return <p className="text-small text-ink-soft">{w.house.editor.storedEmpty}</p>;
  return (
    <ul className="-mx-2 flex flex-col">
      {stored.map((f) => {
        const t = catalog.furnishingById[f.type];
        const fits = !t?.rooms || t.rooms.includes(room);
        return (
          <Row
            key={f.id}
            icon={<PiecePixel type={f.type} t={t} materials={f.materials} className={cn(!fits && "opacity-50")} />}
            name={w.furnishings[f.type].name}
            detail={fits ? interpolate(w.house.editor.boughtBy, { actor: nameOf(f.by) }) : w.house.editor.notHere}
            action={fits ? <span className="shrink-0 text-caption font-semibold text-[#3f5f47]">{w.house.editor.place}</span> : null}
            onClick={fits ? () => editor.bringIn(f.id) : undefined}
            label={fits ? `${w.furnishings[f.type].name}: ${w.house.editor.place}` : undefined}
          />
        );
      })}
    </ul>
  );
}

function Shop({ editor }: { editor: RoomEditor }) {
  const { store, catalog, w, locale, room, run, pending, preview, note } = useHouse();
  const state = useWorld(store, selectState);
  const [group, setGroup] = useState<ShopGroup | null>(null);
  const [busy, setBusy] = useState<FurnishingId | null>(null);
  const met = metSets(state);
  const open = new Set(state.house.furnishings_open);
  const owned = new Map<string, number>();
  for (const f of state.house.furnishings) owned.set(f.type, (owned.get(f.type) ?? 0) + 1);

  const list = useMemo(() => {
    const here = catalog.furnishings.filter((t) => !t.rooms || t.rooms.includes(room));
    return group ? here.filter((t) => (SHOP_GROUPS[group] as readonly string[]).includes(t.category)) : here;
  }, [catalog.furnishings, room, group]);

  const buy = (t: FurnishingInfo) => {
    setBusy(t.id);
    void run("buy", () => buyFurnishing(t.id), (next, previous) => {
      const had = new Set(previous.house.furnishings.map((f) => f.id));
      const fresh = next.house.furnishings.find((f) => !had.has(f.id));
      note(interpolate(w.house.editor.bought, { name: w.furnishings[t.id].name }), "news");
      // Straight into the room, at the first place it fits.
      if (fresh) editor.bringIn(fresh.id, fresh);
    }).then(() => setBusy(null));
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-soft">{w.house.editor.shopIntro}</p>
      <div className="-mx-1 flex flex-wrap gap-1">
        {([null, ...(Object.keys(SHOP_GROUPS) as ShopGroup[])] as (ShopGroup | null)[]).map((g) => (
          <button
            key={g ?? "all"}
            type="button"
            aria-pressed={group === g}
            onClick={() => setGroup(g)}
            className={cn(
              "h-8 cursor-pointer rounded-full px-2.5 text-caption font-medium ring-1 ring-line transition-colors duration-200",
              group === g ? "bg-ink text-paper ring-ink" : "text-ink-soft hover:bg-ivory hover:text-ink",
            )}
          >
            {g ? w.house.editor.groups[g] : w.house.editor.shopAll}
          </button>
        ))}
      </div>
      <ul className="-mx-2 flex flex-col">
        {list.map((t) => {
          const isOpen = open.has(t.id);
          const count = owned.get(t.id) ?? 0;
          const short = t.cost > state.world.dewdrops;
          const seasonal = !!t.requirement.months;
          return (
            <Row
              key={t.id}
              icon={<PiecePixel type={t.id} t={t} className={cn(!isOpen && "opacity-50 grayscale")} />}
              name={w.furnishings[t.id].name}
              detail={
                isOpen ? (
                  <>
                    {w.furnishings[t.id].description}
                    {seasonal ? <span className="ml-1 font-medium text-[#8a6847]">· {w.house.editor.season}</span> : null}
                    {count ? <span className="ml-1 font-medium text-[#3f5f47]">· ×{count}</span> : null}
                  </>
                ) : (
                  <>
                    <Lock aria-hidden className="mr-1 inline size-3 align-[-1px]" />
                    {seasonal ? w.house.editor.season : requirementText(w, t.requirement, met)}
                  </>
                )
              }
              action={
                isOpen ? (
                  <Button
                    size="sm"
                    disabled={pending !== null || preview || short}
                    onClick={() => buy(t)}
                    aria-label={`${w.furnishings[t.id].name}: ${interpolate(w.house.editor.buy, { cost: plural(w.units.dewdrops, t.cost, locale) })}`}
                  >
                    {busy === t.id && pending === "buy" ? w.house.editor.buying : <DewAmount amount={t.cost} locale={locale} />}
                  </Button>
                ) : null
              }
            />
          );
        })}
      </ul>
    </div>
  );
}

function Layouts({ editor }: { editor: RoomEditor }) {
  const { w, room } = useHouse();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-soft">{w.house.editor.layoutsIntro}</p>
      <ul className="-mx-2 flex flex-col">
        {PRESETS[room].map((preset) => (
          <Row
            key={preset.id}
            icon={<span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-control bg-ivory font-serif text-[1.1rem] text-[#526d58]">{w.house.editor.presets[preset.id].charAt(0)}</span>}
            name={w.house.editor.presets[preset.id]}
            action={<span className="shrink-0 text-caption font-semibold text-[#3f5f47]">{w.house.editor.layoutUse}</span>}
            onClick={() => editor.usePreset(preset.id)}
            label={`${w.house.editor.presets[preset.id]}: ${w.house.editor.layoutUse}`}
          />
        ))}
        {editor.previous.length ? (
          <Row
            icon={<span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-control bg-ivory text-ink-soft">↺</span>}
            name={w.house.editor.previous}
            detail={w.house.editor.previousIntro}
            onClick={editor.usePrevious}
          />
        ) : null}
        {editor.changes ? (
          <Row
            icon={<span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-control bg-ivory text-ink-soft">⟲</span>}
            name={w.house.editor.restart}
            detail={w.house.editor.restartIntro}
            onClick={editor.restart}
          />
        ) : null}
      </ul>
    </div>
  );
}

function Finishes() {
  const { catalog, w, room } = useHouse();
  const surfaces = catalog.roomById[room]?.surfaces ?? {};
  return (
    <div className="flex flex-col gap-4">
      <p className="text-caption text-ink-soft">{w.house.editor.finishesIntro}</p>
      {FINISH_SLOTS.filter((slot) => slot in surfaces).map((slot) => (
        <FinishPicker key={slot} slot={slot} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ one piece */

function PieceTools({ editor, id }: { editor: RoomEditor; id: string }) {
  const { store, catalog, w, nameOf } = useHouse();
  const state = useWorld(store, selectState);
  const [open, setOpen] = useState<"colours" | "replace" | null>(null);
  const f = state.house.furnishings.find((x) => x.id === id);
  const p = editor.draft.find((x) => x.id === id);
  const t = f ? catalog.furnishingById[f.type] : undefined;
  if (!f || !p || !t) return null;
  const name = w.furnishings[f.type].name;
  const spotty = t.layer === "surface" || t.layer === "window";
  const wall = t.layer === "wall";
  const parts = MATERIAL_PARTS.filter((part) => t.materials[part]);

  const tool = "flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-control px-2.5 text-small font-medium ring-1 ring-line transition-colors duration-200 hover:bg-ivory disabled:cursor-default disabled:opacity-40";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <PiecePixel type={f.type} t={t} materials={p.materials} />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-small font-semibold">{name}</p>
          <p className="text-caption text-ink-soft">{spotty ? w.house.editor.chooseSpot : w.house.editor.choose}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => editor.select(null)}>
          <Check aria-hidden className="size-4" />
          {w.house.editor.done}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {spotty ? (
          <>
            <button type="button" className={tool} onClick={() => editor.nudge("left")} aria-label={w.house.editor.nudge.prev}>
              <ArrowLeft aria-hidden className="size-4" />
            </button>
            <button type="button" className={tool} onClick={() => editor.nudge("right")} aria-label={w.house.editor.nudge.next}>
              <ArrowRight aria-hidden className="size-4" />
            </button>
          </>
        ) : (
          <>
            <button type="button" className={tool} onClick={() => editor.nudge("left")} aria-label={w.house.editor.nudge.left}>
              <ArrowLeft aria-hidden className="size-4" />
            </button>
            <button type="button" className={tool} onClick={() => editor.nudge("up")} aria-label={wall ? w.house.editor.nudge.upWall : w.house.editor.nudge.up}>
              <ArrowUp aria-hidden className="size-4" />
            </button>
            <button type="button" className={tool} onClick={() => editor.nudge("down")} aria-label={wall ? w.house.editor.nudge.downWall : w.house.editor.nudge.down}>
              <ArrowDown aria-hidden className="size-4" />
            </button>
            <button type="button" className={tool} onClick={() => editor.nudge("right")} aria-label={w.house.editor.nudge.right}>
              <ArrowRight aria-hidden className="size-4" />
            </button>
          </>
        )}
        {t.flip ? (
          <button type="button" className={tool} onClick={editor.turn} aria-label={interpolate(w.house.editor.turnLabel, { name })} aria-pressed={p.flipped}>
            <FlipHorizontal2 aria-hidden className="size-4" />
            <span className="hidden min-[380px]:inline">{w.house.editor.turn}</span>
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {parts.length ? (
          <button type="button" className={tool} aria-expanded={open === "colours"} onClick={() => setOpen(open === "colours" ? null : "colours")} aria-label={interpolate(w.house.editor.coloursLabel, { name })}>
            <Palette aria-hidden className="size-4" />
            {w.house.editor.colours}
          </button>
        ) : null}
        <button type="button" className={tool} aria-expanded={open === "replace"} onClick={() => setOpen(open === "replace" ? null : "replace")} aria-label={interpolate(w.house.editor.replaceLabel, { name })}>
          <Replace aria-hidden className="size-4" />
          {w.house.editor.replace}
        </button>
        <button type="button" className={tool} onClick={editor.putAway} aria-label={interpolate(w.house.editor.putAwayLabel, { name })}>
          <Package aria-hidden className="size-4" />
          {w.house.editor.putAway}
        </button>
      </div>
      {open === "colours" ? <Colours parts={parts} t={t} p={p} editor={editor} /> : null}
      {open === "replace" ? <ReplaceList editor={editor} t={t} /> : null}
      {f.placed_by ? <p className="text-caption text-ink-soft">{interpolate(w.house.editor.placedBy, { actor: nameOf(f.placed_by) })}</p> : null}
    </div>
  );
}

function Colours({ parts, t, p, editor }: { parts: MaterialPart[]; t: FurnishingInfo; p: { materials: Partial<Record<MaterialPart, SwatchId>> }; editor: RoomEditor }) {
  const { store, catalog, w } = useHouse();
  const state = useWorld(store, selectState);
  const open = new Set(state.house.swatches_open);
  const met = metSets(state);
  return (
    <div className="flex flex-col gap-3">
      {parts.map((part) => {
        const family = t.materials[part];
        const choices = catalog.swatches.filter((s) => s.family === family);
        const chosen = p.materials[part] ?? null;
        return (
          <fieldset key={part} className="flex flex-col gap-1.5">
            <legend className="type-label text-ink-soft">{w.house.editor.parts[part]}</legend>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={chosen === null}
                onClick={() => editor.setMaterial(part, null)}
                className={cn("h-9 cursor-pointer rounded-full px-3 text-caption font-medium ring-1 ring-line hover:bg-ivory", chosen === null && "ring-2 ring-[#526d58]")}
              >
                {w.house.editor.original}
              </button>
              {choices.map((s) => {
                const available = open.has(s.id);
                const label = available ? w.swatches[s.id] : `${w.swatches[s.id]}: ${interpolate(w.house.editor.swatchLocked, { requirement: requirementText(w, s.requirement, met) })}`;
                return (
                  <button
                    key={s.id}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={chosen === s.id}
                    disabled={!available}
                    onClick={() => editor.setMaterial(part, s.id)}
                    className={cn(
                      "relative grid size-9 cursor-pointer place-items-center rounded-full ring-1 ring-black/10 transition-transform duration-150 hover:scale-105 disabled:cursor-default disabled:hover:scale-100",
                      chosen === s.id && "ring-2 ring-[#526d58] ring-offset-2 ring-offset-paper",
                    )}
                    style={{ background: swatchChip(s.id) }}
                  >
                    {!available ? <Lock aria-hidden className="size-3.5 text-paper drop-shadow" /> : null}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function ReplaceList({ editor, t }: { editor: RoomEditor; t: FurnishingInfo }) {
  const { store, catalog, w, room } = useHouse();
  const state = useWorld(store, selectState);
  const inDraft = new Set(editor.draft.map((p) => p.id));
  const options = state.house.furnishings.filter((f) => {
    const ft = catalog.furnishingById[f.type];
    return !inDraft.has(f.id) && (f.room === null || f.room === room) && ft && ft.layer === t.layer && (!ft.rooms || ft.rooms.includes(room));
  });
  if (!options.length) return <p className="text-caption text-ink-soft">{w.house.editor.replaceNone}</p>;
  return (
    <ul className="-mx-2 flex flex-col">
      {options.map((f) => (
        <Row
          key={f.id}
          icon={<PiecePixel type={f.type} t={catalog.furnishingById[f.type]} materials={f.materials} />}
          name={w.furnishings[f.type].name}
          action={<span className="shrink-0 text-caption font-semibold text-[#3f5f47]">{w.house.editor.replaceWith}</span>}
          onClick={() => editor.replaceWith(f.id)}
          label={`${w.furnishings[f.type].name}: ${w.house.editor.replaceWith}`}
        />
      ))}
    </ul>
  );
}

/** A swatch's chip in the room's own pixel colours: its ramp's light, middle and shade tones, in hard bands. */
function swatchChip(id: SwatchId): string {
  const [, shade, main, light] = SWATCH_RAMPS[id].map((c) => cssOf(c));
  return `linear-gradient(135deg, ${light} 0 30%, ${main} 30% 70%, ${shade} 70% 100%)`;
}
