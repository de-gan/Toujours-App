"use client";

/**
 * Edit and delete a memory. Shown only to the person who added it; the
 * server actions and RLS enforce the same rule.
 */
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { deleteMemory, updateMemory } from "../actions";
import { memoryDay } from "../client/format";
import { memoryDetailsSchema } from "../schemas";
import type { AlbumView, MemoryView } from "../types";

type FieldErrors = Partial<Record<"title" | "caption" | "eventDate", string>>;

function todayLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Album checkboxes, shared by the edit dialog and the upload page. */
export function AlbumChoices({
  albums,
  selected,
  onChange,
  legend,
  disabled,
}: {
  albums: readonly Pick<AlbumView, "id" | "title">[];
  selected: readonly string[];
  onChange: (ids: string[]) => void;
  legend: string;
  disabled?: boolean;
}) {
  if (albums.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="type-label mb-3 text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {albums.map((album) => {
          const checked = selected.includes(album.id);
          return (
            <label
              key={album.id}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control bg-ivory px-3.5 text-small text-ink shadow-[inset_0_0_0_1px_var(--color-stone)] has-checked:shadow-[inset_0_0_0_1.5px_var(--color-brand)] has-focus-visible:outline-1.5 has-focus-visible:outline-brand"
            >
              <input
                type="checkbox"
                className="size-4 accent-(--color-brand)"
                checked={checked}
                onChange={() =>
                  onChange(checked ? selected.filter((id) => id !== album.id) : [...selected, album.id])
                }
              />
              {album.title}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function MemoryEditDialog({
  memory,
  albums,
  open,
  onOpenChange,
  onSaved,
}: {
  memory: MemoryView;
  albums: readonly AlbumView[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (memory: MemoryView) => void;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState(memory.title ?? "");
  const [eventDate, setEventDate] = useState(memoryDay(memory));
  const [caption, setCaption] = useState(memory.caption ?? "");
  const [albumIds, setAlbumIds] = useState<string[]>(memory.albumIds);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const errorText = (code?: string) =>
    code ? (t.memories.errors[code as keyof typeof t.memories.errors] ?? t.memories.errors.invalidInput) : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const details = { title, caption, eventDate };
    const parsed = memoryDetailsSchema.safeParse(details);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof FieldErrors] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setFailure(null);
    startTransition(async () => {
      const result = await updateMemory({ id: memory.id, details, albumIds });
      if (!result.ok) {
        setFailure(t.memories.errors[result.error]);
        return;
      }
      toast(t.memories.edit.saved);
      onSaved(result.data);
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.memories.edit.title}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          <Field label={t.memories.edit.titleLabel} error={errorText(errors.title)}>
            {(control) => <Input {...control} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}
          </Field>
          <Field label={t.memories.edit.date} error={errorText(errors.eventDate)}>
            {(control) => (
              <Input
                {...control}
                type="date"
                required
                max={todayLocal()}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
            )}
          </Field>
          <Field label={t.memories.edit.caption} hint={t.memories.edit.captionHint} error={errorText(errors.caption)}>
            {(control) => (
              <Textarea {...control} rows={3} maxLength={2000} value={caption} onChange={(e) => setCaption(e.target.value)} />
            )}
          </Field>
          <AlbumChoices albums={albums} selected={albumIds} onChange={setAlbumIds} legend={t.memories.edit.albums} />
          {failure ? (
            <p role="alert" className="text-small text-danger">
              {failure}
            </p>
          ) : null}
          <DialogActions>
            <Button type="button" variant="quiet" onClick={() => onOpenChange(false)}>
              {t.memories.edit.cancel}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? t.memories.edit.saving : t.memories.edit.save}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MemoryDeleteDialog({
  memory,
  open,
  onOpenChange,
  onDeleted,
}: {
  memory: MemoryView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const { t } = useI18n();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | null>(null);

  const confirm = () => {
    setFailure(null);
    startTransition(async () => {
      const result = await deleteMemory(memory.id);
      if (!result.ok && result.error !== "notFound") {
        setFailure(t.memories.errors[result.error]);
        return;
      }
      toast(t.memories.delete.done);
      onOpenChange(false);
      onDeleted(memory.id);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.memories.delete.title} description={t.memories.delete.body}>
        {failure ? (
          <p role="alert" className="text-small text-danger">
            {failure}
          </p>
        ) : null}
        <DialogActions>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            {t.memories.delete.cancel}
          </Button>
          <Button variant="danger" onClick={confirm} disabled={pending}>
            {pending ? t.memories.delete.deleting : t.memories.delete.confirm}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
