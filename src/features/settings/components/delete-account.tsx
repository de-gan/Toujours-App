"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { intlLocale } from "@/i18n/config";
import { deleteAccount } from "../actions";
import type { SettingsError, SettingsView } from "../types";

/**
 * Leaving Toujours: what always goes, what they made (kept for the partner
 * unless they tick the box) and a password to confirm. On success the
 * server redirects to sign-in.
 */
export function DeleteAccount({
  made,
  partnerName,
  hasPartner,
  isOwner,
}: {
  made: SettingsView["made"];
  partnerName: string | null;
  hasPartner: boolean;
  isOwner: boolean;
}) {
  const { t, locale } = useI18n();
  const tl = t.settings.leave;
  const [open, setOpen] = useState(false);
  const [deleteContent, setDeleteContent] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<SettingsError | null>(null);
  const [pending, startTransition] = useTransition();
  const name = partnerName ?? t.settings.notifications.partnerFallback;

  const items = (Object.keys(made) as (keyof typeof made)[])
    .filter((key) => made[key] > 0)
    .map((key) => plural(tl.made[key], made[key], locale));
  const madeText = items.length
    ? new Intl.ListFormat(intlLocale[locale], { type: "conjunction" }).format(items)
    : tl.nothingMade;

  const close = () => {
    setOpen(false);
    setPassword("");
    setDeleteContent(false);
    setError(null);
  };

  const confirm = () =>
    startTransition(async () => {
      // Redirects on success; only failures come back.
      const result = await deleteAccount({ password, deleteContent }, locale);
      if (result.ok) return;
      setError(result.error);
      if (result.error !== "wrongPassword" && result.error !== "currentRequired" && result.error !== "tooManyAttempts")
        toast.error(t.settings.errors[result.error]);
    });

  const passwordError =
    error === "wrongPassword" || error === "currentRequired" || error === "tooManyAttempts"
      ? t.settings.errors[error]
      : undefined;

  return (
    <div className="flex flex-col items-start gap-4">
      <p className="max-w-measure text-small text-ink-soft">{tl.intro}</p>
      <Button type="button" variant="danger" onClick={() => setOpen(true)}>
        {tl.start}
      </Button>
      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogContent title={tl.title} description={tl.intro}>
          <form
            noValidate
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.preventDefault();
              confirm();
            }}
          >
            <p className="text-small text-ink">{tl.always}</p>
            <div className="flex flex-col gap-2">
              <h3 className="type-label text-ink-soft">{tl.keepTitle}</h3>
              <p className="text-small text-ink">{madeText}</p>
              {hasPartner ? (
                <>
                  {items.length ? (
                    <label className="mt-2 flex min-h-11 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={deleteContent}
                        onChange={(event) => setDeleteContent(event.target.checked)}
                        className="mt-1 size-4 accent-[var(--color-primary)]"
                      />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-ink">{tl.deleteContent}</span>
                        <span className="text-caption text-ink-soft">{tl.deleteContentHint}</span>
                      </span>
                    </label>
                  ) : null}
                  {items.length && !deleteContent ? (
                    <p className="text-small text-ink-soft">{interpolate(tl.kept, { name })}</p>
                  ) : null}
                  <p className="text-small text-ink-soft">
                    {interpolate(tl.partnerSafe, { name })}
                    {isOwner ? ` ${interpolate(tl.ownerPasses, { name })}` : null}
                  </p>
                </>
              ) : (
                <p className="text-small text-ink-soft">{tl.keptAlone}</p>
              )}
            </div>
            <Field label={tl.password} hint={tl.passwordHint} error={passwordError}>
              {(control) => (
                <Input
                  {...control}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(change) => {
                    setPassword(change.target.value);
                    setError(null);
                  }}
                />
              )}
            </Field>
            <DialogActions>
              <Button type="button" variant="quiet" onClick={close}>
                {t.settings.cancel}
              </Button>
              <Button type="submit" variant="danger" disabled={pending || !password}>
                {pending ? tl.deleting : tl.confirm}
              </Button>
            </DialogActions>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
