import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ComponentType } from "react";
import { Bedroom, BedroomLights } from "@/features/world/art/house/bedroom";
import houseStyles from "@/features/world/art/house/house.module.css";
import { Kitchen, KitchenLights } from "@/features/world/art/house/kitchen";
import { LivingLights, LivingRoom } from "@/features/world/art/house/living";
import type { RoomArtProps } from "@/features/world/art/house/parts";
import styles from "@/features/world/art/world.module.css";
import { parseCatalog } from "@/features/world/catalog";
import { HouseExperience } from "@/features/world/components/house/house-experience";
import { HOUSE_CATEGORIES, PHASES, ROOM_IDS, isRoomId, type FinishId, type FinishSlot, type HouseCategory, type Phase, type RoomId } from "@/features/world/constants";
import type { RoomLook } from "@/features/world/house/look";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { applyPreset } from "@/features/world/house/grid";
import { worldStateSchema } from "@/features/world/model";
import { PRESETS } from "@/features/world/scene/house-presets";
import { loadWorldCatalog } from "@/features/world/server/catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SAMPLE_ME, sampleWorld } from "../world/sample";

/**
 * The cottage's rooms, to review the art: each room as found, half done
 * and restored, at any time of day, in the rain, lamp on, fire lit, with
 * a set of finishes; and one room as the page draws it (?only=house), in
 * preview mode, never live and never sending anything.
 *
 * Development only: 404 in production.
 *
 *   ?room=living|kitchen|bedroom  ?phase=day|evening|night  ?rain=1  ?lamp=1  ?fire=1  ?finishes=1  ?only=house&stage=0|1|2
 *   With ?only=house&stage=2: ?preset=<id> arranges the room (default: as restored), with one of
 *   every piece in storage besides, to try the editor on.
 */
