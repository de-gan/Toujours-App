"use client";

/**
 * A time-zone picker: every zone the browser knows, UTC first. A saved zone
 * this browser doesn't list stays selectable.
 *
 * The server's list of zones isn't the browser's (each has its own ICU), so
 * the server and the first client render show only the saved zone, and the
 * browser's full list follows right after hydration.
 */
import { useMemo, useSyncExternalStore, type ComponentProps } from "react";
import { Select } from "@/components/ui/field";
import { timeZones } from "../time";

export function ZoneSelect({
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<"select">, "value" | "onChange"> & { value: string; onValueChange: (zone: string) => void }) {
  const known = useSyncExternalStore(noChanges, browserZones, () => null);
  const zones = useMemo(() => {
    if (!known) return [value];
    return known.includes(value) ? known : [value, ...known];
  }, [known, value]);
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

const noChanges = () => () => {};
let cached: string[] | undefined;
/** One list per page load: the snapshot has to be the same array each time. */
function browserZones(): string[] {
  cached ??= timeZones();
  return cached;
}
