"use client";

/**
 * The form for each kind of present. Each edits its slice of the draft
 * (see experiences/draft.ts) and shows the problems found for its fields;
 * the photo, film or recording is chosen above them (ContentEditor).
 */
import { ArrowDown, ArrowUp, Bold, Italic, Plus, Trash2 } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Check, Choice } from "@/components/ui/choice";
import { Field, Input, Label, Textarea } from "@/components/ui/field";
import { toggleWrap, type Selection } from "@/features/letters/markup";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { LETTER_MAX } from "../../constants";
import { newQuestion, type Draft, type DraftIssues, type QuestionDraft } from "../../experiences/draft";
import { LIMITS, PHOTO_STYLES, PUZZLE_DIFFICULTIES, QUESTION_FORMATS } from "../../experiences/schemas";

type FormProps<K extends Exclude<keyof Draft, "type">> = {
  value: Draft[K];
  onChange: (value: Draft[K]) => void;
  issues: DraftIssues;
};

/** The translated problem for a field, if any. */
function useIssue(issues: DraftIssues) {
  const { t } = useI18n();
  const errors = t.surprises.errors as Record<string, string>;
  return (...keys: string[]) => {
    for (const key of keys) if (issues[key]) return errors[issues[key]] ?? errors.invalidInput;
    return undefined;
  };
}

/* ------------------------------------------------------------ building blocks */

function TextField({
  label,
  hint,
  error,
  value,
  onChange,
  max,
  multiline = false,
  rows,
  serif = false,
  placeholder,
}: {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  multiline?: boolean;
  rows?: number;
  serif?: boolean;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) =>
        multiline ? (
          <Textarea
            {...control}
            value={value}
            maxLength={max}
            rows={rows}
            placeholder={placeholder}
            className={cn(serif && "font-serif", rows && rows > 4 ? "min-h-40" : "min-h-24")}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : (
          <Input
            {...control}
            value={value}
            maxLength={max}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
        )
      }
    </Field>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const { t } = useI18n();
  return (
    <Field label={label} hint={t.surprises.editor.forms.optional}>
      {(control) => <Input {...control} type="date" value={value} onChange={(event) => onChange(event.target.value)} className="max-w-56" />}
    </Field>
  );
}

/** A list the owner grows and trims: rows with move and remove, and an add button below. */
function Rows<T>({
  legend,
  items,
  onChange,
  min,
  max,
  make,
  addLabel,
  itemLabel,
  error,
  children,
}: {
  legend: string;
  items: T[];
  onChange: (items: T[]) => void;
  min: number;
  max: number;
  make: () => T;
  addLabel: string;
  itemLabel: (index: number) => string;
  error?: string;
  children: (item: T, index: number, update: (item: T) => void) => ReactNode;
}) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const move = (from: number, to: number) => {
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-1 type-label text-ink-soft">{legend}</legend>
      <ol className="flex flex-col gap-4">
        {items.map((item, index) => (
          <li key={index} className="flex flex-col gap-3 rounded-media bg-ivory p-4 ring-1 ring-line sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-small font-semibold text-ink">{itemLabel(index)}</span>
              <div className="flex items-center">
                <Button
                  type="button"
                  size="icon"
                  variant="quiet"
                  aria-label={interpolate(tf.moveUp, { item: itemLabel(index) })}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp strokeWidth={1.5} />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="quiet"
                  aria-label={interpolate(tf.moveDown, { item: itemLabel(index) })}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown strokeWidth={1.5} />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="quiet"
                  aria-label={interpolate(tf.remove, { item: itemLabel(index) })}
                  disabled={items.length <= min}
                  onClick={() => onChange(items.filter((_, i) => i !== index))}
                >
                  <Trash2 strokeWidth={1.5} />
                </Button>
              </div>
            </div>
            {children(item, index, (next) => onChange(items.map((current, i) => (i === index ? next : current))))}
          </li>
        ))}
      </ol>
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="button" variant="secondary" size="sm" disabled={items.length >= max} onClick={() => onChange([...items, make()])}>
          <Plus aria-hidden strokeWidth={1.5} />
          {addLabel}
        </Button>
      </div>
    </fieldset>
  );
}

/* ------------------------------------------------------------------ forms */

