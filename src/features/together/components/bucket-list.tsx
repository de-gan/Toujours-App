"use client";

/**
 * Our bucket list: everything you want to do together, with a category and
 * a photo if you like. Either of you adds, changes, completes or removes
 * anything. Planned experiences are tickets; done ones become snapshots in
 * "Done together", dated, and completing one is celebrated.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Heart,
  House,
  ImagePlus,
  Mountain,
  Pencil,
  Plane,
  Plus,
  Sparkles,
  Telescope,
  Ticket,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { prepareFile, type PreparedFile } from "@/features/media/client/prepare";
import { uploadPhoto } from "@/features/media/client/upload";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { tintedSurface } from "@/components/brand/character";
import { cn } from "@/lib/utils";
import { deleteBucketItem, saveBucketItem, setBucketCompletion } from "../actions";
import { useTogetherTable } from "../client/use-together-live";
import {
  BUCKET_CATEGORIES,
  BUCKET_DESCRIPTION_MAX,
  BUCKET_TITLE_MAX,
  isBucketCategory,
  type BucketCategory,
} from "../constants";
import type { ActionResult, BucketItem, TogetherError } from "../types";
import { nameOf, type People } from "./people";

const CATEGORY_ICON: Record<BucketCategory, LucideIcon> = {
  travel: Plane,
  food: Utensils,
  adventure: Mountain,
  experience: Ticket,
  home: House,
  romantic: Heart,
  future: Telescope,
  other: Sparkles,
};

/** Today as YYYY-MM-DD in the browser's time zone. */
const today = () =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
/** Calendar days are shown as written, whatever the viewer's zone. */
const dayLabel = (value: string, locale: "en" | "fr") =>
  formatDate(value.length === 10 ? `${value}T12:00:00Z` : value, locale, "long", "UTC");

/** A slight, stable tilt per item, so the snapshots don't line up like a grid of forms. */
const tiltOf = (id: string) => ((parseInt(id.slice(0, 2), 16) % 5) - 2) * 0.6;

