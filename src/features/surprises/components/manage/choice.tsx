"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/** A small radio group: a legend and two or three labelled options, each with an optional hint. */
export function Choice<V extends string>({
  legend,
  value,
  onChange,
  options,
  className,
}: {
  legend: string;
  value: V;
  onChange: (value: V) => void;
  options: { value: V; label: string; hint?: string }[];
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cn("flex flex-col gap-3", className)}>
      <legend className="mb-1 type-label text-ink-soft">{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="mt-1 size-4 accent-[var(--color-primary)]"
          />
          <span className="flex flex-col">
            <span className="text-ink">{option.label}</span>
            {option.hint ? <span className="text-small text-ink-soft">{option.hint}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
