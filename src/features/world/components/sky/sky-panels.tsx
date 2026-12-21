"use client";

/**
 * What the constellation's panel shows: a star (its story, its photo, and a
 * form to personalize it), a constellation (its name, words, date and
 * colour), the list of every star, and today's celestial visitor. Edits go
 * through `run` with the `updated_at` the form last saw, so a partner's
 * newer words are never overwritten unseen: the database answers
 * "conflict", the screen re-reads, and saving again is a deliberate choice.
 */
import { Camera, Crosshair, ImageOff, PenLine, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { prepareFile } from "@/features/media/client/prepare";
import { uploadPhoto } from "@/features/media/client/upload";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { editConstellation, editStar, setStarImage } from "../../actions";
import { useWorld } from "../../client/store";
import {
  CONSTELLATION_HUES,
  LIMITS,
  SPECIAL_STYLES,
  STAR_CATEGORIES,
  type ConstellationHue,
  type SpecialStyle,
  type StarCategory,
} from "../../constants";
import type { WorldConstellation, WorldStar, WorldState } from "../../model";
import { CelestialGlyph, HUES, StarGlyph, StarPortrait } from "../../sky/art";
import { Fact, ScenePanel } from "../garden/panel";
import { constellationOf, dayText, starKind, starName, starSource, useSky } from "./sky-context";

const selectState = (s: WorldState) => s;

export function SkyPanel() {
  const { selection } = useSky();
  if (!selection) return null;
  switch (selection.kind) {
    case "star":
      return <StarPanel id={selection.id} />;
    case "constellation":
      return <ConstellationPanel id={selection.id} />;
    case "stars":
      return <StarsList />;
    case "celestial":
      return <CelestialPanel />;
  }
}

/** Closes the panel when what it shows is gone (taken off by a partner, say). */
function useGone(gone: boolean) {
  const { select } = useSky();
  useEffect(() => {
    if (gone) select(null);
  }, [gone, select]);
}

/** How many characters are left, once close to the limit. */
function Remaining({ value, max }: { value: string; max: number }) {
  const { w, locale } = useSky();
  const left = max - value.length;
  if (left > max * 0.2) return null;
  return <span className="text-caption text-ink-soft numerals-tabular">{interpolate(w.sky.form.remaining, { count: left.toLocaleString(locale) })}</span>;
}

/** The latest `updated_at` of a row, after a refusal re-read the world. */
function latest(state: WorldState, kind: "star" | "constellation", id: string): string | null {
  const rows: { id: string; updated_at: string }[] = kind === "star" ? state.stars : state.constellations;
  return rows.find((row) => row.id === id)?.updated_at ?? null;
}

/* ----------------------------------------------------------------- star */

function StarPanel({ id }: { id: string }) {
  const sky = useSky();
  const { store, w, locale, select, setMode, choose, focus, error, nameOf, images, me } = sky;
  const state = useWorld(store, selectState);
  const star = state.stars.find((s) => s.id === id);
  const [editing, setEditing] = useState(false);
  useGone(!star);
  if (!star) return null;

  const name = starName(w, star);
  const placed = star.x !== null && star.y !== null;
  const constellation = constellationOf(state, star.constellation_id);
  const image = star.image_media_id ? images[star.image_media_id] : undefined;

  return (
    <ScenePanel
      title={name}
      eyebrow={starKind(w, star)}
      onClose={() => select(null)}
      error={error}
      art={<StarPortrait style={star.style} special={star.special} className="size-full" />}
    >
      {editing ? (
        <StarForm star={star} onDone={() => setEditing(false)} />
      ) : (
        <>
          {image?.display || image?.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
            <img
              src={image.display ?? image.thumb}
              alt={interpolate(w.sky.star.photoAlt, { name })}
              className="aspect-[4/3] max-h-56 w-full rounded-control object-cover sm:max-h-none"
            />
          ) : null}
          {star.description ? <p className="text-body leading-relaxed whitespace-pre-line text-ink">{star.description}</p> : null}
          {star.message ? (
            <figure className="rounded-control bg-ivory px-4 py-3">
              <blockquote className="font-serif text-body leading-relaxed whitespace-pre-line italic">{star.message}</blockquote>
              <figcaption className="mt-1.5 text-caption text-ink-soft">
                {star.message_by === me.id ? w.sky.star.noteFromYou : interpolate(w.sky.star.noteFrom, { name: nameOf(star.message_by) })}
              </figcaption>
            </figure>
          ) : null}
          <div>
            <Fact label={w.sky.star.earned}>{formatDate(star.earned_at, locale, "long")}</Fact>
            {star.star_date ? <Fact label={w.sky.star.date}>{dayText(star.star_date, locale)}</Fact> : null}
            {star.special && star.category ? <Fact label={w.sky.star.category}>{w.starCategories[star.category]}</Fact> : null}
            <Fact label={w.sky.star.inConstellation}>
              {constellation ? (
                <button
                  type="button"
                  onClick={(event) => select({ kind: "constellation", id: constellation.id }, event.currentTarget)}
                  className="cursor-pointer text-ink underline decoration-1 underline-offset-4 hover:text-brand"
                >
                  {constellation.name}
                </button>
              ) : placed ? (
                w.sky.star.loose
              ) : (
                w.sky.star.waiting
              )}
            </Fact>
          </div>
          <p className="text-small text-ink-soft">{starSource(w, star, locale)}</p>
          {star.updated_by && star.updated_at !== star.earned_at && (star.title || star.description || star.message || star.star_date) ? (
            <p className="text-caption text-ink-soft">
              {star.updated_by === me.id ? w.sky.star.editedYou : interpolate(w.sky.star.edited, { name: nameOf(star.updated_by) })}
            </p>
          ) : null}
          {star.special ? <StarPhoto star={star} /> : <p className="text-caption text-ink-soft">{w.sky.form.specialOnly}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditing(true)}>
              <PenLine aria-hidden strokeWidth={1.6} />
              {w.sky.star.personalize}
            </Button>
            {placed ? (
              <Button size="sm" variant="secondary" onClick={() => focus([{ x: star.x!, y: star.y! }])}>
                <Crosshair aria-hidden strokeWidth={1.6} />
                {w.sky.star.show}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setMode({ kind: "arrange", tool: "move" });
                  choose(star.id);
                  select(null);
                }}
              >
                <Sparkles aria-hidden strokeWidth={1.6} />
                {w.sky.star.place}
              </Button>
            )}
          </div>
        </>
      )}
    </ScenePanel>
  );
}

