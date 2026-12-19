import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { MeadowBackdrop, MeadowForeground, MeadowNightLights } from "@/features/world/art/backdrop";
import { DecorPortrait } from "@/features/world/art/decor";
import { DiscoveryArt } from "@/features/world/art/discoveries";
import { COTTAGE_PAINTS } from "@/features/world/art/looks";
import { PlacePreview } from "@/features/world/art/places";
import { PlantPortrait } from "@/features/world/art/plants";
import { MeadowSky, MoonAndStars } from "@/features/world/art/sky";
import styles from "@/features/world/art/world.module.css";
import { parseCatalog } from "@/features/world/catalog";
import { GardenExperience } from "@/features/world/components/garden/garden-experience";
import {
  CELESTIAL_IDS,
  DECOR_IDS,
  DISCOVERY_IDS,
  LOCATION_IDS,
  PHASES,
  SPECIES_IDS,
  SPOT_IDS,
  STAR_STYLES,
  isDiscoveryId,
  type Phase,
  type SpotId,
} from "@/features/world/constants";
import { WorldI18nProvider } from "@/features/world/i18n/client";
import { getWorldI18n } from "@/features/world/i18n/server";
import { loadWorldCatalog } from "@/features/world/server/catalog";
import { CelestialGlyph, SkyDefs, StarPortrait } from "@/features/world/sky/art";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SAMPLE_ME, sampleWorld } from "./sample";

/**
 * Our Little World's asset library and a sample Meadow, to review the art
 * as one world: every plant at every stage, every decoration, find, star
 * and sky visitor, the place previews, and the whole garden planted and
 * decorated, at any time of day and in the rain. See
 * docs/our-little-world/art-direction.md.
 *
 * Development only: 404 in production. The garden is in preview mode: it is
 * never live and never sends anything. Signed in, the catalog is the real
 * one (prices and rules in its panels); signed out, the panels are bare.
 *
 *   ?phase=day|evening|night  ?rain=1  ?starter=1  ?find=<discovery>:<spot>  ?only=garden
 */
export const metadata: Metadata = { title: "World art" };

type Search = Promise<Record<string, string | string[] | undefined>>;

function Plate({ label, children, dark }: { label: string; children: ReactNode; dark?: boolean }) {
  return (
    <figure className="flex flex-col items-center gap-1.5">
      <div className={`grid size-24 place-items-center rounded-control ${dark ? "bg-[#202b50]" : "bg-[#efe8d6]"}`}>{children}</div>
      <figcaption className="max-w-24 text-center text-[11px] leading-tight text-ink-soft">{label}</figcaption>
    </figure>
  );
}

function Shelf({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="type-label text-ink-soft">{title}</h2>
      <div className="flex flex-wrap gap-4">{children}</div>
    </section>
  );
}

