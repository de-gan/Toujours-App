"use client";

/**
 * A time-zone picker: every zone the browser knows, UTC first. A saved zone
 * this browser doesn't list stays selectable.
 */
import { useMemo, type ComponentProps } from "react";
import { Select } from "@/components/ui/field";
import { timeZones } from "../time";

export function ZoneSelect({
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<"select">, "value" | "onChange"> & { value: string; onValueChange: (zone: string) => void }) {
  const zones = useMemo(() => {
    const all = timeZones();
    return all.includes(value) ? all : [value, ...all];
  }, [value]);
  return (
    <Select {...props} value={value} onChange={(change) => onValueChange(change.target.value)}>
      {zones.map((zone) => (
        <option key={zone} value={zone}>
          {zone.replace(/_/g, " ")}
        </option>
      ))}
    </Select>
  );
}
