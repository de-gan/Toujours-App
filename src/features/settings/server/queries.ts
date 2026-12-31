import "server-only";

/**
 * Settings: the person's own preferences and the space's shared settings,
 * read as the member under RLS. user_preferences is self-only, so nothing
 * here can read the partner's choices.
 */
import type { SpacePerson } from "@/features/auth/people";
import type { Member } from "@/features/auth/session";
import type { Supabase } from "@/features/media/server/media";
import { NEWS_KEYS, REMINDER_KEYS, isDistanceUnit, isTheme, type NotificationKey } from "../constants";
import type { SettingsView } from "../types";

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** A missing or non-boolean key means yes for news, no for a reminder. */
export function readNotifications(value: unknown): Record<NotificationKey, boolean> {
  const stored = asObject(value);
  return Object.fromEntries([
    ...NEWS_KEYS.map((key) => [key, stored[key] !== false]),
    ...REMINDER_KEYS.map((key) => [key, stored[key] === true]),
  ]) as Record<NotificationKey, boolean>;
}

export async function loadSettings(
  supabase: Supabase,
  member: Member,
  people: { me: SpacePerson; partner: SpacePerson | null },
): Promise<SettingsView> {
  const count = (table: "memories" | "albums" | "events" | "bucket_list_items" | "surprises", column: string) =>
    supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("space_id", member.spaceId)
      .eq(column, member.id);

  const [prefs, space, memories, letters, albums, dates, wishes, presents] = await Promise.all([
    supabase
      .from("user_preferences")
      .select("display_preferences, notification_preferences, reminder_time")
      .eq("user_id", member.id)
      .maybeSingle(),
    supabase
      .from("couple_spaces")
      .select("name, together_since, distance_unit, day_timezone")
      .eq("id", member.spaceId)
      .maybeSingle(),
    count("memories", "created_by"),
    supabase
      .from("letters")
      .select("id", { count: "exact", head: true })
      .eq("space_id", member.spaceId)
      .eq("author_id", member.id)
      .neq("status", "draft"),
    count("albums", "created_by"),
    count("events", "created_by"),
    count("bucket_list_items", "created_by"),
    count("surprises", "created_by"),
  ]);
  if (prefs.error || space.error || !space.data) throw new Error("Settings could not be read");

  const theme = asObject(prefs.data?.display_preferences).theme;
  return {
    account: {
      name: member.displayName ?? "",
      email: member.email,
      role: member.role,
      language: member.preferredLanguage,
    },
    theme: isTheme(theme) ? theme : "system",
    notifications: readNotifications(prefs.data?.notification_preferences),
    reminderTime: prefs.data?.reminder_time.slice(0, 5) ?? "12:00",
    space: {
      name: space.data.name,
      togetherSince: space.data.together_since,
      distanceUnit: isDistanceUnit(space.data.distance_unit) ? space.data.distance_unit : "km",
      dayTimeZone: space.data.day_timezone,
      canEdit: member.role === "owner",
    },
    partner: people.partner ? { name: people.partner.name } : null,
    made: {
      memories: memories.count ?? 0,
      letters: letters.count ?? 0,
      albums: albums.count ?? 0,
      dates: dates.count ?? 0,
      wishes: wishes.count ?? 0,
      presents: presents.count ?? 0,
    },
  };
}

/** The space's distance unit, for Together. */
export async function loadDistanceUnit(supabase: Supabase, member: Member) {
  const { data } = await supabase.from("couple_spaces").select("distance_unit").eq("id", member.spaceId).maybeSingle();
  return isDistanceUnit(data?.distance_unit) ? data.distance_unit : "km";
}
