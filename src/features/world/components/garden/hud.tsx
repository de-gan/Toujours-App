"use client";

/**
 * The garden's corners: the world's level and dewdrops (top left); Today,
 * the history and Decorate (top right). While a plant is being moved, a
 * hint and Cancel take the top; while decorating, the edit bar and the
 * tray of stored decorations take over. Compact paper chips over the scene.
 */
import { Droplet, History, Paintbrush, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { formatNumber, interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { arrangeDecorations } from "../../actions";
import { useWorld } from "../../client/store";
import type { WorldState } from "../../model";
import { DecorPortrait } from "../../art/decor";
import { useEditor } from "./editor";
import { useGarden } from "./garden-context";

const chip = "pointer-events-auto flex items-center gap-2 rounded-control bg-paper/90 text-ink shadow-[0_1px_2px_rgb(41_39_36/0.12),0_4px_14px_rgb(41_39_36/0.10)] backdrop-blur-sm";

const selectWorld = (s: WorldState) => s.world;
const selectToday = (s: WorldState) => s.today;
const selectPlants = (s: WorldState) => s.plants;
const selectDecorations = (s: WorldState) => s.decorations;

/** The level as a small ring: how far to the next. */
function LevelRing({ world }: { world: WorldState["world"] }) {
  const span = world.next_level_xp === null ? 1 : world.next_level_xp - world.level_xp;
  const done = world.next_level_xp === null ? 1 : Math.max(0, Math.min(1, (world.xp - world.level_xp) / span));
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 36 36" className="size-9 -rotate-90" aria-hidden focusable="false">
      <circle cx={18} cy={18} r={r} fill="none" stroke="var(--color-stone)" strokeWidth={3} />
      <circle
        cx={18}
        cy={18}
        r={r}
        fill="none"
        stroke="#526d58"
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={`${c * done} ${c}`}
        className="transition-[stroke-dasharray] duration-700 ease-out-soft"
      />
      <text x={18} y={18} transform="rotate(90 18 18)" textAnchor="middle" dominantBaseline="central" className="fill-ink font-sans text-[13px] font-semibold">
        {world.level}
      </text>
    </svg>
  );
}

function HudButton({ label, onClick, children, pressed }: { label: string; onClick: () => void; children: ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(chip, "h-11 min-w-11 cursor-pointer justify-center px-2.5 transition-colors sm:px-3 duration-200 hover:bg-paper", pressed && "bg-paper")}
    >
      {children}
    </button>
  );
}

export function Hud() {
  const { store, w, locale, select, selection, setMode, mode } = useGarden();
  const world = useWorld(store, selectWorld);
  const today = useWorld(store, selectToday);

  if (mode.kind === "edit") return <EditBar />;
  if (mode.kind === "move") return <MoveBar />;

  const activities = today.minigame ? (["water", "care", "discovery", "challenge"] as const) : (["water", "care", "discovery"] as const);
  const done = activities.filter((a) => today.activities.some((x) => x.activity === a)).length;
  const levelText =
    world.next_level_xp === null
      ? w.garden.hud.maxed
      : interpolate(w.garden.hud.progress, { xp: world.xp - world.level_xp, next: world.next_level_xp - world.level_xp });

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[2500] flex items-start justify-between gap-1.5 p-3 sm:gap-2 sm:p-4">
      <div className="flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => select(selection?.kind === "level" ? null : { kind: "level" })}
          aria-pressed={selection?.kind === "level"}
          className={cn(chip, "h-11 cursor-pointer py-1 pr-1 pl-1 transition-colors duration-200 hover:bg-paper sm:pr-3")}
          title={levelText}
        >
          <LevelRing world={world} />
          <span className="hidden flex-col leading-tight sm:flex">
            <span className="text-caption font-semibold">{interpolate(w.units.level, { level: world.level })}</span>
            <span className="hidden text-[11px] text-ink-soft sm:block">{levelText}</span>
          </span>
          <span className="sr-only">{levelText}</span>
        </button>
        <button
          type="button"
          onClick={() => select(selection?.kind === "dew" ? null : { kind: "dew" })}
          aria-pressed={selection?.kind === "dew"}
          className={cn(chip, "h-11 cursor-pointer px-2.5 transition-colors duration-200 hover:bg-paper sm:px-3")}
          data-hud="dew"
        >
          <Droplet aria-hidden className="size-4 fill-[#8cbccc] text-[#4f7f8f]" strokeWidth={1.6} />
          <span className="text-small font-semibold numerals-tabular">{formatNumber(world.dewdrops, locale)}</span>
          <span className="sr-only">{w.garden.hud.dewdrops}</span>
        </button>
      </div>
      <div className="flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2">
        <HudButton
          label={interpolate(w.garden.hud.todayLabel, { done, total: activities.length })}
          pressed={selection?.kind === "today"}
          onClick={() => select(selection?.kind === "today" ? null : { kind: "today" })}
        >
          <Sun aria-hidden className="size-4.5" strokeWidth={1.6} />
          <span className="hidden text-small font-medium sm:inline">{w.garden.hud.today}</span>
          <span aria-hidden className="flex gap-1">
            {activities.map((a) => (
              <span
                key={a}
                className={cn(
                  "size-1.5 rounded-full",
                  today.activities.some((x) => x.activity === a) ? "bg-[#526d58]" : "bg-stone",
                )}
              />
            ))}
          </span>
        </HudButton>
        <HudButton label={w.garden.hud.history} pressed={selection?.kind === "history"} onClick={() => select(selection?.kind === "history" ? null : { kind: "history" })}>
          <History aria-hidden className="size-4.5" strokeWidth={1.6} />
        </HudButton>
        <HudButton
          label={w.garden.hud.decorate}
          onClick={() => {
            select(null);
            setMode({ kind: "edit" });
          }}
        >
          <Paintbrush aria-hidden className="size-4.5" strokeWidth={1.6} />
          <span className="hidden text-small font-medium sm:inline">{w.garden.hud.decorate}</span>
        </HudButton>
      </div>
    </div>
  );
}

