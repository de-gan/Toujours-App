"use client";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

/** Route-level error boundary: says what happened and offers the one fix. */
export default function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  return (
    <main id="main" className="flex min-h-dvh flex-col justify-center px-gutter">
      <div className="flex max-w-measure flex-col items-start gap-4">
        <h1 className="type-title">{t.errors.title}</h1>
        <p className="text-ink-soft">{t.errors.body}</p>
        <Button className="mt-4" onClick={reset}>
          {t.errors.retry}
        </Button>
      </div>
    </main>
  );
}
