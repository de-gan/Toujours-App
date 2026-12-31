import type { Locale } from "@/i18n/config";
import type { DistanceUnit, NotificationKey, Theme } from "./constants";

export type SettingsError =
  | "notSignedIn"
  | "notOwner"
  | "invalidInput"
  | "nameRequired"
  | "nameTooLong"
  | "badDate"
  | "badTimeZone"
  | "currentRequired"
  | "wrongPassword"
  | "passwordTooShort"
  | "passwordTooLong"
  | "passwordsDiffer"
  | "passwordUnchanged"
  | "weakPassword"
  | "tooManyAttempts"
  | "failed";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: SettingsError };

/** Everything the Settings page shows, read as the member under RLS. */
export type SettingsView = {
  account: { name: string; email: string | null; role: "owner" | "partner"; language: Locale | null };
  theme: Theme;
  notifications: Record<NotificationKey, boolean>;
  /** HH:MM */
  reminderTime: string;
  space: {
    name: string;
    togetherSince: string | null;
    distanceUnit: DistanceUnit;
    /** couple_spaces.day_timezone: where the shared day starts and ends. */
    dayTimeZone: string;
    canEdit: boolean;
  };
  partner: { name: string | null } | null;
  /** What leaving would take with it if they choose to delete what they made. */
  made: { memories: number; letters: number; albums: number; dates: number; wishes: number; presents: number };
};
