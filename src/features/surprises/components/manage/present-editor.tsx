"use client";

/**
 * Preparing one present: how it looks under the tree (paper, tag), when it
 * appears and when it can be opened, what it holds, and a preview of the
 * opening exactly as the partner will see it.
 *
 * Photos and videos go from the browser to the owner's own folder, then the
 * server verifies them and records them as hidden media, readable by the
 * partner only once this present is open.
 */
import { ArrowDown, ArrowUp, ArrowLeft, Film, ImagePlus, NotebookPen, Sparkles, StickyNote } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Section } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { fromLocalInput, toLocalInput } from "@/features/letters/format";
import { prepareFile } from "@/features/memories/client/prepare";
import { removeObjects, uploadObject } from "@/features/memories/client/upload";
import { derivativePath, extensionFor, type DerivativeVariant } from "@/features/memories/constants";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { cn } from "@/lib/utils";
import {
  addMediaItem,
  addTextItem,
  deleteItem,
  deletePresent,
  moveItem,
  updatePresent,
  updateTextItem,
} from "../../actions";
import {
  LABEL_MAX,
  LABEL_SUGGESTIONS,
  LETTER_MAX,
  MAX_ITEMS,
  NOTE_MAX,
  TITLE_MAX,
  type ContentKind,
  type Occasion,
} from "../../constants";
import { managePath } from "../../paths";
import { THEME_WRAPPINGS } from "../../themes/catalog";
import { getTheme } from "../../themes/registry";
import type { ActionResult, PresentDraft, PresentView } from "../../types";
import { PresentReveal } from "../present-reveal";
import { Choice } from "@/components/ui/choice";

type TextEdit = { id: string | null; kind: "note" | "letter"; text: string };

const ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif,video/mp4,video/quicktime,video/webm";

