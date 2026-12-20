"use client";

/**
 * Life in the house, inside a piece's panel or a room spot's: switching a
 * light, a pot of tea, your place at the table; flowers in a vessel; the
 * music corner; the shelf's books; the notes board; the window and the
 * lamps' light; a keepsake found. What is kept goes through house_use,
 * house_set, house_flowers and the note RPCs; the music stays on this
 * screen.
 */
import { Minus, Pause, Play, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { intlLocale } from "@/i18n/config";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { actOnFurnishing, arrangeFlowers, findKeepsake, putOutFire, removeNote, seeNote, setRoom, writeNote } from "../../actions";
import type { ActionSpec, FurnishingInfo } from "../../catalog";
import { useWorld } from "../../client/store";
import {
  ACTION_OPTIONS,
  BOOK_IDS,
  LIMITS,
  MOODS,
  TRACK_IDS,
  type ActionKey,
  type ActionOption,
  type BookId,
  type KeepsakeId,
  type SpeciesId,
} from "../../constants";
import { isBurning, surfaceReady } from "../../house/look";
import { grownSpecies, keepsakeShown, nextValue, noteText, placesOf, roomLife, timedUntil, vesselChoices } from "../../house/life";
import type { WorldFurnishing, WorldNote, WorldState } from "../../model";
import { relativeTime, sentence } from "../garden/format";
import { ScenePanel } from "../garden/panel";
import { useHouse } from "./house-context";
import { PieceIcon } from "./furnishings-layer";
import { KeepsakeArt } from "../../art/house/keepsakes";

const selectState = (s: WorldState) => s;

function useClockTime() {
  const { store, locale } = useHouse();
  const tz = useWorld(store, (s: WorldState) => s.time.timezone);
  return (iso: string) => new Intl.DateTimeFormat(intlLocale[locale], { hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date(iso));
}

function useDay() {
  const { store, locale } = useHouse();
  const tz = useWorld(store, (s: WorldState) => s.time.timezone);
  return (iso: string) => new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "long", year: "numeric", timeZone: tz }).format(new Date(iso));
}

function list(items: string[], locale: "en" | "fr") {
  return new Intl.ListFormat(intlLocale[locale], { type: "conjunction" }).format(items);
}

/* --------------------------------------------------------- the switches */

/** Each of a piece's actions: a switch, a pot of tea, your place at the table. */
export function PieceActions({ f, t, now }: { f: WorldFurnishing; t: FurnishingInfo; now: number }) {
  const entries = Object.entries(t.actions) as [ActionKey, ActionSpec][];
  if (!entries.length || !f.room) return null;
  return (
    <div className="flex flex-col gap-3">
      {entries.map(([key, spec]) =>
        spec.kind === "mine" ? <PlaceSetting key={key} f={f} actionKey={key} spec={spec} /> : <PieceSwitch key={key} f={f} actionKey={key} spec={spec} now={now} />,
      )}
    </div>
  );
}

function PieceSwitch({ f, actionKey, spec, now }: { f: WorldFurnishing; actionKey: ActionKey; spec: ActionSpec; now: number }) {
  const { w, run, pending, preview } = useHouse();
  const time = useClockTime();
  const text = w.house.actions[actionKey] as { label: string; on?: string; off?: string; isOn?: string; isOff?: string };
  const current = f.state[actionKey];
  const until = spec.kind === "timed" ? timedUntil(current, now) : null;
  const on = spec.kind === "timed" ? until !== null : current === true;
  const status = on ? (until ? interpolate(text.isOn ?? "", { time: time(until) }) : text.isOn) : text.isOff;
  return (
    <div className="flex flex-col gap-1.5">
      <Button
        variant={on ? "secondary" : "primary"}
        className="self-start"
        aria-pressed={on}
        disabled={pending !== null || preview}
        onClick={() => void run("use", () => actOnFurnishing({ piece: f.id, key: actionKey, value: nextValue(spec, current, now) }))}
      >
        {on ? text.off : text.on}
      </Button>
      <p className="text-caption text-ink-soft" aria-live="polite">
        {status}
      </p>
    </div>
  );
}