async function Library({ searchParams }: { searchParams: Search }) {
  await connection();
  const query = await searchParams;
  const phase: Phase = (PHASES as readonly string[]).includes(String(query.phase)) ? (query.phase as Phase) : "day";
  const [findId, findSpot] = String(query.find ?? "").split(":");
  const find =
    isDiscoveryId(findId) && (SPOT_IDS as readonly string[]).includes(findSpot) ? { id: findId, spot: findSpot as SpotId } : null;
  const { locale, w } = await getWorldI18n();
  const supabase = await createSupabaseServerClient();
  const catalog = await loadWorldCatalog(supabase).catch(() => parseCatalog({ species: [], decorations: [], plots: [], slots: [], discoveries: [] }));
  const world = sampleWorld({ phase, rain: query.rain === "1", starter: query.starter === "1", find });
  const link = (params: Record<string, string>) => `/${locale}/design/world?${new URLSearchParams({ ...params, only: String(query.only ?? "") })}`;

  const garden = (
    <GardenExperience
      preview
      initial={world}
      catalog={catalog}
      me={{ id: SAMPLE_ME, name: "Robin", ink: 1 }}
      partner={{ id: "00000000-0000-4000-8000-000000000002", name: "Camille", ink: 2 }}
      spaceId="00000000-0000-4000-8000-000000000000"
      sky={<MeadowSky />}
      moonAndStars={<MoonAndStars />}
      backdrop={<MeadowBackdrop className={styles.fill} />}
      foreground={<MeadowForeground className={styles.fill} />}
      nightLights={<MeadowNightLights className={styles.fill} />}
      className={query.only === "garden" ? "h-dvh" : "h-[min(56.25vw,52rem)] min-h-[32rem] rounded-sheet"}
    />
  );

  if (query.only === "garden") return <WorldI18nProvider dictionary={w}>{garden}</WorldI18nProvider>;

  return (
    <WorldI18nProvider dictionary={w}>
      <SkyDefs />
      <div className="mx-auto flex max-w-wide flex-col gap-10 px-gutter py-10">
        <header className="flex flex-col gap-2">
          <h1 className="type-title">World art</h1>
          <p className="text-ink-soft">
            {PHASES.map((p) => (
              <Link key={p} href={link({ phase: p })} className="mr-3 underline">
                {p}
              </Link>
            ))}
            <Link href={link({ phase, rain: "1" })} className="mr-3 underline">
              rain
            </Link>
            <Link href={link({ phase, starter: "1" })} className="mr-3 underline">
              starter
            </Link>
          </p>
        </header>
        {garden}

        <Shelf title="Plants · seedling, growing, in bloom, in full glory">
          {SPECIES_IDS.map((id) =>
            [0, 1, 2, 3].map((stage) => (
              <Plate key={`${id}-${stage}`} label={`${w.species[id].name} · ${stage}`}>
                <PlantPortrait species={id} stage={stage} className="size-20" />
              </Plate>
            )),
          )}
        </Shelf>
        <Shelf title="Decorations">
          {DECOR_IDS.map((id) => (
            <Plate key={id} label={w.decorations[id].name}>
              <DecorPortrait id={id} className="size-20" />
            </Plate>
          ))}
        </Shelf>
        <Shelf title="Finds">
          {DISCOVERY_IDS.map((id) => (
            <Plate key={id} label={w.discoveries[id].name}>
              <DiscoveryArt id={id} className="size-16" />
            </Plate>
          ))}
        </Shelf>
        <Shelf title="Stars and sky visitors">
          {STAR_STYLES.map((style) => (
            <Plate key={style} label={w.starStyles[style]} dark>
              <StarPortrait style={style} special={style !== "ordinary"} className="size-16" />
            </Plate>
          ))}
          {CELESTIAL_IDS.map((id) => (
            <Plate key={id} label={w.celestials[id].name} dark>
              <svg viewBox="-50 -50 100 100" aria-hidden className="size-20">
                <CelestialGlyph id={id} size={86} />
              </svg>
            </Plate>
          ))}
        </Shelf>
        <Shelf title="Places · day, evening, night">
          {LOCATION_IDS.flatMap((id) =>
            (id === "meadow" ? PHASES : (["night"] as const)).map((p) => (
              <figure key={`${id}-${p}`} className="flex flex-col gap-1.5">
                <PlacePreview id={id} phase={p} locked={false} className="h-36 w-64 rounded-control" />
                <figcaption className="text-[11px] text-ink-soft">
                  {w.locations[id].name} · {p}
                </figcaption>
              </figure>
            )),
          )}
        </Shelf>
        <Shelf title="Cottage colours">
          {Object.entries(COTTAGE_PAINTS).map(([id, paint]) => (
            <Plate key={id} label={id}>
              <span className="flex gap-1">
                <span className="h-12 w-4 rounded-sm" style={{ background: paint.shutter }} />
                <span className="h-14 w-7 rounded-t-full" style={{ background: paint.door }} />
                <span className="h-12 w-4 rounded-sm" style={{ background: paint.shutter }} />
              </span>
            </Plate>
          ))}
        </Shelf>
      </div>
    </WorldI18nProvider>
  );
}

export default function WorldDesignPage({ searchParams }: { searchParams: Search }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Library searchParams={searchParams} />
    </Suspense>
  );
}
