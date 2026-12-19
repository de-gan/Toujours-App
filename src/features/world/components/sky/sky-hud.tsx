"use client";

/**
 * The few controls over the sky. Looking: your stars (with how many wait
 * to be placed) and Arrange. Arranging: the move and connect tools, the
 * count of changes, cancel and save, and the stars not in the sky yet.
 * Zoom is always there (pinch and the wheel work too).
 */
import { Link2, Maximize, Minus, Move, PencilLine, Plus, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { saveSky } from "../../actions";
import { StarPortrait } from "../../sky/art";
import { countChanges, toPayload } from "../../sky/draft";
import { useWorld } from "../../client/store";
import type { WorldState } from "../../model";
import { starName, useSky, type SkyTool } from "./sky-context";

const chip =
  "pointer-events-auto flex items-center gap-2 rounded-control bg-[#141b36]/80 text-[#eef0fa] ring-1 ring-[#a6b7d9]/16 shadow-[0_6px_20px_rgb(8_10_30/0.3)] backdrop-blur-sm";

const selectStars = (s: WorldState) => s.stars;
const selectCelestial = (s: WorldState) => s.today.celestial;

export function SkyHud() {
  const { w, locale, store, select, setMode, view, selection } = useSky();
  const stars = useWorld(store, selectStars);
  const celestial = useWorld(store, selectCelestial);
  const waiting = view.stars.filter((s) => s.x === null).length;
  const empty = waiting > 0 && waiting === view.stars.length;
  return (
    <>
      {empty ? (
        <p className="pointer-events-none absolute inset-x-6 top-1/2 z-[2400] mx-auto max-w-[20rem] -translate-y-1/2 text-center font-serif text-[1.15rem] leading-snug text-balance text-[#dfe5f5]">
          {w.sky.empty}
        </p>
      ) : null}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[2500] flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <button
            type="button"
            onClick={(event) => select(selection?.kind === "stars" ? null : { kind: "stars" }, event.currentTarget)}
            aria-pressed={selection?.kind === "stars"}
            aria-label={plural(w.sky.hud.starsLabel, stars.length, locale)}
            className={cn(chip, "h-11 cursor-pointer px-3 transition-colors duration-200 hover:bg-[#1f2850]/90")}
          >
            <Sparkles aria-hidden className="size-4 text-[#e2c98a]" strokeWidth={1.6} />
            <span className="font-serif text-[1.05rem] leading-none">{w.sky.title}</span>
            <span className="text-caption text-[#b8c1df] numerals-tabular">{stars.length}</span>
          </button>
          {waiting > 0 ? <p className={cn(chip, "px-3 py-1.5 text-caption text-[#e2c98a]")}>{plural(w.sky.hud.waiting, waiting, locale)}</p> : null}
          {celestial && !celestial.found ? (
            <p className="pointer-events-none max-w-[16rem] px-1 text-caption text-[#c9d3ea] italic">{w.sky.celestial.hint}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setMode({ kind: "arrange", tool: "move" })}
          aria-label={w.sky.hud.arrange}
          className={cn(chip, "h-11 min-w-11 cursor-pointer justify-center px-3 transition-colors duration-200 hover:bg-[#1f2850]/90")}
        >
          <PencilLine aria-hidden className="size-4.5" strokeWidth={1.6} />
          <span className="hidden text-small font-medium sm:inline">{w.sky.hud.arrange}</span>
        </button>
      </div>
    </>
  );
}

/** Zoom buttons on the right. While arranging on a phone they give way to the bar (pinching still zooms). */
export function ZoomControls({ onIn, onOut, onFit, arranging }: { onIn: () => void; onOut: () => void; onFit: () => void; arranging?: boolean }) {
  const { w } = useSky();
  const button =
    "grid size-11 cursor-pointer place-items-center text-[#dfe5f5] transition-colors duration-200 hover:bg-[#1f2850] first:rounded-t-control last:rounded-b-control";
  return (
    <div className={cn("pointer-events-none absolute top-1/2 right-3 z-[2450] -translate-y-1/2 sm:right-4", arranging && "max-sm:hidden")}>
      <div className={cn(chip, "flex-col gap-0 p-0")}>
        <button type="button" onClick={onIn} aria-label={w.sky.hud.zoomIn} className={button}>
          <Plus aria-hidden className="size-4.5" strokeWidth={1.6} />
        </button>
        <button type="button" onClick={onOut} aria-label={w.sky.hud.zoomOut} className={button}>
          <Minus aria-hidden className="size-4.5" strokeWidth={1.6} />
        </button>
        <button type="button" onClick={onFit} aria-label={w.sky.hud.fit} className={button}>
          <Maximize aria-hidden className="size-4" strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}

function ToolButton({ tool, current, onClick, children }: { tool: SkyTool; current: SkyTool; onClick: () => void; children: ReactNode }) {
  const active = tool === current;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-small font-medium transition-colors duration-200",
        active ? "bg-[#d8bb76] text-[#1a2142]" : "text-[#c9d3ea] hover:bg-[#2a3563]",
      )}
    >
      {children}
    </button>
  );
}

