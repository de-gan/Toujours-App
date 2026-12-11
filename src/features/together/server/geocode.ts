import "server-only";

/**
 * City search, for setting a location by hand.
 *
 * Uses Open-Meteo's free geocoding API (no key, no account), called from
 * the server: the only thing sent is the city name the person typed — never
 * who they are, their space, or any coordinates. Results are city centres,
 * so a saved location is never a device position.
 */
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import type { Place } from "../types";

const ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const TIMEOUT_MS = 6_000;

const resultSchema = z.object({
  id: z.number(),
  name: z.string(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  country: z.string().optional(),
  admin1: z.string().optional(),
  timezone: z.string().optional(),
});
const responseSchema = z.object({ results: z.array(z.unknown()).optional() });

/** Up to 8 places; null when the service fails (the caller says so). */
export async function searchPlaces(query: string, locale: Locale): Promise<Place[] | null> {
  const url = new URL(ENDPOINT);
  url.searchParams.set("name", query);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", locale);
  url.searchParams.set("format", "json");

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body = responseSchema.safeParse(await response.json());
    if (!body.success) return null;
    return (body.data.results ?? []).flatMap((raw) => {
      const place = resultSchema.safeParse(raw);
      if (!place.success) return [];
      const { id, name, latitude, longitude, country, admin1, timezone } = place.data;
      return [
        {
          id,
          name,
          region: admin1 && admin1 !== name ? admin1 : null,
          country: country ?? null,
          // City centres; rounded to ~1 km, which is all a distance needs.
          latitude: Math.round(latitude * 100) / 100,
          longitude: Math.round(longitude * 100) / 100,
          timezone: timezone ?? null,
        },
      ];
    });
  } catch {
    return null;
  }
}
