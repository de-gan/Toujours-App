"use client";

/**
 * The house's corners: back to the garden, the level and dewdrops (top
 * left); the restoration book and Decorate (top right); the rooms along
 * the bottom, a room not yet open marked with a lock. Paper chips, as in
 * the garden.
 */
import { ArrowLeft, Droplet, Hammer, Lock, Paintbrush } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatNumber, interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useWorld } from "../../client/store";
import { ROOM_IDS } from "../../constants";
import { areaCount } from "../../house/look";
import type { WorldState } from "../../model";
import { useHouse } from "./house-context";

const chip =
  "pointer-events-auto flex items-center gap-2 rounded-control bg-paper/90 text-ink shadow-[0_1px_2px_rgb(41_39_36/0.12),0_4px_14px_rgb(41_39_36/0.10)] backdrop-blur-sm";

const selectWorld = (s: WorldState) => s.world;
const selectHouse = (s: WorldState) => s.house;

function HudButton({
  label,
  onClick,
  children,
  pressed,
}: {
  label: string;
  onClick: (el: HTMLElement) => void;
  children: ReactNode;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={(event) => onClick(event.currentTarget)}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(
        chip,
        "h-11 min-w-11 cursor-pointer justify-center px-2.5 transition-colors duration-200 hover:bg-paper sm:px-3",
        pressed && "bg-paper",
      )}
    >
      {children}
    </button>
  );
}

export function HouseHud({
  editing,
  onDecorate,
}: {
  editing: boolean;
  onDecorate: (el: HTMLElement) => void;
}) {
  const { store, catalog, w, locale, room, select, selection } = useHouse();
  const world = useWorld(store, selectWorld);
  const house = useWorld(store, selectHouse);
  const count = areaCount({ house }, catalog, room);
  const roomName = w.rooms[room].the;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[2500] flex items-start justify-between gap-1.5 p-3 sm:gap-2 sm:p-4">
      <div className="flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2">
        {!editing ? (
          <Link
            href={`/${locale}/world`}
            aria-label={w.house.backLabel}
            className={cn(
              chip,
              "h-11 min-w-11 justify-center px-2.5 text-small font-medium transition-colors duration-200 hover:bg-paper sm:px-3",
            )}
          >
            <ArrowLeft aria-hidden className="size-4" strokeWidth={1.7} />
            <span className="hidden sm:inline">{w.house.back}</span>
          </Link>
        ) : null}
        <span className={cn(chip, "h-11 px-2.5 sm:px-3")}>
          <span className="text-caption font-semibold">
            {interpolate(w.units.level, { level: world.level })}
          </span>
        </span>
        <span className={cn(chip, "h-11 px-2.5 sm:px-3")}>
          <Droplet
            aria-hidden
            className="size-4 fill-[#8cbccc] text-[#4f7f8f]"
            strokeWidth={1.6}
          />
          <span className="text-small font-semibold numerals-tabular">
            {formatNumber(world.dewdrops, locale)}
          </span>
          <span className="sr-only">{w.garden.hud.dewdrops}</span>
        </span>
      </div>
      <div className="flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2">
        {!editing ? (
          <HudButton
            label={interpolate(w.house.hud.restorationLabel, {
              done: count.done,
              total: count.total,
            })}
            pressed={selection?.kind === "book"}
            onClick={(el) =>
              select(selection?.kind === "book" ? null : { kind: "book" }, el)
            }
          >
            <Hammer aria-hidden className="size-4.5" strokeWidth={1.6} />
            <span className="hidden text-small font-medium sm:inline">
              {w.house.hud.restoration}
            </span>
            <span
              aria-hidden
              className="text-caption font-semibold numerals-tabular text-ink-soft"
            >
              {count.done}/{count.total}
            </span>
          </HudButton>
        ) : null}
        <HudButton
          label={interpolate(
            editing ? w.house.hud.editingLabel : w.house.hud.decorateLabel,
            { room: roomName },
          )}
          pressed={editing || selection?.kind === "decorate"}
          onClick={onDecorate}
        >
          <Paintbrush aria-hidden className="size-4.5" strokeWidth={1.6} />
          <span className="hidden text-small font-medium sm:inline">
            {w.house.hud.decorate}
          </span>
        </HudButton>
      </div>
    </div>
  );
}

/** The three rooms. A room not yet open opens its requirement instead. */
export function RoomNav() {
  const { store, w, locale, room, select } = useHouse();
  const house = useWorld(store, selectHouse);
  return (
    <nav
      aria-label={w.house.roomsLabel}
      className="pointer-events-auto flex gap-1 rounded-full bg-paper/92 p-1 shadow-[0_6px_20px_rgb(20_24_40/0.18)] backdrop-blur-sm"
    >
      {ROOM_IDS.map((id) => {
        const open =
          house.rooms.find((r) => r.id === id)?.open ?? id === "living";
        const active = id === room;
        const base =
          "flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-small font-medium transition-colors duration-200 sm:px-3.5";
        if (!open) {
          return (
            <button
              key={id}
              type="button"
              onClick={(event) =>
                select({ kind: "locked", room: id }, event.currentTarget)
              }
              aria-label={`${w.rooms[id].name}: ${w.house.locked}`}
              className={cn(
                base,
                "cursor-pointer text-ink-soft/80 hover:bg-ivory",
              )}
            >
              <Lock aria-hidden className="size-3.5" strokeWidth={1.8} />
              <span className="sr-only sm:not-sr-only">{w.rooms[id].name}</span>
            </button>
          );
        }
        return (
          <Link
            key={id}
            href={`/${locale}/world/house/${id}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              base,
              active
                ? "bg-[#526d58] text-[#f3eedf]"
                : "text-ink-soft hover:bg-ivory hover:text-ink",
            )}
          >
            {w.rooms[id].name}
          </Link>
        );
      })}
    </nav>
  );
}
