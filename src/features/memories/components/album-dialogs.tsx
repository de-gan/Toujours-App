"use client";

/**
 * Album management. Both members may create and edit albums, choose covers
 * and add or remove memories; only the creator or the space owner may delete
 * one (the delete policy). Each action re-checks this on the server.
 */
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { MediaImage } from "@/components/media/media-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { addToAlbum, createAlbum, deleteAlbum, loadMemories, setAlbumCover, updateAlbum } from "../actions";
import { albumPath, memoriesPath } from "../paths";
import { albumDetailsSchema } from "../schemas";
import type { AlbumView, MemoryView } from "../types";
import { tileSource, useMemoryLabel } from "./memory-tile";

export function AlbumFormDialog({
  album,
  open,
  onOpenChange,
}: {
  /** Omit to create a new album. */
  album?: Pick<AlbumView, "id" | "title" | "description">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [title, setTitle] = useState(album?.title ?? "");
  const [description, setDescription] = useState(album?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = albumDetailsSchema.safeParse({ title, description });
    if (!parsed.success) {
      const code = parsed.error.issues[0]?.message as keyof typeof t.memories.errors;
      setError(t.memories.errors[code] ?? t.memories.errors.invalidInput);
      return;
    }
    setError(null);
    setFailure(null);
    startTransition(async () => {
      if (album) {
        const result = await updateAlbum(album.id, { title, description });
        if (!result.ok) return setFailure(t.memories.errors[result.error]);
        toast(t.memories.album.saved);
        onOpenChange(false);
        router.refresh();
      } else {
        const result = await createAlbum({ title, description });
        if (!result.ok) return setFailure(t.memories.errors[result.error]);
        toast(t.memories.album.created);
        onOpenChange(false);
        router.push(albumPath(locale, result.data.id));
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={album ? t.memories.album.editTitle : t.memories.album.createTitle}>
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          <Field label={t.memories.album.title} error={error ?? undefined}>
            {(control) => (
              <Input {...control} value={title} maxLength={80} required autoFocus onChange={(e) => setTitle(e.target.value)} />
            )}
          </Field>
          <Field label={t.memories.album.description}>
            {(control) => (
              <Textarea {...control} rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
            )}
          </Field>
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
              {pending ? t.memories.edit.saving : album ? t.memories.album.save : t.memories.album.create}
            </Button>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A selectable thumbnail, for the cover and add-memories pickers. */
function PickTile({
  memory,
  selected,
  disabled,
  note,
  onToggle,
  role = "checkbox",
}: {
  memory: MemoryView;
  selected: boolean;
  disabled?: boolean;
  note?: string;
  onToggle: () => void;
  role?: "checkbox" | "radio";
}) {
  const labelOf = useMemoryLabel();
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      aria-disabled={disabled}
      aria-label={note ? `${labelOf(memory)} (${note})` : labelOf(memory)}
      onClick={() => !disabled && onToggle()}
      className={cn(
        "relative block cursor-pointer rounded-media outline-offset-2",
        disabled && "cursor-default opacity-45",
        selected && "outline-2 outline-brand",
      )}
    >
      <MediaImage media={tileSource(memory, "")} ratio="square" fit="contain" sizes="30vw" />
      {selected ? (
        <span aria-hidden className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-primary text-on-primary">
          <Check strokeWidth={2.5} className="size-3.5" />
        </span>
      ) : null}
    </button>
  );
}

export function AlbumCoverDialog({
  album,
  memories,
  open,
  onOpenChange,
}: {
  album: AlbumView;
  memories: readonly MemoryView[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [choice, setChoice] = useState<string | null>(album.coverMediaId);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const result = await setAlbumCover(album.id, choice);
      if (!result.ok) return setFailure(t.memories.errors[result.error]);
      toast(t.memories.album.coverSaved);
      onOpenChange(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.memories.album.coverTitle} description={t.memories.album.coverBody} className="sm:w-[min(44rem,calc(100vw-3rem))]">
        <div role="radiogroup" aria-label={t.memories.album.coverTitle} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {memories.map((memory) => (
            <PickTile
              key={memory.id}
              role="radio"
              memory={memory}
              selected={choice === memory.mediaId}
              onToggle={() => setChoice(memory.mediaId)}
            />
          ))}
        </div>
        {failure ? (
          <p role="alert" className="text-small text-danger">
            {failure}
          </p>
        ) : null}
        <DialogActions>
          <Button variant="quiet" onClick={() => setChoice(null)} disabled={choice === null}>
            {t.memories.album.coverNone}
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending ? t.memories.edit.saving : t.memories.album.save}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

export function AlbumAddDialog({
  album,
  open,
  onOpenChange,
  onAdded,
}: {
  album: AlbumView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: () => void;
}) {
  const { locale, t } = useI18n();
  const [items, setItems] = useState<MemoryView[]>([]);
  const [next, setNext] = useState<number | null>(0);
  const [loading, setLoading] = useState(open);
  const [selected, setSelected] = useState<string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const apply = useCallback(
    (offset: number, result: Awaited<ReturnType<typeof loadMemories>>) => {
      setLoading(false);
      if (!result.ok) return setFailure(t.memories.errors[result.error]);
      setItems((previous) => (offset === 0 ? result.data.items : [...previous, ...result.data.items]));
      setNext(result.data.nextOffset);
    },
    [t],
  );

  const load = async (offset: number) => {
    setLoading(true);
    apply(offset, await loadMemories({ order: "newest", offset, albumId: null }));
  };

  // The dialog is remounted for each opening, so this runs once per opening.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadMemories({ order: "newest", offset: 0, albumId: null }).then((result) => {
      if (!cancelled) apply(0, result);
    });
    return () => {
      cancelled = true;
    };
  }, [open, apply]);

  const add = () =>
    startTransition(async () => {
      const result = await addToAlbum(album.id, selected);
      if (!result.ok) return setFailure(t.memories.errors[result.error]);
      toast(t.memories.album.added);
      setSelected([]);
      onOpenChange(false);
      onAdded();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.memories.album.addTitle} description={t.memories.album.addBody} className="sm:w-[min(44rem,calc(100vw-3rem))]">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.map((memory) => {
            const already = memory.albumIds.includes(album.id);
            const checked = already || selected.includes(memory.id);
            return (
              <PickTile
                key={memory.id}
                memory={memory}
                selected={checked}
                disabled={already}
                note={already ? t.memories.album.inAlbum : undefined}
                onToggle={() =>
                  setSelected((value) => (value.includes(memory.id) ? value.filter((id) => id !== memory.id) : [...value, memory.id]))
                }
              />
            );
          })}
        </div>
        {loading ? <p className="text-small text-ink-soft">{t.memories.loading}</p> : null}
        {!loading && next !== null && items.length > 0 ? (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => void load(next)}>
            {t.memories.loadMore}
          </Button>
        ) : null}
        {failure ? (
          <p role="alert" className="text-small text-danger">
            {failure}
          </p>
        ) : null}
        <DialogActions>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            {t.memories.edit.cancel}
          </Button>
          <Button onClick={add} disabled={pending || selected.length === 0}>
            {plural(t.memories.album.addConfirm, selected.length, locale)}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

export function AlbumDeleteDialog({
  album,
  open,
  onOpenChange,
}: {
  album: AlbumView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      const result = await deleteAlbum(album.id);
      if (!result.ok) return setFailure(t.memories.errors[result.error]);
      toast(t.memories.album.deleted);
      onOpenChange(false);
      router.push(memoriesPath(locale));
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.memories.album.deleteTitle} description={t.memories.album.deleteBody}>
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
            {t.memories.album.delete}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
