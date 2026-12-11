"use client";

/**
 * Adding memories: choose or drop files, give each a title, date and caption,
 * then upload. Each file becomes one memory.
 *
 * Per file: prepare (check, measure, draw small copies) → upload the original
 * and copies to the member's own folder → the server verifies and saves.
 * Two files upload at a time. A file that fails can be retried or removed;
 * the others carry on. Objects from a definitively failed save are removed.
 */
import { Check, CircleAlert, ImagePlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { finalizeUpload } from "../actions";
import { fileDate, prepareFile, type PrepareError, type PreparedFile } from "../client/prepare";
import { removeObjects, uploadObject } from "../client/upload";
import { MAX_FILES_PER_BATCH, derivativePath, extensionFor, type DerivativeVariant } from "../constants";
import { albumPath, memoriesPath } from "../paths";
import { memoryDetailsSchema } from "../schemas";
import type { AlbumView, MemoriesError } from "../types";
import { AlbumChoices } from "./memory-dialogs";

type State = "preparing" | "ready" | "uploading" | "saving" | "done" | "failed";

type Item = {
  key: string;
  file: File;
  prepared?: PreparedFile;
  /** Set when the file itself can't be used: it can only be removed. */
  prepareError?: PrepareError;
  title: string;
  caption: string;
  eventDate: string;
  drawing: boolean;
  state: State;
  progress: number;
  error?: { kind: "upload" } | { kind: "server"; code: MemoriesError } | { kind: "details"; code: string };
};

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif,video/mp4,video/quicktime,video/webm";

export function UploadComposer({
  spaceId,
  userId,
  albums,
  initialAlbumId,
}: {
  /** From the verified session. Storage policies reject any other folder anyway. */
  spaceId: string;
  userId: string;
  albums: readonly Pick<AlbumView, "id" | "title">[];
  initialAlbumId: string | null;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const inputId = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [albumIds, setAlbumIds] = useState<string[]>(initialAlbumId ? [initialAlbumId] : []);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const update = (key: string, patch: Partial<Item>) =>
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  // Release preview images when leaving the page.
  useEffect(
    () => () => {
      for (const item of itemsRef.current) if (item.prepared?.previewUrl) URL.revokeObjectURL(item.prepared.previewUrl);
    },
    [],
  );

  // Warn before closing the tab mid-upload.
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = t.memories.upload.leaveWarning;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running, t]);

  const addFiles = async (files: FileList | File[]) => {
    setNotice(null);
    const room = MAX_FILES_PER_BATCH - itemsRef.current.length;
    const chosen = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > chosen.length) setNotice(interpolate(t.memories.upload.tooMany, { max: MAX_FILES_PER_BATCH }));
    const added: Item[] = chosen.map((file) => ({
      key: crypto.randomUUID(),
      file,
      title: "",
      caption: "",
      eventDate: fileDate(file),
      drawing: false,
      state: "preparing",
      progress: 0,
    }));
    setItems((list) => [...list, ...added]);
    for (const item of added) {
      const result = await prepareFile(item.file);
      if (result.ok) update(item.key, { prepared: result.value, state: "ready" });
      else update(item.key, { prepareError: result.error, state: "failed" });
    }
  };

  const removeItem = (key: string) => {
    const item = itemsRef.current.find((entry) => entry.key === key);
    if (item?.prepared?.previewUrl) URL.revokeObjectURL(item.prepared.previewUrl);
    setItems((list) => list.filter((entry) => entry.key !== key));
  };

  const uploadOne = async (item: Item): Promise<boolean> => {
    const prepared = item.prepared;
    if (!prepared) return false;

    const details = { title: item.title, caption: item.caption, eventDate: item.eventDate };
    const check = memoryDetailsSchema.safeParse(details);
    if (!check.success) {
      update(item.key, { state: "failed", error: { kind: "details", code: check.error.issues[0]?.message ?? "invalidInput" } });
      return false;
    }

    const path = `${spaceId}/${userId}/${crypto.randomUUID()}.${extensionFor(prepared.mime)}`;
    const uploaded: string[] = [];
    update(item.key, { state: "uploading", progress: 0, error: undefined });

    try {
      await uploadObject(path, prepared.file, prepared.mime, (fraction) =>
        update(item.key, { progress: Math.round(fraction * 90) }),
      );
      uploaded.push(path);
      const entries = Object.entries(prepared.derivatives) as [DerivativeVariant, { blob: Blob; ext: "webp" | "jpg" }][];
      await Promise.all(
        entries.map(async ([variant, derivative]) => {
          const target = derivativePath(path, variant, derivative.ext);
          await uploadObject(target, derivative.blob, derivative.ext === "webp" ? "image/webp" : "image/jpeg");
          uploaded.push(target);
        }),
      );
    } catch {
      await removeObjects(uploaded);
      update(item.key, { state: "failed", error: { kind: "upload" } });
      return false;
    }

    update(item.key, { state: "saving", progress: 100 });
    let result: Awaited<ReturnType<typeof finalizeUpload>>;
    try {
      result = await finalizeUpload({
        path,
        kind: prepared.isVideo ? "video" : item.drawing ? "drawing" : "photo",
        derivatives: Object.fromEntries(
          Object.entries(prepared.derivatives).map(([variant, derivative]) => [variant, derivative.ext]),
        ),
        metadata: { width: prepared.width, height: prepared.height, duration: prepared.duration },
        details,
        albumIds,
      });
    } catch {
      // Unknown outcome (connection lost): leave the files; the daily sweep
      // removes them if nothing was saved.
      update(item.key, { state: "failed", error: { kind: "upload" } });
      return false;
    }
    if (!result.ok) {
      await removeObjects(uploaded);
      update(item.key, { state: "failed", error: { kind: "server", code: result.error } });
      return false;
    }
    update(item.key, { state: "done" });
    return true;
  };

  const start = async () => {
    const queue = itemsRef.current.filter(
      (item) => item.prepared && (item.state === "ready" || (item.state === "failed" && !item.prepareError)),
    );
    if (queue.length === 0) return;
    setRunning(true);
    setNotice(null);
    let saved = 0;
    let failed = 0;
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        // Read the latest field values, not the ones captured at start.
        const current = itemsRef.current.find((item) => item.key === next.key) ?? next;
        if (await uploadOne(current)) saved++;
        else failed++;
      }
    };
    await Promise.all([worker(), worker()]);
    setRunning(false);

    if (saved > 0) toast(plural(t.memories.upload.added, saved, locale));
    if (failed === 0) {
      router.push(initialAlbumId && albumIds.includes(initialAlbumId) ? albumPath(locale, initialAlbumId) : memoriesPath(locale));
      router.refresh();
    } else {
      setNotice(t.memories.upload.someFailed);
    }
  };

  const errorText = (item: Item): string | null => {
    if (item.prepareError) return t.memories.upload.errors[item.prepareError];
    if (!item.error) return null;
    if (item.error.kind === "upload") return t.memories.upload.errors.network;
    if (item.error.kind === "server") return t.memories.errors[item.error.code];
    return t.memories.errors[item.error.code as keyof typeof t.memories.errors] ?? t.memories.errors.invalidInput;
  };

  const pendingCount = items.filter(
    (item) => item.prepared && (item.state === "ready" || (item.state === "failed" && !item.prepareError)),
  ).length;
  const preparing = items.some((item) => item.state === "preparing");

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!running && event.dataTransfer.files.length > 0) void addFiles(event.dataTransfer.files);
  };

  return (
    <div className="flex flex-col gap-12">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-start gap-5 rounded-media bg-ivory p-6 transition-shadow duration-200 sm:p-10",
          "shadow-[inset_0_0_0_1px_var(--color-stone)] has-focus-visible:outline-1.5 has-focus-visible:outline-brand",
          dragging && "shadow-[inset_0_0_0_2px_var(--color-brand)]",
          running && "pointer-events-none opacity-60",
        )}
      >
        <ImagePlus aria-hidden strokeWidth={1.25} className="size-8 text-brand" />
        <span className="flex flex-col gap-1.5">
          <span className="type-heading">{dragging ? t.memories.upload.dropActive : t.memories.upload.choose}</span>
          <span className="text-small text-ink-soft">{t.memories.upload.drop}</span>
        </span>
        <span className="text-caption text-ink-soft">
          {t.memories.upload.limits} {t.memories.upload.formats}
        </span>
        <input
          id={inputId}
          type="file"
          multiple
          accept={ACCEPT}
          disabled={running}
          className="sr-only"
          onChange={(event) => {
            if (event.target.files) void addFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </label>

      {notice ? (
        <p role="status" className="text-small text-ink-soft">
          {notice}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ol className="flex flex-col">
          {items.map((item) => {
            const message = errorText(item);
            const locked = running || item.state === "done" || item.state === "uploading" || item.state === "saving";
            const isImage = item.prepared ? !item.prepared.isVideo : !item.file.type.startsWith("video/");
            return (
              <li key={item.key} className="grid gap-5 border-t border-line py-7 sm:grid-cols-[9rem_1fr] sm:gap-8">
                <div className="flex flex-row items-start gap-4 sm:flex-col">
                  <div className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-media bg-plate sm:w-full">
                    {item.prepared?.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- local preview (object URL)
                      <img src={item.prepared.previewUrl} alt="" className="size-full object-cover" />
                    ) : null}
                    {item.state === "uploading" || item.state === "saving" ? (
                      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-paper/70">
                        <span className="block h-full bg-brand transition-[width] duration-300" style={{ width: `${item.progress}%` }} />
                      </span>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="truncate text-caption text-ink-soft" title={item.file.name}>
                      {item.file.name}
                    </p>
                    <p aria-live="polite" className={cn("flex items-center gap-1.5 text-small", message ? "text-danger" : "text-ink-soft")}>
                      {item.state === "done" ? <Check aria-hidden className="size-4 text-sage-text" /> : null}
                      {message ? <CircleAlert aria-hidden className="size-4 shrink-0" /> : null}
                      {message ??
                        (item.state === "preparing"
                          ? t.memories.upload.preparing
                          : item.state === "uploading"
                            ? interpolate(t.memories.upload.uploading, { percent: item.progress })
                            : item.state === "saving"
                              ? t.memories.upload.saving
                              : item.state === "done"
                                ? t.memories.upload.done
                                : "")}
                    </p>
                  </div>
                </div>

                {item.prepareError ? (
                  <div className="flex items-start">
                    <Button variant="secondary" size="sm" onClick={() => removeItem(item.key)}>
                      <X aria-hidden />
                      {interpolate(t.memories.upload.remove, { name: item.file.name })}
                    </Button>
                  </div>
                ) : (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label={t.memories.edit.titleLabel}>
                      {(control) => (
                        <Input
                          {...control}
                          value={item.title}
                          maxLength={120}
                          disabled={locked}
                          onChange={(event) => update(item.key, { title: event.target.value })}
                        />
                      )}
                    </Field>
                    <Field label={t.memories.edit.date}>
                      {(control) => (
                        <Input
                          {...control}
                          type="date"
                          required
                          value={item.eventDate}
                          disabled={locked}
                          onChange={(event) => update(item.key, { eventDate: event.target.value })}
                        />
                      )}
                    </Field>
                    <Field label={t.memories.edit.caption} className="sm:col-span-2">
                      {(control) => (
                        <Textarea
                          {...control}
                          rows={2}
                          maxLength={2000}
                          value={item.caption}
                          disabled={locked}
                          className="min-h-20"
                          onChange={(event) => update(item.key, { caption: event.target.value })}
                        />
                      )}
                    </Field>
                    <div className="flex flex-wrap items-center justify-between gap-4 sm:col-span-2">
                      {isImage ? (
                        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-small text-ink">
                          <input
                            type="checkbox"
                            className="size-4 accent-(--color-brand)"
                            checked={item.drawing}
                            disabled={locked}
                            onChange={(event) => update(item.key, { drawing: event.target.checked })}
                          />
                          {t.memories.upload.drawing}
                        </label>
                      ) : (
                        <span />
                      )}
                      {item.state !== "done" ? (
                        <Button
                          variant="quiet"
                          size="sm"
                          disabled={locked}
                          aria-label={interpolate(t.memories.upload.remove, { name: item.file.name })}
                          onClick={() => removeItem(item.key)}
                        >
                          {interpolate(t.memories.upload.remove, { name: "" }).trim()}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      ) : null}

      {items.length > 0 ? (
        <div className="flex flex-col gap-8 border-t border-line pt-8">
          <AlbumChoices
            albums={albums}
            selected={albumIds}
            onChange={setAlbumIds}
            legend={t.memories.upload.albums}
            disabled={running}
          />
          <div className="flex flex-wrap items-center gap-4">
            <Button size="lg" onClick={() => void start()} disabled={running || preparing || pendingCount === 0}>
              {running ? t.memories.upload.saving : plural(t.memories.upload.submit, pendingCount, locale)}
            </Button>
            <Button variant="quiet" asChild>
              <Link href={memoriesPath(locale)}>{t.memories.upload.back}</Link>
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="quiet" asChild className="self-start">
          <Link href={memoriesPath(locale)}>{t.memories.upload.back}</Link>
        </Button>
      )}
    </div>
  );
}