/** Long text with the letters' own marks (**bold**, *italic*, paragraphs), with a small toolbar and shortcuts. */
function MarkupField({
  label,
  hint,
  value,
  onChange,
  max,
  error,
  minHeight = "min-h-72",
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  error?: string;
  minHeight?: string;
}) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const apply = (mark: "**" | "*") => {
    const element = area.current;
    if (!element) return;
    const sel: Selection = { value: element.value, start: element.selectionStart, end: element.selectionEnd };
    const next = toggleWrap(sel, mark);
    onChange(next.value);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(next.start, next.end);
    });
  };
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2.5">
      <Label htmlFor={id}>{label}</Label>
      <div role="toolbar" aria-label={tf.formatting} className="flex items-center gap-1 border-b border-line pb-2">
        {(
          [
            { label: tf.bold, icon: Bold, mark: "**" },
            { label: tf.italic, icon: Italic, mark: "*" },
          ] as const
        ).map(({ label: markLabel, icon: Icon, mark }) => (
          <button
            key={mark}
            type="button"
            aria-label={markLabel}
            title={markLabel}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => apply(mark)}
            className="grid size-11 cursor-pointer place-items-center rounded-control text-ink-soft transition-colors hover:bg-stone hover:text-ink"
          >
            <Icon aria-hidden strokeWidth={1.5} className="size-4.5" />
          </button>
        ))}
        <span className="ml-auto hidden text-caption text-ink-soft sm:block">{tf.letterHint}</span>
      </div>
      <Textarea
        id={id}
        ref={area}
        value={value}
        maxLength={max}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        onKeyDown={(event) => {
          const key = event.key.toLowerCase();
          if ((event.metaKey || event.ctrlKey) && (key === "b" || key === "i")) {
            event.preventDefault();
            apply(key === "b" ? "**" : "*");
          }
        }}
        onChange={(event) => onChange(event.target.value)}
        className={cn(minHeight, "font-serif text-[1.05rem] leading-relaxed")}
      />
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-caption text-ink-soft">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function LetterForm({ value, onChange, issues }: FormProps<"letter">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-6">
      <MarkupField
        label={tf.letterBody}
        value={value.body}
        max={LETTER_MAX}
        error={issue("config.body")}
        onChange={(body) => onChange({ ...value, body })}
      />
      <DateField label={tf.letterDate} value={value.date} onChange={(date) => onChange({ ...value, date })} />
    </div>
  );
}

export function PhotoForm({ value, onChange, issues }: FormProps<"photo">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-6">
      <Choice
        legend={tf.photoStyle}
        value={value.style}
        onChange={(style) => onChange({ ...value, style })}
        options={PHOTO_STYLES.map((style) => ({ value: style, label: tf.photoStyles[style].label, hint: tf.photoStyles[style].hint }))}
      />
      <TextField
        label={tf.caption}
        hint={tf.optional}
        error={issue("config.caption")}
        value={value.caption}
        max={LIMITS.caption}
        multiline
        serif
        onChange={(caption) => onChange({ ...value, caption })}
      />
      <DateField label={tf.photoDate} value={value.date} onChange={(date) => onChange({ ...value, date })} />
    </div>
  );
}

export function MediaForm({ value, onChange, issues }: FormProps<"media">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-6">
      <Choice
        legend={tf.mediaKind}
        value={value.kind}
        onChange={(kind) => onChange({ ...value, kind })}
        options={[
          { value: "video", label: tf.mediaKinds.video.label, hint: tf.mediaKinds.video.hint },
          { value: "audio", label: tf.mediaKinds.audio.label, hint: tf.mediaKinds.audio.hint },
        ]}
      />
      <TextField
        label={tf.description}
        hint={tf.optional}
        error={issue("config.description")}
        value={value.description}
        max={LIMITS.description}
        multiline
        serif
        onChange={(description) => onChange({ ...value, description })}
      />
    </div>
  );
}

/** A typed question's accepted answers: any one of them counts. */
function AcceptedAnswers({
  answers,
  onChange,
  issues,
  base,
}: {
  answers: string[];
  onChange: (answers: string[]) => void;
  issues: DraftIssues;
  /** Where their problems are keyed ("secret.answers.0.accepted"). */
  base: string;
}) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  const error = issue(base, ...answers.map((_, i) => `${base}.${i}`));
  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-1 text-small text-ink-soft">{tf.answers}</legend>
      {answers.map((answer, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            value={answer}
            maxLength={LIMITS.answer}
            aria-label={interpolate(tf.answer, { n: i + 1 })}
            aria-invalid={issues[`${base}.${i}`] || (issues[base] && !answer.trim()) ? true : undefined}
            onChange={(event) => onChange(answers.map((a, j) => (j === i ? event.target.value : a)))}
          />
          <Button
            type="button"
            size="icon"
            variant="quiet"
            aria-label={interpolate(tf.removeAnswer, { n: i + 1 })}
            disabled={answers.length <= 1}
            onClick={() => onChange(answers.filter((_, j) => j !== i))}
          >
            <Trash2 strokeWidth={1.5} />
          </Button>
        </div>
      ))}
      <p className="text-caption text-ink-soft">{tf.typedHint}</p>
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
      <div>
        <Button
          type="button"
          variant="quiet"
          size="sm"
          disabled={answers.length >= LIMITS.answers}
          onClick={() => onChange([...answers, ""])}
        >
          <Plus aria-hidden strokeWidth={1.5} />
          {tf.addAnswer}
        </Button>
      </div>
    </fieldset>
  );
}

