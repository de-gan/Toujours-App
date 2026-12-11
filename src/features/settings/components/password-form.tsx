"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { changePassword } from "../actions";
import { PASSWORD_MAX } from "../constants";
import type { SettingsError } from "../types";
import { useSave } from "./use-save";

const empty = { current: "", next: "", confirm: "" };

/** The current password first (checked on the server), then the new one twice. */
export function PasswordForm({ email }: { email: string | null }) {
  const { t } = useI18n();
  const tp = t.settings.password;
  const te = t.settings.errors;
  const [values, setValues] = useState(empty);
  const [error, setError] = useState<SettingsError | null>(null);
  const { pending, save } = useSave();

  const set = (key: keyof typeof empty, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setError(null);
  };
  const errorFor = (codes: SettingsError[]) => (error && codes.includes(error) ? te[error] : undefined);

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save(() => changePassword(values), {
          success: tp.changed,
          onDone: () => setValues(empty),
          onError: (code) => {
            setError(code);
            return code !== "failed" && code !== "notSignedIn" && code !== "invalidInput";
          },
        });
      }}
    >
      <p className="max-w-measure text-small text-ink-soft">{tp.intro}</p>
      {/* For password managers: which account this is for. */}
      <input type="email" name="username" autoComplete="username" value={email ?? ""} readOnly hidden />
      <Field label={tp.current} error={errorFor(["currentRequired", "wrongPassword", "tooManyAttempts"])}>
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="current-password"
            value={values.current}
            onChange={(change) => set("current", change.target.value)}
          />
        )}
      </Field>
      <Field
        label={tp.next}
        error={errorFor(["passwordTooShort", "passwordTooLong", "passwordUnchanged", "weakPassword"])}
      >
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            value={values.next}
            onChange={(change) => set("next", change.target.value)}
          />
        )}
      </Field>
      <Field label={tp.confirm} error={errorFor(["passwordsDiffer"])}>
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            value={values.confirm}
            onChange={(change) => set("confirm", change.target.value)}
          />
        )}
      </Field>
      <Button
        type="submit"
        variant="secondary"
        disabled={pending || !values.current || !values.next || !values.confirm}
        className="self-start"
      >
        {tp.submit}
      </Button>
    </form>
  );
}
