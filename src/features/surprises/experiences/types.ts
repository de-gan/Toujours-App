import type { MediaUrls } from "@/features/media/types";
import type {
  FortuneConfig,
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
  | { type: "fortune"; config: FortuneConfig };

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

export type QuizCheck = { correct: boolean; answer: number; explanation: string | null };
export type MysteryCheck = { correct: boolean; reveal: string | null; media: MediaView | null };

/**
 * Checks a guess: on the stage through the server (check_present_answer),
 * in the editor's preview against the unsaved answers. Null when it could
 * not be checked (offline, no longer open).
 */
export type Checker = {
  quiz: (question: number, option: number) => Promise<QuizCheck | null>;
  mystery: (answer: string) => Promise<MysteryCheck | null>;
};