/** A quiz's questions (a quiz's or a lesson's): prompt, kind, options with the right one marked, explanation. */
function QuestionsField({
  name,
  questions,
  onChange,
  issues,
}: {
  /** Keeps each question's radio group apart. */
  name: string;
  questions: QuestionDraft[];
  onChange: (questions: QuestionDraft[]) => void;
  issues: DraftIssues;
}) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const tp = t.surprises.play.quiz;
  const issue = useIssue(issues);
  return (
    <Rows
      legend={tf.questions}
      items={questions}
      onChange={onChange}
      min={1}
      max={LIMITS.questions}
      make={() => newQuestion()}
      addLabel={tf.addQuestion}
      itemLabel={(i) => interpolate(tf.question, { n: i + 1 })}
      error={issue("config.questions")}
    >
      {(question, qi, update) => {
        const base = `config.questions.${qi}`;
        const choices = question.format === "truefalse" ? [tp.true, tp.false] : question.options;
        return (
          <div className="flex flex-col gap-4">
            <TextField
              label={tf.prompt}
              value={question.prompt}
              max={LIMITS.prompt}
              error={issue(`${base}.prompt`)}
              onChange={(prompt) => update({ ...question, prompt })}
            />
            <Choice
              legend={tf.format}
              value={question.format}
              onChange={(format) =>
                update({
                  ...question,
                  format,
                  options: format === "choice" ? (question.options.length >= 2 ? question.options : ["", ""]) : question.options,
                  correct: format === "truefalse" ? Math.min(question.correct, 1) : question.correct,
                })
              }
              options={QUESTION_FORMATS.map((format) => ({ value: format, label: tf.formats[format] }))}
            />
            {question.format === "typed" ? (
              <AcceptedAnswers
                answers={question.accepted}
                onChange={(accepted) => update({ ...question, accepted })}
                issues={issues}
                base={`secret.answers.${qi}.accepted`}
              />
            ) : (
              <fieldset className="flex flex-col gap-2.5">
                <legend className="mb-1 text-small text-ink-soft">{tf.optionsLegend}</legend>
                {choices.map((choice, oi) => (
                  <div key={oi} className="flex items-center gap-3">
                    <input
                      type="radio"
                      name={`${name}-${qi}-correct`}
                      checked={question.correct === oi}
                      onChange={() => update({ ...question, correct: oi })}
                      aria-label={interpolate(tf.markCorrect, { n: oi + 1 })}
                      className="size-4 shrink-0 accent-[var(--color-primary)]"
                    />
                    {question.format === "truefalse" ? (
                      <span className="min-h-11 content-center text-ink">{choice}</span>
                    ) : (
                      <>
                        <Input
                          value={choice}
                          maxLength={LIMITS.option}
                          aria-label={interpolate(tf.option, { n: oi + 1 })}
                          aria-invalid={issues[`${base}.options.${oi}`] ? true : undefined}
                          onChange={(event) =>
                            update({ ...question, options: question.options.map((o, i) => (i === oi ? event.target.value : o)) })
                          }
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="quiet"
                          aria-label={interpolate(tf.removeOption, { n: oi + 1 })}
                          disabled={question.options.length <= 2}
                          onClick={() =>
                            update({
                              ...question,
                              options: question.options.filter((_, i) => i !== oi),
                              correct: question.correct === oi ? 0 : question.correct > oi ? question.correct - 1 : question.correct,
                            })
                          }
                        >
                          <Trash2 strokeWidth={1.5} />
                        </Button>
                      </>
                    )}
                  </div>
                ))}
                <p className="text-caption text-ink-soft">{tf.correctHint}</p>
                {issue(`${base}.options`, ...question.options.map((_, oi) => `${base}.options.${oi}`)) ? (
                  <p role="alert" className="text-caption text-danger">
                    {issue(`${base}.options`, ...question.options.map((_, oi) => `${base}.options.${oi}`))}
                  </p>
                ) : null}
                {question.format === "choice" ? (
                  <div>
                    <Button
                      type="button"
                      variant="quiet"
                      size="sm"
                      disabled={question.options.length >= LIMITS.options}
                      onClick={() => update({ ...question, options: [...question.options, ""] })}
                    >
                      <Plus aria-hidden strokeWidth={1.5} />
                      {tf.addOption}
                    </Button>
                  </div>
                ) : null}
              </fieldset>
            )}
            <TextField
              label={tf.explanation}
              hint={tf.explanationHint}
              value={question.explanation}
              max={LIMITS.explanation}
              multiline
              error={issue(`secret.answers.${qi}.explanation`)}
              onChange={(explanation) => update({ ...question, explanation })}
            />
          </div>
        );
      }}
    </Rows>
  );
}

