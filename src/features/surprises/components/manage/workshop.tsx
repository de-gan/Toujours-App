"use client";

/**
 * The owner's workshop for the current occasion: its words and when it
 * opens, then the presents under the tree in order, each with where it
 * stands (draft, waiting, locked until…, open, opened). Kept deliberately
 * plain: this is a tool, the scene is the experience.
 */
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/field";
import { fromLocalInput, toLocalInput } from "@/features/letters/format";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { createPresent, deletePresent, movePresent, updateExperience } from "../../actions";
import { INTRO_MAX, MAX_PRESENTS, TITLE_MAX } from "../../constants";
import { presentEditorPath, surprisesPath } from "../../paths";
import { experienceOpen, presentPhase } from "../../state";
import { getTheme } from "../../themes/registry";
import type { ActionResult, ExperienceView, PresentDraft } from "../../types";
import { Choice } from "@/components/ui/choice";

export function Workshop({
  experience,
  presents,
  partnerName,
  checkedAt,
  timeZone: fallbackZone,
}: {
  experience: ExperienceView;
  presents: PresentDraft[];
  partnerName: string;
  checkedAt: number;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tw = t.surprises.workshop;
  const router = useRouter();
  const timeZone = useTimeZone(fallbackZone);
  const theme = getTheme(experience.occasion);
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(experience.title);
  const [description, setDescription] = useState(experience.description ?? "");
  const [ready, setReady] = useState(experience.status === "published");
  const [publishAt, setPublishAt] = useState<string>(experience.publishAt);
  const [titleError, setTitleError] = useState(false);
  const [removing, setRemoving] = useState<PresentDraft | null>(null);

  const run = <T,>(action: () => Promise<ActionResult<T>>, onDone?: (data: T) => void) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(t.surprises.errors[result.error]);
        return;
      }
      onDone?.(result.data);
      router.refresh();
    });

  const save = () => {
    if (!title.trim()) {
      setTitleError(true);
      return;
    }
    run(
      () => updateExperience({ id: experience.id, title, description, ready, publishAt }),
      () => toast(tw.saved),
    );
  };

  const status = !ready
    ? interpolate(tw.statusDraft, { name: partnerName })
    : experienceOpen({ status: "published", publishAt }, checkedAt)
      ? interpolate(tw.statusOpen, { name: partnerName })
      : interpolate(tw.statusScheduled, { name: partnerName, date: formatDate(publishAt, locale, "long", timeZone) });

  const phaseText = (present: PresentDraft) => {
    const phase = presentPhase(present, checkedAt);
    if (phase === "draft") return tw.phase.draft;
    if (phase === "waiting")
      return interpolate(tw.phase.waiting, { date: formatDate(present.publishAt, locale, "long", timeZone) });
    if (phase === "locked")
      return interpolate(tw.phase.locked, { date: formatDate(present.revealAt!, locale, "long", timeZone) });
    return present.openedAt
      ? interpolate(tw.phase.opened, {
          name: partnerName,
          date: formatDate(present.openedAt, locale, "long", timeZone),
        })
      : tw.phase.open;
  };

  return (
    <>
      <Section aria-labelledby="workshop-occasion" className="max-w-content">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h2 id="workshop-occasion" className="type-heading text-ink">
              {tw.occasionTitle}
            </h2>
            <p className="text-ink-soft">{status}</p>
          </div>
          <form
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <Field
              label={tw.headline}
              hint={tw.headlineHint}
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
            <Field label={tw.intro}>
              {(control) => (
                <Textarea
                  {...control}
                  value={description}
                  maxLength={INTRO_MAX}
                  className="min-h-24"
                  onChange={(event) => setDescription(event.target.value)}
                />
              )}
            </Field>
            <Choice
              legend={interpolate(tw.visibility, { name: partnerName })}
              value={ready ? "ready" : "draft"}
              onChange={(value) => setReady(value === "ready")}
              options={[
                { value: "draft", label: tw.draft, hint: interpolate(tw.draftHint, { name: partnerName }) },
                { value: "ready", label: tw.ready, hint: interpolate(tw.readyHint, { name: partnerName }) },
              ]}
            />
            {ready ? (
              <Field label={tw.opensAt} hint={tw.opensAtHint} className="max-w-72">
                {(control) => (
                  <Input
                    {...control}
                    type="datetime-local"
                    value={toLocalInput(publishAt, timeZone)}
                    onChange={(event) => setPublishAt(fromLocalInput(event.target.value) ?? publishAt)}
                  />
                )}
              </Field>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={pending}>
                {tw.save}
              </Button>
              <Button asChild variant="quiet">
                <Link href={surprisesPath(locale)}>{interpolate(tw.seeAs, { name: partnerName })}</Link>
              </Button>
            </div>
          </form>
        </div>
      </Section>

      <Section aria-labelledby="workshop-presents" className="max-w-content">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="workshop-presents" className="type-heading text-ink">
                {tw.presentsTitle}
              </h2>
              <p className="text-small text-ink-soft">
                {interpolate(tw.count, { count: presents.length, max: MAX_PRESENTS })}
              </p>
            </div>
            <Button
              disabled={pending || presents.length >= MAX_PRESENTS}
              onClick={() =>
                run(
                  () => createPresent({ experienceId: experience.id, locale }),
                  (data) => router.push(presentEditorPath(locale, data.id)),
                )
              }
            >
              <Plus aria-hidden strokeWidth={1.5} />
              {tw.add}
            </Button>
          </div>

          {presents.length === 0 ? (
            <EmptyState title={tw.emptyTitle} body={interpolate(tw.emptyBody, { name: partnerName })} />
          ) : (
            <ol className="flex flex-col">
              {presents.map((present, index) => (
                <li key={present.id} className="flex items-center gap-4 border-b border-line py-4 last:border-b-0">
                  {theme ? <theme.Swatch wrapping={present.wrapping ?? ""} className="w-14 shrink-0 sm:w-16" /> : null}
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Link
                      href={presentEditorPath(locale, present.id)}
                      className="truncate font-serif text-subheading text-ink underline-offset-4 hover:underline"
                    >
                      {present.title}
                    </Link>
                    {present.label ? <p className="truncate text-small text-ink-soft italic">{present.label}</p> : null}
                    <p className="flex flex-wrap gap-x-3 text-caption text-ink-soft">
                      <span>{phaseText(present)}</span>
                      <span>{present.type ? t.surprises.types[present.type].name : tw.unfilled}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <Button
                      size="icon"
                      variant="quiet"
                      aria-label={interpolate(tw.moveUp, { title: present.title })}
                      disabled={pending || index === 0}
                      onClick={() => run(() => movePresent({ id: present.id, direction: "up" }))}
                    >
                      <ArrowUp strokeWidth={1.5} />
                    </Button>
                    <Button
                      size="icon"
                      variant="quiet"
                      aria-label={interpolate(tw.moveDown, { title: present.title })}
                      disabled={pending || index === presents.length - 1}
                      onClick={() => run(() => movePresent({ id: present.id, direction: "down" }))}
                    >
                      <ArrowDown strokeWidth={1.5} />
                    </Button>
                    <Button
                      size="sm"
                      variant="quiet"
                      className="hidden sm:inline-flex"
                      onClick={() => setRemoving(present)}
                    >
                      {tw.delete}
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Section>

      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent
          title={tw.deleteTitle}
          description={removing ? interpolate(tw.deleteBody, { title: removing.title }) : null}
        >
          <DialogActions>
            <Button variant="quiet" onClick={() => setRemoving(null)}>
              {tw.keep}
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => {
                const present = removing;
                if (!present) return;
                run(
                  () => deletePresent(present.id),
                  () => {
                    setRemoving(null);
                    toast(tw.deleted);
                  },
                );
              }}
            >
              {tw.deleteConfirm}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}
