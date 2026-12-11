"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { signIn } from "../actions";
import { signInSchema, type SignInFieldError, type SignInState, type SignInValues } from "../schemas";

const initialState: SignInState = { error: null };

/**
 * Email + password. Validated in the browser for quick feedback, then again
 * by the server action, which is the check that counts.
 */
export function SignInForm() {
  const { locale, t } = useI18n();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "";
  const reason = searchParams.get("reason");

  const [state, formAction, pending] = useActionState(signIn, initialState);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    resetField,
    setFocus,
    formState: { errors },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: { email: "", password: "" },
  });

  // After a failed attempt: clear the password and put the cursor back in it.
  useEffect(() => {
    if (!state.error) return;
    resetField("password");
    setFocus(state.error === "invalidCredentials" ? "password" : "email");
  }, [state, resetField, setFocus]);

  const fieldError = (key: keyof SignInValues) => {
    const code = errors[key]?.message as SignInFieldError | undefined;
    return code ? t.auth.fieldErrors[code] : undefined;
  };

  const notice =
    !state.error && reason === "signed-out"
      ? t.auth.notices.signedOut
      : !state.error && reason === "no-access"
        ? t.auth.notices.noAccess
        : !state.error && reason === "account-deleted"
          ? t.auth.notices.accountDeleted
          : null;

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        void handleSubmit(() => {
          startTransition(() => formAction(new FormData(form)));
        })(event);
      }}
      noValidate
      className="flex flex-col gap-7"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />

      <div aria-live="polite" className="empty:hidden">
        {state.error ? (
          <p role="alert" className="flex gap-2 text-small text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.auth.failures[state.error]}
          </p>
        ) : notice ? (
          <p className="text-small text-ink-soft">{notice}</p>
        ) : null}
      </div>

      <Field label={t.auth.email} error={fieldError("email")}>
        {(control) => (
          <Input
            {...control}
            {...register("email")}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            disabled={pending}
          />
        )}
      </Field>

      <Field label={t.auth.password} error={fieldError("password")}>
        {(control) => (
          <div className="relative">
            <Input
              {...control}
              {...register("password")}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              disabled={pending}
              className="pr-14"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center text-ink-soft transition-colors duration-200 hover:text-ink"
            >
              {showPassword ? <EyeOff aria-hidden className="size-4.5" /> : <Eye aria-hidden className="size-4.5" />}
            </button>
          </div>
        )}
      </Field>

      <Button type="submit" size="lg" disabled={pending} aria-disabled={pending} className="mt-2 w-full">
        {pending ? t.auth.submitting : t.auth.submit}
      </Button>
    </form>
  );
}
