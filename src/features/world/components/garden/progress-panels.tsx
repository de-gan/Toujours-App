"use client";

/**
 * The garden's progress panels: the level (what it took, what comes next and
 * what opens there), the dewdrops (balance and the shared ledger), today's
 * puzzle, past weeks' challenges, and the cottage's colours. Every number is
 * the database's, from the world state, the catalog or the ledger.
 */
import { Check, Lock, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber, interpolate, plural } from "@/i18n/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { buyCosmetic, chooseCosmetic, loadLedger, loadPastWeeks, playPuzzle } from "../../actions";
import type { Requirement } from "../../catalog";
import { useWorld } from "../../client/store";
import { LIMITS, isCottageColourId, type CottageColourId, type MinigameId } from "../../constants";
import type { LedgerEntry, PastWeek, WorldState } from "../../model";
import { COTTAGE_PAINTS } from "../../art/looks";
import { Game, solvesLocally, type Answers } from "../minigames/minigame";
import { ledgerLine, relativeTime, requirementText } from "./format";
import { useGarden } from "./garden-context";
import { Progress, ScenePanel } from "./panel";
import { Dew } from "./panels";

const selectState = (s: WorldState) => s;

function useClose() {
  const { select } = useGarden();
  return () => select(null);
}

/* ---------------------------------------------------------------- level */

/** Everything the catalog says opens at exactly this level. */
function opensAt(level: number, catalog: ReturnType<typeof useGarden>["catalog"], w: ReturnType<typeof useGarden>["w"]) {
  const at = (r: Requirement | undefined) => r?.level === level;
  const items: { key: string; kind: string; name: string }[] = [];
  for (const l of catalog.locations) if (at(l.requirement)) items.push({ key: `l:${l.id}`, kind: w.garden.level.kinds.location, name: w.locations[l.id].name });
  for (const [id, p] of Object.entries(catalog.plots)) if (p && at(p.requirement)) items.push({ key: `p:${id}`, kind: w.garden.level.kinds.plot, name: w.plots[p.id] });
  for (const s of catalog.species) if (at(s.requirement)) items.push({ key: `s:${s.id}`, kind: w.garden.level.kinds.species, name: w.species[s.id].name });
  for (const d of catalog.decorations) if (at(d.requirement)) items.push({ key: `d:${d.id}`, kind: w.garden.level.kinds.decoration, name: w.decorations[d.id].name });
  for (const c of catalog.cosmetics) if (at(c.requirement)) items.push({ key: `c:${c.id}`, kind: w.garden.level.kinds.cosmetic, name: w.cosmetics[c.id].name });
  for (const [id, s] of Object.entries(catalog.slots)) if (s && at(s.requirement)) items.push({ key: `x:${id}`, kind: w.garden.level.kinds.slot, name: w.slots[s.id] });
  return items;
}

