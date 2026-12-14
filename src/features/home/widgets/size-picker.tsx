"use client";

/**
 * Choosing a widget's size: a row of radio buttons, each drawn as the cells
 * it takes (one square, two side by side, four), with its name. Only the
 * sizes the widget comes in are offered.
 */
import { useId } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { WidgetSize } from "./registry";

/** The cells a size takes, drawn small: [columns, rows]. */
const SHAPE: Record<WidgetSize, [number, number]> = { small: [1, 1], medium: [2, 1], large: [2, 2] };

export function SizeGlyph({ size, className }: { size: WidgetSize; className?: string }) {
  const [columns, rows] = SHAPE[size];
  return (
    <span aria-hidden className={cn("grid grid-cols-2 grid-rows-2 gap-0.5", className)}>
      <span
        className="rounded-[2px] bg-current"
        style={{ gridColumn: `span ${columns}`, gridRow: `span ${rows}` }}
      />
    </span>
  );
}

export function SizePicker({
  legend,
  sizes,
  value,
  onChange,
  className,
}: {
  legend: string;
  sizes: readonly WidgetSize[];
  value: WidgetSize;
  onChange: (size: WidgetSize) => void;
  className?: string;
}) {
  const { t } = useI18n();
  const name = useId();
  return (
    <fieldset className={cn("flex flex-col gap-2", className)}>
      <legend className="mb-2 type-label text-ink-soft">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {sizes.map((size) => (
          <label
            key={size}
            className={cn(
              "relative flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[2px] px-3.5 text-small transition-colors duration-200",
              "shadow-[inset_0_0_0_1px_var(--color-stone)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
              value === size ? "bg-ink text-paper shadow-none" : "bg-ivory text-ink hover:bg-stone/60",
            )}
          >
            <input
              type="radio"
              name={name}
              value={size}
              checked={value === size}
              onChange={() => onChange(size)}
              className="sr-only"
            />
            <SizeGlyph size={size} className="size-4 opacity-80" />
            {t.home.widgets.sizes[size]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