export function QuizForm({ value, onChange, issues }: FormProps<"quiz">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-7">
      <TextField
        label={tf.intro}
        hint={tf.quizIntroHint}
        value={value.intro}
        max={LIMITS.intro}
        multiline
        serif
        error={issue("config.intro")}
        onChange={(intro) => onChange({ ...value, intro })}
      />
      <QuestionsField name="quiz" questions={value.questions} onChange={(questions) => onChange({ ...value, questions })} issues={issues} />
      <TextField
        label={tf.ending}
        hint={tf.quizEndingHint}
        value={value.ending}
        max={LIMITS.ending}
        multiline
        serif
        error={issue("config.ending")}
        onChange={(ending) => onChange({ ...value, ending })}
      />
    </div>
  );
}

export function PuzzleForm({ value, onChange, issues }: FormProps<"puzzle">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-6">
      <Choice
        legend={tf.difficulty}
        value={value.difficulty}
        onChange={(difficulty) => onChange({ ...value, difficulty })}
        options={PUZZLE_DIFFICULTIES.map((level) => ({ value: level, label: tf.difficulties[level].label, hint: tf.difficulties[level].hint }))}
      />
      <TextField
        label={tf.completionMessage}
        hint={tf.completionHint}
        value={value.message}
        max={LIMITS.ending}
        multiline
        serif
        error={issue("config.message")}
        onChange={(message) => onChange({ ...value, message })}
      />
    </div>
  );
}

export function ScratchForm({ value, onChange, issues }: FormProps<"scratch">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-6">
      <Choice
        legend={tf.scratchContent}
        value={value.content}
        onChange={(content) => onChange({ ...value, content })}
        options={[
          { value: "message", label: tf.scratchContents.message },
          { value: "photo", label: tf.scratchContents.photo },
        ]}
      />
      {value.content === "message" ? (
        <TextField
          label={tf.hiddenMessage}
          value={value.message}
          max={LIMITS.ending}
          multiline
          serif
          error={issue("config.message")}
          onChange={(message) => onChange({ ...value, message })}
        />
      ) : (
        <TextField
          label={tf.caption}
          hint={tf.optional}
          value={value.caption}
          max={LIMITS.caption}
          error={issue("config.caption")}
          onChange={(caption) => onChange({ ...value, caption })}
        />
      )}
    </div>
  );
}

export function WheelForm({ value, onChange, issues }: FormProps<"wheel">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-7">
      <Rows
        legend={tf.segments}
        items={value.segments}
        onChange={(segments) => onChange({ ...value, segments })}
        min={2}
        max={LIMITS.segments}
        make={() => ({ label: "", result: "" })}
        addLabel={tf.addSegment}
        itemLabel={(i) => interpolate(tf.segment, { n: i + 1 })}
        error={issue("config.segments")}
      >
        {(segment, i, update) => (
          <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
            <TextField
              label={tf.segmentLabel}
              value={segment.label}
              max={LIMITS.segmentLabel}
              error={issue(`config.segments.${i}.label`)}
              onChange={(label) => update({ ...segment, label })}
            />
            <TextField
              label={tf.segmentResult}
              value={segment.result}
              max={LIMITS.segmentResult}
              error={issue(`config.segments.${i}.result`)}
              onChange={(result) => update({ ...segment, result })}
            />
          </div>
        )}
      </Rows>
      <TextField
        label={tf.ending}
        hint={tf.optional}
        value={value.ending}
        max={LIMITS.ending}
        multiline
        serif
        error={issue("config.ending")}
        onChange={(ending) => onChange({ ...value, ending })}
      />
    </div>
  );
}