export const metadata: Metadata = { title: "House art" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const ART: Record<RoomId, { Scene: ComponentType<RoomArtProps>; Lights: ComponentType<RoomArtProps> }> = {
  living: { Scene: LivingRoom, Lights: LivingLights },
  kitchen: { Scene: Kitchen, Lights: KitchenLights },
  bedroom: { Scene: Bedroom, Lights: BedroomLights },
};

const FINISHES: Record<RoomId, Partial<Record<FinishSlot, FinishId>>> = {
  living: { wall: "wall-sprig", floor: "floor-limed", textile: "textile-rose", window: "window-leaded" },
  kitchen: { wall: "wall-sage", floor: "floor-chequer", textile: "textile-gingham", window: "window-butterfly" },
  bedroom: { wall: "wall-stars", floor: "floor-painted", textile: "textile-midnight", window: "window-leaded" },
};

function lookAt(room: RoomId, stage: number, opts: { lamp: boolean; finishes: boolean }): RoomLook {
  const steps = Object.fromEntries(HOUSE_CATEGORIES.map((c) => [c, stage])) as Record<HouseCategory, number>;
  const waiting = Object.fromEntries(HOUSE_CATEGORIES.map((c) => [c, false])) as Record<HouseCategory, boolean>;
  return { room, steps, waiting, finishes: opts.finishes ? FINISHES[room] : {}, lampOn: opts.lamp, fireUntil: null };
}

async function Library({ searchParams }: { searchParams: Search }) {
  await connection();
  const q = await searchParams;
  const room: RoomId = isRoomId(String(q.room)) ? (q.room as RoomId) : "living";
  const phase: Phase = (PHASES as readonly string[]).includes(String(q.phase)) ? (q.phase as Phase) : "day";
  const rain = q.rain === "1";
  const lamp = q.lamp === "1";
  const fire = q.fire === "1";
  const finishes = q.finishes === "1";
  const windowOpen = q.window === "1";
  const mood = ["bright", "cozy"].includes(String(q.mood)) ? String(q.mood) : null;
  const { locale, w } = await getWorldI18n();

  if (q.only === "house") {
    const stage = Math.max(0, Math.min(2, Number(q.stage ?? 0) || 0));
    const supabase = await createSupabaseServerClient();
    const catalog = await loadWorldCatalog(supabase).catch(() => parseCatalog({ species: [], decorations: [], plots: [], slots: [], discoveries: [] }));
    const base = sampleWorld({ phase, rain, starter: false, find: null });
    const at = "2026-12-19T12:00:00.000Z";
    const progress = catalog.projects
      .filter((p) => p.step <= stage)
      .map((p) => ({ project: p.id, by: SAMPLE_ME, at, ready_at: at, ready: true }));
    const done = new Set<string>(progress.map((p) => p.project));
    const available = catalog.projects
      .filter((p) => !done.has(p.id) && (p.requirement.projects ?? []).every((r) => done.has(r)))
      .map((p) => p.id);
    // Sample furnishings: the preset's pieces, arranged, and one of everything stored.
    const sampleId = (i: number) => `00000000-0000-4000-9000-${String(i).padStart(12, "0")}`;
    const preset = PRESETS[room].find((x) => x.id === q.preset) ?? PRESETS[room][0];
    const owned = [
      ...preset.pieces.map((x, i) => ({ id: sampleId(i), type: x.type, room: null, materials: {} })),
      ...catalog.furnishings.map((t, i) => ({ id: sampleId(500 + i), type: t.id, room: null, materials: {} })),
    ];
    const grid = catalog.roomById[room]?.grid;
    const typeOf = new Map(owned.map((o) => [o.id, catalog.furnishingById[o.type]]));
    const placed =
      grid && stage >= 2
        ? applyPreset(preset.pieces, owned.slice(0, preset.pieces.length), {
            room,
            grid,
            typeOf: (id) => typeOf.get(id),
            ready: done,
            windowReady: true,
            swatchOpen: new Set(catalog.swatches.map((x) => x.id)),
            familyOf: (x) => catalog.swatches.find((s) => s.id === x)?.family,
          })
        : [];
    const placedById = new Map(placed.map((x) => [x.id, x]));
    // A little life: flowers in every vessel, candles lit with the lamp, a pot of tea, both places set.
    const PARTNER = "00000000-0000-4000-8000-000000000002";
    const lifeOf = (type: string) => {
      const t = catalog.furnishingById[type as keyof typeof catalog.furnishingById];
      const flowers = t?.vessel ? catalog.species.filter((x) => t.vessel!.kinds.includes(x.category)).slice(0, t.vessel.stems).map((x) => x.id) : [];
      const state: Record<string, unknown> = {};
      if (t?.actions.lit) state.lit = lamp;
      if (t?.actions.tea) state.tea = "2099-01-01T00:00:00.000Z";
      if (t?.actions.places) state.places = { [SAMPLE_ME]: "tea", [PARTNER]: "supper" };
      return { state, flowers, flowers_by: flowers.length ? PARTNER : null, flowers_at: flowers.length ? at : null };
    };
    const furnishings = (stage >= 2 ? owned : []).map((o) => {
      const p = placedById.get(o.id);
      return {
        ...lifeOf(o.type),
        id: o.id,
        type: o.type,
        room: p ? room : null,
        layer: p?.layer ?? null,
        col: p?.col ?? null,
        row: p?.row ?? null,
        flipped: p?.flipped ?? false,
        parent: p?.parent ?? null,
        shelf: p?.shelf ?? null,
        spot: p?.spot ?? null,
        materials: {},
        by: SAMPLE_ME,
        at,
        placed_by: p ? SAMPLE_ME : null,
        placed_at: p ? at : null,
      };
    });
    const state = worldStateSchema.parse({
      ...base,
      house: {
        rooms: ROOM_IDS.map((id) => ({ id, open: true, state: { ...(windowOpen ? { window: true } : {}), ...(mood ? { mood } : {}) }, lamp_on: lamp, lamp_by: SAMPLE_ME, lamp_at: at, fire_by: fire ? SAMPLE_ME : null, fire_until: fire ? "2099-01-01T00:00:00.000Z" : null, version: 1, previous: [] })),
        progress,
        available,
        finishes: finishes && stage >= 2 ? Object.entries(FINISHES[room]).map(([slot, id]) => ({ room, slot, id, by: SAMPLE_ME, at })) : [],
        finishes_open: catalog.cosmetics.filter((c) => c.slot !== "cottage").map((c) => c.id),
        furnishings,
        furnishings_open: catalog.furnishings.map((t) => t.id),
        swatches_open: catalog.swatches.map((x) => x.id),
        notes: [
          { id: sampleId(900), by: PARTNER, body: locale === "fr" ? "Le thé est prêt, viens vite." : "Tea’s ready, come quickly.", at, edited_at: at, seen_at: null, locale, translation: null },
          { id: sampleId(901), by: SAMPLE_ME, body: locale === "fr" ? "J’ai cueilli des tulipes pour toi." : "I picked you some tulips.", at, edited_at: at, seen_at: at, locale, translation: null },
        ],
      },
    });
    return (
      <WorldI18nProvider dictionary={w}>
        <HouseExperience
          preview
          initial={state}
          catalog={catalog}
          me={{ id: SAMPLE_ME, name: "Robin", ink: 1 }}
          partner={{ id: "00000000-0000-4000-8000-000000000002", name: "Camille", ink: 2 }}
          spaceId="00000000-0000-4000-8000-000000000000"
          room={room}
          className="h-dvh"
        />
      </WorldI18nProvider>
    );
  }

  const link = (params: Record<string, string>) => `/${locale}/design/house?${new URLSearchParams({ room, phase, ...(rain ? { rain: "1" } : {}), ...(lamp ? { lamp: "1" } : {}), ...(fire ? { fire: "1" } : {}), ...(finishes ? { finishes: "1" } : {}), ...params })}`;
  const { Scene, Lights } = ART[room];

  return (
    <WorldI18nProvider dictionary={w}>
      <div className="mx-auto flex max-w-wide flex-col gap-8 px-gutter py-10">
        <header className="flex flex-col gap-2">
          <h1 className="type-title">House art</h1>
          <p className="flex flex-wrap gap-x-3 text-ink-soft">
            {ROOM_IDS.map((r) => (
              <Link key={r} href={link({ room: r })} className={r === room ? "font-semibold underline" : "underline"}>
                {r}
              </Link>
            ))}
            <span>·</span>
            {PHASES.map((p) => (
              <Link key={p} href={link({ phase: p })} className={p === phase ? "font-semibold underline" : "underline"}>
                {p}
              </Link>
            ))}
            <span>·</span>
            <Link href={link({ rain: rain ? "0" : "1" })} className="underline">rain</Link>
            <Link href={link({ lamp: lamp ? "0" : "1" })} className="underline">lamp</Link>
            <Link href={link({ fire: fire ? "0" : "1" })} className="underline">fire</Link>
            <Link href={link({ finishes: finishes ? "0" : "1" })} className="underline">finishes</Link>
          </p>
        </header>
        {[0, 1, 2].map((stage) => {
          const look = lookAt(room, stage, { lamp, finishes });
          const art: RoomArtProps = { look, burning: fire && stage >= 2, kettle: stage >= 2, uid: `-${stage}` };
          return (
            <figure key={stage} className="flex flex-col gap-2">
              <div data-phase={phase} data-weather={rain ? "rain" : "clear"} className={`${styles.frame} ${houseStyles.room} aspect-video w-full rounded-sheet`}>
                <Scene {...art} />
                <div aria-hidden className={houseStyles.tint} />
                <div className={`${styles.fill} ${houseStyles.lights}`}>
                  <Lights {...art} />
                </div>
              </div>
              <figcaption className="text-small text-ink-soft">
                {w.rooms[room].name} · {["as found", "half done", "restored"][stage]}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </WorldI18nProvider>
  );
}

export default function HouseDesignPage({ searchParams }: { searchParams: Search }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Library searchParams={searchParams} />
    </Suspense>
  );
}
