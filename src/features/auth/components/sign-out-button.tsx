"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { signOut } from "../actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  const { t } = useI18n();
  return (
    <Button type="submit" variant="secondary" disabled={pending}>
      {pending ? t.auth.signingOut : t.auth.signOut}
    </Button>
  );
}

/** Signs out this device only. Works without JavaScript. */
export function SignOutButton() {
  const { locale } = useI18n();
  return (
    <form action={signOut}>
      <input type="hidden" name="locale" value={locale} />
      <SubmitButton />
    </form>
  );
}
