"use client";

/**
 * The Moonlit Grove: the Heartwood in its clearing, and what there is to do
 * there: leaving a light, finding what the Grove hides today, the day's
 * moments and visitors (moments.tsx) and its secrets. The
 * page hands in the world as the database returned it; what grows is drawn
 * from the world's heartwood: its stage and the milestones reached.
 *
 * The scene is one pixel-art picture (grove-picture.tsx, pixel/scenes/grove.ts;
 * migration phase 3), shown at a whole number of device pixels per art
 * pixel; over it, the tap areas on the same geometry. Then the HUD, the
 * notes and the panel.
 *
 * Nothing here decides anything: growth, stages, milestones and rewards are
 * the database's. Animations never write anything.
 */
import { AnimatePresence } from "motion/react";
import { Sparkles, Trees } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { findGroveSecret, findInGrove, lightHeartwood, shareGroveMoment } from "../../actions";
import { DiscoveryArt } from "../../art/discoveries";
import hw from "../../art/heartwood/heartwood.module.css";
import styles from "../../art/world.module.css";
import { WorldStore, useWorld } from "../../client/store";
import { useWorldLive } from "../../client/use-world-live";
import { isGroveCreatureId, isGroveMomentId, type DiscoveryId, type GroveSecretId, type HeartwoodMilestoneId } from "../../constants";
import { cssOf } from "../../pixel/palette";
import { ART_H, ART_W } from "../../pixel/core";
import { secretPortrait } from "../../pixel/scenes/grove";
import { PixPortrait, usePixelFit } from "../../pixel/stage";
import { useWorldI18n } from "../../i18n/client";
import type { WorldHeartwood, WorldState } from "../../model";
import { GROVE_FOCUS_X, GROVE_SCENE, GROVE_SPOTS, TREE_TAP, type Box } from "../../scene/heartwood";
import type { Person } from "../garden/garden-context";
import { Fact, ScenePanel } from "../garden/panel";
import { useWorldRun } from "../shared/use-world-run";
import { useClock, usePageHidden } from "../shared/world-hooks";
import { WorldNav } from "../shared/world-nav";
import { Arrivals } from "./arrivals";
import { KeptInTheWood } from "./kept";
import { GrovePicture } from "./grove-picture";
import { GroveWelcome, rememberGroveWelcome } from "./welcome";
import { doneByMe, GroveMoments, MomentsList, openMoments, whenText, type GroveMoment } from "./moments";

type Selection = { kind: "tree" } | { kind: "found"; id: DiscoveryId } | { kind: "secret"; id: GroveSecretId };
/** "light", "find", or the id of the moment or secret being sent. */
type ActionName = string;

const capitalize = (text: string) => (text ? text[0].toLocaleUpperCase() + text.slice(1) : text);

const pct = (value: number, of: number) => `${(value / of) * 100}%`;
const boxStyle = (box: Box): CSSProperties => ({
  left: pct(box.x0, GROVE_SCENE.width),
  top: pct(box.y0, GROVE_SCENE.height),
  width: pct(box.x1 - box.x0, GROVE_SCENE.width),
  height: pct(box.y1 - box.y0, GROVE_SCENE.height),
});

const selectHeartwood = (s: WorldState) => s.heartwood;
const selectPhase = (s: WorldState) => s.time.phase;
const selectTimeZone = (s: WorldState) => s.time.timezone;
const selectWeather = (s: WorldState) => s.time.weather?.kind ?? "clear";