/** A table: each of you sets your own place (for tea, breakfast or supper), whenever you like. */
function PlaceSetting({ f, actionKey, spec }: { f: WorldFurnishing; actionKey: ActionKey; spec: ActionSpec }) {
  const { w, me, partner, run, pending, preview, nameOf } = useHouse();
  const places = placesOf(f.state, actionKey);
  const mine = places.find((p) => p.by === me.id)?.option ?? null;
  const theirs = places.find((p) => p.by !== me.id);
  const options = (spec.options ?? []).filter((o): o is ActionOption => (ACTION_OPTIONS as readonly string[]).includes(o));
  const choose = (value: ActionOption | null) => void run("use", () => actOnFurnishing({ piece: f.id, key: actionKey, value }));
  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-label text-ink-soft">{w.house.life.yourPlace}</h3>
      <div role="radiogroup" aria-label={w.house.life.yourPlace} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={mine === o}
            disabled={pending !== null || preview}
            onClick={() => choose(mine === o ? null : o)}
            className={cn(
              "h-10 cursor-pointer rounded-full px-4 text-small font-medium transition-colors duration-200 disabled:cursor-default disabled:opacity-60",
              mine === o ? "bg-[#526d58] text-[#f3eedf]" : "bg-ivory text-ink shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-stone",
            )}
          >
            {w.house.options[o]}
          </button>
        ))}
        {mine ? (
          <Button size="sm" variant="quiet" disabled={pending !== null || preview} onClick={() => choose(null)}>
            {w.house.life.clearPlace}
          </Button>
        ) : null}
      </div>
      {partner ? (
        <p className="text-caption text-ink-soft" aria-live="polite">
          {theirs
            ? interpolate(w.house.life.partnerPlace, { actor: nameOf(theirs.by), option: w.house.options[theirs.option].toLowerCase() })
            : interpolate(w.house.life.partnerNoPlace, { actor: nameOf(partner.id) })}
          {mine && theirs ? ` ${w.house.life.both}` : null}
        </p>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------- flowers */

export function FlowersSection({ f, t }: { f: WorldFurnishing; t: FurnishingInfo }) {
  const { store, catalog, w, locale, run, pending, preview, note, nameOf } = useHouse();
  const state = useWorld(store, selectState);
  const [draft, setDraft] = useState<SpeciesId[] | null>(null);
  const vessel = t.vessel;
  const grown = useMemo(() => grownSpecies(state), [state]);
  if (!vessel) return null;
  const choices = vesselChoices(vessel, catalog, grown);
  const kinds = list([...new Set(vessel.kinds)].map((k) => w.house.flowers.kinds[k] ?? k), locale);
  const canGrow = choices.some((c) => c.grown);
  const stems = draft ?? f.flowers;
  const count = (s: SpeciesId) => stems.filter((x) => x === s).length;

  const save = (next: SpeciesId[]) => {
    const before = new Set(state.collection.filter((c) => c.kind === "bouquet").map((c) => c.item_id));
    void run("flowers", () => arrangeFlowers({ piece: f.id, stems: next }), (world) => {
      setDraft(null);
      const found = world.collection.find((c) => c.kind === "bouquet" && !before.has(c.item_id));
      if (found && found.kind === "bouquet") note(interpolate(w.house.flowers.bouquet, { name: w.bouquets[found.item_id].name }), "reward");
      else note(next.length ? w.house.flowers.done : w.house.flowers.emptied, "news");
    });
  };

  return (
    <section className="flex flex-col gap-2" aria-label={w.house.flowers.title}>
      <h3 className="type-label text-ink-soft">{w.house.flowers.title}</h3>
      <div className="flex items-center gap-3">
        {draft ? <PieceIcon type={f.type} t={t} materials={f.materials} flowers={stems} className="size-20" /> : null}
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-small">
            {stems.length ? interpolate(w.house.flowers.inIt, { flowers: list(stems.map((s) => w.species[s].name.toLowerCase()), locale) }) : w.house.flowers.emptyNow}
          </p>
          <p className="text-caption text-ink-soft">
            {plural(w.house.flowers.holds, vessel.stems, locale)} · {interpolate(w.house.flowers.kindsList, { kinds })}
          </p>
          {!draft && f.flowers.length && f.flowers_at ? (
            <p className="text-caption text-ink-soft">{interpolate(w.house.flowers.by, { actor: nameOf(f.flowers_by), time: relativeTime(f.flowers_at, locale) })}</p>
          ) : null}
        </div>
      </div>
      {!canGrow ? (
        <p className="text-caption text-ink-soft">{interpolate(w.house.flowers.none, { kinds })}</p>
      ) : !draft ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={pending !== null || preview || !f.room} onClick={() => setDraft([...f.flowers])}>
            {f.flowers.length ? w.house.flowers.rearrange : w.house.flowers.arrange}
          </Button>
          {f.flowers.length ? (
            <Button size="sm" variant="secondary" disabled={pending !== null || preview} onClick={() => save([])}>
              {w.house.flowers.empty}
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <p className="text-caption text-ink-soft">{w.house.flowers.intro}</p>
          <p className="text-caption font-medium numerals-tabular" aria-live="polite">
            {interpolate(w.house.flowers.chosen, { count: stems.length, max: vessel.stems })}
          </p>
          <ul className="-mx-1 flex max-h-56 flex-col overflow-y-auto">
            {choices.map(({ species, grown: ok }) => {
              const n = count(species);
              const name = w.species[species].name;
              return (
                <li key={species} className={cn("flex items-center gap-2 rounded-control px-1 py-1", !ok && "opacity-50")}>
                  <span className="min-w-0 flex-1 text-small">
                    {name}
                    {!ok ? <span className="ml-1 text-caption text-ink-soft">· {w.collection.missing}</span> : null}
                  </span>
                  <Button
                    size="icon"
                    variant="secondary"
                    aria-label={interpolate(w.house.flowers.remove, { name: name.toLowerCase() })}
                    disabled={!ok || n === 0}
                    onClick={() => {
                      const i = stems.lastIndexOf(species);
                      setDraft(stems.filter((_, j) => j !== i));
                    }}
                  >
                    <Minus aria-hidden className="size-4" />
                  </Button>
                  <span className="w-5 text-center text-small numerals-tabular">{n}</span>
                  <Button
                    size="icon"
                    variant="secondary"
                    aria-label={interpolate(w.house.flowers.add, { name: name.toLowerCase() })}
                    disabled={!ok || stems.length >= vessel.stems}
                    onClick={() => setDraft([...stems, species])}
                  >
                    <Plus aria-hidden className="size-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={pending !== null || preview} onClick={() => save(stems)}>
              {pending === "flowers" ? w.house.flowers.saving : w.house.flowers.save}
            </Button>
            <Button size="sm" variant="quiet" onClick={() => setDraft(null)}>
              {w.house.flowers.cancel}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- music */

export function MusicSection({ f }: { f: WorldFurnishing }) {
  const { w, music, preview } = useHouse();
  const voice = f.type === "music-box" ? "box" : "record";
  if (!music.supported) return <p className="text-caption text-ink-soft">{w.house.music.unsupported}</p>;
  const here = music.playing?.piece === f.id ? music.playing.track : null;
  return (
    <section className="flex flex-col gap-2" aria-label={w.house.music.title}>
      <h3 className="type-label text-ink-soft">{w.house.music.title}</h3>
      <p className="text-caption text-ink-soft">{w.house.music.intro}</p>
      <ul className="-mx-1 flex flex-col">
        {TRACK_IDS.map((track) => {
          const playing = here === track;
          const name = w.house.tracks[track].name;
          return (
            <li key={track} className="flex items-center gap-3 rounded-control px-1 py-1">
              <Button
                size="icon"
                variant={playing ? "primary" : "secondary"}
                aria-label={playing ? w.house.music.pause : interpolate(w.house.music.playLabel, { name })}
                aria-pressed={playing}
                disabled={preview || !f.room}
                onClick={() => (playing ? music.stop() : music.play(f.id, track, voice))}
              >
                {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
              </Button>
              <span className="flex min-w-0 flex-col">
                <span className="text-small font-medium">{name}</span>
                <span className="text-caption text-ink-soft">{w.house.tracks[track].description}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <label className="flex items-center gap-3 text-small">
        <span className="shrink-0 text-ink-soft">{w.house.music.volume}</span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(music.volume * 100)}
          onChange={(e) => music.setVolume(Number(e.target.value) / 100)}
          className="h-10 w-full cursor-pointer accent-[#526d58]"
        />
      </label>
      <p className="text-caption text-ink-soft" aria-live="polite">
        {here ? `${interpolate(w.house.music.playing, { name: w.house.tracks[here].name })}. ` : null}
        {w.house.music.local}
      </p>
    </section>
  );
}

/* ---------------------------------------------------------------- books */

type Page = { key: string; title: string; text?: string | null; at?: string | null; by?: string | null };

export function BooksSection() {
  const { store, catalog, w, locale, nameOf, run, note, pending, preview, select } = useHouse();
  const state = useWorld(store, selectState);
  const day = useDay();
  const [book, setBook] = useState<BookId | null>(null);

  const pagesOf = (id: BookId): Page[] => {
    const c = state.collection;
    switch (id) {
      case "herbarium":
        return c.flatMap((x) => (x.kind === "species" ? [{ key: x.item_id, title: w.species[x.item_id].name, text: w.species[x.item_id].description, at: x.first_at, by: x.first_by }] : []));
      case "field-notes":
        return c.flatMap((x) => (x.kind === "discovery" ? [{ key: x.item_id, title: w.discoveries[x.item_id].name, text: w.discoveries[x.item_id].description, at: x.first_at, by: x.first_by }] : []));
      case "star-atlas":
        return [
          ...c.flatMap((x) => (x.kind === "celestial" ? [{ key: x.item_id, title: w.celestials[x.item_id].name, text: w.celestials[x.item_id].description, at: x.first_at, by: x.first_by }] : [])),
          ...state.constellations.map((k) => ({ key: k.id, title: k.name, text: k.description, at: k.dated ? `${k.dated}T12:00:00Z` : k.created_at, by: k.created_by })),
        ];
      case "house-journal":
        return state.house.progress.filter((p) => p.ready).map((p) => ({ key: p.project, title: w.projects[p.project].name, text: w.projects[p.project].description, at: p.at, by: p.by }));
      case "bouquets":
        return c.flatMap((x) => (x.kind === "bouquet" ? [{ key: x.item_id, title: w.bouquets[x.item_id].name, text: w.bouquets[x.item_id].description, at: x.first_at, by: x.first_by }] : []));
    }
  };

  const pressed = catalog.keepsakeById["pressed-flower"];
  const slip = book === "herbarium" && pressed && keepsakeShown(pressed, state, state.time.phase);

  if (book) {
    const pages = pagesOf(book).sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
    const v = w.house.books.volumes[book];
    return (
      <section className="flex flex-col gap-2" aria-label={v.name}>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-serif text-[1.15rem]">{v.name}</h3>
          <Button size="sm" variant="quiet" onClick={() => setBook(null)}>
            {w.house.books.back}
          </Button>
        </div>
        <p className="text-caption text-ink-soft">{v.description}</p>
        {slip ? (
          <div className="flex items-center gap-3 rounded-control bg-[#f6efdc] px-3 py-2">
            <p className="flex-1 text-small italic">{w.house.books.slipped}</p>
            <Button
              size="sm"
              disabled={pending !== null || preview}
              onClick={() =>
                void run("keepsake", () => findKeepsake("pressed-flower"), () => {
                  note(interpolate(w.house.keepsake.found, { item: w.keepsakes["pressed-flower"].a }), "reward");
                  select({ kind: "keepsake", id: "pressed-flower" });
                })
              }
            >
              {w.house.books.look}
            </Button>
          </div>
        ) : null}
        {pages.length ? (
          <ol className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto rounded-control bg-[#fbf7ec] px-3 font-serif">
            {pages.map((p) => (
              <li key={p.key} className="py-2.5">
                <p className="text-body">{p.title}</p>
                {p.text ? <p className="text-small text-ink-soft">{p.text}</p> : null}
                {p.at ? <p className="mt-0.5 font-sans text-caption text-ink-soft">{interpolate(w.house.books.entry, { date: day(p.at), actor: nameOf(p.by ?? null) })}</p> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-small text-ink-soft">{interpolate(w.house.books.empty, { hint: v.hint })}</p>
        )}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-label={w.house.books.title}>
      <h3 className="type-label text-ink-soft">{w.house.books.choose}</h3>
      <ul className="-mx-1 flex flex-col">
        {BOOK_IDS.map((id) => {
          const n = pagesOf(id).length;
          const v = w.house.books.volumes[id];
          return (
            <li key={id}>
              <button
                type="button"
                aria-label={interpolate(w.house.books.readLabel, { name: v.name })}
                onClick={() => setBook(id)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-control px-1 py-2 text-left transition-colors duration-200 hover:bg-ivory"
              >
                <span aria-hidden className={cn("h-10 w-2.5 shrink-0 rounded-[2px]", SPINES[id])} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-serif text-body">{v.name}</span>
                  <span className="text-caption text-ink-soft">{v.description}</span>
                </span>
                <span className="shrink-0 text-caption text-ink-soft numerals-tabular">{plural(w.house.books.count, n, locale)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const SPINES: Record<BookId, string> = {
  herbarium: "bg-[#526d58]",
  "field-notes": "bg-[#b78d67]",
  "star-atlas": "bg-[#202b50]",
  "house-journal": "bg-[#8a5a44]",
  bouquets: "bg-[#c77d8e]",
};

/* ---------------------------------------------------------------- notes */

export function NotesSection() {
  const { store, w, locale, me, run, note, pending, preview } = useHouse();
  const notes = useWorld(store, (s: WorldState) => s.house.notes);
  const [writing, setWriting] = useState<{ id: string | null; body: string } | null>(null);
  const mine = notes.filter((n) => n.by === me.id).length;

  // Opening the board marks your partner's newest unread note as seen (once).
  const unseen = notes.find((n) => n.by !== me.id && !n.seen_at);
  useEffect(() => {
    if (!unseen || preview) return;
    void run("note", () => seeNote(unseen.id));
    // Only when a new unread note appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unseen?.id]);

  const post = () => {
    if (!writing) return;
    const body = writing.body.trim();
    if (!body) return;
    void run("note", () => writeNote({ id: writing.id, body }), () => {
      setWriting(null);
      note(w.house.notes.posted, "news");
    });
  };

  return (
    <section className="flex flex-col gap-2" aria-label={w.house.notes.title}>
      <h3 className="type-label text-ink-soft">{w.house.notes.title}</h3>
      <p className="text-caption text-ink-soft">{interpolate(w.house.notes.intro, { max: LIMITS.note })}</p>
      {writing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            post();
          }}
        >
          <Textarea
            value={writing.body}
            onChange={(e) => setWriting({ ...writing, body: e.target.value.slice(0, LIMITS.note) })}
            maxLength={LIMITS.note}
            rows={3}
            placeholder={w.house.notes.placeholder}
            aria-label={w.house.notes.write}
            autoFocus
          />
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={pending !== null || preview || !writing.body.trim()}>
              {pending === "note" ? w.house.notes.posting : writing.id ? w.house.notes.save : w.house.notes.post}
            </Button>
            <Button type="button" size="sm" variant="quiet" onClick={() => setWriting(null)}>
              {w.house.notes.cancel}
            </Button>
            <span className="ml-auto text-caption text-ink-soft numerals-tabular">{interpolate(w.house.notes.count, { count: writing.body.length, max: LIMITS.note })}</span>
          </div>
        </form>
      ) : mine >= LIMITS.notesEach ? (
        <p className="text-caption text-ink-soft">{w.house.notes.full}</p>
      ) : (
        <Button size="sm" className="self-start" disabled={pending !== null || preview} onClick={() => setWriting({ id: null, body: "" })}>
          {w.house.notes.write}
        </Button>
      )}
      {notes.length ? (
        <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
          {notes.map((n) => (
            <NoteCard key={n.id} n={n} locale={locale} onEdit={() => setWriting({ id: n.id, body: n.body })} />
          ))}
        </ul>
      ) : (
        <p className="text-small text-ink-soft">{w.house.notes.empty}</p>
      )}
    </section>
  );
}

function NoteCard({ n, locale, onEdit }: { n: WorldNote; locale: "en" | "fr"; onEdit: () => void }) {
  const { w, me, partner, nameOf, run, note, pending, preview } = useHouse();
  const [original, setOriginal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const own = n.by === me.id;
  const translated = !!n.translation && n.translation.locale === locale && n.locale !== locale;
  return (
    <li className="rounded-control bg-[#fbf3dc] px-3 py-2 shadow-[0_1px_0_rgb(41_39_36/0.08)]">
      <p className="whitespace-pre-wrap break-words font-serif text-body" lang={translated && !original ? locale : (n.locale ?? undefined)}>
        {noteText(n, locale, original)}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-caption text-ink-soft">
        <span>
          {sentence(interpolate(w.house.notes.by, { actor: nameOf(n.by), time: relativeTime(n.at, locale) }))}
          {n.edited_at !== n.at ? ` · ${w.house.notes.edited}` : null}
        </span>
        {own && n.seen_at ? <span>· {interpolate(w.house.notes.seen, { actor: nameOf(partner?.id ?? null) })}</span> : null}
        {translated ? (
          <button type="button" className="cursor-pointer underline underline-offset-4" onClick={() => setOriginal(!original)}>
            {original ? interpolate(w.house.notes.translate, { language: w.house.notes.languages[locale] }) : w.house.notes.original}
          </button>
        ) : null}
      </p>
      {own ? (
        <div className="mt-1 flex flex-wrap gap-2">
          {confirm ? (
            <>
              <span className="self-center text-caption">{w.house.notes.removeConfirm}</span>
              <Button
                size="sm"
                variant="danger"
                disabled={pending !== null || preview}
                onClick={() => void run("note", () => removeNote(n.id), () => note(w.house.notes.removed, "news"))}
              >
                {w.house.notes.removeYes}
              </Button>
              <Button size="sm" variant="quiet" onClick={() => setConfirm(false)}>
                {w.house.notes.cancel}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="quiet" aria-label={w.house.notes.editLabel} disabled={pending !== null || preview} onClick={onEdit}>
                {w.house.notes.edit}
              </Button>
              <Button size="sm" variant="quiet" aria-label={w.house.notes.removeLabel} disabled={pending !== null || preview} onClick={() => setConfirm(true)}>
                {w.house.notes.remove}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}

/* --------------------------------------------------------- room fixtures */

/** The window, opened or shut, once it is reglazed. */
export function WindowControl() {
  const { store, catalog, w, room, run, pending, preview } = useHouse();
  const state = useWorld(store, selectState);
  if (!catalog.roomById[room]?.actions.window) return null;
  if (!surfaceReady(state, catalog, room, "window")) return <p className="text-caption text-ink-soft">{w.house.life.windowNeeds}</p>;
  const open = roomLife(state, room).windowOpen;
  const text = w.house.actions.window;
  return (
    <div className="flex flex-col gap-1.5">
      <Button variant={open ? "secondary" : "primary"} className="self-start" aria-pressed={open} disabled={pending !== null || preview} onClick={() => void run("set", () => setRoom({ room, key: "window", value: !open }))}>
        {open ? text.off : text.on}
      </Button>
      <p className="text-caption text-ink-soft" aria-live="polite">
        {open ? w.house.life.windowOpen : text.isOff}
      </p>
    </div>
  );
}

/** How the lamps glow: bright, warm or cosy. */
export function MoodControl() {
  const { store, catalog, w, room, run, pending, preview } = useHouse();
  const state = useWorld(store, selectState);
  if (!catalog.roomById[room]?.actions.mood) return null;
  if (!surfaceReady(state, catalog, room, "lamp")) return null;
  const mood = roomLife(state, room).mood;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-label text-ink-soft">{w.house.life.mood}</h3>
      <div role="radiogroup" aria-label={w.house.life.mood} className="flex flex-wrap gap-1.5">
        {MOODS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mood === m}
            disabled={pending !== null || preview}
            onClick={() => void run("set", () => setRoom({ room, key: "mood", value: m === "warm" ? null : m }))}
            className={cn(
              "flex h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-small font-medium transition-colors duration-200 disabled:cursor-default disabled:opacity-60",
              mood === m ? "bg-[#526d58] text-[#f3eedf]" : "bg-ivory text-ink shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-stone",
            )}
          >
            <span aria-hidden className="size-3 rounded-full" style={{ background: MOOD_SWATCH[m] }} />
            {w.house.options[m]}
          </button>
        ))}
      </div>
      <p className="text-caption text-ink-soft">{w.house.life.moods[mood]}</p>
    </section>
  );
}

const MOOD_SWATCH = { bright: "#fff4d0", warm: "#ffd58a", cozy: "#f0a45a" } as const;

/** Putting the fire out by hand, while it burns. */
export function PutOutFire({ now }: { now: number }) {
  const { store, w, room, run, pending, preview, note } = useHouse();
  const until = useWorld(store, (s: WorldState) => s.house.rooms.find((r) => r.id === room)?.fire_until ?? null);
  if (!isBurning(until, now)) return null;
  return (
    <Button variant="secondary" size="sm" className="self-start" disabled={pending !== null || preview} onClick={() => void run("fire", () => putOutFire(room), () => note(w.house.fire.outDone, "news"))}>
      {w.house.fire.out}
    </Button>
  );
}

/* ------------------------------------------------------------- keepsake */

export function KeepsakePanel({ id }: { id: KeepsakeId }) {
  const { store, w, locale, nameOf, select, error } = useHouse();
  const found = useWorld(store, (s: WorldState) => s.collection.find((c) => c.kind === "keepsake" && c.item_id === id));
  const text = w.keepsakes[id];
  return (
    <ScenePanel title={text.name} eyebrow={w.collection.keepsake} onClose={() => select(null)} error={error} art={<KeepsakeArt id={id} />}>
      <p className="font-serif text-body">{text.description}</p>
      {found ? <p className="text-caption text-ink-soft">{sentence(interpolate(w.house.life.by, { actor: nameOf(found.first_by), time: relativeTime(found.first_at, locale) }))}</p> : null}
    </ScenePanel>
  );
}
