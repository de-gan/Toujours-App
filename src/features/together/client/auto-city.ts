/**
 * Whether this iPhone keeps its person's city up to date, and the last city it
 * saved. Kept on the iPhone, for one account: someone else signing in here
 * starts without it. A city chosen by hand anywhere stays until the iPhone is
 * in a different one.
 */
import type { FoundCity } from "@/lib/native/city";
import type { LocationInput } from "../schemas";

const KEY = "toujours-auto-city";
let owner: string | null = null;

/** Who is signed in (CityKeeper says). */
export function setAutoCityOwner(userId: string) {
  owner = userId;
}

export function readAutoCity(): { label: string } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { user?: unknown; label?: unknown } | null;
    return owner && saved?.user === owner && typeof saved.label === "string" ? { label: saved.label } : null;
  } catch {
    return null;
  }
}

export function rememberAutoCity(label: string | null) {
  try {
    if (label === null) localStorage.removeItem(KEY);
    else if (owner) localStorage.setItem(KEY, JSON.stringify({ user: owner, label }));
  } catch {
    // Storage is off: the city is saved, but won't follow.
  }
}

/** Named as the city search names them: "Lyon, France". */
export function toCity({ name, country, latitude, longitude, timezone }: FoundCity): Omit<LocationInput, "sharing"> {
  return { label: country && country !== name ? `${name}, ${country}` : name, latitude, longitude, timezone };
}
