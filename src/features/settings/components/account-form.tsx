"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { saveDisplayName } from "../actions";
import { DISPLAY_NAME_MAX } from "../constants";
import type { SettingsError, SettingsView } from "../types";
import { useSave } from "./use-save";

/** The name your partner sees, your sign-in email (read-only) and your role. */
export function AccountForm({ account }: { account: SettingsView["account"] }) {
  const { t } = useI18n();
  const ta = t.settings.account;
  const [name, setName] = useState(account.name);
  const [error, setError] = useState<SettingsError | null>(null);
  const { pending, save } = useSave();
  const changed = name.trim() !== account.name.trim();

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save(() => saveDisplayName(name), {
          onError: (code) => {
            setError(code);
            return code === "nameTooLong";
          },
        });
      }}
    >
      <Field label={ta.name} hint={ta.nameHint} error={error === "nameTooLong" ? t.settings.errors[error] : undefined}>
        {(control) => (
          <Input
            {...control}
            value={name}
            maxLength={DISPLAY_NAME_MAX}
            autoComplete="given-name"
            onChange={(change) => {
              setName(change.target.value);
              setError(null);
            }}
          />
        )}
      </Field>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <dt className="type-label text-ink-soft">{ta.email}</dt>
          <dd className="break-all text-ink">{account.email}</dd>
          <dd className="text-caption text-ink-soft">{ta.emailHint}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="type-label text-ink-soft">{ta.role}</dt>
          <dd className="text-ink">{t.auth.role[account.role]}</dd>
        </div>
      </dl>
      <Button type="submit" variant="secondary" disabled={pending || !changed} className="self-start">
        {t.settings.save}
      </Button>
    </form>
  );
}
