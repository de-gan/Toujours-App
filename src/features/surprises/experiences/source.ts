/**
 * Where an opened present's contents and answers come from. On the stage:
 * the server (RLS decides; answers are checked by the database). In the
 * owner's preview and on the design page: a local source over a draft
 * (local.ts), so unsaved work can be tried as the partner will see it.
 */
import { checkPresentAnswer, loadPresentContents } from "../actions";
import type { Checker, MysteryCheck, PresentContentsView, QuizCheck } from "./types";

export type ContentsSource = {
  /** The contents, or null when they could not be loaded (offline, no longer open). */
  load: (presentId: string) => Promise<PresentContentsView | null>;
  /** How guesses about these contents are checked. */
  checker: (contents: PresentContentsView) => Checker;
};

export const serverSource: ContentsSource = {
  load: async (presentId) => {
    const result = await loadPresentContents(presentId).catch(() => null);
    return result?.ok ? result.data : null;
  },
  checker: (contents) => ({
    quiz: async (question, answer) => {
      if (!contents.itemId) return null;
      const input =
        typeof answer === "string"
          ? ({ type: "typed", itemId: contents.itemId, question, answer } as const)
          : ({ type: "quiz", itemId: contents.itemId, question, option: answer } as const);
      const result = await checkPresentAnswer(input).catch(() => null);
      return result?.ok ? (result.data as QuizCheck) : null;
    },
    mystery: async (answer) => {
      if (!contents.itemId) return null;
      const result = await checkPresentAnswer({ type: "mystery", itemId: contents.itemId, answer }).catch(() => null);
      return result?.ok ? (result.data as MysteryCheck) : null;
    },
  }),
};