function MoveBar() {
  const { store, w, setMode, mode, select, pending } = useGarden();
  const plants = useWorld(store, selectPlants);
  const plant = mode.kind === "move" ? plants.find((p) => p.id === mode.plant) : undefined;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[2500] flex justify-center p-3 sm:p-4">
      <div role="status" className={cn(chip, "max-w-full flex-wrap justify-center gap-3 px-4 py-2")}>
        <span className="text-small">
          {pending === "move" ? w.garden.plant.moving : interpolate(w.garden.plant.moveHint, { item: plant ? w.species[plant.species_id].a : "" })}
        </span>
        <Button
          size="sm"
          variant="secondary"
          disabled={pending === "move"}
          onClick={() => {
            setMode({ kind: "play" });
            if (plant) select({ kind: "plant", id: plant.id });
          }}
        >
          {w.garden.plant.cancelMove}
        </Button>
      </div>
    </div>
  );
}

function EditBar() {
  const { store, w, locale, setMode, run, pending, select, error, note } = useGarden();
  const editor = useEditor();
  const world = useWorld(store, selectWorld);
  const decorations = useWorld(store, selectDecorations);
  const stored = decorations.filter((d) => editor.slotOf(d.id) === null);
  const selected = editor.selected ? decorations.find((d) => d.id === editor.selected) : undefined;
  const count = editor.changes.length;

  const leave = () => {
    editor.reset();
    setMode({ kind: "play" });
  };

  const save = () => {
    const version = world.arrangement_version;
    void run(
      "arrange",
      () => arrangeDecorations({ version, changes: editor.changes }),
      () => {
        leave();
        note(w.garden.edit.saved, "news");
      },
    ).then((ok) => {
      if (ok) return;
      // Refused. If the partner arranged meanwhile, run has re-read the world:
      // start again from the garden as it is now, and say why.
      editor.reset();
      if (store.state.world.arrangement_version !== version) note(w.garden.edit.conflict, "news");
    });
  };

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[2500] flex justify-center p-3 sm:p-4">
        <div className={cn(chip, "max-w-full flex-wrap justify-between gap-x-4 gap-y-2 px-4 py-2 sm:min-w-[32rem]")}>
          <span className="flex min-w-0 flex-col">
            <span className="text-small font-semibold">{w.garden.edit.title}</span>
            <span className="text-caption text-ink-soft" aria-live="polite">
              {selected ? interpolate(w.garden.edit.hintSelected, { item: w.decorations[selected.decor_id].a }) : w.garden.edit.hint}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <span className="hidden text-caption text-ink-soft sm:inline">
              {count ? plural(w.garden.edit.changes, count, locale) : w.garden.edit.noChanges}
            </span>
            <Button size="sm" variant="quiet" onClick={leave} disabled={pending === "arrange"}>
              {w.garden.edit.cancel}
            </Button>
            <Button size="sm" onClick={save} disabled={count === 0 || pending !== null}>
              {pending === "arrange" ? w.garden.edit.saving : w.garden.edit.save}
            </Button>
          </span>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2500] flex justify-center p-3 sm:p-4">
        <div className={cn(chip, "max-w-full flex-col items-stretch gap-2 p-3 sm:max-w-[40rem]")}>
          {error ? (
            <p role="alert" className="text-small text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <span className="type-label text-ink-soft">{w.garden.edit.storage}</span>
            <span className="flex gap-2">
              {selected ? (
                <Button size="sm" variant="secondary" onClick={editor.putAway}>
                  {w.garden.edit.putAway}
                </Button>
              ) : null}
              <Button size="sm" variant="secondary" onClick={() => select({ kind: "shop" })}>
                {w.garden.edit.shop}
              </Button>
            </span>
          </div>
          {stored.length === 0 ? (
            <p className="text-small text-ink-soft">{w.garden.edit.emptyStorage}</p>
          ) : (
            <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {stored.map((d) => {
                const chosen = editor.selected === d.id;
                return (
                  <li key={d.id} className="shrink-0">
                    <button
                      type="button"
                      aria-pressed={chosen}
                      aria-label={w.decorations[d.decor_id].name}
                      onClick={() => editor.choose(chosen ? null : d.id)}
                      className={cn(
                        "grid size-16 cursor-pointer place-items-center rounded-control bg-ivory p-1.5 transition-[box-shadow,background-color] duration-200 hover:bg-stone",
                        chosen && "bg-paper shadow-[inset_0_0_0_2px_#526d58]",
                      )}
                    >
                      <DecorPortrait id={d.decor_id} className="size-full" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