export function ArrangeBar() {
  const sky = useSky();
  const { w, locale, store, mode, setMode, view, base, ops, chosen, from, pending, error, run, note, resetOps, choose, addOp, select } = sky;
  const stars = useWorld(store, selectStars);
  if (mode.kind !== "arrange") return null;
  const tool = mode.tool;
  const count = countChanges(base, view);
  const byId = new Map(stars.map((s) => [s.id, s]));
  const waiting = view.stars.filter((s) => s.x === null);
  const chosenStar = chosen ? view.stars.find((s) => s.id === chosen) : undefined;
  const chosenInfo = chosen ? byId.get(chosen) : undefined;
  const fromInfo = from ? byId.get(from) : undefined;

  const hint =
    tool === "connect"
      ? fromInfo
        ? interpolate(w.sky.edit.hintConnectNext, {
            name: starName(w, fromInfo),
          })
        : w.sky.edit.hintConnect
      : chosenStar && chosenInfo && chosenStar.x === null
        ? interpolate(w.sky.edit.hintPlace, { name: starName(w, chosenInfo) })
        : chosenInfo
          ? interpolate(w.sky.edit.selected, { name: starName(w, chosenInfo) })
          : w.sky.edit.hintMove;

  const leave = () => {
    resetOps();
    setMode({ kind: "look" });
  };

  const save = () => {
    const version = store.state.world.sky_version;
    const before = new Set(store.state.constellations.map((c) => c.id));
    void run(
      "save",
      () => saveSky(toPayload(view, version)),
      (next) => {
        resetOps();
        setMode({ kind: "look" });
        note(w.sky.edit.saved, "news");
        // A new constellation: open it, to be named.
        const fresh = next.constellations.find((c) => !before.has(c.id));
        if (fresh) {
          select({ kind: "constellation", id: fresh.id });
          note(w.sky.edit.named, "news");
        }
      },
    ).then((ok) => {
      // Refused because the partner saved first: the newest sky is in, with
      // your operations on top of it. Say so; saving again is up to you.
      if (!ok && store.state.world.sky_version !== version) {
        sky.setError(null);
        note(w.sky.edit.merged, "news");
      }
    });
  };

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[2500] flex justify-center p-3 sm:p-4">
        <div className={cn(chip, "max-w-full flex-wrap justify-between gap-x-4 gap-y-2 px-3 py-2 sm:min-w-[34rem] sm:px-4")}>
          <span className="flex min-w-0 flex-1 basis-56 flex-col">
            <span className="text-small font-semibold">{w.sky.edit.title}</span>
            <span className="text-caption text-[#b8c1df]" aria-live="polite">
              {hint}
            </span>
          </span>
          <span className="flex items-center gap-1 rounded-full bg-[#0f1530]/60 p-1" role="group" aria-label={w.sky.edit.tools}>
            <ToolButton tool="move" current={tool} onClick={() => setMode({ kind: "arrange", tool: "move" })}>
              <Move aria-hidden className="size-4" strokeWidth={1.7} />
              {w.sky.edit.move}
            </ToolButton>
            <ToolButton tool="connect" current={tool} onClick={() => setMode({ kind: "arrange", tool: "connect" })}>
              <Link2 aria-hidden className="size-4" strokeWidth={1.7} />
              {w.sky.edit.connect}
            </ToolButton>
          </span>
          <span className="flex items-center gap-2">
            <span className="hidden text-caption text-[#b8c1df] sm:inline">
              {count ? plural(w.sky.edit.changes, count, locale) : w.sky.edit.noChanges}
            </span>
            <Button size="sm" variant="quiet" onClick={leave} disabled={pending === "save"}>
              {w.sky.edit.cancel}
            </Button>
            <Button size="sm" onClick={save} disabled={ops.length === 0 || count === 0 || pending !== null}>
              {pending === "save" ? w.sky.edit.saving : w.sky.edit.save}
            </Button>
          </span>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2500] flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
        <div className={cn(chip, "max-w-full flex-col items-stretch gap-2 p-3 sm:max-w-[40rem]")}>
          {error ? (
            <p role="alert" className="text-small text-[#f6c3b8]">
              {error}
            </p>
          ) : null}
          {chosenStar && chosenInfo && chosenStar.x === null ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-small">{starName(w, chosenInfo)}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const at = sky.viewCentre();
                  if (!at) return;
                  addOp({ t: "place", star: chosenStar.id, x: at.x, y: at.y });
                }}
              >
                {w.sky.star.place}
              </Button>
            </div>
          ) : null}
          {chosenStar && chosenInfo && chosenStar.x !== null && tool === "move" ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-small">{starName(w, chosenInfo)}</span>
              <span className="flex gap-2">
                {chosenStar.constellation_id ? (
                  <Button size="sm" variant="secondary" onClick={() => addOp({ t: "detach", star: chosenStar.id })}>
                    {w.sky.edit.leave}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    addOp({ t: "unplace", star: chosenStar.id });
                    choose(null);
                  }}
                >
                  {w.sky.edit.takeOff}
                </Button>
              </span>
            </div>
          ) : null}
          <span className="type-label text-[#b8c1df]">{w.sky.edit.waiting}</span>
          {waiting.length === 0 ? (
            <p className="text-small text-[#b8c1df]">{w.sky.edit.allPlaced}</p>
          ) : (
            <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {waiting.map((s) => {
                const info = byId.get(s.id);
                if (!info) return null;
                const picked = chosen === s.id;
                return (
                  <li key={s.id} className="shrink-0">
                    <button
                      type="button"
                      aria-pressed={picked}
                      aria-label={interpolate(w.sky.star.labelWaiting, {
                        name: starName(w, info),
                        kind: w.starStyles[info.special ? info.style : "ordinary"],
                      })}
                      onClick={() => {
                        if (tool !== "move") setMode({ kind: "arrange", tool: "move" });
                        choose(picked ? null : s.id);
                      }}
                      className={cn(
                        "grid size-14 cursor-pointer place-items-center rounded-control bg-[#0f1530]/70 transition-[box-shadow,background-color] duration-200 hover:bg-[#2a3563]",
                        picked && "bg-[#2a3563] shadow-[inset_0_0_0_2px_#d8bb76]",
                      )}
                    >
                      <StarPortrait style={info.special ? info.style : "ordinary"} special={info.special} className="size-12" />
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
