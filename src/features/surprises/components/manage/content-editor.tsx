"use client";

/**
 * What a present holds: choose its kind, fill in its form, add its photo,
 * film or recording, try it as the partner will, and save.
 *
 * The working copy lives in `useContentDraft` (held by PresentEditor, which
 * also opens the preview). A new file is checked and measured in the
 * browser, uploaded to the owner's folder only on save, then verified by
 * the server and recorded as hidden media (readable by the partner only
 * once the present is open).
 */
import { CircleHelp, Coins, Cookie, FerrisWheel, Film, Image as ImageIcon, KeyRound, Mail, Puzzle, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { prepareAudio, prepareFile } from "@/features/media/client/prepare";
import { removeObjects, uploadObject } from "@/features/media/client/upload";
import {
  AUDIO_TYPES,
  IMAGE_TYPES,
  VIDEO_TYPES,
  derivativePath,
  extensionFor,
  type AudioMime,
  type DerivativeVariant,
  type ImageMime,
  type VideoMime,
} from "@/features/media/constants";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { savePresentContent } from "../../actions";
import { draftFromContent, validateDraft, type Draft, type DraftIssues } from "../../experiences/draft";
import { clock } from "../../experiences/play";
import { PRESENT_TYPES, mediaRule, type MediaRule, type PresentType } from "../../experiences/schemas";
import type { MediaChange } from "../../schemas";
import type { PresentContentsView, MediaView } from "../../experiences/types";
import type { PresentDraft } from "../../types";
import { FortuneForm, LetterForm, MediaForm, MysteryForm, PhotoForm, PuzzleForm, QuizForm, ScratchForm, WheelForm } from "./content-forms";

export const TYPE_ICONS: Record<PresentType, LucideIcon> = {
  letter: Mail,
  photo: ImageIcon,
  media: Film,
  quiz: CircleHelp,
  puzzle: Puzzle,
  scratch: Coins,
  wheel: FerrisWheel,
  mystery: KeyRound,
  fortune: Cookie,
};

const ACCEPT: Record<"photo" | "video" | "audio", string> = {
  photo: [...Object.keys(IMAGE_TYPES), ".heic", ".heif"].join(","),
  video: Object.keys(VIDEO_TYPES).join(","),
  audio: [...Object.keys(AUDIO_TYPES), ".mp3", ".m4a", ".aac", ".ogg", ".wav", ".weba"].join(","),
};

/** A file chosen but not uploaded yet: sent on save. */
type PendingUpload = {
  file: File;
  mime: ImageMime | VideoMime | AudioMime;
  kind: "photo" | "video" | "audio";
  derivatives: Partial<Record<DerivativeVariant, { blob: Blob; ext: "webp" | "jpg" }>>;
  metadata: { width?: number; height?: number; duration?: number };
};

type MediaPick =
  | { state: "kept"; view: MediaView | null }
  | { state: "new"; view: MediaView; upload: PendingUpload; urls: string[] }
  | { state: "removed" };

/** The media a draft would use with its rule, if any. */
function effectiveMedia(pick: MediaPick, rule: MediaRule): MediaView | null {
  if (!rule || pick.state === "removed") return null;
  return pick.view && pick.view.kind === rule.kind ? pick.view : null;
}

export type ContentDraftState = ReturnType<typeof useContentDraft>;

export function useContentDraft(present: PresentDraft) {
  const [draft, setDraft] = useState<Draft>(() => draftFromContent(present.content));
  const [media, setMediaState] = useState<MediaPick>({ state: "kept", view: present.media });
  const [issues, setIssues] = useState<DraftIssues>({});
  const [dirty, setDirty] = useState(false);
  const urls = useRef<string[]>([]);

  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const update = (next: Draft) => {
    setDraft(next);
    setDirty(true);
  };
  const setMedia = (next: MediaPick) => {
    setMediaState(next);
    if (next.state === "new") urls.current.push(...next.urls);
    setDirty(true);
  };

  /** The draft as the partner would get it, checked; issues shown when it isn't complete. */
  const build = (title: string): { contents: PresentContentsView; secret?: unknown; secretMedia: MediaView | null } | null => {
    if (!draft.type) {
      setIssues({});
      return { contents: { presentId: present.id, itemId: null, title, content: null, media: null }, secretMedia: null };
    }
    const checked = validateDraft(draft);
    const rule = checked.ok ? mediaRule(checked.content) : null;
    const view = checked.ok ? effectiveMedia(media, rule) : null;
    const found: DraftIssues = checked.ok ? {} : { ...checked.issues };
    if (rule?.required && !view) found.media = "mediaRequired";
    setIssues(found);
    if (!checked.ok || Object.keys(found).length > 0) return null;
    const { content } = checked;
    const secret = "secret" in content ? content.secret : undefined;
    const hidden = content.type === "mystery";
    return {
      contents: {
        presentId: present.id,
        itemId: null,
        title,
        content: { type: content.type, config: content.config } as PresentContentsView["content"],
        media: hidden ? null : view,
      },
      secret,
      secretMedia: hidden ? view : null,
    };
  };

  return { draft, update, media, setMedia, issues, setIssues, dirty, setDirty, build };
}

/* ------------------------------------------------------------- the editor */

export function ContentEditor({
  present,
  state,
  title,
  spaceId,
  userId,
}: {
  present: PresentDraft;
  state: ContentDraftState;
  title: string;
  spaceId: string;
  userId: string;
}) {
  const { t } = useI18n();
  const te = t.surprises.editor;
  const router = useRouter();
  const { draft, update, media, setMedia, issues, setIssues, build } = state;
  const [choosing, setChoosing] = useState(draft.type === null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const choose = (type: PresentType) => {
    update({ ...draft, type });
    setIssues({});
    setChoosing(false);
  };

  const save = async () => {
    if (saving || !draft.type) return;
    const built = build(title);
    const checked = validateDraft(draft);
    if (!built || !checked.ok) {
      toast.error(te.fixFields);
      return;
    }
    setSaving(true);
    const rule = mediaRule(checked.content);
    let change: MediaChange = media.state === "removed" ? { action: "remove" } : { action: "keep" };
    const sent: string[] = [];
    try {
      if (media.state === "new" && rule && media.upload.kind === rule.kind) {
        const { upload } = media;
        const path = `${spaceId}/${userId}/${crypto.randomUUID()}.${extensionFor(upload.mime)}`;
        setProgress(0);
        await uploadObject(path, upload.file, upload.mime, (fraction) => setProgress(Math.round(fraction * 90)));
        sent.push(path);
        for (const [variant, derivative] of Object.entries(upload.derivatives) as [DerivativeVariant, { blob: Blob; ext: "webp" | "jpg" }][]) {
          const target = derivativePath(path, variant, derivative.ext);
          await uploadObject(target, derivative.blob, derivative.ext === "webp" ? "image/webp" : "image/jpeg");
          sent.push(target);
        }
        change = {
          action: "upload",
          path,
          kind: upload.kind,
          derivatives: Object.fromEntries(Object.entries(upload.derivatives).map(([variant, d]) => [variant, d.ext])),
          metadata: upload.metadata,
        };
      }
    } catch {
      await removeObjects(sent);
      setSaving(false);
      setProgress(null);
      toast.error(t.media.uploadErrors.network);
      return;
    }
    const result = await savePresentContent({ presentId: present.id, content: checked.content, media: change }).catch(() => null);
    setSaving(false);
    setProgress(null);
    if (!result?.ok) {
      if (sent.length > 0) await removeObjects(sent);
      if (result?.error === "mediaRequired") setIssues({ ...issues, media: "mediaRequired" });
      toast.error(t.surprises.errors[result?.error ?? "failed"]);
      return;
    }
    // What was uploaded is now the present's own: keep showing it.
    if (media.state === "new") setMedia({ state: "kept", view: media.view });
    state.setDirty(false);
    toast(te.contentSaved);
    router.refresh();
  };

  const rule = draft.type ? mediaRule(ruleProbe(draft)) : null;

  return (
    <div className="flex flex-col gap-8">
      {choosing || !draft.type ? (
        <TypePicker current={draft.type} onChoose={choose} onCancel={draft.type ? () => setChoosing(false) : undefined} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-media bg-ivory px-4 py-3 ring-1 ring-line">
            <TypeBadge type={draft.type} />
            <Button type="button" variant="quiet" size="sm" onClick={() => setChoosing(true)}>
              {te.changeType}
            </Button>
          </div>

          {rule ? (
            <MediaPicker
              rule={rule}
              pick={media}
              error={issues.media ? t.surprises.errors.mediaRequired : undefined}
              onPick={(pick, peaks) => {
                setMedia(pick);
                if (peaks) update({ ...draft, media: { ...draft.media, peaks } });
                setIssues({ ...issues, media: "" });
              }}
              onRemove={() => setMedia({ state: "removed" })}
            />
          ) : null}

          <TypeForm draft={draft} update={update} issues={issues} />

          <div className="flex flex-wrap items-center gap-4">
            <Button type="button" onClick={() => void save()} disabled={saving}>
              {saving ? (progress !== null ? interpolate(te.uploading, { percent: progress }) : te.saving) : te.saveContent}
            </Button>
            {state.dirty ? <span className="text-caption text-ink-soft">{te.unsaved}</span> : null}
          </div>
        </>
      )}
    </div>
  );
}

/** Just enough of the draft to know which media it needs (scratch photo vs message, film vs recording). */
function ruleProbe(draft: Draft) {
  switch (draft.type) {
    case "media":
      return { type: "media" as const, config: { kind: draft.media.kind, description: null, peaks: [] } };
    case "scratch":
      return { type: "scratch" as const, config: { content: draft.scratch.content, message: null, caption: null } };
    case "photo":
      return { type: "photo" as const, config: { caption: null, date: null, style: draft.photo.style } };
    case "puzzle":
      return { type: "puzzle" as const, config: { difficulty: draft.puzzle.difficulty, message: null } };
    case "mystery":
      return { type: "mystery" as const, config: { intro: null, prompt: null, clues: [] } };
    default:
      return { type: "fortune" as const, config: { fortunes: [], ending: null } };
  }
}

function TypeForm({ draft, update, issues }: { draft: Draft; update: (draft: Draft) => void; issues: DraftIssues }) {
  switch (draft.type) {
    case "letter":
      return <LetterForm value={draft.letter} onChange={(letter) => update({ ...draft, letter })} issues={issues} />;
    case "photo":
      return <PhotoForm value={draft.photo} onChange={(photo) => update({ ...draft, photo })} issues={issues} />;
    case "media":
      return <MediaForm value={draft.media} onChange={(media) => update({ ...draft, media })} issues={issues} />;
    case "quiz":
      return <QuizForm value={draft.quiz} onChange={(quiz) => update({ ...draft, quiz })} issues={issues} />;
    case "puzzle":
      return <PuzzleForm value={draft.puzzle} onChange={(puzzle) => update({ ...draft, puzzle })} issues={issues} />;
    case "scratch":
      return <ScratchForm value={draft.scratch} onChange={(scratch) => update({ ...draft, scratch })} issues={issues} />;
    case "wheel":
      return <WheelForm value={draft.wheel} onChange={(wheel) => update({ ...draft, wheel })} issues={issues} />;
    case "mystery":
      return <MysteryForm value={draft.mystery} onChange={(mystery) => update({ ...draft, mystery })} issues={issues} />;
    case "fortune":
      return <FortuneForm value={draft.fortune} onChange={(fortune) => update({ ...draft, fortune })} issues={issues} />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------- type picker */

export function TypeBadge({ type, className }: { type: PresentType; className?: string }) {
  const { t } = useI18n();
  const Icon = TYPE_ICONS[type];
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-ink", className)}>
      <Icon aria-hidden strokeWidth={1.5} className="size-5 text-primary" />
      <span className="font-serif text-[1.15rem]">{t.surprises.types[type].name}</span>
    </span>
  );
}

function TypePicker({
  current,
  onChoose,
  onCancel,
}: {
  current: PresentType | null;
  onChoose: (type: PresentType) => void;
  onCancel?: () => void;
}) {
  const { t } = useI18n();
  const te = t.surprises.editor;
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 flex flex-col gap-1">
        <span className="type-label text-ink-soft">{te.chooseType}</span>
        {current ? <span className="text-caption text-ink-soft">{te.changeTypeHint}</span> : null}
      </legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PRESENT_TYPES.map((type) => {
          const Icon = TYPE_ICONS[type];
          const selected = current === type;
          return (
            <button
              key={type}
              type="button"
              aria-pressed={selected}
              onClick={() => onChoose(type)}
              className={cn(
                "flex min-h-24 cursor-pointer items-start gap-4 rounded-media bg-ivory p-4 text-left ring-1 ring-line transition-[box-shadow,background-color] duration-200 hover:bg-stone/60 hover:ring-ink-soft focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none",
                selected && "ring-2 ring-primary",
              )}
            >
              <Icon aria-hidden strokeWidth={1.5} className="mt-0.5 size-6 shrink-0 text-primary" />
              <span className="flex flex-col gap-1">
                <span className="font-serif text-[1.1rem] text-ink">{t.surprises.types[type].name}</span>
                <span className="text-caption text-ink-soft">{t.surprises.types[type].description}</span>
              </span>
            </button>
          );
        })}
      </div>
      {onCancel ? (
        <div>
          <Button type="button" variant="quiet" size="sm" onClick={onCancel}>
            {te.cancel}
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}

/* ------------------------------------------------------------ media picker */

function MediaPicker({
  rule,
  pick,
  error,
  onPick,
  onRemove,
}: {
  rule: NonNullable<MediaRule>;
  pick: MediaPick;
  error?: string;
  onPick: (pick: MediaPick, peaks?: number[]) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const te = t.surprises.editor;
  const input = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const view = effectiveMedia(pick, rule);

  const prepare = async (file: File) => {
    setPreparing(true);
    try {
      if (rule.kind === "audio") {
        const prepared = await prepareAudio(file);
        if (!prepared.ok) return toast.error(`${file.name}: ${t.media.uploadErrors[prepared.error]}`);
        const { value } = prepared;
        onPick(
          {
            state: "new",
            view: { kind: "audio", urls: { original: value.previewUrl }, width: null, height: null, duration: value.duration ?? null },
            upload: { file: value.file, mime: value.mime, kind: "audio", derivatives: {}, metadata: value.duration ? { duration: value.duration } : {} },
            urls: [value.previewUrl],
          },
          value.peaks,
        );
        return;
      }
      const prepared = await prepareFile(file);
      if (!prepared.ok) return toast.error(`${file.name}: ${t.media.uploadErrors[prepared.error]}`);
      const { value } = prepared;
      if (value.isVideo !== (rule.kind === "video")) {
        URL.revokeObjectURL(value.previewUrl);
        return toast.error(`${file.name}: ${t.media.uploadErrors.unsupportedType}`);
      }
      const poster = value.derivatives.poster ? URL.createObjectURL(value.derivatives.poster.blob) : undefined;
      const display = value.derivatives.display ? URL.createObjectURL(value.derivatives.display.blob) : undefined;
      onPick({
        state: "new",
        view: {
          kind: rule.kind,
          urls: value.isVideo ? { original: value.previewUrl, poster } : { original: value.previewUrl, display: display ?? value.previewUrl, thumb: display ?? value.previewUrl },
          width: value.width ?? null,
          height: value.height ?? null,
          duration: value.duration ?? null,
        },
        upload: {
          file: value.file,
          mime: value.mime,
          kind: rule.kind,
          derivatives: value.derivatives,
          metadata: { width: value.width, height: value.height, duration: value.duration },
        },
        urls: [value.previewUrl, ...(poster ? [poster] : []), ...(display ? [display] : [])],
      });
    } finally {
      setPreparing(false);
    }
  };

  const label = te.media[rule.kind];
  const thumb = view?.urls.thumb ?? view?.urls.display ?? view?.urls.poster;

  return (
    <div className="flex flex-col gap-3">
      <span className="type-label text-ink-soft">
        {label.title}
        {rule.required ? null : <span className="ml-2 normal-case">({t.surprises.editor.forms.optional})</span>}
      </span>
      {rule.required ? null : <p className="text-caption text-ink-soft">{te.media.mysteryHint}</p>}
      <div
        className={cn(
          "flex flex-wrap items-center gap-4 rounded-media bg-ivory p-4 ring-1 ring-line",
          error && "ring-danger",
        )}
      >
        {view ? (
          thumb ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed or local preview URL
            <img src={thumb} alt="" className="size-20 shrink-0 rounded-media object-cover" />
          ) : (
            <span className="grid size-20 shrink-0 place-items-center rounded-media bg-stone text-ink-soft">
              {rule.kind === "audio" ? clock(view.duration ?? 0) : <Film aria-hidden strokeWidth={1.5} />}
            </span>
          )
        ) : (
          <span className="text-small text-ink-soft italic">{label.none}</span>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={preparing} onClick={() => input.current?.click()}>
            {preparing ? te.media.preparing : view ? label.replace : label.choose}
          </Button>
          {view && !rule.required ? (
            <Button type="button" variant="quiet" size="sm" onClick={onRemove}>
              {te.remove}
            </Button>
          ) : null}
        </div>
        {pick.state === "new" && view ? <span className="text-caption text-ink-soft">{te.media.onSave}</span> : null}
        <input
          ref={input}
          type="file"
          accept={ACCEPT[rule.kind]}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void prepare(file);
            event.target.value = "";
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