export function BucketList({ items, people, spaceId }: { items: BucketItem[]; people: People; spaceId: string }) {
  const { t, locale } = useI18n();
  const tb = t.together.bucket;
  const router = useRouter();
  const reduce = useReducedMotion();
  const [filter, setFilter] = useState<BucketCategory | null>(null);
  const [editing, setEditing] = useState<BucketItem | "new" | null>(null);
  const [completing, setCompleting] = useState<{ item: BucketItem; on: string } | null>(null);
  const [celebrated, setCelebrated] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  useTogetherTable("bucket", spaceId, "bucket_list_items", items.map((item) => item.id));

  const shown = filter ? items.filter((item) => item.category === filter) : items;
  const planned = shown.filter((item) => item.status !== "completed");
  const done = shown
    .filter((item) => item.status === "completed")
    .sort((a, b) => Date.parse(b.completedAt ?? b.createdAt) - Date.parse(a.completedAt ?? a.createdAt));
  const used = new Set(items.flatMap((item) => (item.category ? [item.category] : [])));

  const act = (run: () => Promise<ActionResult<null>>, onDone?: () => void) =>
    startTransition(async () => {
      const result = await run();
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      onDone?.();
      router.refresh();
    });

  const complete = () => {
    if (!completing) return;
    const { item, on } = completing;
    act(
      () => setBucketCompletion({ id: item.id, completedOn: on || today() }),
      () => {
        setCompleting(null);
        setCelebrated(item.id);
        toast(tb.celebrate);
      },
    );
  };

  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <p className="flex gap-4 text-small text-ink-soft">
          <span>{plural(tb.countPlanned, items.filter((item) => item.status !== "completed").length, locale)}</span>
          <span aria-hidden>·</span>
          <span>{plural(tb.countDone, items.filter((item) => item.status === "completed").length, locale)}</span>
        </p>
        <Button onClick={() => setEditing("new")}>
          <Plus aria-hidden strokeWidth={1.5} />
          {tb.add}
        </Button>
      </div>

      {used.size > 0 ? (
        <div
          role="radiogroup"
          aria-label={tb.filter}
          className="-mx-1 -mt-6 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:flex-wrap"
        >
          {[null, ...BUCKET_CATEGORIES.filter((value) => used.has(value))].map((value) => {
            const selected = filter === value;
            const Icon = value ? CATEGORY_ICON[value] : null;
            return (
              <button
                key={value ?? "all"}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setFilter(value)}
                className={cn(
                  "flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-caption whitespace-nowrap transition-colors duration-200",
                  selected ? "bg-wine text-on-wine" : "bg-ivory text-ink-soft hover:text-ink",
                )}
              >
                {Icon ? <Icon aria-hidden strokeWidth={1.5} className="size-3.5" /> : null}
                {value ? tb.categories[value] : tb.everything}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Still to do: tickets */}
      <section aria-labelledby="bucket-planned" className="flex flex-col gap-5">
        <h3 id="bucket-planned" className="type-label text-ink-soft">
          {tb.planned}
        </h3>
        {planned.length === 0 ? (
          filter ? (
            <p className="text-ink-soft italic">{tb.emptyFiltered}</p>
          ) : (
            <EmptyState title={tb.emptyPending.title} body={tb.emptyPending.body} />
          )
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {planned.map((item) => {
                const Icon = item.category ? CATEGORY_ICON[item.category] : null;
                return (
                  <motion.li
                    key={item.id}
                    layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    transition={{ duration: duration.slow, ease: ease.outSoft }}
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-media shadow-[0_1px_2px_rgb(60_40_30/0.06),0_14px_30px_-24px_rgb(60_40_30/0.45)]",
                      tintedSurface,
                    )}
                  >
                    {item.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- signed, private URLs
                      <img
                        src={item.photo.urls.thumb ?? item.photo.urls.display}
                        alt=""
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    ) : null}
                    {item.photo ? (
                      // The ticket's perforation, between the photo and the stub.
                      <div aria-hidden className="relative h-0 border-t border-dashed border-stone">
                        <span className="absolute -top-2.5 -left-2.5 size-5 rounded-full bg-paper" />
                        <span className="absolute -top-2.5 -right-2.5 size-5 rounded-full bg-paper" />
                      </div>
                    ) : null}
                    <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
                      <div className="flex items-start justify-between gap-3">
                        <p className="flex items-center gap-2 text-caption text-brand">
                          {Icon ? <Icon aria-hidden strokeWidth={1.5} className="size-3.5" /> : null}
                          {item.category ? tb.categories[item.category] : null}
                          {item.status === "in_progress" ? (
                            <span className="text-gold-text">{item.category ? " · " : ""}{tb.inProgress}</span>
                          ) : null}
                        </p>
                        <Button
                          variant="quiet"
                          size="icon"
                          className="-mt-3 -mr-3 size-10"
                          aria-label={interpolate(tb.editLabel, { title: item.title })}
                          onClick={() => setEditing(item)}
                        >
                          <Pencil aria-hidden strokeWidth={1.5} />
                        </Button>
                      </div>
                      <h4 className="font-serif text-subheading text-ink">{item.title}</h4>
                      {item.description ? <Details text={item.description} lines={3} /> : null}
                      <p className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-2 text-caption text-ink-soft">
                        {item.targetDate ? (
                          <span>{interpolate(tb.target, { date: dayLabel(item.targetDate, locale) })}</span>
                        ) : null}
                        <span>
                          {interpolate(tb.addedBy, { name: nameOf(people, item.createdBy, t.common.formerMember) })}
                        </span>
                      </p>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="mt-2 self-start"
                        disabled={pending}
                        onClick={() => setCompleting({ item, on: today() })}
                      >
                        <Heart aria-hidden strokeWidth={1.5} />
                        {tb.markDone}
                      </Button>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </section>

      {/* Done together: snapshots */}
      <section aria-labelledby="bucket-done" className="flex flex-col gap-5">
        <h3 id="bucket-done" className="type-label text-ink-soft">
          {tb.completed}
        </h3>
        {done.length === 0 ? (
          <p className="text-ink-soft italic">{filter ? tb.emptyFiltered : tb.emptyCompleted}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {done.map((item) => (
              <li
                key={item.id}
                style={{ rotate: `${tiltOf(item.id)}deg` }}
                className="relative flex flex-col gap-3 bg-paper p-3 pb-4 shadow-[0_1px_2px_rgb(60_40_30/0.08),0_12px_26px_-18px_rgb(60_40_30/0.5)]"
              >
                {item.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed, private URLs
                  <img
                    src={item.photo.urls.thumb ?? item.photo.urls.display}
                    alt=""
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                ) : (
                  <div aria-hidden className="grid aspect-square w-full place-items-center bg-ivory">
                    {(() => {
                      const Icon = item.category ? CATEGORY_ICON[item.category] : Heart;
                      return <Icon strokeWidth={1.25} className="size-10 text-gold" />;
                    })()}
                  </div>
                )}
                <div className="flex flex-col gap-1 px-1">
                  <h4 className="font-serif text-ink">{item.title}</h4>
                  {item.completedAt ? (
                    <p className="text-caption text-gold-text">
                      {interpolate(tb.completedOn, { date: dayLabel(item.completedAt, locale) })}
                    </p>
                  ) : null}
                  {item.description ? <Details text={item.description} lines={4} className="mt-1" /> : null}
                  <div className="-ml-1 flex flex-wrap gap-x-2">
                    <Button
                      variant="quiet"
                      size="sm"
                      className="h-auto min-h-9 max-w-full shrink justify-start text-left whitespace-normal"
                      onClick={() => setEditing(item)}
                      aria-label={interpolate(tb.editLabel, { title: item.title })}
                    >
                      {tb.edit}
                    </Button>
                    <Button
                      variant="quiet"
                      size="sm"
                      className="h-auto min-h-9 max-w-full shrink justify-start text-left whitespace-normal"
                      disabled={pending}
                      onClick={() => act(() => setBucketCompletion({ id: item.id, completedOn: null }))}
                    >
                      {tb.undo}
                    </Button>
                  </div>
                </div>
                {celebrated === item.id ? <Celebration onDone={() => setCelebrated(null)} /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <BucketDialog
        item={editing === "new" ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        people={people}
        spaceId={spaceId}
        onSaved={(message) => {
          setEditing(null);
          toast(message);
          router.refresh();
        }}
      />

      {/* Mark as done */}
      <Dialog open={completing !== null} onOpenChange={(open) => !open && setCompleting(null)}>
        <DialogContent title={tb.doneTitle} description={completing?.item.title}>
          {completing ? (
            <form
              className="flex flex-col gap-6"
              onSubmit={(event) => {
                event.preventDefault();
                complete();
              }}
            >
              <Field label={tb.doneLabel} className="max-w-56">
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    required
                    max={today()}
                    value={completing.on}
                    onChange={(event) => setCompleting({ ...completing, on: event.target.value })}
                  />
                )}
              </Field>
              <DialogActions>
                <Button type="button" variant="quiet" onClick={() => setCompleting(null)}>
                  {tb.cancel}
                </Button>
                <Button type="submit" disabled={pending}>
                  {tb.doneConfirm}
                </Button>
              </DialogActions>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** A small burst of hearts over a newly done experience. */
function Celebration({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2200);
    return () => window.clearTimeout(timer);
  }, [onDone]);
  if (reduce) return null;
  const bits = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2;
    return { x: Math.cos(angle) * (60 + (i % 3) * 18), y: Math.sin(angle) * (60 + (i % 3) * 18), gold: i % 2 === 0 };
  });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {bits.map((bit, i) => (
        <motion.span
          key={i}
          className={cn("absolute", bit.gold ? "text-gold" : "text-brand")}
          initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
          animate={{ opacity: [0, 1, 0], x: bit.x, y: bit.y, scale: 1 }}
          transition={{ duration: 1.4, ease: ease.outSoft, delay: (i % 4) * 0.04 }}
        >
          <Heart strokeWidth={0} fill="currentColor" className="size-3.5" />
        </motion.span>
      ))}
    </div>
  );
}

type Draft = {
  title: string;
  description: string;
  category: string;
  targetDate: string;
  /** A new photo chosen, the current one kept, or removed. */
  photo: { kind: "keep" } | { kind: "remove" } | { kind: "new"; file: PreparedFile };
};

const draftOf = (item: BucketItem | null): Draft => ({
  title: item?.title ?? "",
  description: item?.description ?? "",
  category: item?.category ?? "",
  targetDate: item?.targetDate ?? "",
  photo: { kind: "keep" },
});

const PREPARE_ERRORS: Record<string, TogetherError> = {
  unsupportedType: "invalidFile",
  unreadable: "invalidFile",
  fileTooLarge: "fileTooLarge",
};

function BucketDialog({
  item,
  open,
  onOpenChange,
  people,
  spaceId,
  onSaved,
}: {
  item: BucketItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  people: People;
  spaceId: string;
  onSaved: (message: string) => void;
}) {
  const { t } = useI18n();
  const tb = t.together.bucket;
  const [draft, setDraft] = useState<Draft>(() => draftOf(item));
  const [titleError, setTitleError] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  // A new item to edit (or a new one) starts from its own values.
  const [forItem, setForItem] = useState<{ item: BucketItem | null; open: boolean }>({ item, open });
  if (forItem.item !== item || forItem.open !== open) {
    setForItem({ item, open });
    if (open) {
      setDraft(draftOf(item));
      setTitleError(false);
      setRemoving(false);
    }
  }

  // Object URLs for a chosen photo are released when it is replaced or the dialog closes.
  const preview = draft.photo.kind === "new" ? draft.photo.file.previewUrl : null;
  useEffect(() => (preview ? () => URL.revokeObjectURL(preview) : undefined), [preview]);

  const currentPhoto =
    draft.photo.kind === "new"
      ? draft.photo.file.previewUrl
      : draft.photo.kind === "keep"
        ? (item?.photo?.urls.thumb ?? item?.photo?.urls.display ?? null)
        : null;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const prepared = await prepareFile(file);
    if (!prepared.ok || prepared.value.isVideo) {
      if (prepared.ok) URL.revokeObjectURL(prepared.value.previewUrl);
      toast.error(t.together.errors[prepared.ok ? "invalidFile" : (PREPARE_ERRORS[prepared.error] ?? "invalidFile")]);
      return;
    }
    setDraft((current) => ({ ...current, photo: { kind: "new", file: prepared.value } }));
  };

  const save = () => {
    if (!draft.title.trim()) {
      setTitleError(true);
      return;
    }
    startTransition(async () => {
      let photo: Parameters<typeof saveBucketItem>[1]["photo"] = draft.photo.kind === "new" ? "keep" : draft.photo.kind;
      if (draft.photo.kind === "new") {
        setUploading(true);
        const uploaded = await uploadPhoto(spaceId, people.me.id, draft.photo.file);
        setUploading(false);
        if (!uploaded.ok) {
          toast.error(t.together.errors[uploaded.error === "fileTooLarge" ? "fileTooLarge" : "failed"]);
          return;
        }
        photo = uploaded.photo;
      }
      const result = await saveBucketItem(item?.id ?? null, {
        title: draft.title,
        description: draft.description,
        category: isBucketCategory(draft.category) ? draft.category : null,
        targetDate: draft.targetDate || null,
        photo,
      });
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      onSaved(item ? tb.updated : tb.added);
    });
  };

  const remove = () => {
    if (!item) return;
    startTransition(async () => {
      const result = await deleteBucketItem(item.id);
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      onSaved(tb.removed);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={removing ? tb.removeTitle : item ? tb.editTitle : tb.addTitle} description={removing ? tb.removeBody : undefined}>
        {removing ? (
          <DialogActions>
            <Button variant="quiet" onClick={() => setRemoving(false)}>
              {tb.keep}
            </Button>
            <Button variant="danger" disabled={pending} onClick={remove}>
              {tb.removeConfirm}
            </Button>
          </DialogActions>
        ) : (
          <form
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <Field label={tb.titleLabel} error={titleError ? tb.titleRequired : undefined}>
              {(control) => (
                <Input
                  {...control}
                  autoFocus={!item}
                  value={draft.title}
                  maxLength={BUCKET_TITLE_MAX}
                  placeholder={tb.titlePlaceholder}
                  onChange={(event) => {
                    setTitleError(false);
                    setDraft({ ...draft, title: event.target.value });
                  }}
                />
              )}
            </Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label={tb.categoryLabel}>
                {(control) => (
                  <Select
                    {...control}
                    value={draft.category}
                    onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                  >
                    <option value="">{tb.noCategory}</option>
                    {BUCKET_CATEGORIES.map((value) => (
                      <option key={value} value={value}>
                        {tb.categories[value]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={tb.targetLabel}>
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    value={draft.targetDate}
                    onChange={(event) => setDraft({ ...draft, targetDate: event.target.value })}
                  />
                )}
              </Field>
            </div>
            <Field label={tb.descriptionLabel}>
              {(control) => (
                <Textarea
                  {...control}
                  value={draft.description}
                  maxLength={BUCKET_DESCRIPTION_MAX}
                  className="min-h-24"
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                />
              )}
            </Field>

            <div className="flex flex-col gap-3">
              <span className="type-label text-ink">{tb.photoLabel}</span>
              <div className="flex flex-wrap items-center gap-4">
                {currentPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local preview or a signed URL
                  <img src={currentPhoto} alt="" className="size-20 rounded-media object-cover" />
                ) : null}
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden
                  onChange={(event) => {
                    void choose(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <Button type="button" variant="secondary" size="sm" onClick={() => fileInput.current?.click()}>
                  <ImagePlus aria-hidden strokeWidth={1.5} />
                  {currentPhoto ? tb.changePhoto : tb.choosePhoto}
                </Button>
                {currentPhoto ? (
                  <Button
                    type="button"
                    variant="quiet"
                    size="sm"
                    onClick={() => setDraft({ ...draft, photo: item?.photo ? { kind: "remove" } : { kind: "keep" } })}
                  >
                    {tb.removePhoto}
                  </Button>
                ) : null}
              </div>
              {uploading ? (
                <p role="status" className="text-caption text-ink-soft">
                  {tb.uploading}
                </p>
              ) : null}
            </div>

            <DialogActions>
              {item ? (
                <Button type="button" variant="quiet" className="sm:mr-auto" onClick={() => setRemoving(true)}>
                  {tb.delete}
                </Button>
              ) : null}
              <Button type="button" variant="quiet" onClick={() => onOpenChange(false)}>
                {tb.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {item ? tb.saveChanges : tb.save}
              </Button>
            </DialogActions>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * An item's details, cut to a few lines. "More" appears only when the text
 * is actually cut, and opens it in place.
 */
function Details({ text, lines, className }: { text: string; lines: 3 | 4; className?: string }) {
  const { t } = useI18n();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setCut(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text]);

  return (
    <div className={cn("flex flex-col items-start gap-1", className)}>
      <p
        ref={ref}
        className={cn(
          "text-small break-words whitespace-pre-line text-ink-soft",
          !open && (lines === 3 ? "line-clamp-3" : "line-clamp-4"),
        )}
      >
        {text}
      </p>
      {cut || open ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="-mx-1 rounded-control px-1 text-caption text-ink underline decoration-stone underline-offset-4 transition-colors hover:decoration-ink focus-visible:outline-2 focus-visible:outline-brand"
        >
          {open ? t.together.bucket.detailsLess : t.together.bucket.detailsMore}
        </button>
      ) : null}
    </div>
  );
}