export function PresentEditor({
  present,
  occasion,
  spaceId,
  userId,
  partnerName,
  checkedAt,
  timeZone: fallbackZone,
}: {
  present: PresentDraft;
  occasion: Occasion;
  /** From the verified session; Storage policies reject any other folder anyway. */
  spaceId: string;
  userId: string;
  partnerName: string;
  checkedAt: number;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const te = t.surprises.editor;
  const router = useRouter();
  const timeZone = useTimeZone(fallbackZone);
  const theme = getTheme(occasion);
  const wrappings = THEME_WRAPPINGS[occasion] ?? [];
  const [pending, startTransition] = useTransition();

  const [title, setTitle] = useState(present.title);
  const [label, setLabel] = useState(present.label ?? "");
  const [wrapping, setWrapping] = useState(present.wrapping ?? wrappings[0] ?? "");
  const [ready, setReady] = useState(present.status === "published");
  const [appearAt, setAppearAt] = useState<string | null>(
    Date.parse(present.publishAt) > checkedAt ? present.publishAt : null,
  );
  const [unlockAt, setUnlockAt] = useState<string | null>(present.revealAt);
  const [titleError, setTitleError] = useState(false);
  const [timingError, setTimingError] = useState(false);

  const [editing, setEditing] = useState<TextEdit | null>(null);
  const [textError, setTextError] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [uploads, setUploads] = useState<{ name: string; progress: number; failed: boolean }[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploading = uploads.some((upload) => !upload.failed && upload.progress < 100);

  const run = <T,>(action: () => Promise<ActionResult<T>>, onDone?: () => void) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(t.surprises.errors[result.error]);
        return;
      }
      onDone?.();
      router.refresh();
    });

  const saveDetails = () => {
    if (!title.trim()) {
      setTitleError(true);
      return;
    }
    if (appearAt && unlockAt && Date.parse(unlockAt) < Date.parse(appearAt)) {
      setTimingError(true);
      return;
    }
    run(
      () => updatePresent({ id: present.id, title, label, wrapping, ready, appearAt, unlockAt }),
      () => toast(te.saved),
    );
  };

  const saveText = () => {
    if (!editing) return;
    if (!editing.text.trim()) {
      setTextError(true);
      return;
    }
    const input = { kind: editing.kind, text: editing.text };
    run(
      () => (editing.id ? updateTextItem(editing.id, input) : addTextItem(present.id, input)),
      () => setEditing(null),
    );
  };

  const upload = async (files: FileList) => {
    const list = Array.from(files).slice(0, Math.max(0, MAX_ITEMS - present.items.length));
    setUploads(list.map((file) => ({ name: file.name, progress: 0, failed: false })));
    const mark = (index: number, patch: Partial<{ progress: number; failed: boolean }>) =>
      setUploads((current) => current.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));

    let saved = 0;
    for (const [index, file] of list.entries()) {
      const prepared = await prepareFile(file);
      if (!prepared.ok) {
        mark(index, { failed: true });
        toast.error(`${file.name}: ${t.memories.upload.errors[prepared.error]}`);
        continue;
      }
      const media = prepared.value;
      const path = `${spaceId}/${userId}/${crypto.randomUUID()}.${extensionFor(media.mime)}`;
      const sent: string[] = [];
      try {
        await uploadObject(path, media.file, media.mime, (fraction) =>
          mark(index, { progress: Math.round(fraction * 90) }),
        );
        sent.push(path);
        const entries = Object.entries(media.derivatives) as [DerivativeVariant, { blob: Blob; ext: "webp" | "jpg" }][];
        for (const [variant, derivative] of entries) {
          const target = derivativePath(path, variant, derivative.ext);
          await uploadObject(target, derivative.blob, derivative.ext === "webp" ? "image/webp" : "image/jpeg");
          sent.push(target);
        }
      } catch {
        await removeObjects(sent);
        mark(index, { failed: true });
        toast.error(`${file.name}: ${t.memories.upload.errors.network}`);
        continue;
      }
      const result = await addMediaItem({
        presentId: present.id,
        path,
        kind: media.isVideo ? "video" : "photo",
        derivatives: Object.fromEntries(Object.entries(media.derivatives).map(([variant, d]) => [variant, d.ext])),
        metadata: { width: media.width, height: media.height, duration: media.duration },
      }).catch(() => null);
      if (!result?.ok) {
        if (result) await removeObjects(sent);
        mark(index, { failed: true });
        toast.error(`${file.name}: ${t.surprises.errors[result?.error ?? "failed"]}`);
        continue;
      }
      mark(index, { progress: 100 });
      saved++;
    }
    if (saved > 0) router.refresh();
    setUploads((current) => current.filter((entry) => entry.failed));
  };

  const previewView: PresentView = {
    id: present.id,
    label: label || null,
    wrapping,
    position: present.position,
    revealAt: null,
    contents: { title, items: present.items },
    openedAt: null,
  };

  const kindLabel = (kind: ContentKind) => te.kinds[kind];
  const icon = { note: StickyNote, letter: NotebookPen, photo: ImagePlus, video: Film } as const;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Button asChild variant="quiet" size="sm">
          <Link href={managePath(locale)}>
            <ArrowLeft aria-hidden strokeWidth={1.5} />
            {te.back}
          </Link>
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setPreviewing(true)} disabled={!theme}>
          <Sparkles aria-hidden strokeWidth={1.5} />
          {interpolate(te.preview, { name: partnerName })}
        </Button>
      </div>

      {/* How it looks, and the details. */}
      <Section aria-labelledby="present-details" className="mt-10 grid gap-10 md:grid-cols-[14rem_1fr] md:gap-14">
        <div className="flex flex-col items-center gap-3 self-start rounded-media bg-[#2a1b13] px-6 pt-10 pb-6">
          {theme ? (
            <theme.Swatch wrapping={wrapping} className="w-36 drop-shadow-[0_10px_10px_rgb(0_0_0/0.5)]" />
          ) : null}
          <p className="min-h-6 max-w-full truncate font-serif text-[#f3ead8] italic">{label || " "}</p>
        </div>

        <form
          className="flex flex-col gap-7"
          onSubmit={(event) => {
            event.preventDefault();
            saveDetails();
          }}
        >
          <h2 id="present-details" className="sr-only">
            {te.detailsTitle}
          </h2>
          <Field
            label={te.titleLabel}
            hint={te.titleHint}
            error={titleError ? t.surprises.errors.titleRequired : undefined}
          >
            {(control) => (
              <Input
                {...control}
                value={title}
                maxLength={TITLE_MAX}
                onChange={(event) => {
                  setTitleError(false);
                  setTitle(event.target.value);
                }}
              />
            )}
          </Field>

          <div className="flex flex-col gap-3">
            <Field label={te.tagLabel} hint={te.tagHint}>
              {(control) => (
                <Input
                  {...control}
                  value={label}
                  maxLength={LABEL_MAX}
                  onChange={(event) => setLabel(event.target.value)}
                />
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              {LABEL_SUGGESTIONS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLabel(t.surprises.labels[key])}
                  className="min-h-9 rounded-full px-3 text-small text-ink-soft ring-1 ring-line transition-colors hover:text-ink hover:ring-ink-soft focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
                >
                  {t.surprises.labels[key]}
                </button>
              ))}
            </div>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 type-label text-ink-soft">{te.wrappingLabel}</legend>
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-8 md:grid-cols-4 lg:grid-cols-8">
              {wrappings.map((key) => (
                <label
                  key={key}
                  className={cn(
                    "flex cursor-pointer items-center justify-center rounded-media bg-[#2a1b13] p-2 ring-offset-2 ring-offset-paper transition-shadow has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand",
                    wrapping === key && "ring-2 ring-[#c9a45c]",
                  )}
                >
                  <input
                    type="radio"
                    name="wrapping"
                    value={key}
                    checked={wrapping === key}
                    onChange={() => setWrapping(key)}
                    className="sr-only"
                    aria-label={te.wrappings[key as keyof typeof te.wrappings] ?? key}
                  />
                  {theme ? <theme.Swatch wrapping={key} className="w-full" /> : null}
                </label>
              ))}
            </div>
          </fieldset>

          <Choice
            legend={interpolate(te.visibility, { name: partnerName })}
            value={ready ? "ready" : "draft"}
            onChange={(value) => setReady(value === "ready")}
            options={[
              { value: "draft", label: te.draft, hint: interpolate(te.draftHint, { name: partnerName }) },
              { value: "ready", label: te.ready, hint: interpolate(te.readyHint, { name: partnerName }) },
            ]}
          />

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Choice
                legend={te.appearLegend}
                value={appearAt ? "date" : "now"}
                onChange={(value) =>
                  setAppearAt(value === "now" ? null : new Date(checkedAt + 86_400_000).toISOString())
                }
                options={[
                  { value: "now", label: te.appearNow },
                  { value: "date", label: te.appearDate },
                ]}
              />
              {appearAt ? (
                <Input
                  type="datetime-local"
                  aria-label={te.appearDate}
                  value={toLocalInput(appearAt, timeZone)}
                  onChange={(event) => {
                    setTimingError(false);
                    setAppearAt(fromLocalInput(event.target.value) ?? appearAt);
                  }}
                />
              ) : null}
            </div>
            <div className="flex flex-col gap-3">
              <Choice
                legend={te.unlockLegend}
                value={unlockAt ? "date" : "now"}
                onChange={(value) => setUnlockAt(value === "now" ? null : defaultUnlock(occasion, checkedAt))}
                options={[
                  { value: "now", label: te.unlockNow },
                  { value: "date", label: te.unlockDate },
                ]}
              />
              {unlockAt ? (
                <Input
                  type="datetime-local"
                  aria-label={te.unlockDate}
                  aria-invalid={timingError || undefined}
                  value={toLocalInput(unlockAt, timeZone)}
                  onChange={(event) => {
                    setTimingError(false);
                    setUnlockAt(fromLocalInput(event.target.value) ?? unlockAt);
                  }}
                />
              ) : null}
              {timingError ? (
                <p role="alert" className="text-caption text-danger">
                  {t.surprises.errors.unlockBeforeAppear}
                </p>
              ) : null}
            </div>
          </div>

          <div>
            <Button type="submit" disabled={pending}>
              {te.save}
            </Button>
          </div>
        </form>
      </Section>

      {/* What it holds. */}
      <Section aria-labelledby="present-contents" className="max-w-content">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h2 id="present-contents" className="type-heading text-ink">
              {te.contentsTitle}
            </h2>
            <p className="text-small text-ink-soft">{te.contentsHint}</p>
          </div>

          {present.items.length === 0 ? (
            <p className="text-ink-soft italic">{te.contentsEmpty}</p>
          ) : (
            <ol className="flex flex-col">
              {present.items.map((item, index) => {
                const Icon = icon[item.kind];
                const thumb = item.media?.urls.thumb ?? item.media?.urls.poster;
                return (
                  <li key={item.id} className="flex items-center gap-4 border-b border-line py-3 last:border-b-0">
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
                      <img src={thumb} alt="" className="size-14 shrink-0 rounded-media object-cover" />
                    ) : (
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-media bg-ivory text-ink-soft">
                        <Icon aria-hidden className="size-5" strokeWidth={1.5} />
                      </span>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="type-label text-ink-soft">{kindLabel(item.kind)}</span>
                      {item.text ? <p className="line-clamp-2 text-small text-ink">{item.text}</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center">
                      {item.kind === "note" || item.kind === "letter" ? (
                        <Button
                          size="sm"
                          variant="quiet"
                          onClick={() => {
                            setTextError(false);
                            setEditing({ id: item.id, kind: item.kind as "note" | "letter", text: item.text ?? "" });
                          }}
                        >
                          {te.edit}
                        </Button>
                      ) : null}
                      <Button
                        size="icon"
                        variant="quiet"
                        aria-label={te.moveUp}
                        disabled={pending || index === 0}
                        onClick={() => run(() => moveItem({ id: item.id, direction: "up" }))}
                      >
                        <ArrowUp strokeWidth={1.5} />
                      </Button>
                      <Button
                        size="icon"
                        variant="quiet"
                        aria-label={te.moveDown}
                        disabled={pending || index === present.items.length - 1}
                        onClick={() => run(() => moveItem({ id: item.id, direction: "down" }))}
                      >
                        <ArrowDown strokeWidth={1.5} />
                      </Button>
                      <Button
                        size="sm"
                        variant="quiet"
                        disabled={pending}
                        onClick={() => run(() => deleteItem(item.id))}
                      >
                        {te.remove}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {uploads.length > 0 ? (
            <ul className="flex flex-col gap-2" aria-live="polite">
              {uploads.map((entry, index) => (
                <li key={index} className="flex items-center justify-between gap-4 text-small">
                  <span className="truncate text-ink">{entry.name}</span>
                  <span className={cn("shrink-0", entry.failed ? "text-danger" : "text-ink-soft")}>
                    {entry.failed ? te.uploadFailed : interpolate(te.uploading, { percent: entry.progress })}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              disabled={pending || present.items.length >= MAX_ITEMS}
              onClick={() => {
                setTextError(false);
                setEditing({ id: null, kind: "note", text: "" });
              }}
            >
              <StickyNote aria-hidden strokeWidth={1.5} />
              {te.addNote}
            </Button>
            <Button
              variant="secondary"
              disabled={pending || present.items.length >= MAX_ITEMS}
              onClick={() => {
                setTextError(false);
                setEditing({ id: null, kind: "letter", text: "" });
              }}
            >
              <NotebookPen aria-hidden strokeWidth={1.5} />
              {te.addLetter}
            </Button>
            <Button
              variant="secondary"
              disabled={uploading || present.items.length >= MAX_ITEMS}
              onClick={() => fileInput.current?.click()}
            >
              <ImagePlus aria-hidden strokeWidth={1.5} />
              {te.addMedia}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPT}
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => {
                if (event.target.files && event.target.files.length > 0) void upload(event.target.files);
                event.target.value = "";
              }}
            />
          </div>
        </div>
      </Section>

      <Section aria-labelledby="present-remove" className="max-w-content">
        <h2 id="present-remove" className="sr-only">
          {te.removeTitle}
        </h2>
        <Button variant="danger" onClick={() => setRemoving(true)}>
          {te.removePresent}
        </Button>
      </Section>

      {/* Note / letter. */}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent title={editing?.kind === "letter" ? te.letterTitle : te.noteTitle}>
          {editing ? (
            <form
              className="flex flex-col gap-6"
              onSubmit={(event) => {
                event.preventDefault();
                saveText();
              }}
            >
              <Field
                label={editing.kind === "letter" ? te.letterLabel : te.noteLabel}
                hint={editing.kind === "letter" ? te.letterHint : undefined}
                error={textError ? t.surprises.errors.textRequired : undefined}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    autoFocus
                    value={editing.text}
                    maxLength={editing.kind === "letter" ? LETTER_MAX : NOTE_MAX}
                    className={editing.kind === "letter" ? "min-h-72 font-serif" : "min-h-32 font-serif"}
                    onChange={(event) => {
                      setTextError(false);
                      setEditing({ ...editing, text: event.target.value });
                    }}
                  />
                )}
              </Field>
              <DialogActions>
                <Button type="button" variant="quiet" onClick={() => setEditing(null)}>
                  {te.cancel}
                </Button>
                <Button type="submit" disabled={pending}>
                  {te.saveText}
                </Button>
              </DialogActions>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={removing} onOpenChange={setRemoving}>
        <DialogContent title={te.removeTitle} description={interpolate(te.removeBody, { title: present.title })}>
          <DialogActions>
            <Button variant="quiet" onClick={() => setRemoving(false)}>
              {te.keep}
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await deletePresent(present.id);
                  if (!result.ok) {
                    toast.error(t.surprises.errors[result.error]);
                    return;
                  }
                  toast(te.removed);
                  router.push(managePath(locale));
                })
              }
            >
              {te.removeConfirm}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>

      {theme ? (
        <PresentReveal
          theme={theme}
          present={previewing ? previewView : null}
          skipOpening={false}
          onClose={() => setPreviewing(false)}
        />
      ) : null}
    </>
  );
}

/** A sensible first unlock date: Christmas morning, 8:00 local, if it is still ahead. */
function defaultUnlock(occasion: Occasion, now: number): string {
  if (occasion === "christmas") {
    const year = new Date(now).getFullYear();
    for (const candidate of [new Date(year, 11, 25, 8, 0), new Date(year + 1, 11, 25, 8, 0)]) {
      if (candidate.getTime() > now) return candidate.toISOString();
    }
  }
  return new Date(now + 86_400_000).toISOString();
}
