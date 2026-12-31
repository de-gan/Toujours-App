"use client";

/** What one character looks like, chosen part by part: pictures for the hair and clothes, swatches for the colours. */
import { useId, useMemo, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { LOOKS_OF, type Look } from "../constants";
import { cssOf, type ColorName } from "../pixel/palette";
import { PixPortrait } from "../pixel/stage";
import { BOTTOM_COLOURS, bust, HAIR_COLOURS, portrait, SKINS, TOP_COLOURS } from "../scene/characters";

export function LookEditor({ look, onChange }: { look: Look; onChange: (look: Look) => void }) {
  const w = useI18n().t.tree.looks;
  const set = (patch: Partial<Look>) => onChange({ ...look, ...patch });
  return (
    <div className="flex flex-col gap-4">
      <Options legend={w.groups.gender} names={w.gender} value={look.gender} options={LOOKS_OF.gender} onChange={(gender) => set({ gender })} />
      <Options legend={w.groups.hair} names={w.hair} value={look.hair} options={LOOKS_OF.hair} onChange={(hair) => set({ hair })} picture={(hair) => <CharacterPicture look={{ ...look, hair }} head className="size-11" />} />
      {look.hair === "bald" ? null : <Swatches legend={w.groups.hairColour} names={w.hairColour} value={look.hairColour} options={LOOKS_OF.hairColour} tone={(c) => HAIR_COLOURS[c][1]} onChange={(hairColour) => set({ hairColour })} />}
      <Swatches legend={w.groups.skin} names={w.skin} value={look.skin} options={LOOKS_OF.skin} tone={(c) => SKINS[c][0]} onChange={(skin) => set({ skin })} />
      <Options legend={w.groups.outfit} names={w.outfit} value={look.outfit} options={LOOKS_OF.outfit} onChange={(outfit) => set({ outfit })} picture={(outfit) => <CharacterPicture look={{ ...look, outfit }} className="h-13 w-11" />} />
      <Options legend={w.groups.sleeves} names={w.sleeves} value={look.sleeves} options={LOOKS_OF.sleeves} onChange={(sleeves) => set({ sleeves })} />
      <Swatches legend={look.outfit === "dress" ? w.groups.dress : w.groups.top} names={w.top} value={look.top} options={LOOKS_OF.top} tone={(c) => TOP_COLOURS[c][1]} onChange={(top) => set({ top })} />
      {look.outfit === "dress" ? null : <Swatches legend={w.groups[look.outfit]} names={w.bottom} value={look.bottom} options={LOOKS_OF.bottom} tone={(c) => BOTTOM_COLOURS[c][0]} onChange={(bottom) => set({ bottom })} />}
    </div>
  );
}

/** Drawn standing, or only the head. Decorative: what it shows is always said beside it. */
export function CharacterPicture({ look, head = false, className }: { look: Look; head?: boolean; className: string }) {
  const pix = useMemo(() => (head ? bust(look) : portrait(look)), [look, head]);
  return <span className={cn("block", className)}><PixPortrait pix={pix} className="size-full" /></span>;
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="pb-1.5 text-caption text-ink-soft">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

type Choice<V extends string> = { legend: string; names: Record<V, string>; value: V; options: readonly V[]; onChange: (value: V) => void };

function Options<V extends string>({ legend, names, value, options, onChange, picture }: Choice<V> & { picture?: (value: V) => ReactNode }) {
  const name = useId();
  return (
    <Group legend={legend}>
      {options.map((o) => (
        <label key={o} className={cn("relative flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-control bg-ivory text-ink ring-primary has-checked:ring-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-4", picture ? "min-w-17 px-1.5 pt-1.5 pb-1 text-caption" : "px-4 text-small")}>
          <input type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} className="sr-only" />
          {picture?.(o)}
          {names[o]}
        </label>
      ))}
    </Group>
  );
}

function Swatches<V extends string>({ legend, names, value, options, onChange, tone }: Choice<V> & { tone: (value: V) => ColorName }) {
  const name = useId();
  return (
    <Group legend={legend}>
      {options.map((o) => (
        <label key={o} title={names[o]} className="relative grid size-11 cursor-pointer place-items-center rounded-full ring-primary has-checked:ring-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-4">
          <input type="radio" name={name} value={o} aria-label={names[o]} checked={value === o} onChange={() => onChange(o)} className="sr-only" />
          <span aria-hidden className="size-8 rounded-full border border-ink/15" style={{ background: cssOf(tone(o)) }} />
        </label>
      ))}
    </Group>
  );
}