export function MysteryForm({ value, onChange, issues }: FormProps<"mystery">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-7">
      <TextField
        label={tf.intro}
        hint={tf.mysteryIntroHint}
        value={value.intro}
        max={LIMITS.intro}
        multiline
        serif
        error={issue("config.intro")}
        onChange={(intro) => onChange({ ...value, intro })}
      />
      <Rows
        legend={tf.clues}
        items={value.clues}
        onChange={(clues) => onChange({ ...value, clues })}
        min={1}
        max={LIMITS.clues}
        make={() => ({ text: "", hint: "" })}
        addLabel={tf.addClue}
        itemLabel={(i) => interpolate(tf.clue, { n: i + 1 })}
        error={issue("config.clues")}
      >
        {(clue, i, update) => (
          <div className="flex flex-col gap-4">
            <TextField
              label={tf.clueText}
              value={clue.text}
              max={LIMITS.clue}
              multiline
              error={issue(`config.clues.${i}.text`)}
              onChange={(text) => update({ ...clue, text })}
            />
            <TextField
              label={tf.hint}
              hint={tf.hintHint}
              value={clue.hint}
              max={LIMITS.hint}
              error={issue(`config.clues.${i}.hint`)}
              onChange={(hint) => update({ ...clue, hint })}
            />
          </div>
        )}
      </Rows>
      <TextField
        label={tf.question}
        hint={tf.mysteryPromptHint}
        value={value.prompt}
        max={LIMITS.prompt}
        error={issue("config.prompt")}
        placeholder={t.surprises.play.mystery.prompt}
        onChange={(prompt) => onChange({ ...value, prompt })}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 type-label text-ink-soft">{tf.answers}</legend>
        <p className="text-caption text-ink-soft">{tf.answersHint}</p>
        {value.answers.map((answer, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              value={answer}
              maxLength={LIMITS.answer}
              aria-label={interpolate(tf.answer, { n: i + 1 })}
              aria-invalid={issues[`secret.answers.${i}`] ? true : undefined}
              onChange={(event) => onChange({ ...value, answers: value.answers.map((a, j) => (j === i ? event.target.value : a)) })}
            />
            <Button
              type="button"
              size="icon"
              variant="quiet"
              aria-label={interpolate(tf.removeAnswer, { n: i + 1 })}
              disabled={value.answers.length <= 1}
              onClick={() => onChange({ ...value, answers: value.answers.filter((_, j) => j !== i) })}
            >
              <Trash2 strokeWidth={1.5} />
            </Button>
          </div>
        ))}
        {issue("secret.answers", ...value.answers.map((_, i) => `secret.answers.${i}`)) ? (
          <p role="alert" className="text-caption text-danger">
            {issue("secret.answers", ...value.answers.map((_, i) => `secret.answers.${i}`))}
          </p>
        ) : null}
        <div>
          <Button
            type="button"
            variant="quiet"
            size="sm"
            disabled={value.answers.length >= LIMITS.answers}
            onClick={() => onChange({ ...value, answers: [...value.answers, ""] })}
          >
            <Plus aria-hidden strokeWidth={1.5} />
            {tf.addAnswer}
          </Button>
        </div>
        <Check
          label={tf.caseSensitive}
          hint={tf.caseSensitiveHint}
          checked={value.caseSensitive}
          onChange={(caseSensitive) => onChange({ ...value, caseSensitive })}
        />
      </fieldset>
      <TextField
        label={tf.reveal}
        hint={tf.revealHint}
        value={value.reveal}
        max={LIMITS.reveal}
        multiline
        rows={6}
        serif
        error={issue("secret.reveal")}
        onChange={(reveal) => onChange({ ...value, reveal })}
      />
    </div>
  );
}

export function LessonForm({ value, onChange, issues }: FormProps<"lesson">) {
  const { t } = useI18n();
  const tf = t.surprises.editor.forms;
  const issue = useIssue(issues);
  return (
    <div className="flex flex-col gap-7">
      <MarkupField
        label={tf.lessonBody}
        hint={tf.lessonBodyHint}
        value={value.lesson}
        max={LIMITS.lesson}
        error={issue("config.lesson")}
        onChange={(lesson) => onChange({ ...value, lesson })}
      />
      <QuestionsField name="lesson" questions={value.questions} onChange={(questions) => onChange({ ...value, questions })} issues={issues} />
      <MarkupField
        label={tf.closing}
        hint={tf.closingHint}
        value={value.closing}
        max={LIMITS.closing}
        error={issue("config.closing")}
        minHeight="min-h-40"
        onChange={(closing) => onChange({ ...value, closing })}
      />
    </div>
  );
}