export function LevelPanel() {
  const { store, w, locale, catalog, error } = useGarden();
  const world = useWorld(store, (s: WorldState) => s.world);
  const close = useClose();
  const next = world.next_level_xp === null ? null : world.level + 1;
  const upcoming = next === null ? [] : [next, next + 1].filter((l) => catalog.levels.some((x) => x.level === l));

  return (
    <ScenePanel title={interpolate(w.garden.level.title, { level: world.level })} eyebrow={w.garden.level.eyebrow} onClose={close} error={error}>
      {next === null ? (
        <p className="text-small">{w.garden.level.maxed}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Progress
            value={world.xp - world.level_xp}
            max={world.next_level_xp! - world.level_xp}
            label={interpolate(w.garden.level.toNext, { count: world.next_level_xp! - world.xp, level: next })}
          />
          <p className="text-caption text-ink-soft numerals-tabular">
            {interpolate(w.garden.level.toNext, { count: formatNumber(world.next_level_xp! - world.xp, locale), level: next })}
          </p>
        </div>
      )}
      {upcoming.map((level, i) => {
        const info = catalog.levels.find((x) => x.level === level);
        const items = opensAt(level, catalog, w);
        return (
          <section key={level} className={cn("flex flex-col gap-2 rounded-control p-4", i === 0 ? "bg-ivory" : "shadow-[inset_0_0_0_1px_var(--color-line)]")}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="type-label text-ink-soft">{i === 0 ? interpolate(w.garden.level.next, { level }) : `${w.garden.level.later} · ${interpolate(w.units.level, { level })}`}</h3>
              {info?.reward.dew ? <Dew amount={info.reward.dew} className="text-small font-semibold" /> : null}
            </div>
            {items.length ? (
              <ul className="flex flex-col gap-1">
                {items.map((item) => (
                  <li key={item.key} className="flex items-baseline gap-2 text-small">
                    <Sparkles aria-hidden className="size-3.5 shrink-0 translate-y-0.5 text-[#b78d67]" strokeWidth={1.6} />
                    <span>
                      {item.name} <span className="text-caption text-ink-soft">· {item.kind}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-caption text-ink-soft">{w.garden.level.nothing}</p>
            )}
          </section>
        );
      })}
      <section className="flex flex-col gap-1.5">
        <h3 className="type-label text-ink-soft">{w.garden.level.how}</h3>
        <ul className="flex flex-col gap-1 text-small">
          {w.garden.level.ways.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </ScenePanel>
  );
}

/* ------------------------------------------------------------------ dew */

export function DewPanel() {
  const { store, w, locale, nameOf, me } = useGarden();
  const world = useWorld(store, (s: WorldState) => s.world);
  const close = useClose();
  const [entries, setEntries] = useState<LedgerEntry[] | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "end">("loading");
  const now = useNow(60_000, 0);

  // Re-read when the balance changes (yours or your partner's doing).
  useEffect(() => {
    let live = true;
    void loadLedger({ before: null, limit: LIMITS.historyPage }).then((result) => {
      if (!live) return;
      setEntries(result.ok ? result.data : []);
      setState(result.ok && result.data.length < LIMITS.historyPage ? "end" : "idle");
    });
    return () => {
      live = false;
    };
  }, [world.dewdrops]);

  const more = async () => {
    const last = entries?.at(-1);
    if (!last) return;
    setState("loading");
    const result = await loadLedger({ before: last.id, limit: LIMITS.historyPage });
    if (result.ok) {
      setEntries((current) => [...(current ?? []), ...result.data]);
      setState(result.data.length < LIMITS.historyPage ? "end" : "idle");
    } else {
      setState("idle");
    }
  };

  return (
    <ScenePanel
      title={
        <span className="flex items-baseline gap-2">
          {w.garden.dew.title}
          <Dew amount={world.dewdrops} className="text-[1.375rem]" />
        </span>
      }
      onClose={close}
    >
      <p className="text-small text-ink-soft">{w.garden.dew.intro}</p>
      <h3 className="type-label text-ink-soft">{w.garden.dew.recent}</h3>
      {entries === null ? (
        <p className="text-small text-ink-soft">{w.garden.dew.loading}</p>
      ) : entries.length === 0 ? (
        <p className="text-small text-ink-soft">{w.garden.dew.empty}</p>
      ) : (
        <ol className="flex flex-col">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 border-b border-line py-2 last:border-b-0">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-small">{ledgerLine(w, entry)}</span>
                <span className="text-caption text-ink-soft">
                  {entry.actor_id ? `${entry.actor_id === me.id ? w.garden.dew.you : nameOf(entry.actor_id)} · ` : ""}
                  <time dateTime={entry.created_at}>{relativeTime(entry.created_at, locale, now)}</time>
                </span>
              </span>
              <span className={cn("shrink-0 text-small font-semibold numerals-tabular", entry.dew < 0 ? "text-ink-soft" : "text-[#3f5f47]")}>
                {entry.dew > 0 ? "+" : "−"}
                {formatNumber(Math.abs(entry.dew), locale)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {entries && entries.length >= LIMITS.historyPage && state !== "end" ? (
        <Button variant="secondary" size="sm" className="self-start" disabled={state === "loading"} onClick={() => void more()}>
          {state === "loading" ? w.garden.dew.loading : w.garden.dew.more}
        </Button>
      ) : null}
      {state === "end" && entries?.length ? <p className="text-caption text-ink-soft">{w.garden.dew.end}</p> : null}
    </ScenePanel>
  );
}

/* --------------------------------------------------------------- puzzle */

export function PuzzlePanel() {
  const { store, w, locale, run, pending, error, note, me, nameOf, catalog, select } = useGarden();
  const [mistake, setError] = useState<string | null>(null);
  const game = useWorld(store, (s: WorldState) => s.today.minigame);
  const close = useClose();
  // Each round is a fresh board on screen; the board itself is today's.
  const [round, setRound] = useState(0);
  const [solved, setSolved] = useState(false);
  if (!game) {
    return (
      <ScenePanel title={w.garden.today.noPuzzle} onClose={close}>
        <Button variant="secondary" className="self-start" onClick={() => select({ kind: "today" })}>
          {w.garden.today.title}
        </Button>
      </ScenePanel>
    );
  }
  const text = w.minigames[game.id];
  const reward = catalog.minigames[game.id]?.reward;
  const practice = game.done;

  const answer = (value: Answers[MinigameId]) => {
    if (practice) {
      if (solvesLocally(game, value)) {
        setSolved(true);
        note(w.garden.puzzle.solved, "news");
      } else {
        setError(w.garden.puzzle.wrong);
      }
      return;
    }
    const input = game.id === "flower-pairs" ? { game: game.id, answer: value as Answers["flower-pairs"] } : { game: game.id, answer: value as Answers["seed-sort"] };
    void run("puzzle", () => playPuzzle(input as Parameters<typeof playPuzzle>[0])).then((ok) => {
      if (ok) {
        setSolved(true);
        note(w.garden.puzzle.solved, "news");
      }
    });
  };

  return (
    <ScenePanel title={text.name} eyebrow={w.garden.puzzle.eyebrow} onClose={close} error={mistake ?? error} tall>
      <p className="text-small text-ink-soft">{text.instructions}</p>
      {practice ? (
        <p className="flex items-center gap-2 text-caption">
          <Check aria-hidden className="size-3.5 text-[#526d58]" strokeWidth={2.4} />
          {game.done_by === me.id ? w.garden.puzzle.doneYou : interpolate(w.garden.puzzle.doneBy, { name: nameOf(game.done_by) })}{" "}
          {w.garden.puzzle.practice}
        </p>
      ) : reward ? (
        <p className="text-caption text-ink-soft">{interpolate(w.garden.puzzle.reward, { dew: reward.dew ?? 0, xp: reward.xp ?? 0 })}</p>
      ) : null}
      {solved ? (
        <div className="flex flex-col items-start gap-3 rounded-control bg-ivory p-4" role="status">
          <p className="font-serif text-lg">{w.garden.puzzle.solved}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setSolved(false);
              setError(null);
              setRound((r) => r + 1);
            }}
          >
            {w.garden.puzzle.again}
          </Button>
        </div>
      ) : (
        <>
          <Game key={round} game={game} w={w} locale={locale} busy={pending === "puzzle"} onAnswer={answer} />
          <Button
            size="sm"
            variant="quiet"
            className="self-start"
            disabled={pending === "puzzle"}
            onClick={() => {
              setError(null);
              setRound((r) => r + 1);
            }}
          >
            {w.garden.puzzle.reset}
          </Button>
        </>
      )}
    </ScenePanel>
  );
}

/* ----------------------------------------------------------- past weeks */

export function PastWeeks() {
  const { store, w, locale, me, nameOf } = useGarden();
  const current = useWorld(store, (s: WorldState) => s.time.week_start);
  const [weeks, setWeeks] = useState<PastWeek[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || weeks) return;
    void loadPastWeeks().then((result) => setWeeks(result.ok ? result.data.filter((week) => week.week_start !== current) : []));
  }, [open, weeks, current]);

  return (
    <details className="group text-small" onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer list-none py-1 text-ink-soft underline-offset-4 hover:text-ink hover:underline">{w.garden.today.pastWeeks}</summary>
      {weeks === null ? null : weeks.length === 0 ? (
        <p className="pt-1 text-caption text-ink-soft">{w.garden.today.pastEmpty}</p>
      ) : (
        <ol className="flex flex-col pt-1">
          {weeks.map((week) => (
            <li key={week.week_start} className="flex flex-col gap-0.5 border-b border-line py-2 last:border-b-0">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{w.challenges[week.template_id].name}</span>
                <span className="shrink-0 text-caption text-ink-soft">
                  {interpolate(w.garden.today.weekOf, { date: formatDate(`${week.week_start}T12:00:00Z`, locale, "short", "UTC") })}
                </span>
              </span>
              <span className="text-caption text-ink-soft">
                {week.completed_at ? w.garden.today.pastDone : w.garden.today.pastOpen} · {week.progress}/{week.target}
                {Object.keys(week.contributions).length
                  ? ` · ${Object.entries(week.contributions)
                      .map(([user, count]) => interpolate(w.garden.today.week.share, { name: user === me.id ? w.garden.you : nameOf(user), count }))
                      .join(" · ")}`
                  : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}

/* --------------------------------------------------------------- paints */

function Swatch({ id }: { id: CottageColourId | "original" }) {
  const p = COTTAGE_PAINTS[id];
  return (
    <svg viewBox="0 0 40 30" aria-hidden className="h-9 w-12 shrink-0">
      <rect x={2} y={8} width={36} height={20} rx={1.5} fill="#eee3cb" />
      <rect x={5} y={11} width={4} height={10} fill={p.shutter} />
      <rect x={17} y={11} width={4} height={10} fill={p.shutterShade} />
      <rect x={9} y={11} width={8} height={10} fill="#41546a" />
      <path d="M25,28L25,17C25,13 34,13 34,17L34,28Z" fill={p.door} />
      <path d="M2,8L20,1L38,8Z" fill="#9b7448" />
    </svg>
  );
}

export function CottagePaints() {
  const { store, w, locale, run, pending, catalog, note } = useGarden();
  const state = useWorld(store, selectState);
  const [busy, setBusy] = useState<string | null>(null);
  const current = state.world.cosmetics.cottage ?? null;
  const owned = new Set(state.cosmetics_owned);
  const met = (r: Requirement) =>
    (r.level ?? 1) <= state.world.level && (r.achievements ?? []).every((a) => state.achievements.some((x) => x.id === a));

  const act = (key: string, send: () => ReturnType<typeof chooseCosmetic>, message?: string) => {
    setBusy(key);
    void run("paint", send, () => {
      if (message) note(message, "news");
    }).then(() => setBusy(null));
  };

  const rows: { id: CottageColourId | "original"; cost: number; requirement: Requirement }[] = [
    { id: "original", cost: 0, requirement: {} },
    ...catalog.cosmetics.flatMap((c) => (isCottageColourId(c.id) ? [{ id: c.id, cost: c.cost, requirement: c.requirement }] : [])),
  ];

  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-label text-ink-soft">{w.garden.places.cottage.paint}</h3>
      <p className="text-caption text-ink-soft">{w.garden.places.cottage.paintIntro}</p>
      <ul className="-mx-2 flex flex-col">
        {rows.map((row) => {
          const inUse = row.id === "original" ? current === null : current === row.id;
          const has = row.id === "original" || owned.has(row.id);
          const open = met(row.requirement);
          const short = row.cost - state.world.dewdrops;
          const name = row.id === "original" ? w.garden.places.cottage.original : w.cosmetics[row.id].name;
          const description = row.id === "original" ? w.garden.places.cottage.originalDescription : w.cosmetics[row.id].description;
          return (
            <li key={row.id} className="flex items-center gap-3 rounded-control px-2 py-1.5">
              <span className={cn(!open && "opacity-50 grayscale")}>
                <Swatch id={row.id} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-small font-medium">{name}</span>
                <span className="text-caption text-ink-soft">
                  {!open ? (
                    <>
                      <Lock aria-hidden className="inline size-3 align-[-1px]" /> {requirementText(w, row.requirement)}
                    </>
                  ) : (
                    description
                  )}
                </span>
              </span>
              {inUse ? (
                <span className="shrink-0 text-caption font-semibold text-[#3f5f47]">{w.garden.places.cottage.inUse}</span>
              ) : has ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={pending !== null}
                  onClick={() => act(row.id, () => chooseCosmetic({ slot: "cottage", id: row.id === "original" ? null : row.id }), w.garden.places.cottage.painted)}
                >
                  {w.garden.places.cottage.use}
                </Button>
              ) : open ? (
                <Button
                  size="sm"
                  disabled={pending !== null || short > 0}
                  aria-label={`${name}: ${interpolate(w.garden.places.cottage.buy, { cost: plural(w.units.dewdrops, row.cost, locale) })}`}
                  onClick={() => act(row.id, () => buyCosmetic(row.id), w.garden.places.cottage.painted)}
                >
                  {busy === row.id && pending === "paint" ? w.garden.places.cottage.buying : <Dew amount={row.cost} />}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

