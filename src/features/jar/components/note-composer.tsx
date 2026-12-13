"use client";

/**
 * Writing a note for my partner's jar, or changing one still waiting there.
 * A title is optional; the paper is chosen from swatches. Saving folds the
 * note straight into the jar (the page plays the drop).
 */
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { editNote, leaveNote } from "../actions";
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, PAPERS, type Paper } from "../constants";
import type { JarNote } from "../types";
import { PAPER, PAPER_INK } from "./paper";

export function NoteComposer({
  open,
  onOpenChange,
  partnerName,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partnerName: string;
  /** A note to change; null to write a new one. */
  editing: JarNote | null;
  onSaved: (note: JarNote, isNew: boolean) => void;
}) {
  const { t } = useI18n();
  const tj = t.jar;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={editing ? tj.composer.editTitle : interpolate(tj.composer.title, { name: partnerName })}
        description={editing ? undefined : interpolate(tj.composer.description, { name: partnerName })}
      >
        {/* Keyed so each opening starts from the note (or a blank page). */}
        <ComposerForm
          key={editing?.id ?? "new"}
          partnerName={partnerName}
          editing={editing}
          onCancel={() => onOpenChange(false)}
          onSaved={(note, isNew) => {
            onOpenChange(false);
            onSaved(note, isNew);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ComposerForm({
  partnerName,
  editing,
  onCancel,
  onSaved,
}: {
  partnerName: string;
  editing: JarNote | null;
  onCancel: () => void;
  onSaved: (note: JarNote, isNew: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const tj = t.jar;
  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? "");
  const [paper, setPaper] = useState<Paper>(() => editing?.paper ?? PAPERS[Math.floor(Math.random() * PAPERS.length)]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const left = NOTE_BODY_MAX - body.length;

  const submit = () => {
    if (!body.trim()) {
      setError(tj.errors.invalidInput);
      return;
    }
    setError(null);
    startTransition(async () => {
      const input = { title, body, paper };
      const result = editing ? await editNote({ ...input, id: editing.id }) : await leaveNote(input);
      if (!result.ok) {
        const message = interpolate(tj.errors[result.error], { name: partnerName });
        if (result.error === "invalidInput") setError(message);
        else toast.error(message);
        return;
      }
      onSaved(result.data, !editing);
    });
  };

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Field label={tj.composer.titleLabel} hint={tj.composer.titleHint}>
        {(control) => (
          <Input
            {...control}
            value={title}
            maxLength={NOTE_TITLE_MAX}
            onChange={(event) => setTitle(event.target.value)}
            autoComplete="off"
          />
        )}
      </Field>

      <Field
        label={tj.composer.bodyLabel}
        error={error}
        hint={left < 200 ? plural(tj.composer.remaining, Math.max(0, left), locale) : undefined}
      >
        {(control) => (
          <Textarea
            {...control}
            value={body}
            maxLength={NOTE_BODY_MAX}
            onChange={(event) => setBody(event.target.value)}
            placeholder={interpolate(tj.composer.bodyPlaceholder, { name: partnerName })}
            required
            rows={6}
            className="min-h-44 font-serif text-[1.0625rem]"
            style={{ backgroundColor: PAPER[paper].fill, color: PAPER_INK }}
          />
        )}
      </Field>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 type-label text-ink">{tj.composer.paper}</legend>
        <div role="radiogroup" aria-label={tj.composer.paper} className="flex flex-wrap gap-2.5">
          {PAPERS.map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={paper === key}
              aria-label={tj.papers[key]}
              title={tj.papers[key]}
              onClick={() => setPaper(key)}
              className={cn(
                "grid size-11 cursor-pointer place-items-center rounded-full transition-shadow duration-200",
                paper === key ? "shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-brand)]" : "hover:shadow-[0_0_0_2px_var(--color-paper),0_0_0_3px_var(--color-stone)]",
              )}
            >
              <span
                aria-hidden
                className="size-8 rounded-full"
                style={{ backgroundColor: PAPER[key].fill, boxShadow: `inset 0 0 0 1px ${PAPER[key].shade}` }}
              />
            </button>
          ))}
        </div>
      </fieldset>

      <DialogActions>
        <Button type="button" variant="quiet" onClick={onCancel} disabled={pending}>
          {tj.composer.cancel}
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? tj.composer.saving : editing ? tj.composer.save : tj.composer.submit}
        </Button>
      </DialogActions>
    </form>
  );
}
