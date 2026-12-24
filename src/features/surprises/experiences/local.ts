/**
 * A contents source over what is already in the page: the owner's unsaved
 * draft (preview) or the design page's samples. Answers are checked here,
 * the same way check_present_answer() checks them in the database. Never
 * used for the partner's view: there, answers stay in the database.
 */
import type { ContentsSource } from "./source";
import { normalizeAnswer, type MysterySecret, type QuizSecret } from "./schemas";
import type { Checker, MediaView, PresentContentsView } from "./types";

/** Checks guesses against answers held in the page (the owner's own draft; never the partner's view). */
export function localChecker(secret: unknown, media: MediaView | null): Checker {
  const quiz = (secret ?? {}) as Partial<QuizSecret>;
  const mystery = (secret ?? {}) as Partial<MysterySecret>;
  return {
    quiz: async (question, given) => {
      const answer = quiz.answers?.[question];
      if (!answer) return null;
      const explanation = answer.explanation ?? null;
      if (typeof given === "string") {
        const accepted = answer.accepted ?? [];
        if (accepted.length === 0 || !normalizeAnswer(given, false)) return null;
        const correct = accepted.some((value) => normalizeAnswer(value, false) === normalizeAnswer(given, false));
        return { correct, answer: -1, expected: accepted[0], explanation };
      }
      if (answer.accepted?.length) return null;
      return { correct: answer.correct === given, answer: answer.correct, expected: null, explanation };
    },
    mystery: async (guess) => {
      const caseSensitive = mystery.caseSensitive ?? false;
      const wanted = (mystery.answers ?? []).map((value) => normalizeAnswer(value, caseSensitive));
      const correct = wanted.includes(normalizeAnswer(guess, caseSensitive));
      return { correct, reveal: correct ? (mystery.reveal ?? null) : null, media: correct ? media : null };
    },
  };
}

/** A source over contents already in the page. */
export function localSource(entries: Record<string, { contents: PresentContentsView; secret?: unknown; secretMedia?: MediaView | null }>): ContentsSource {
  return {
    load: async (presentId) => entries[presentId]?.contents ?? null,
    checker: (contents) => {
      const entry = entries[contents.presentId];
      return localChecker(entry?.secret, entry?.secretMedia ?? contents.media);
    },
  };
}
