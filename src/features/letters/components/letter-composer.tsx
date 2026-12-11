"use client";

/**
 * Writing a letter: the kind and occasion, the paper itself (title, words,
 * light formatting, signature), an optional translation the author reviews,
 * and when it arrives.
 *
 * - Nothing here decides who may see what: the server works out the status
 *   from the choices (planDelivery) and RLS keeps unpublished and locked
 *   words from the recipient.
 * - A translation is only ever a suggestion until the author saves it with
 *   the letter. If the original changes afterwards, the translation must be
 *   redone, confirmed or removed before saving, so it never says something
 *   the original no longer does.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Bold, Italic, Languages, Quote } from "lucide-react";
import { Byline } from "@/components/brand/partner-ink";
import { Button } from "@/components/ui/button";
import { Field, Label, Textarea } from "@/components/ui/field";
import type { SpacePerson } from "@/features/auth/people";
import { useI18n } from "@/i18n/client";
import { locales, type Locale } from "@/i18n/config";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { saveLetter, suggestLetterTranslation } from "../actions";
import { useTimeZone } from "@/lib/use-time-zone";
import {
  BODY_MAX,
  LETTER_TYPES,
  NOTE_BODY_MAX,
  SCHEDULE_GRACE_MS,
  TITLE_MAX,
  categoriesFor,
  isCategoryFor,
  type LetterType,
} from "../constants";
import { fromLocalInput, toLocalInput } from "../format";
import { toggleQuote, toggleWrap, type Selection } from "../markup";
import { letterPath, lettersPath } from "../paths";
import type { LetterDetail, LettersError } from "../types";

type People = { me: SpacePerson; partner: SpacePerson | null };
type Text = { title: string; body: string };

type DraftTranslation = Text & {
  locale: Locale;
  /** The machine suggestion as it came back, to tell accepted from corrected. */
  suggested: Text | null;
  /** The original this translation matches; null when it no longer does. */
  reviewedFor: Text | null;
};

const selectClass =
  "h-12 w-full cursor-pointer rounded-t-control bg-ivory px-4 text-body text-ink shadow-[inset_0_-1px_0_var(--color-field)] transition-[box-shadow] duration-200 hover:shadow-[inset_0_-1px_0_var(--color-ink-soft)] focus-visible:shadow-[inset_0_-2px_0_var(--color-brand)] focus-visible:outline-none";

