import type { MediaUrls } from "@/features/media/types";
import type {
  ActivityKind,
  ActivityResponse,
  BucketCategory,
  BucketStatus,
  CardCategory,
  Mood,
} from "./constants";

/** A check-in: a mood (with a few words), and what the person wants, needs or would like. */
export type CheckIn = {
  id: string;
  userId: string;
  mine: boolean;
  mood: Mood;
  note: string | null;
  want: string | null;
  need: string | null;
  wouldLike: string | null;
  createdAt: string;
};

export type BucketItem = {
  id: string;
  title: string;
  description: string | null;
  category: BucketCategory | null;
  status: BucketStatus;
  /** Calendar day (YYYY-MM-DD) or null. */
  targetDate: string | null;
  completedAt: string | null;
  createdBy: string;
  createdAt: string;
  photo: { id: string; urls: MediaUrls } | null;
};

/** Text in both languages, as the libraries store it. */
export type Bilingual = { en: string; fr: string };

export type ConnectionActivity = {
  id: string;
  kind: ActivityKind;
  response: ActivityResponse;
  prompt: Bilingual;
  /** The two choices of a "would you rather", else null. */
  options: [Bilingual, Bilingual] | null;
};

export type ConnectionAnswer = {
  answer: string | null;
  choice: 0 | 1 | null;
  doneAt: string | null;
  updatedAt: string;
};

/** One day of Daily Connection as the viewer may see it. */
export type ConnectionDay = {
  /** YYYY-MM-DD in the space's calendar. */
  day: string;
  nextChangeAt: string;
  activity: ConnectionActivity;
  mine: ConnectionAnswer | null;
  /**
   * The partner's answer: null if they haven't answered. Its content is
   * there only once the viewer has answered too (`revealed`).
   */
  partner: (ConnectionAnswer & { userId: string; revealed: boolean }) | null;
};

export type ConversationCard = { id: string; category: CardCategory; prompt: Bilingual };

export type CardTable = {
  card: ConversationCard | null;
  category: CardCategory | null;
  flipped: boolean;
  drawnBy: string | null;
};

export type CardsState = {
  table: CardTable;
  favourites: (ConversationCard & { savedBy: string | null; savedAt: string })[];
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

export type TogetherError =
  | "notSignedIn"
  | "invalidInput"
  | "notFound"
  | "notAllowed"
  | "searchFailed"
  | "uploadMissing"
  | "invalidFile"
  | "fileTooLarge"
  | "failed";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: TogetherError };
