"use client";

/**
 * Preparing one present: how it looks under the tree (paper, tag), when it
 * appears and when it can be opened, what it holds (one of nine kinds, see
 * ContentEditor), and a preview of the opening exactly as the partner will
 * see it, unsaved changes included.
 */
import { ArrowLeft, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Section } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { fromLocalInput, toLocalInput } from "@/features/letters/format";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { cn } from "@/lib/utils";
import { deletePresent, updatePresent } from "../../actions";
import { LABEL_MAX, LABEL_SUGGESTIONS, TITLE_MAX, type Occasion } from "../../constants";
import { localSource } from "../../experiences/local";
import { managePath } from "../../paths";
import { THEME_WRAPPINGS } from "../../themes/catalog";
import { getTheme } from "../../themes/registry";
import type { ActionResult, PresentDraft, PresentView } from "../../types";
import { PresentReveal } from "../present-reveal";
import { Choice } from "@/components/ui/choice";
import { ContentEditor, useContentDraft } from "./content-editor";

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

  const [removing, setRemoving] = useState(false);
  const content = useContentDraft(present);
  const [preview, setPreview] = useState<ReturnType<typeof content.build>>(null);
  const previewSource = useMemo(() => (preview ? localSource({ [present.id]: preview }) : null), [preview, present.id]);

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

  const openPreview = () => {
    const built = content.build(title.trim() || present.title);
    if (!built) {
      toast.error(te.fixFields);
      return;
    }
    setPreview(built);
  };

  const previewView: PresentView = {
    id: present.id,
    label: label || null,
    wrapping,
    position: present.position,
    revealAt: null,
    openable: true,
    openedAt: null,
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Button asChild variant="quiet" size="sm">
          <Link href={managePath(locale)}>
            <ArrowLeft aria-hidden strokeWidth={1.5} />
            {te.back}
          </Link>
        </Button>
        <Button variant="secondary" size="sm" onClick={openPreview} disabled={!theme}>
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
            <p className="text-small text-ink-soft">{interpolate(te.contentsHint, { name: partnerName })}</p>
          </div>
          <ContentEditor present={present} state={content} title={title.trim() || present.title} spaceId={spaceId} userId={userId} />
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
          present={preview ? previewView : null}
          skipOpening={false}
          source={previewSource ?? undefined}
          onClose={() => setPreview(null)}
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