export function GroveExperience({
  initial,
  me,
  partner,
  spaceId,
  className,
  preview = false,
  arriving,
  welcome = false,
}: {
  initial: WorldState;
  me: Person;
  partner: Person | null;
  spaceId: string;
  className?: string;
  /** A sample world on the design pages: never live, never sends anything. */
  preview?: boolean;
  /** Preview only: draw these as arriving (and the stage as just grown). */
  arriving?: { fresh: HeartwoodMilestoneId[]; grew: boolean };
  /** You haven't done anything in the Grove yet: welcome you, once (welcome.tsx). */
  welcome?: boolean;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const [store] = useState(() => new WorldStore(initial));
  const [selection, setSelection] = useState<Selection | null>(null);
  const { run: send, pending, error, setError, notes, note } = useWorldRun<ActionName>({ store, w, locale, preview });
  // Doing anything here means you've found your way in: the welcome needn't show again on this device.
  const run = useCallback<typeof send>(
    (...args) => {
      rememberGroveWelcome();
      return send(...args);
    },
    [send],
  );
  const hidden = usePageHidden();
  const scroller = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const heartwood = useWorld(store, selectHeartwood);
  const phase = useWorld(store, selectPhase);
  const weather = useWorld(store, selectWeather);
  const timeZone = useWorld(store, selectTimeZone);
  // One art pixel: a whole number of device pixels; phones pan sideways, as in the Meadow.
  const { px } = usePixelFit(frame, ART_W, ART_H, { pans: pansAt });
  const stageStyle = useMemo<CSSProperties>(
    () =>
      px
        ? ({ width: ART_W * px, height: ART_H * px, marginBlock: `max(0px, calc((100cqh - ${ART_H * px}px) / 2))`, "--px": px } as CSSProperties)
        : { visibility: "hidden" },
    [px],
  );

  useWorldLive(spaceId, store, !preview);
  useClock(store, !preview);

  // What arrives while you are here: drawn growing in, and said.
  const [arrivals] = useState(() => new Arrivals(store, preview ? arriving : undefined));
  useEffect(
    () =>
      arrivals.follow(store, (milestones, stage) => {
        if (stage) note(interpolate(w.grove.stageNote, { name: w.heartwoodStages[stage].name }), "news");
        for (const id of milestones.slice(0, 2)) note(w.heartwoodMilestones[id].news, "news");
      }),
    [arrivals, store, note, w],
  );
  const arrived = useSyncExternalStore(arrivals.subscribe, arrivals.get, Arrivals.none);

  const nameOf = useCallback(
    (userId: string | null) => {
      if (userId === me.id) return w.garden.you;
      if (partner && userId === partner.id) return partner.name;
      return w.garden.partner;
    },
    [me.id, partner, w],
  );

  const select = useCallback(
    (next: Selection | null, from?: HTMLElement | null) => {
      setError(null);
      if (next && from) opener.current = from;
      if (!next) {
        const back = opener.current;
        opener.current = null;
        if (back?.isConnected) window.requestAnimationFrame(() => back.focus({ preventScroll: true }));
      }
      setSelection(next);
    },
    [setError],
  );

  // On the design pages nothing is sent: a moment or secret is played out on the sample world.
  const simulate = useCallback(
    (change: (h: WorldHeartwood) => WorldHeartwood) => {
      const state = store.state;
      if (state.heartwood) store.replace({ ...state, heartwood: change(state.heartwood) });
    },
    [store],
  );

  const onMoment = useCallback(
    (m: GroveMoment, from: HTMLElement) => {
      const first = !store.state.heartwood?.creatures.some((c) => c.id === m.id);
      const said = () => {
        if (m.kind === "visitor" && isGroveCreatureId(m.id)) {
          const a = w.groveCreatures[m.id].a;
          note(first ? interpolate(w.grove.met, { Item: capitalize(a) }) : interpolate(w.grove.metAgain, { item: a }), "news");
        } else if (isGroveMomentId(m.id)) {
          note(w.groveMoments[m.id].done, "news");
        }
      };
      setError(null);
      opener.current = from;
      if (preview) {
        rememberGroveWelcome();
        const at = new Date().toISOString();
        simulate((h) => ({
          ...h,
          moments: h.moments.map((x) => (x.id === m.id ? { ...x, done: [...x.done, { by: me.id, at }] } : x)),
          creatures:
            m.kind === "visitor" && isGroveCreatureId(m.id) && first ? [...h.creatures, { id: m.id, by: me.id, at, count: 1 }] : h.creatures,
        }));
        said();
        return;
      }
      void run(m.id, () => shareGroveMoment(m.id), said);
    },
    [store, w, note, setError, preview, simulate, me.id, run],
  );

  const onSecret = useCallback(
    (id: GroveSecretId, from: HTMLElement) => {
      if (preview) {
        rememberGroveWelcome();
        const at = new Date().toISOString();
        simulate((h) => ({ ...h, secrets: h.secrets.map((x) => (x.id === id ? { ...x, found: true, found_by: me.id, found_at: at } : x)) }));
        select({ kind: "secret", id }, from);
        return;
      }
      void run(id, () => findGroveSecret(id), () => select({ kind: "secret", id }, from));
    },
    [preview, simulate, me.id, select, run],
  );

  // "Today in the Grove": how many of today's moments you have done, and the way to the next one.
  const today = heartwood ? { done: heartwood.moments.filter((m) => doneByMe(m, me.id)).length, total: heartwood.moments.length } : null;
  const showNext = useCallback(() => {
    if (!heartwood) return;
    const next = openMoments(heartwood, phase, me.id)[0];
    const secret = heartwood.secrets.find((x) => !x.found && x.phases.includes(phase));
    const selector = next ? `button[data-moment="${next.id}"]` : secret ? `button[data-secret="${secret.id}"]` : null;
    const target = selector ? scroller.current?.querySelector<HTMLElement>(selector) : null;
    if (!target) {
      const all = heartwood.moments.length > 0 && heartwood.moments.every((m) => doneByMe(m, me.id));
      note(all ? w.grove.todayAll : w.grove.todayNotNow, "news");
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "nearest", inline: "center" });
    target.focus({ preventScroll: true });
  }, [heartwood, phase, me.id, note, w]);

  // Phones: start the sideways view at the Heartwood (once the stage has its size).
  const focused = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    const stage = el?.firstElementChild;
    if (!px || focused.current || !el || !(stage instanceof HTMLElement)) return;
    focused.current = true;
    if (stage.offsetWidth <= el.clientWidth) return;
    el.scrollLeft = (GROVE_FOCUS_X / GROVE_SCENE.width) * stage.offsetWidth - el.clientWidth / 2;
  }, [px]);

  return (
    <section
      ref={frame}
      aria-label={w.grove.sceneLabel}
      data-phase={phase}
      data-weather={weather}
      data-paused={hidden ? "" : undefined}
      className={cn(styles.frame, hw.grove, className)}
      // the mat round the picture when it is letterboxed: the clearing's own deepest green
      style={{ background: cssOf("grass1", phase) }}
    >
      <div ref={scroller} data-scroller className={styles.scroller}>
        <div className={cn(styles.stage, styles.pixelStage)} style={stageStyle}>
          {px ? (
            <GrovePicture
              heartwood={heartwood}
              phase={phase}
              rain={weather === "rain"}
              me={me.id}
              px={px}
              paused={hidden}
              treeSelected={selection?.kind === "tree"}
              arrived={arrived}
            />
          ) : null}
          <div className={styles.items}>
            {heartwood ? (
              <>
                <button
                  type="button"
                  aria-label={interpolate(w.grove.treeLabel, { stage: w.heartwoodStages[heartwood.stage].name })}
                  aria-expanded={selection?.kind === "tree"}
                  onClick={(event) => select(selection?.kind === "tree" ? null : { kind: "tree" }, event.currentTarget)}
                  className={cn(styles.thing, hw.treeTap)}
                  style={{ ...boxStyle(TREE_TAP), zIndex: TREE_TAP.y1 }}
                />
                <Find
                  heartwood={heartwood}
                  phase={phase}
                  onFind={(spot, id, from) =>
                    void run("find", () => findInGrove(spot), () => select({ kind: "found", id }, from))
                  }
                />
                <GroveMoments heartwood={heartwood} phase={phase} me={me.id} pending={pending} onMoment={onMoment} onSecret={onSecret} />
              </>
            ) : null}
          </div>
        </div>
      </div>
      {weather === "rain" ? <p className="sr-only">{w.garden.hud.rain}</p> : null}

      {heartwood ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[2500] flex items-start justify-between gap-2 p-3 sm:p-4">
          <button
            type="button"
            onClick={(event) => select(selection?.kind === "tree" ? null : { kind: "tree" }, event.currentTarget)}
            aria-pressed={selection?.kind === "tree"}
            className="pointer-events-auto flex h-11 cursor-pointer items-center gap-2 rounded-control bg-paper/90 px-3 text-ink shadow-[0_1px_2px_rgb(41_39_36/0.12),0_4px_14px_rgb(41_39_36/0.10)] backdrop-blur-sm transition-colors duration-200 hover:bg-paper"
          >
            <Trees aria-hidden className="size-4.5 text-[#526d58]" strokeWidth={1.6} />
            <span className="flex flex-col text-left leading-tight whitespace-nowrap">
              <span className="text-caption font-semibold">{w.grove.tree}</span>
              <span className="text-[11px] text-ink-soft">{w.heartwoodStages[heartwood.stage].name}</span>
            </span>
            {heartwood.near ? <Sparkles aria-hidden className="size-3.5 text-[#a8873f]" strokeWidth={1.8} /> : null}
          </button>
          {today && (today.total > 0 || heartwood.secrets.some((x) => !x.found)) ? (
            <button
              type="button"
              onClick={showNext}
              aria-label={interpolate(w.grove.todayLabel, today)}
              className="pointer-events-auto flex h-11 cursor-pointer items-center gap-2 rounded-control bg-paper/90 px-3 text-ink shadow-[0_1px_2px_rgb(41_39_36/0.12),0_4px_14px_rgb(41_39_36/0.10)] backdrop-blur-sm transition-colors duration-200 hover:bg-paper"
            >
              {/* Phones: the dots and the count; the title from 640 px. */}
              <span className="flex flex-col text-right leading-tight whitespace-nowrap">
                <span className="hidden text-caption font-semibold sm:block">{w.grove.today}</span>
                <span className="text-caption text-ink-soft numerals-tabular sm:text-[11px]">{interpolate(w.grove.todayCount, today)}</span>
              </span>
              <span aria-hidden className="flex gap-1">
                {heartwood.moments.map((m) => (
                  <span key={m.id} className={cn("size-2 rounded-full", doneByMe(m, me.id) ? "bg-[#a8873f]" : "border border-[#a8873f]")} />
                ))}
              </span>
            </button>
          ) : null}
        </div>
      ) : (
        <Locked />
      )}
      {heartwood && !selection ? <GroveWelcome show={welcome} /> : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2400] flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-start sm:p-4">
        <WorldNav current="explore" w={w} locale={locale} />
      </div>
      <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-16 z-[2600] flex flex-col items-center gap-1.5 sm:top-20">
        {error && !selection ? (
          <p role="alert" className="rounded-control bg-paper/95 px-3 py-1.5 text-small font-semibold text-clay-text shadow-[0_4px_14px_rgb(41_39_36/0.14)]">
            {error}
          </p>
        ) : null}
        {notes.map((n) => (
          <p
            key={n.id}
            className={cn(
              styles.reward,
              "rounded-control px-3 py-1.5 text-small font-semibold shadow-[0_4px_14px_rgb(41_39_36/0.14)]",
              n.tone === "reward" ? "bg-paper/95 text-[#3f5f47]" : "bg-[#526d58] text-[#f3eedf]",
            )}
          >
            {n.text}
          </p>
        ))}
      </div>
      <AnimatePresence>
        {heartwood && selection?.kind === "tree" ? (
          <TreePanel
            key="tree"
            heartwood={heartwood}
            phase={phase}
            me={me}
            nameOf={nameOf}
            timeZone={timeZone}
            pending={pending}
            error={error}
            onClose={() => select(null)}
            onLight={() =>
              void run("light", () => lightHeartwood(), () => note(w.grove.lightNote, "news"))
            }
          />
        ) : null}
        {selection?.kind === "secret" ? (
          <ScenePanel
            key={`secret:${selection.id}`}
            title={interpolate(w.grove.secretFound, { item: w.groveSecrets[selection.id].a })}
            onClose={() => select(null)}
            art={<SecretPixel id={selection.id} />}
          >
            <p className="text-ink-soft">{w.groveSecrets[selection.id].description}</p>
            <Button variant="primary" size="sm" className="self-start" onClick={() => select(null)}>
              {w.grove.keep}
            </Button>
          </ScenePanel>
        ) : null}
        {selection?.kind === "found" ? (
          <ScenePanel
            key={`found:${selection.id}`}
            title={interpolate(w.grove.found, { item: w.discoveries[selection.id].a })}
            onClose={() => select(null)}
            art={<DiscoveryArt id={selection.id} className="size-full" />}
          >
            <p className="text-ink-soft">{w.discoveries[selection.id].description}</p>
            <Button variant="primary" size="sm" className="self-start" onClick={() => select(null)}>
              {w.grove.keep}
            </Button>
          </ScenePanel>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

/** The Grove's find, where it is today, while it is out and not yet found. */
function Find({
  heartwood,
  phase,
  onFind,
}: {
  heartwood: WorldHeartwood;
  phase: WorldState["time"]["phase"];
  onFind: (spot: NonNullable<WorldHeartwood["find"]>["spot"], id: DiscoveryId, from: HTMLElement) => void;
}) {
  const w = useWorldI18n();
  const find = heartwood.find;
  if (!find || find.found || !find.phases.includes(phase)) return null;
  const box = GROVE_SPOTS[find.spot];
  return (
    <button
      type="button"
      aria-label={w.grove.find}
      onClick={(event) => onFind(find.spot, find.id, event.currentTarget)}
      className={cn(styles.thing, styles.find)}
      style={{ ...boxStyle(box), zIndex: 1000 }}
    >
      <span className={cn(styles.art, "grid place-items-center")}>
        <DiscoveryArt id={find.id} className={cn("h-[60%] w-[60%] overflow-visible", find.id === "dragonfly" && styles.findWings)} />
      </span>
      <span aria-hidden className={styles.glint} />
    </button>
  );
}

function TreePanel({
  heartwood,
  phase,
  me,
  nameOf,
  timeZone,
  pending,
  error,
  onClose,
  onLight,
}: {
  heartwood: WorldHeartwood;
  phase: WorldState["time"]["phase"];
  me: Person;
  nameOf: (userId: string | null) => string;
  timeZone: string;
  pending: ActionName | null;
  error: string | null;
  onClose: () => void;
  onLight: () => void;
}) {
  const w = useWorldI18n();
  const { locale } = useI18n();
  const stage = w.heartwoodStages[heartwood.stage];
  const mine = heartwood.lights.some((l) => l.by === me.id);
  const reached = [...heartwood.milestones].sort((a, b) => b.at.localeCompare(a.at));
  const found = heartwood.find?.found ? heartwood.find : null;
  // Out today, but not at this time of day: say when it shows itself (not "later": the find changes at midnight).
  const later =
    heartwood.find && !heartwood.find.found && !heartwood.find.phases.includes(phase) ? whenText(w, locale, heartwood.find.phases) : null;

  return (
    <ScenePanel title={stage.name} eyebrow={`${w.grove.tree} · ${interpolate(w.grove.stage, { stage: heartwood.stage })}`} onClose={onClose} error={error}>
      <p className="text-ink-soft">{stage.description}</p>
      <p className="text-small text-ink-soft">{plural(w.grove.since, heartwood.days, locale)}</p>
      {heartwood.near ? (
        <p className="flex items-center gap-2 rounded-control bg-ivory px-3 py-2 text-small">
          <Sparkles aria-hidden className="size-4 shrink-0 text-[#a8873f]" strokeWidth={1.8} />
          {w.grove.near}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <h3 className="type-label text-ink-soft">{w.grove.lightsToday}</h3>
        {heartwood.lights.length ? (
          <ul className="flex flex-col gap-1 text-small">
            {heartwood.lights.map((l, i) => (
              <li key={i} className="flex items-center gap-2">
                <span aria-hidden className="size-2 rounded-full bg-[#e7c27a] shadow-[0_0_6px_#f6dc9a]" />
                {l.by === me.id ? w.grove.litByYou : interpolate(w.grove.litBy, { name: nameOf(l.by) })}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-ink-soft">{w.grove.noLights}</p>
        )}
        {mine ? (
          <p className="text-small text-ink-soft">{w.grove.lit}</p>
        ) : (
          <>
            <Button variant="primary" size="sm" className="self-start" onClick={onLight} disabled={pending !== null}>
              {w.grove.light}
            </Button>
            <p className="text-small text-ink-soft">{w.grove.lightHint}</p>
          </>
        )}
        {found ? <p className="text-small text-ink-soft">{interpolate(w.grove.foundBy, { name: nameOf(found.found_by) })}</p> : null}
        {later ? <p className="text-small text-ink-soft">{interpolate(w.grove.findLater, { when: later })}</p> : null}
      </div>

      <MomentsList heartwood={heartwood} phase={phase} me={me.id} nameOf={nameOf} />

      <KeptInTheWood heartwood={heartwood} timeZone={timeZone} nameOf={nameOf} />

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="type-label text-ink-soft">{w.grove.grown}</h3>
          <span className="text-small text-ink-soft numerals-tabular">{interpolate(w.grove.grownCount, { count: reached.length })}</span>
        </div>
        {reached.length ? (
          <ul className="flex flex-col">
            {reached.map((m) => (
              <li key={m.id} className="border-b border-line py-2 last:border-b-0">
                <p className="text-small font-medium">{w.heartwoodMilestones[m.id].name}</p>
                <p className="text-small text-ink-soft">{w.heartwoodMilestones[m.id].description}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-ink-soft">{w.grove.nothingYet}</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="type-label text-ink-soft">{w.grove.recent}</h3>
        {heartwood.recent.length ? (
          heartwood.recent.slice(0, 6).map((r, i) => (
            <Fact key={i} label={w.heartwoodSources[r.source]}>
              {nameOf(r.by)}
            </Fact>
          ))
        ) : (
          <p className="text-small text-ink-soft">{w.grove.recentEmpty}</p>
        )}
      </div>
    </ScenePanel>
  );
}

/** A found secret in its panel, in the same pixels the scene keeps it in. */
function SecretPixel({ id }: { id: GroveSecretId }) {
  const pix = useMemo(() => secretPortrait(id), [id]);
  return <PixPortrait pix={pix} className="size-full" />;
}

/** Pan exactly where the Meadow does: below 64rem, unless the frame is at least 16:9. */
const pansAt = (width: number, height: number) => !(width >= 1024 || width / height >= 16 / 9);

/** Before the Grove opens: what it will be, and where to see what opens it. */
function Locked() {
  const w = useWorldI18n();
  const { locale } = useI18n();
  return (
    <div className="absolute inset-0 z-[2500] grid place-items-center p-4">
      <div className="flex max-w-sm flex-col gap-3 rounded-media bg-paper/95 p-6 text-ink shadow-float backdrop-blur-sm">
        <h2 className="font-serif text-[1.5rem] leading-tight text-balance">{w.grove.locked.title}</h2>
        <p className="text-ink-soft">{w.grove.locked.body}</p>
        <Link href={`/${locale}/world/explore`} className={cn(buttonVariants({ variant: "primary", size: "sm" }), "self-start")}>
          {w.grove.locked.go}
        </Link>
      </div>
    </div>
  );
}
