import { intlLocale, type Locale } from "@/i18n/config";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "in 3 days" / "dans 5 heures": how long until a present unlocks, roughly. */
export function untilText(iso: string, now: number, locale: Locale): string {
  const ms = Math.max(0, Date.parse(iso) - now);
  const format = new Intl.RelativeTimeFormat(intlLocale[locale], { numeric: "auto" });
  if (ms >= 2 * DAY) return format.format(Math.round(ms / DAY), "day");
  if (ms >= 2 * HOUR) return format.format(Math.round(ms / HOUR), "hour");
  return format.format(Math.max(1, Math.round(ms / MINUTE)), "minute");
}
