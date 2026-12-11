"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { createExperience } from "../actions";
import type { Occasion } from "../constants";
import { managePath } from "../paths";

/** Owner only: starts preparing an occasion (a draft) and opens the workshop. */
export function StartPreparing({ occasion }: { occasion: Occasion }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await createExperience({ occasion, locale });
          if (!result.ok) {
            toast.error(t.surprises.errors[result.error]);
            return;
          }
          router.push(managePath(locale));
        })
      }
    >
      {t.surprises.themes[occasion as keyof typeof t.surprises.themes].start}
    </Button>
  );
}
