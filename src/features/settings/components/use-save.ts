"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import type { ActionResult, SettingsError } from "../types";

/**
 * Runs a Settings action: a toast on success (and a refresh, so server-read
 * parts of the page catch up), or the translated error. Returns the error
 * code so a form can show it beside the field.
 */
export function useSave() {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const save = (
    action: () => Promise<ActionResult>,
    {
      success = t.settings.saved,
      onError,
      onDone,
    }: {
      success?: string;
      onError?: (error: SettingsError) => boolean | void;
      onDone?: () => void;
    } = {},
  ) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        // onError returning true means the form shows the error itself.
        if (!onError?.(result.error)) toast.error(t.settings.errors[result.error]);
        return;
      }
      toast.success(success);
      onDone?.();
      router.refresh();
    });

  return { pending, save };
}
