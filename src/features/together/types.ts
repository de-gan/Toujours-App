import type { BucketStatus, Mood, Visibility } from "./constants";

export type MoodEntry = {
  id: string;
  userId: string;
  mine: boolean;
  mood: Mood;
  note: string | null;
  visibility: Visibility;
  createdAt: string;
};

export type BucketItem = {
  id: string;
  title: string;
  description: string | null;
  status: BucketStatus;
  /** Calendar day (YYYY-MM-DD) or null. */
  targetDate: string | null;
  completedAt: string | null;
  createdBy: string;
  /** The viewer added it, so may edit or delete it (the database enforces this too). */
  mine: boolean;
  createdAt: string;
};

/** The viewer's own location row (only its owner can read the coordinates). */
export type MyLocation = {
  label: string;
  timezone: string | null;
  sharing: boolean;
};

/** What the viewer may know about the distance, from get_together_distance(). */
export type DistanceView = {
  mine: MyLocation | null;
  partner: {
    sharing: boolean;
    /** Present only while both share. */
    label: string | null;
    timezone: string | null;
    km: number | null;
  } | null;
};

/** A city from the search, ready to save. */
export type Place = {
  id: number;
  name: string;
  region: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
};

export type TogetherError = "notSignedIn" | "invalidInput" | "notFound" | "notAllowed" | "searchFailed" | "failed";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: TogetherError };
