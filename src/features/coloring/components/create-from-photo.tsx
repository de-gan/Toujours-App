"use client";

/**
 * A photo becomes a colouring page in three steps: choose it, crop it, and
 * settle how simple it should be. Conversion happens on this device. Nothing
 * is uploaded until Save, and then the photo itself only if the person keeps
 * it with the page. Cancel forgets the photo at any step; pressed while a
 * save is under way, it also takes back whatever that save had stored.
 */
import { ImagePlus, Minus, Plus, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/choice";
import { Field, Input } from "@/components/ui/field";
import { prepareFile } from "@/features/media/client/prepare";
import { removeObjects, uploadPhoto } from "@/features/media/client/upload";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { removeWork, savePhotoPage } from "../actions";
import { Converter, drawPage, readCrop, type Crop, type Pixels } from "../client/converter";
import { THUMB_MAX, TITLE_MAX } from "../constants";
import { PRESETS, PRESET_IDS, type PresetId } from "../convert/convert";
import type { Page } from "../geometry";
import { workPath } from "../paths";
import type { ColoringResult, SavedPage } from "../types";
import type { SavePageInput } from "../schemas";
import { CropFrame } from "./crop-frame";

const SHAPES = { portrait: 3 / 4, square: 1, landscape: 4 / 3 } as const;
type Shape = keyof typeof SHAPES;
type Settings = { preset: PresetId; colors: number; variation: number };

const START: Settings = { preset: "standard", colors: PRESETS.standard.colors, variation: 0 };

/** Small enough to live in the page's row. */
function thumbnail(page: Page): string | null {
  for (const [size, quality] of [[480, 0.8], [360, 0.7], [240, 0.6]] as const) {
    const url = drawPage(page, size, "finished").toDataURL("image/jpeg", quality);
    if (url.length <= THUMB_MAX) return url;
  }
  return null;
}

export function CreateFromPhoto({
  spaceId,
  userId,
  partner,
  save = savePhotoPage,
  onSaved,
}: {
  spaceId: string;
  userId: string;
  /** The other person's name; null while there is nobody to share with. */
  partner: string | null;
  /** The design page keeps pages in memory instead. */
  save?: (input: SavePageInput) => Promise<ColoringResult<SavedPage>>;
  onSaved?: (id: string, page: Page, photo: File | null, shared: boolean) => void;
}) {
  const { locale, t } = useI18n();
  const tc = t.coloring;
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const cropper = useRef<{ crop: () => Crop }>(null);
  const [converter] = useState(() => new Converter());
  useEffect(() => () => converter.dispose(), [converter]);

  const [file, setFile] = useState<File | null>(null);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [shape, setShape] = useState<Shape>("portrait");
  const [pixels, setPixels] = useState<Pixels | null>(null);
  const [settings, setSettings] = useState<Settings>(START);
  const [result, setResult] = useState<{ page: Page; for: Settings } | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"finished" | "outline">("finished");
  const [title, setTitle] = useState("");
  const [untitled, setUntitled] = useState(false);
  const [share, setShare] = useState(true);
  const [keepPhoto, setKeepPhoto] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  /** The save under way, while there is one. */
  const attempt = useRef<AbortController | null>(null);

  const choose = async (chosen: File | undefined) => {
    if (!chosen) return;
    try {
      const bitmap = await createImageBitmap(chosen, { imageOrientation: "from-image" });
      setPhoto((old) => {
        old?.close();
        return bitmap;
      });
      setFile(chosen);
      setShape(bitmap.width > bitmap.height * 1.15 ? "landscape" : bitmap.height > bitmap.width * 1.15 ? "portrait" : "square");
      setPixels(null);
      setResult(null);
    } catch {
      toast.error(t.media.uploadErrors.unreadable);
    }
  };

  // Converts again a moment after the last change; a newer request replaces an older one.
  useEffect(() => {
    if (!pixels) return;
    let current = true;
    const timer = setTimeout(async () => {
      const converted = await converter.convert({ ...pixels, channels: 4, ...settings });
      if (!current) return;
      setFailed(!converted);
      if (converted) setResult({ page: converted.page, for: settings });
    }, 220);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [pixels, settings, converter]);

  const change = (next: Partial<Settings>) => {
    setFailed(false);
    setSettings((old) => ({ ...old, ...next }));
  };
  const sharing = share && partner !== null;
  const working = Boolean(pixels) && !failed && result?.for !== settings;

  /** Back to choosing, as if no photo had been chosen. */
  const reset = () => {
    converter.dispose();
    setPhoto((old) => {
      old?.close();
      return null;
    });
    setFile(null);
    setPixels(null);
    setResult(null);
    setSettings(START);
    setFailed(false);
    setView("finished");
    setTitle("");
    setUntitled(false);
    setShare(true);
    setKeepPhoto(true);
  };
  // Next may keep this page and show it again: once its photo is saved, it starts afresh.
  const done = useRef(false);
  const startAfresh = useEffectEvent(() => {
    if (!done.current) return;
    done.current = false;
    reset();
  });
  useLayoutEffect(() => startAfresh(), []);
  const cancel = () => {
    if (!attempt.current) return reset();
    // The save takes back what it stored, then resets.
    setCancelling(true);
    attempt.current.abort();
  };

  const submit = async () => {
    if (!result || !file || working) return;
    if (!title.trim()) return setUntitled(true);
    const thumb = thumbnail(result.page);
    if (!thumb) return void toast.error(tc.errors.failed);
    const { signal } = (attempt.current = new AbortController());
    setSaving(true);
    let uploaded: string[] = [];
    try {
      let kept: SavePageInput["photo"] = null;
      if (keepPhoto && !onSaved) {
        const prepared = await prepareFile(file);
        if (prepared.ok) URL.revokeObjectURL(prepared.value.previewUrl);
        if (signal.aborted) return;
        if (!prepared.ok) return void toast.error(t.media.uploadErrors[prepared.error]);
        const upload = await uploadPhoto(spaceId, userId, prepared.value, undefined, signal);
        if (!upload.ok && signal.aborted) return;
        if (!upload.ok) return void toast.error(t.media.uploadErrors[upload.error]);
        kept = upload.photo;
        uploaded = [kept.path, ...Object.entries(kept.derivatives).map(([variant, extension]) => `${upload.photo.path}.${variant}.${extension}`)];
      }
      if (signal.aborted) return;
      const saved = await save({ title, preset: result.for.preset, page: result.page, thumb, share: sharing, photo: kept });
      if (!saved.ok) return void toast.error(tc.errors[saved.error]);
      uploaded = [];
      if (signal.aborted) {
        const removed = onSaved ? null : await removeWork(saved.data.id).catch(() => null);
        if (onSaved || removed?.ok) return;
        // Still there: open it, where it can be removed again.
        toast.error(tc.errors.failed);
      }
      if (sharing && !saved.data.shared) toast.error(tc.create.shareFailed);
      if (onSaved) onSaved(saved.data.id, result.page, keepPhoto ? file : null, saved.data.shared);
      else {
        done.current = true;
        router.push(workPath(locale, saved.data.id));
      }
    } catch {
      toast.error(t.media.uploadErrors.network);
    } finally {
      void removeObjects(uploaded);
      attempt.current = null;
      setSaving(false);
      setCancelling(false);
      if (signal.aborted) reset();
    }
  };

  const input = (
    <input
      ref={picker}
      type="file"
      accept="image/*"
      aria-label={tc.create.choose}
      className="sr-only"
      tabIndex={-1}
      onChange={(event) => {
        void choose(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  /* ------------------------------------------------------------- 1. choose */
  if (!photo) {
    return (
      <div className="max-w-measure">
        {input}
        <button
          type="button"
          onClick={() => picker.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void choose(event.dataTransfer.files[0]);
          }}
          className="flex w-full cursor-pointer flex-col items-center gap-4 rounded-media bg-ivory px-6 py-14 text-center transition-colors duration-200 hover:bg-linen"
        >
          <ImagePlus aria-hidden strokeWidth={1.1} className="size-10 text-brand" />
          <span className="type-heading">{tc.create.choose}</span>
          <span className="max-w-xs text-small text-ink-soft">{tc.create.tip}</span>
        </button>
        <p className="mt-4 text-caption text-ink-soft">{tc.create.private}</p>
      </div>
    );
  }

  /* --------------------------------------------------------------- 2. crop */
  if (!pixels) {
    return (
      <div className="flex max-w-measure flex-col gap-5">
        {input}
        <div>
          <h2 className="type-heading">{tc.create.cropTitle}</h2>
          <p className="text-small text-ink-soft">{tc.create.cropHint}</p>
        </div>
        <div className="mx-auto w-full" style={{ aspectRatio: SHAPES[shape], maxWidth: `calc(58dvh * ${SHAPES[shape]})` }}>
          <CropFrame ref={cropper} photo={photo} label={tc.create.cropLabel} className="size-full" />
        </div>
        <Segments label={tc.create.shape} options={Object.keys(SHAPES) as Shape[]} names={tc.create.shapes} value={shape} onChange={setShape} />
        <div className="flex flex-wrap items-center gap-4">
          <Button
            onClick={() => {
              const cut = readCrop(photo, cropper.current!.crop());
              if (!cut) return void toast.error(tc.errors.failed);
              setResult(null);
              setFailed(false);
              setPixels(cut);
            }}
          >
            {tc.create.convert}
          </Button>
          <Button variant="quiet" onClick={() => picker.current?.click()}>{tc.create.another}</Button>
          <Button variant="quiet" onClick={cancel}>{tc.cancel}</Button>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------ 3. preview */
  const { minColors, maxColors } = PRESETS[settings.preset];
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14">
      {input}
      <div className="flex flex-col gap-4">
        <div className="relative mx-auto w-full" style={{ aspectRatio: SHAPES[shape], maxWidth: `calc(62dvh * ${SHAPES[shape]})` }}>
          {result ? <Preview page={result.page} style={view} label={tc.create.previewLabel} className={cn("transition-opacity duration-300", working && "opacity-35")} /> : <div className="size-full rounded-media bg-plate" />}
          {working ? (
            <p role="status" className="absolute inset-0 grid place-items-center">
              <span className="rounded-control bg-paper px-4 py-2 text-small font-medium shadow-float">{tc.create.working}</span>
            </p>
          ) : null}
        </div>
        <div className="mx-auto"><Segments label={tc.create.view} options={["finished", "outline"] as const} names={tc.create.views} value={view} onChange={setView} /></div>
      </div>

      <div className="flex flex-col gap-6">
        <div>
          <h2 className="type-heading">{tc.create.previewTitle}</h2>
          <p aria-live="polite" className="text-small text-ink-soft numerals-tabular">
            {failed ? tc.create.failed : result && !working ? `${plural(tc.areas, result.page.regions.length, locale)} · ${plural(tc.colors, result.page.palette.length, locale)}` : " "}
          </p>
        </div>
        <Segments
          label={tc.create.detail}
          options={PRESET_IDS}
          names={tc.create.presets}
          value={settings.preset}
          onChange={(preset) => change({ preset, colors: PRESETS[preset].colors })}
        />
        <div role="group" aria-label={tc.create.colorCount} className="flex items-center justify-between gap-4">
          <span className="type-label">{tc.create.colorCount}</span>
          <span className="flex items-center gap-1">
            <Button variant="quiet" size="icon" aria-label={tc.create.fewer} disabled={settings.colors <= minColors} onClick={() => change({ colors: settings.colors - 1 })}><Minus aria-hidden strokeWidth={1.5} /></Button>
            <output className="w-8 text-center font-medium numerals-tabular">{settings.colors}</output>
            <Button variant="quiet" size="icon" aria-label={tc.create.more} disabled={settings.colors >= maxColors} onClick={() => change({ colors: settings.colors + 1 })}><Plus aria-hidden strokeWidth={1.5} /></Button>
          </span>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Button variant="secondary" size="sm" onClick={() => change({ variation: settings.variation + 1 })}><RefreshCw aria-hidden strokeWidth={1.5} />{tc.create.regenerate}</Button>
          <Button variant="quiet" size="sm" onClick={() => setPixels(null)}>{tc.create.recrop}</Button>
        </div>
        <Field label={tc.create.name} error={untitled && !title.trim() ? tc.create.nameNeeded : undefined}>
          {(control) => <Input {...control} value={title} maxLength={TITLE_MAX} placeholder={tc.create.namePlaceholder} onChange={(event) => setTitle(event.target.value)} />}
        </Field>
        {partner !== null ? <Check label={interpolate(tc.create.share, { name: partner })} hint={tc.create.shareHint} checked={share} onChange={setShare} /> : null}
        <Check label={tc.create.keep} hint={sharing ? tc.create.keepSharedHint : tc.create.keepHint} checked={keepPhoto} onChange={setKeepPhoto} />
        <div className="flex flex-col gap-2">
          <Button size="lg" onClick={submit} disabled={!result || working || saving}>{saving ? tc.create.saving : tc.create.save}</Button>
          <Button variant="quiet" onClick={cancel} disabled={cancelling}>{tc.cancel}</Button>
        </div>
      </div>
    </div>
  );
}

function Preview({ page, style, label, className }: { page: Page; style: "finished" | "outline"; label: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current!;
    const drawn = drawPage(page, 1400, style);
    surface.width = drawn.width;
    surface.height = drawn.height;
    surface.getContext("2d")!.drawImage(drawn, 0, 0);
  }, [page, style]);
  return <canvas ref={canvas} role="img" aria-label={label} className={cn("size-full rounded-media object-contain shadow-[0_0_0_1px_var(--color-line)]", className)} />;
}

function Segments<V extends string>({ label, options, names, value, onChange }: { label: string; options: readonly V[]; names: Record<V, string>; value: V; onChange: (value: V) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-control bg-ivory p-1">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "min-h-11 flex-1 cursor-pointer rounded-control px-3 text-small font-medium whitespace-nowrap transition-colors duration-200",
            value === option ? "bg-paper text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-ink-soft hover:text-ink",
          )}
        >
          {names[option]}
        </button>
      ))}
    </div>
  );
}