export function LetterComposer({
  initial,
  people,
  timeZone: fallbackZone,
}: {
  initial: LetterDetail | null;
  people: People;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tl = t.letters;
  const tc = tl.composer;
  const router = useRouter();
  const timeZone = useTimeZone(fallbackZone);
  const [pending, startTransition] = useTransition();
  const ids = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const arrived = initial?.phase === "open" || initial?.phase === "locked";
  const partnerName = people.partner?.name ?? tl.state.someone;

  const [type, setType] = useState<LetterType>(initial?.type ?? "personalized");
  const [category, setCategory] = useState<string | null>(initial?.category ?? null);
  const [title, setTitle] = useState(initial?.original.title ?? "");
  const [body, setBody] = useState(initial?.original.body ?? "");
  const [sourceLocale, setSourceLocale] = useState<Locale>(initial?.sourceLocale ?? people.me.language ?? locale);
  // A draft keeps its chosen arrival time; one saved for "now" has publish_at ≈ updated_at.
  const [later, setLater] = useState(
    initial?.phase === "scheduled" ||
      (initial?.phase === "draft" && Date.parse(initial.publishAt) > Date.parse(initial.updatedAt) + SCHEDULE_GRACE_MS),
  );
  const [publishAt, setPublishAt] = useState<string | null>(later ? (initial?.publishAt ?? null) : null);
  const [unlockAt, setUnlockAt] = useState<string | null>(initial?.unlockAt ?? null);
  const [translation, setTranslation] = useState<DraftTranslation | null>(() => {
    const saved = initial?.translation;
    if (!saved) return null;
    const text = { title: saved.title, body: saved.body };
    return {
      ...text,
      locale: saved.locale,
      suggested: saved.origin === "machine" ? text : null,
      reviewedFor: saved.current ? initial.original : null,
    };
  });
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState<LettersError | null>(null);

  /* ------------------------------------------------ unsaved changes */

  const snapshot = JSON.stringify({
    type,
    category,
    title,
    body,
    sourceLocale,
    later,
    publishAt,
    unlockAt,
    translation,
  });
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const dirty = snapshot !== savedSnapshot;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /* ------------------------------------------------------ derived */

  const translationStale =
    !!translation &&
    (translation.locale === sourceLocale ||
      !translation.reviewedFor ||
      translation.reviewedFor.title !== title ||
      translation.reviewedFor.body !== body);
  const bodyLimit = type === "note" ? NOTE_BODY_MAX : BODY_MAX;
  const nowInput = useMemo(() => toLocalInput(new Date().toISOString(), timeZone), [timeZone]);
  const primaryLabel = arrived ? tc.saveChanges : later ? tc.schedule : tc.send;

  const chooseType = (next: LetterType) => {
    setType(next);
    if (!isCategoryFor(next, category)) setCategory(null);
  };

  /* --------------------------------------------------- formatting */

  const apply = (change: (sel: Selection) => Selection) => {
    const area = bodyRef.current;
    if (!area) return;
    const next = change({ value: area.value, start: area.selectionStart, end: area.selectionEnd });
    setBody(next.value);
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(next.start, next.end);
    });
  };

  const onBodyKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "b" || key === "i") {
      event.preventDefault();
      apply((sel) => toggleWrap(sel, key === "b" ? "**" : "*"));
    }
  };

  /* -------------------------------------------------- translation */

  const suggest = async () => {
    setSuggesting(true);
    setError(null);
    const result = await suggestLetterTranslation({ title, body });
    setSuggesting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const { sourceLocale: detected, locale: target, title: translatedTitle, body: translatedBody } = result.data;
    setSourceLocale(detected);
    const text = { title: translatedTitle, body: translatedBody };
    setTranslation({ ...text, locale: target, suggested: text, reviewedFor: { title, body } });
  };

  const editTranslation = (patch: Partial<Text>) =>
    setTranslation((current) => (current ? { ...current, ...patch } : current));

  /* --------------------------------------------------------- save */

  const save = (intent: "draft" | "send") => {
    setError(null);
    if (translation && translationStale) {
      setError("translationStale");
      return;
    }
    startTransition(async () => {
      const result = await saveLetter({
        id: initial?.id ?? null,
        intent,
        type,
        category,
        publishAt: later ? publishAt : null,
        unlockAt: type === "scheduled" ? unlockAt : null,
        sourceLocale,
        title,
        body,
        translation: translation
          ? {
              title: translation.title.trim(),
              body: translation.body,
              origin:
                translation.suggested &&
                translation.suggested.title === translation.title &&
                translation.suggested.body === translation.body
                  ? "machine"
                  : "author",
            }
          : null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSavedSnapshot(snapshot);
      const phase = result.data.phase;
      toast(arrived ? tc.saved : phase === "draft" ? tc.savedDraft : phase === "scheduled" ? tc.scheduled : tc.sent);
      router.push(letterPath(locale, result.data.id));
    });
  };

  /* ------------------------------------------------------- render */

  return (
    <form
      className="mx-auto flex w-full max-w-content flex-col gap-12"
      onSubmit={(event) => {
        event.preventDefault();
        save("send");
      }}
    >
      {/* Kind */}
      <fieldset className="flex flex-col gap-4">
        <legend className="type-label text-ink">{tc.kind}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {LETTER_TYPES.map((key) => (
            <label
              key={key}
              className={cn(
                "flex min-h-11 cursor-pointer flex-col gap-1 rounded-control px-4 py-3.5 transition-[background-color,box-shadow] duration-200",
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-[1.5px] has-[:focus-visible]:outline-brand",
                type === key
                  ? "bg-ivory shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
                  : "shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-ivory",
                arrived && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name={`${ids}-type`}
                value={key}
                checked={type === key}
                disabled={arrived}
                onChange={() => chooseType(key)}
                className="sr-only"
              />
              <span className="font-serif text-subheading text-ink">{tl.types[key]}</span>
              <span className="text-caption text-ink-soft">{tl.typeHints[key]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Occasion */}
      <Field label={type === "open_when" ? tc.openWhen : tc.occasion}>
        {(control) => (
          <select
            {...control}
            value={category ?? ""}
            onChange={(event) => setCategory(event.target.value || null)}
            required={type === "open_when"}
            className={selectClass}
          >
            <option value="" disabled={type === "open_when"}>
              {type === "open_when" ? tc.openWhenChoose : tc.occasionNone}
            </option>
            {categoriesFor(type).map((key) => (
              <option key={key} value={key}>
                {tl.categories[key]}
              </option>
            ))}
          </select>
        )}
      </Field>

      {/* The paper */}
      <div className="flex flex-col gap-6 rounded-media bg-ivory px-5 py-8 shadow-[inset_0_0_0_1px_var(--color-line)] sm:px-10 sm:py-12">
        <p className="font-serif text-subheading text-ink-soft italic">{interpolate(tc.to, { name: partnerName })}</p>

        <div className="flex flex-col gap-2">
          <Label htmlFor={`${ids}-title`} className="sr-only">
            {tc.titleLabel}
          </Label>
          <input
            id={`${ids}-title`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={TITLE_MAX}
            placeholder={tc.titlePlaceholder}
            lang={sourceLocale}
            className="w-full bg-transparent type-title text-ink placeholder:text-ink-soft/60 focus-visible:outline-none"
          />
        </div>

        <div className="flex flex-col gap-3">
          <div role="toolbar" aria-label={tc.formatting} className="flex items-center gap-1 border-b border-line pb-2">
            {(
              [
                { label: tc.bold, icon: Bold, run: (sel: Selection) => toggleWrap(sel, "**") },
                { label: tc.italic, icon: Italic, run: (sel: Selection) => toggleWrap(sel, "*") },
                { label: tc.quote, icon: Quote, run: toggleQuote },
              ] as const
            ).map(({ label, icon: Icon, run }) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                title={label}
                // Keep the text selection while clicking.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => apply(run)}
                className="grid size-11 cursor-pointer place-items-center rounded-control text-ink-soft transition-colors duration-200 hover:bg-stone hover:text-ink"
              >
                <Icon aria-hidden strokeWidth={1.5} className="size-4.5" />
              </button>
            ))}
            <span className="ml-auto hidden text-caption text-ink-soft sm:block">{tc.formattingHint}</span>
          </div>
          <Label htmlFor={`${ids}-body`} className="sr-only">
            {tc.bodyLabel}
          </Label>
          <textarea
            id={`${ids}-body`}
            ref={bodyRef}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={onBodyKeyDown}
            maxLength={bodyLimit}
            placeholder={tc.bodyPlaceholder}
            lang={sourceLocale}
            aria-describedby={`${ids}-body-hint`}
            className={cn(
              "w-full resize-y bg-transparent type-letter text-ink [field-sizing:content] placeholder:text-ink-soft/60 focus-visible:outline-none",
              type === "note" ? "min-h-40" : "min-h-80",
            )}
          />
          <p id={`${ids}-body-hint`} className="text-caption text-ink-soft sm:sr-only">
            {type === "note"
              ? interpolate(tc.noteLimit, { count: body.length, max: NOTE_BODY_MAX })
              : tc.formattingHint}
          </p>
          {type === "note" ? (
            <p className="hidden text-caption text-ink-soft numerals-tabular sm:block" aria-hidden>
              {interpolate(tc.noteLimit, { count: body.length, max: NOTE_BODY_MAX })}
            </p>
          ) : null}
        </div>

        {people.me.name ? (
          <p className="pt-2">
            <Byline ink={people.me.ink} signature>
              {people.me.name}
            </Byline>
          </p>
        ) : null}
      </div>

      {/* Language and translation */}
      <section className="flex flex-col gap-6" aria-labelledby={`${ids}-translation`}>
        <Field label={tc.language} className="max-w-xs">
          {(control) => (
            <select
              {...control}
              value={sourceLocale}
              onChange={(event) => setSourceLocale(event.target.value as Locale)}
              className={selectClass}
            >
              {locales.map((key) => (
                <option key={key} value={key}>
                  {tc.languages[key]}
                </option>
              ))}
            </select>
          )}
        </Field>

        {people.partner ? (
          <div className="flex flex-col gap-5">
            <h2 id={`${ids}-translation`} className="type-heading text-ink">
              {interpolate(tl.reader.translationFor, { name: partnerName })}
            </h2>
            {!translation ? (
              <div className="flex max-w-measure flex-col items-start gap-4">
                <p className="text-ink-soft">
                  {people.partner.language
                    ? `${interpolate(tl.translation.partnerReads[people.partner.language], { name: partnerName })} `
                    : ""}
                  {interpolate(tl.translation.offer, { name: partnerName })}
                </p>
                <Button
                  type="button"
                  variant={people.partner.language && people.partner.language !== sourceLocale ? "secondary" : "quiet"}
                  onClick={suggest}
                  disabled={suggesting || !body.trim()}
                  aria-busy={suggesting}
                >
                  <Languages aria-hidden strokeWidth={1.5} />
                  {suggesting ? tl.translation.suggesting : tl.translation.suggest}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                <p className="max-w-measure text-small text-ink-soft">{tl.translation.review}</p>
                {translationStale ? (
                  <div
                    role="status"
                    className="flex max-w-measure flex-col items-start gap-3 border-l-2 border-gold pl-4"
                  >
                    <p className="text-small text-ink">{tl.translation.stale}</p>
                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={suggest}
                        disabled={suggesting}
                        aria-busy={suggesting}
                      >
                        {suggesting ? tl.translation.suggesting : tl.translation.redo}
                      </Button>
                      {translation.locale !== sourceLocale ? (
                        <Button
                          type="button"
                          variant="quiet"
                          size="sm"
                          onClick={() => setTranslation({ ...translation, reviewedFor: { title, body } })}
                        >
                          {tl.translation.keep}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {title || translation.title ? (
                  <Field label={tl.translation.titleLabel}>
                    {(control) => (
                      <input
                        {...control}
                        value={translation.title}
                        onChange={(event) => editTranslation({ title: event.target.value })}
                        maxLength={TITLE_MAX}
                        lang={translation.locale}
                        className="h-12 w-full rounded-t-control bg-ivory px-4 font-serif text-subheading text-ink shadow-[inset_0_-1px_0_var(--color-field)] focus-visible:shadow-[inset_0_-2px_0_var(--color-brand)] focus-visible:outline-none"
                      />
                    )}
                  </Field>
                ) : null}
                <Field label={tl.translation.bodyLabel}>
                  {(control) => (
                    <Textarea
                      {...control}
                      value={translation.body}
                      onChange={(event) => editTranslation({ body: event.target.value })}
                      maxLength={bodyLimit}
                      lang={translation.locale}
                      className="min-h-64 type-letter [field-sizing:content]"
                    />
                  )}
                </Field>
                <Button type="button" variant="quiet" className="self-start" onClick={() => setTranslation(null)}>
                  {tl.translation.remove}
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Delivery */}
      <fieldset className="flex flex-col gap-5">
        <legend className="type-heading text-ink">{tc.delivery}</legend>
        {arrived ? (
          <p className="max-w-measure text-ink-soft">{interpolate(tc.arrivedNote, { name: partnerName })}</p>
        ) : (
          <>
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-8">
              {(
                [
                  { value: false, label: tc.deliverNow },
                  { value: true, label: tc.deliverLater },
                ] as const
              ).map((option) => (
                <label key={String(option.value)} className="flex min-h-11 cursor-pointer items-center gap-3 text-ink">
                  <input
                    type="radio"
                    name={`${ids}-when`}
                    checked={later === option.value}
                    onChange={() => setLater(option.value)}
                    className="size-4 accent-[var(--color-primary)]"
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {later ? (
              <Field
                label={tc.deliverAt}
                hint={interpolate(tc.deliverHint, { name: partnerName })}
                className="max-w-xs"
              >
                {(control) => (
                  <input
                    {...control}
                    type="datetime-local"
                    required
                    min={nowInput}
                    value={toLocalInput(publishAt, timeZone)}
                    onChange={(event) => setPublishAt(fromLocalInput(event.target.value))}
                    className="h-12 w-full rounded-t-control bg-ivory px-4 text-body text-ink shadow-[inset_0_-1px_0_var(--color-field)] focus-visible:shadow-[inset_0_-2px_0_var(--color-brand)] focus-visible:outline-none"
                  />
                )}
              </Field>
            ) : null}
          </>
        )}
        {type === "scheduled" && initial?.phase !== "open" ? (
          <Field label={tc.unlockAt} hint={interpolate(tc.unlockHint, { name: partnerName })} className="max-w-xs">
            {(control) => (
              <input
                {...control}
                type="datetime-local"
                required
                min={nowInput}
                value={toLocalInput(unlockAt, timeZone)}
                onChange={(event) => setUnlockAt(fromLocalInput(event.target.value))}
                className="h-12 w-full rounded-t-control bg-ivory px-4 text-body text-ink shadow-[inset_0_-1px_0_var(--color-field)] focus-visible:shadow-[inset_0_-2px_0_var(--color-brand)] focus-visible:outline-none"
              />
            )}
          </Field>
        ) : null}
      </fieldset>

      {/* Actions */}
      <div className="flex flex-col gap-4 border-t border-line pt-8">
        {error ? (
          <p role="alert" className="max-w-measure text-small text-danger">
            {tl.errors[error]}
          </p>
        ) : dirty && initial ? (
          <p className="text-caption text-ink-soft">{tc.unsaved}</p>
        ) : null}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
          <Button asChild variant="quiet">
            <Link href={initial ? letterPath(locale, initial.id) : lettersPath(locale)}>{tc.cancel}</Link>
          </Button>
          {!arrived ? (
            <Button type="button" variant="secondary" onClick={() => save("draft")} disabled={pending}>
              {tc.saveDraft}
            </Button>
          ) : null}
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? tc.saving : primaryLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
