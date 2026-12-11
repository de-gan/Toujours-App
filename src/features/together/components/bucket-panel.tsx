"use client";

/**
 * The shared bucket list. Both of you add experiences and both of you can
 * mark any of them done (with the day it happened) or under way. Only the
 * person who added one can rename, describe or remove it: the database
 * enforces that, the interface just doesn't offer it to the other.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Seal } from "@/components/brand/seal";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { addBucketItem, deleteBucketItem, setBucketCompletion, updateBucketItem } from "../actions";
import { BUCKET_DESCRIPTION_MAX, BUCKET_TITLE_MAX } from "../constants";
import type { BucketItem } from "../types";

type Names = Record<string, string>;
type Editing = { item: BucketItem | null; title: string; description: string; targetDate: string };

/** Today as YYYY-MM-DD in the browser's time zone. */
const today = () =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
/** Calendar days are shown as written, whatever the viewer's zone. */
const day = (value: string, locale: "en" | "fr") =>
  formatDate(value.length === 10 ? `${value}T12:00:00Z` : value, locale, "long", "UTC");

export function BucketPanel({ items, names }: { items: BucketItem[]; names: Names }) {
  const { t, locale } = useI18n();
  const tb = t.together.bucket;
  const router = useRouter();
  const reduce = useReducedMotion();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [titleError, setTitleError] = useState(false);
  const [completing, setCompleting] = useState<{ item: BucketItem; on: string } | null>(null);
  const [removing, setRemoving] = useState<BucketItem | null>(null);
  const [celebrated, setCelebrated] = useState<string | null>(null);

  const pendingItems = items.filter((item) => item.status !== "completed");
  const doneItems = items
    .filter((item) => item.status === "completed")
    .sort((a, b) => Date.parse(b.completedAt ?? b.createdAt) - Date.parse(a.completedAt ?? a.createdAt));

  const act = (
    run: () => Promise<{ ok: true } | { ok: false; error: keyof typeof t.together.errors }>,
    onDone?: () => void,
  ) =>
    startTransition(async () => {
      const result = await run();
      if (!result.ok) {
        toast.error(t.together.errors[result.error]);
        return;
      }
      onDone?.();
      router.refresh();
    });

  const saveItem = () => {
    if (!editing) return;
    if (!editing.title.trim()) {
      setTitleError(true);
      return;
    }
    const input = {
      title: editing.title,
      description: editing.description,
      targetDate: editing.targetDate || null,
    };
    act(
      () => (editing.item ? updateBucketItem(editing.item.id, input) : addBucketItem(input)),
      () => {
        toast(editing.item ? tb.updated : tb.added);
        setEditing(null);
      },
    );
  };

  const complete = () => {
    if (!completing) return;
    const { item, on } = completing;
    act(
      () => setBucketCompletion({ id: item.id, completedOn: on || today(), started: true }),
      () => {
        setCompleting(null);
        setCelebrated(item.id);
        toast(tb.celebrate);
      },
    );
  };

  return (
    <div className="flex flex-col gap-12">
      <div>
        <Button
          onClick={() => {
            setTitleError(false);
            setEditing({ item: null, title: "", description: "", targetDate: "" });
          }}
        >
          <Plus aria-hidden strokeWidth={1.5} />
          {tb.add}
        </Button>
      </div>

      <section aria-labelledby="bucket-pending" className="flex flex-col gap-4">
        <h3 id="bucket-pending" className="type-label text-ink-soft">
          {tb.pending}
        </h3>
        {pendingItems.length === 0 ? (
          <EmptyState title={tb.emptyPending.title} body={tb.emptyPending.body} />
        ) : (
          <ul className="flex max-w-content flex-col">
            {pendingItems.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 border-b border-line py-5 last:border-b-0">
                <div className="flex flex-col gap-1">
                  <p className="font-serif text-subheading text-ink">{item.title}</p>
                  {item.description ? (
                    <p className="max-w-measure text-small whitespace-pre-line text-ink-soft">{item.description}</p>
                  ) : null}
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-soft">
                    <span>{interpolate(tb.addedBy, { name: names[item.createdBy] ?? t.common.formerMember })}</span>
                    {item.targetDate ? (
                      <span>{interpolate(tb.target, { date: day(item.targetDate, locale) })}</span>
                    ) : null}
                    {item.status === "in_progress" ? <span className="text-gold-text">{tb.inProgress}</span> : null}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={pending} onClick={() => setCompleting({ item, on: today() })}>
                    {tb.markDone}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    aria-pressed={item.status === "in_progress"}
                    onClick={() =>
                      act(() =>
                        setBucketCompletion({ id: item.id, completedOn: null, started: item.status !== "in_progress" }),
                      )
                    }
                  >
                    {item.status === "in_progress" ? tb.notStarted : tb.start}
                  </Button>
                  {item.mine ? (
                    <>
                      <Button
                        size="sm"
                        variant="quiet"
                        onClick={() => {
                          setTitleError(false);
                          setEditing({
                            item,
                            title: item.title,
                            description: item.description ?? "",
                            targetDate: item.targetDate ?? "",
                          });
                        }}
                      >
                        {tb.edit}
                      </Button>
                      <Button size="sm" variant="quiet" onClick={() => setRemoving(item)}>
                        {tb.delete}
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="bucket-done" className="flex flex-col gap-4">
        <h3 id="bucket-done" className="type-label text-ink-soft">
          {tb.completed}
        </h3>
        {doneItems.length === 0 ? (
          <p className="text-ink-soft italic">{tb.emptyCompleted}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {doneItems.map((item) => (
              <li
                key={item.id}
                className="relative flex flex-col gap-2 rounded-media bg-ivory p-5 shadow-[inset_0_0_0_1px_var(--color-line)]"
              >
                <AnimatePresence>
                  {celebrated === item.id ? (
                    <motion.div
                      key="seal"
                      aria-hidden
                      className="absolute top-4 right-4"
                      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.6, rotate: -24 }}
                      animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: -8 }}
                      transition={{ duration: duration.reveal, ease: ease.outSoft }}
                    >
                      <Seal size={44} />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
                <p className="pr-12 font-serif text-subheading text-ink">{item.title}</p>
                {item.completedAt ? (
                  <p className="text-caption text-gold-text">
                    {interpolate(tb.completedOn, { date: day(item.completedAt, locale) })}
                  </p>
                ) : null}
                {item.description ? <p className="text-small text-ink-soft">{item.description}</p> : null}
                <Button
                  size="sm"
                  variant="quiet"
                  className="self-start"
                  disabled={pending}
                  onClick={() => act(() => setBucketCompletion({ id: item.id, completedOn: null, started: true }))}
                >
                  {tb.undo}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Add / edit */}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent title={editing?.item ? tb.editTitle : tb.addTitle}>
          {editing ? (
            <form
              className="flex flex-col gap-6"
              onSubmit={(event) => {
                event.preventDefault();
                saveItem();
              }}
            >
              <Field label={tb.titleLabel} error={titleError ? tb.titleRequired : undefined}>
                {(control) => (
                  <Input
                    {...control}
                    autoFocus
                    value={editing.title}
                    maxLength={BUCKET_TITLE_MAX}
                    placeholder={tb.titlePlaceholder}
                    onChange={(event) => {
                      setTitleError(false);
                      setEditing({ ...editing, title: event.target.value });
                    }}
                  />
                )}
              </Field>
              <Field label={tb.descriptionLabel}>
                {(control) => (
                  <Textarea
                    {...control}
                    value={editing.description}
                    maxLength={BUCKET_DESCRIPTION_MAX}
                    className="min-h-24"
                    onChange={(event) => setEditing({ ...editing, description: event.target.value })}
                  />
                )}
              </Field>
              <Field label={tb.targetLabel} className="max-w-56">
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    value={editing.targetDate}
                    onChange={(event) => setEditing({ ...editing, targetDate: event.target.value })}
                  />
                )}
              </Field>
              <DialogActions>
                <Button type="button" variant="quiet" onClick={() => setEditing(null)}>
                  {tb.cancel}
                </Button>
                <Button type="submit" disabled={pending}>
                  {editing.item ? tb.saveChanges : tb.save}
                </Button>
              </DialogActions>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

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

      {/* Remove */}
      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent title={tb.removeTitle} description={tb.removeBody}>
          <DialogActions>
            <Button variant="quiet" onClick={() => setRemoving(null)}>
              {tb.keep}
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => {
                const item = removing;
                if (!item) return;
                act(
                  () => deleteBucketItem(item.id),
                  () => {
                    setRemoving(null);
                    toast(tb.removed);
                  },
                );
              }}
            >
              {tb.removeConfirm}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}
