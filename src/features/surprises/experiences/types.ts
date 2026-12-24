import type { MediaUrls } from "@/features/media/types";
import type {
  LessonConfig,
  LetterConfig,
  MediaConfig,
  MysteryConfig,
  PhotoConfig,
  PuzzleConfig,
  QuizConfig,
  ScratchConfig,
  WheelConfig,
} from "./schemas";

/** A present's photo, film or recording, signed for this viewer (or a local preview in the editor). */
export type MediaView = {
  kind: "photo" | "video" | "audio";
  urls: MediaUrls;
  width: number | null;
  height: number | null;
  duration: number | null;
};

/** The public content of each type: never an answer. */
export type ExperienceContent =
  | { type: "letter"; config: LetterConfig }
  | { type: "photo"; config: PhotoConfig }
  | { type: "media"; config: MediaConfig }
  | { type: "quiz"; config: QuizConfig }
  | { type: "puzzle"; config: PuzzleConfig }
  | { type: "scratch"; config: ScratchConfig }
  | { type: "wheel"; config: WheelConfig }
  | { type: "mystery"; config: MysteryConfig }
  | { type: "lesson"; config: LessonConfig };

/**
 * What an opened present shows, fetched only when it is opened. `content`
 * is null for a present not filled yet. A mystery's photo is withheld until
 * it is solved (it comes with the right answer).
 */
export type PresentContentsView = {
  presentId: string;
  /** The item the answers belong to. */
  itemId: string | null;
  title: string;
  content: ExperienceContent | null;
  media: MediaView | null;
};

/**
 * A checked quiz answer: the right option (-1 for a typed question), or for
 * a typed question the owner's first accepted answer, and the explanation.
 */
export type QuizCheck = { correct: boolean; answer: number; expected: string | null; explanation: string | null };
export type MysteryCheck = { correct: boolean; reveal: string | null; media: MediaView | null };

/**
 * Checks a guess: on the stage through the server (check_present_answer),
 * in the editor's preview against the unsaved answers. Null when it could
 * not be checked (offline, no longer open).
 */
export type Checker = {
  /** An option's index, or the text typed for a typed question. */
  quiz: (question: number, answer: number | string) => Promise<QuizCheck | null>;
  mystery: (answer: string) => Promise<MysteryCheck | null>;
};
