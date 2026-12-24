/**
 * The editor's working copy of a present's contents: every type's form at
 * once, as plain strings (so switching type keeps what was typed), turned
 * into a validated content (contentSchema) to save or to preview.
 */
import type { z } from "zod";
import {
  contentSchema,
  LIMITS,
  type Content,
  type ContentInput,
  type PresentType,
  type QuestionFormat,
  type MysterySecret,
  type QuizSecret,
} from "./schemas";
import type { ExperienceContent } from "./types";

export type QuestionDraft = {
  prompt: string;
  format: QuestionFormat;
  options: string[];
  /** Index of the right option (true/false: 0 true, 1 false; typed: 0). */
  correct: number;
  /** A typed question's accepted answers (kept while another format is chosen). */
  accepted: string[];
  explanation: string;
};

export type Draft = {
  type: PresentType | null;
  letter: { date: string; body: string };
  photo: { caption: string; date: string; style: "polaroid" | "frame" | "postcard" };
  media: { kind: "video" | "audio"; description: string; peaks: number[] };
  quiz: { intro: string; ending: string; questions: QuestionDraft[] };
  puzzle: { difficulty: "easy" | "medium" | "hard"; message: string };
  scratch: { content: "message" | "photo"; message: string; caption: string };
  wheel: { segments: { label: string; result: string }[]; ending: string };
  mystery: {
    intro: string;
    prompt: string;
    clues: { text: string; hint: string }[];
    answers: string[];
    caseSensitive: boolean;
    reveal: string;
  };
  lesson: { lesson: string; questions: QuestionDraft[]; closing: string };
};

export const newQuestion = (format: QuestionDraft["format"] = "choice"): QuestionDraft => ({
  prompt: "",
  format,
  options: format === "choice" ? ["", ""] : [],
  correct: 0,
  accepted: [""],
  explanation: "",
});

export function emptyDraft(): Draft {
  return {
    type: null,
    letter: { date: "", body: "" },
    photo: { caption: "", date: "", style: "polaroid" },
    media: { kind: "video", description: "", peaks: [] },
    quiz: { intro: "", ending: "", questions: [newQuestion()] },
    puzzle: { difficulty: "medium", message: "" },
    scratch: { content: "message", message: "", caption: "" },
    wheel: { segments: [{ label: "", result: "" }, { label: "", result: "" }], ending: "" },
    mystery: { intro: "", prompt: "", clues: [{ text: "", hint: "" }], answers: [""], caseSensitive: false, reveal: "" },
    lesson: { lesson: "", questions: [newQuestion()], closing: "" },
  };
}

const text = (value: string | null | undefined) => value ?? "";

/** Questions and their answers (a quiz's or a lesson's) as the editor holds them. */
function questionDrafts(questions: { prompt: string; format: QuestionFormat; options: string[] }[], secret: QuizSecret | undefined): QuestionDraft[] {
  return questions.map((q, i) => {
    const accepted = secret?.answers[i]?.accepted ?? [];
    return {
      prompt: q.prompt,
      format: q.format,
      options: [...q.options],
      correct: secret?.answers[i]?.correct ?? 0,
      accepted: accepted.length ? [...accepted] : [""],
      explanation: text(secret?.answers[i]?.explanation),
    };
  });
}

/** The questions to save, and their answers apart (the secret). */
function questionsInput(questions: QuestionDraft[]) {
  return {
    questions: questions.map((q) => ({ prompt: q.prompt, format: q.format, options: q.format === "choice" ? q.options : [] })),
    answers: questions.map((q) =>
      q.format === "typed"
        ? { correct: 0, accepted: q.accepted.filter((answer) => answer.trim()), explanation: q.explanation }
        : { correct: q.correct, explanation: q.explanation },
    ),
  };
}

