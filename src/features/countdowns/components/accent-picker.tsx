"use client";

/**
 * Choosing a colour: a default swatch (null), the suggested accents from the
 * design palette, and any other colour. Used by the countdown form and the
 * calendar's event form; the value is #rrggbb or null (events.accent).
 */
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { COUNTDOWN_ACCENTS } from "../constants";

const isSuggested = (accent: string | null) => accent !== null && (COUNTDOWN_ACCENTS as readonly string[]).includes(accent);
const selected = "shadow-[0_0_0_2px_var(--color-paper),0_0_0_3.5px_var(--color-ink)]";

export function AccentPicker({
  legend,
  defaultLabel,
  customLabel,
  defaultColor,
  value,
  onChange,
}: {
  legend: string;
  /** The name of the default swatch, e.g. "Default colour". */
  defaultLabel: string;
  customLabel: string;
  /** What "no colour of its own" looks like, any CSS colour. */
  defaultColor: string;
  value: string | null;
  onChange: (accent: string | null) => void;
}) {
  const { t } = useI18n();
  const custom = value !== null && !isSuggested(value);
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 type-label text-ink-soft">{legend}</legend>
      <div role="radiogroup" aria-label={legend} className="flex flex-wrap items-center gap-2">
        <Swatch label={defaultLabel} color={defaultColor} checked={value === null} onSelect={() => onChange(null)} dashed />
        {COUNTDOWN_ACCENTS.map((accent, index) => (
          <Swatch
            key={accent}
            label={t.countdowns.accents[index]}
            color={accent}
            checked={value === accent}
            onSelect={() => onChange(accent)}
          />
        ))}
        <label className={cn("relative grid size-11 cursor-pointer place-items-center rounded-full", custom && selected)} title={customLabel}>
          <span
            aria-hidden
            className="size-7 rounded-full"
            style={{
              background: custom ? value : "conic-gradient(#c08a92, #b39a70, #879080, #6f8296, #8e819e, #c08a92)",
            }}
          />
          <input
            type="color"
            aria-label={customLabel}
            value={value ?? "#713d46"}
            onChange={(change) => onChange(change.target.value.toLowerCase())}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
    </fieldset>
  );
}

function Swatch({
  label,
  color,
  checked,
  onSelect,
  dashed = false,
}: {
  label: string;
  color: string;
  checked: boolean;
  onSelect: () => void;
  dashed?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={onSelect}
      className={cn("grid size-11 cursor-pointer place-items-center rounded-full", checked && selected)}
    >
      <span
        aria-hidden
        className={cn("size-7 rounded-full", dashed && "border border-dashed border-ink-soft")}
        style={{ background: dashed ? `color-mix(in oklab, ${color} 18%, transparent)` : color }}
      />
    </button>
  );
}