function StarForm({ star, onDone }: { star: WorldStar; onDone: () => void }) {
  const { store, w, run, pending, note } = useSky();
  const [title, setTitle] = useState(star.title ?? "");
  const [description, setDescription] = useState(star.description ?? "");
  const [date, setDate] = useState(star.star_date ?? "");
  const [message, setMessage] = useState(star.message ?? "");
  const [category, setCategory] = useState<StarCategory | "">(star.category ?? "");
  // The Heartwood's star can keep its own look, which no other star can take.
  const looks: (SpecialStyle | "heartwood")[] = star.style === "heartwood" ? ["heartwood", ...SPECIAL_STYLES] : [...SPECIAL_STYLES];
  const [style, setStyle] = useState<SpecialStyle | "heartwood" | null>(star.special ? (star.style as SpecialStyle | "heartwood") : null);
  // What the form was opened on; after a conflict, what it re-read.
  const [expected, setExpected] = useState(star.updated_at);
  const saving = pending === "star";

  async function save() {
    const ok = await run("star", () =>
      editStar({
        star: star.id,
        title: title.trim() || null,
        description: description.trim() || null,
        date: date || null,
        message: message.trim() || null,
        category: star.special ? category || null : null,
        style: star.special ? style : null,
        expected,
      }),
    );
    if (ok) {
      note(w.sky.form.saved, "news");
      onDone();
    } else {
      const fresh = latest(store.state, "star", star.id);
      if (fresh) setExpected(fresh);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field label={w.sky.form.title} hint={w.sky.form.titleHint}>
        {(control) => <Input {...control} value={title} maxLength={LIMITS.starTitle} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />}
      </Field>
      <Field label={w.sky.form.description}>
        {(control) => (
          <Textarea {...control} value={description} maxLength={LIMITS.starDescription} onChange={(e) => setDescription(e.target.value)} className="min-h-24" />
        )}
      </Field>
      <Remaining value={description} max={LIMITS.starDescription} />
      <Field label={w.sky.form.date}>
        {(control) => <Input {...control} type="date" min="1900-01-01" max="2200-12-31" value={date} onChange={(e) => setDate(e.target.value)} />}
      </Field>
      <Field label={w.sky.form.message} hint={w.sky.form.messageHint}>
        {(control) => <Textarea {...control} value={message} maxLength={LIMITS.starMessage} onChange={(e) => setMessage(e.target.value)} className="min-h-20" />}
      </Field>
      <Remaining value={message} max={LIMITS.starMessage} />
      {star.special ? (
        <>
          <Field label={w.sky.form.category}>
            {(control) => (
              <Select {...control} value={category} onChange={(e) => setCategory(e.target.value as StarCategory | "")}>
                <option value="">{w.sky.form.none}</option>
                {STAR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {w.starCategories[c]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Swatches
            legend={w.sky.form.look}
            value={style ?? looks[0]}
            options={looks.map((s) => ({
              value: s,
              label: w.starStyles[s],
              art: (
                <svg viewBox="-24 -24 48 48" aria-hidden focusable="false" className="size-9">
                  <StarGlyph style={s} size={6} />
                </svg>
              ),
            }))}
            onChange={setStyle}
          />
        </>
      ) : (
        <p className="text-caption text-ink-soft">{w.sky.form.specialOnly}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? w.sky.form.saving : w.sky.form.save}
        </Button>
        <Button type="button" size="sm" variant="quiet" onClick={onDone} disabled={saving}>
          {w.sky.form.cancel}
        </Button>
      </div>
    </form>
  );
}

/** A special star's photo: add, change or take off. Uploads like every photo in the app. */
function StarPhoto({ star }: { star: WorldStar }) {
  const { w, run, pending, note, setError, spaceId, me } = useSky();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const busy = uploading || pending === "photo";

  async function pick(file: File) {
    setError(null);
    const prepared = await prepareFile(file);
    if (!prepared.ok || prepared.value.isVideo) {
      if (prepared.ok) URL.revokeObjectURL(prepared.value.previewUrl);
      setError(w.errors[prepared.ok ? "invalidFile" : prepared.error === "fileTooLarge" ? "fileTooLarge" : "invalidFile"]);
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadPhoto(spaceId, me.id, prepared.value);
      if (!uploaded.ok) {
        setError(w.errors[uploaded.error === "fileTooLarge" ? "fileTooLarge" : "uploadFailed"]);
        return;
      }
      const ok = await run("photo", () => setStarImage({ star: star.id, photo: uploaded.photo, expected: star.updated_at }));
      if (ok) note(w.sky.form.photoSaved, "news");
    } finally {
      if (prepared.value.previewUrl) URL.revokeObjectURL(prepared.value.previewUrl);
      setUploading(false);
    }
  }

  async function remove() {
    const ok = await run("photo", () => setStarImage({ star: star.id, photo: null, expected: star.updated_at }));
    if (ok) note(w.sky.form.photoRemoved, "news");
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void pick(file);
        }}
      />
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
        <Camera aria-hidden strokeWidth={1.6} />
        {uploading ? w.sky.form.uploading : star.image_media_id ? w.sky.form.changePhoto : w.sky.form.addPhoto}
      </Button>
      {star.image_media_id ? (
        <Button size="sm" variant="quiet" disabled={busy} onClick={() => void remove()}>
          <ImageOff aria-hidden strokeWidth={1.6} />
          {w.sky.form.removePhoto}
        </Button>
      ) : null}
      {busy ? (
        <span role="status" className="sr-only">
          {w.sky.form.uploading}
        </span>
      ) : null}
    </div>
  );
}

/** A row of choices, each drawn: a star's look, a constellation's colour. */
function Swatches<V extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: V;
  options: { value: V; label: string; art: ReactNode }[];
  onChange: (value: V) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 type-label text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full py-1 pr-3.5 pl-1.5 text-small transition-colors duration-200",
              "shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-ivory has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand",
              value === option.value && "bg-ivory shadow-[inset_0_0_0_1.5px_var(--color-ink-soft)]",
            )}
          >
            <input type="radio" className="sr-only" checked={value === option.value} onChange={() => onChange(option.value)} />
            {option.art}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* -------------------------------------------------------- constellation */

function ConstellationPanel({ id }: { id: string }) {
  const { store, w, locale, select, error, focus, nameOf, me } = useSky();
  const state = useWorld(store, selectState);
  const constellation = constellationOf(state, id);
  const [editing, setEditing] = useState(false);
  useGone(!constellation);
  if (!constellation) return null;

  const stars = state.stars.filter((s) => s.constellation_id === id);
  const lines = state.links.filter((l) => l.constellation_id === id).length;
  const points = stars.flatMap((s) => (s.x !== null && s.y !== null ? [{ x: s.x, y: s.y }] : []));
  const hue = HUES[constellation.hue];

  return (
    <ScenePanel
      title={constellation.name}
      eyebrow={w.sky.constellation.eyebrow}
      onClose={() => select(null)}
      error={error}
      art={
        <svg viewBox="0 0 64 64" aria-hidden focusable="false" className="size-full">
          <path d="M10 44 L26 22 L40 34 L54 14" fill="none" stroke={hue.glow} strokeOpacity={0.35} strokeWidth={4} strokeLinecap="round" />
          <path d="M10 44 L26 22 L40 34 L54 14" fill="none" stroke={hue.line} strokeWidth={1.2} strokeLinecap="round" />
          {[
            [10, 44],
            [26, 22],
            [40, 34],
            [54, 14],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={2.6} fill="#fff6dc" />
          ))}
        </svg>
      }
    >
      {editing ? (
        <ConstellationForm constellation={constellation} onDone={() => setEditing(false)} />
      ) : (
        <>
          {constellation.description ? <p className="text-body leading-relaxed whitespace-pre-line">{constellation.description}</p> : null}
          <div>
            <Fact label={w.sky.hud.stars}>{plural(w.sky.constellation.stars, stars.length, locale)}</Fact>
            <Fact label={w.sky.constellation.linesLabel}>
              {plural(w.sky.constellation.lines, lines, locale)}
            </Fact>
            <Fact label={w.sky.constellation.since}>{formatDate(constellation.created_at, locale, "long")}</Fact>
            {constellation.dated ? <Fact label={w.sky.constellation.dated}>{dayText(constellation.dated, locale)}</Fact> : null}
            <Fact label={w.sky.constellation.hue}>{w.hues[constellation.hue]}</Fact>
          </div>
          <p className="text-caption text-ink-soft">
            {constellation.created_by === me.id ? w.sky.constellation.byYou : interpolate(w.sky.constellation.by, { name: nameOf(constellation.created_by) })}
          </p>
          <ul className="flex flex-col">
            {stars.map((star) => (
              <li key={star.id}>
                <StarRow star={star} onOpen={(el) => select({ kind: "star", id: star.id }, el)} />
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditing(true)}>
              <PenLine aria-hidden strokeWidth={1.6} />
              {w.sky.constellation.edit}
            </Button>
            {points.length ? (
              <Button size="sm" variant="secondary" onClick={() => focus(points)}>
                <Crosshair aria-hidden strokeWidth={1.6} />
                {w.sky.star.show}
              </Button>
            ) : null}
          </div>
        </>
      )}
    </ScenePanel>
  );
}

function ConstellationForm({ constellation, onDone }: { constellation: WorldConstellation; onDone: () => void }) {
  const { store, w, run, pending, note } = useSky();
  const [name, setName] = useState(constellation.name);
  const [description, setDescription] = useState(constellation.description ?? "");
  const [dated, setDated] = useState(constellation.dated ?? "");
  const [hue, setHue] = useState<ConstellationHue>(constellation.hue);
  const [expected, setExpected] = useState(constellation.updated_at);
  const saving = pending === "constellation";

  async function save() {
    if (!name.trim()) return;
    const ok = await run("constellation", () =>
      editConstellation({
        id: constellation.id,
        name: name.trim(),
        description: description.trim() || null,
        dated: dated || null,
        hue,
        expected,
      }),
    );
    if (ok) {
      note(w.sky.form.saved, "news");
      onDone();
    } else {
      const fresh = latest(store.state, "constellation", constellation.id);
      if (fresh) setExpected(fresh);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field label={w.sky.constellation.name}>
        {(control) => (
          <Input {...control} required value={name} maxLength={LIMITS.constellationName} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        )}
      </Field>
      <Field label={w.sky.constellation.description}>
        {(control) => (
          <Textarea
            {...control}
            value={description}
            maxLength={LIMITS.constellationDescription}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-24"
          />
        )}
      </Field>
      <Remaining value={description} max={LIMITS.constellationDescription} />
      <Field label={w.sky.constellation.dated}>
        {(control) => <Input {...control} type="date" min="1900-01-01" max="2200-12-31" value={dated} onChange={(e) => setDated(e.target.value)} />}
      </Field>
      <Swatches
        legend={w.sky.constellation.hue}
        value={hue}
        onChange={setHue}
        options={CONSTELLATION_HUES.map((h) => ({
          value: h,
          label: w.hues[h],
          art: <span aria-hidden className="size-7 rounded-full" style={{ background: `radial-gradient(circle, ${HUES[h].line} 0 30%, ${HUES[h].glow}55 70%)` }} />,
        }))}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={saving || !name.trim()}>
          {saving ? w.sky.form.saving : w.sky.form.save}
        </Button>
        <Button type="button" size="sm" variant="quiet" onClick={onDone} disabled={saving}>
          {w.sky.form.cancel}
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------ the list */

function StarRow({ star, onOpen }: { star: WorldStar; onOpen: (el: HTMLElement) => void }) {
  const { w, locale } = useSky();
  const placed = star.x !== null && star.y !== null;
  return (
    <button
      type="button"
      onClick={(event) => onOpen(event.currentTarget)}
      className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors duration-200 hover:bg-ivory"
    >
      <StarPortrait style={star.style} special={star.special} className={cn("size-9 shrink-0", !placed && "opacity-60")} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-small text-ink">{starName(w, star)}</span>
        <span className="text-caption text-ink-soft">
          {star.special ? `${w.sky.list.special} · ` : ""}
          {interpolate(w.sky.list.earnedOn, { date: formatDate(star.earned_at, locale, "short") })}
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2.5 py-0.5 text-caption",
          placed ? "text-ink-soft" : "bg-ivory text-ink shadow-[inset_0_0_0_1px_var(--color-stone)]",
        )}
      >
        {placed ? w.sky.list.inSky : w.sky.list.waiting}
      </span>
    </button>
  );
}

function StarsList() {
  const { store, w, select, error } = useSky();
  const state = useWorld(store, selectState);
  const stars = [...state.stars].sort((a, b) => b.earned_at.localeCompare(a.earned_at));
  return (
    <ScenePanel title={w.sky.list.title} onClose={() => select(null)} error={error}>
      <p className="text-small text-ink-soft">{w.sky.list.intro}</p>
      {stars.length ? (
        <ul className="-mx-2 flex flex-col">
          {stars.map((star) => (
            <li key={star.id}>
              <StarRow star={star} onOpen={(el) => select({ kind: "star", id: star.id }, el)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-small">{w.sky.list.empty}</p>
      )}
    </ScenePanel>
  );
}

/* ------------------------------------------------------------- visitor */

function CelestialPanel() {
  const { store, w, select, error, nameOf, me } = useSky();
  const state = useWorld(store, selectState);
  const celestial = state.today.celestial;
  useGone(!celestial);
  if (!celestial) return null;
  const item = w.celestials[celestial.id];
  const close = () => select(null);
  return (
    <ScenePanel
      title={item.name}
      onClose={close}
      error={error}
      art={
        <svg viewBox="-50 -50 100 100" aria-hidden focusable="false" className="size-full">
          <CelestialGlyph id={celestial.id} size={90} />
        </svg>
      }
    >
      {celestial.found ? (
        <p className="type-label text-ink-soft">
          {celestial.found_by === me.id || !celestial.found_by
            ? interpolate(w.sky.celestial.foundYou, { item: item.a })
            : interpolate(w.sky.celestial.foundBy, { name: nameOf(celestial.found_by), item: item.a })}
        </p>
      ) : null}
      <p className="text-body leading-relaxed">{item.description}</p>
      {celestial.id === "lost-star" && celestial.found ? <p className="text-small text-ink-soft">{w.sky.celestial.star}</p> : null}
      <Button size="sm" className="self-start" onClick={close}>
        {w.sky.celestial.keep}
      </Button>
    </ScenePanel>
  );
}