/** The working copy of what a present holds now (secret: the answers, for a quiz, a lesson or a mystery). */
export function draftFromContent(content: (ExperienceContent & { secret?: unknown }) | null): Draft {
  const draft = emptyDraft();
  if (!content) return draft;
  draft.type = content.type;
  switch (content.type) {
    case "letter":
      draft.letter = { date: text(content.config.date), body: content.config.body };
      break;
    case "photo":
      draft.photo = { caption: text(content.config.caption), date: text(content.config.date), style: content.config.style };
      break;
    case "media":
      draft.media = { kind: content.config.kind, description: text(content.config.description), peaks: content.config.peaks };
      break;
    case "quiz":
      draft.quiz = {
        intro: text(content.config.intro),
        ending: text(content.config.ending),
        questions: questionDrafts(content.config.questions, content.secret as QuizSecret | undefined),
      };
      break;
    case "puzzle":
      draft.puzzle = { difficulty: content.config.difficulty, message: text(content.config.message) };
      break;
    case "scratch":
      draft.scratch = { content: content.config.content, message: text(content.config.message), caption: text(content.config.caption) };
      break;
    case "wheel":
      draft.wheel = { segments: content.config.segments.map((s) => ({ ...s })), ending: text(content.config.ending) };
      break;
    case "mystery": {
      const secret = content.secret as MysterySecret | undefined;
      draft.mystery = {
        intro: text(content.config.intro),
        prompt: text(content.config.prompt),
        clues: content.config.clues.map((c) => ({ text: c.text, hint: text(c.hint) })),
        answers: secret?.answers.length ? [...secret.answers] : [""],
        caseSensitive: secret?.caseSensitive ?? false,
        reveal: text(secret?.reveal),
      };
      break;
    }
    case "lesson":
      draft.lesson = {
        lesson: content.config.lesson,
        questions: questionDrafts(content.config.questions, content.secret as QuizSecret | undefined),
        closing: content.config.closing,
      };
      break;
  }
  return draft;
}

/** What would be saved for the chosen type, before validation. */
export function contentInput(draft: Draft): ContentInput | null {
  switch (draft.type) {
    case null:
      return null;
    case "letter":
      return { type: "letter", config: { date: draft.letter.date || null, body: draft.letter.body } };
    case "photo":
      return { type: "photo", config: { caption: draft.photo.caption, date: draft.photo.date || null, style: draft.photo.style } };
    case "media":
      return {
        type: "media",
        config: {
          kind: draft.media.kind,
          description: draft.media.description,
          peaks: draft.media.kind === "audio" ? draft.media.peaks.slice(0, LIMITS.peaks) : [],
        },
      };
    case "quiz": {
      const { questions, answers } = questionsInput(draft.quiz.questions);
      return { type: "quiz", config: { intro: draft.quiz.intro, ending: draft.quiz.ending, questions }, secret: { answers } };
    }
    case "puzzle":
      return { type: "puzzle", config: { ...draft.puzzle } };
    case "scratch":
      return { type: "scratch", config: { ...draft.scratch } };
    case "wheel":
      return { type: "wheel", config: { segments: draft.wheel.segments, ending: draft.wheel.ending } };
    case "mystery":
      return {
        type: "mystery",
        config: { intro: draft.mystery.intro, prompt: draft.mystery.prompt, clues: draft.mystery.clues },
        secret: {
          answers: draft.mystery.answers.filter((answer) => answer.trim()),
          caseSensitive: draft.mystery.caseSensitive,
          reveal: draft.mystery.reveal,
        },
      };
    case "lesson": {
      const { questions, answers } = questionsInput(draft.lesson.questions);
      return { type: "lesson", config: { lesson: draft.lesson.lesson, questions, closing: draft.lesson.closing }, secret: { answers } };
    }
  }
}

/** Problems keyed by field ("config.body", "secret.answers"), each a code from t.surprises.errors. */
export type DraftIssues = Record<string, string>;

const KNOWN = new Set(["textRequired", "questionsRequired", "optionsRequired", "segmentsRequired", "cluesRequired", "answerRequired"]);

function issuesOf(error: z.ZodError): DraftIssues {
  const issues: DraftIssues = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (issues[key]) continue;
    issues[key] = KNOWN.has(issue.message) ? issue.message : issue.code === "too_big" ? "tooLong" : "invalidInput";
  }
  return issues;
}

/** The draft as content ready to save, or what is missing. */
export function validateDraft(draft: Draft): { ok: true; content: Content } | { ok: false; issues: DraftIssues } {
  const input = contentInput(draft);
  if (!input) return { ok: false, issues: { type: "typeRequired" } };
  const parsed = contentSchema.safeParse(input);
  return parsed.success ? { ok: true, content: parsed.data } : { ok: false, issues: issuesOf(parsed.error) };
}
