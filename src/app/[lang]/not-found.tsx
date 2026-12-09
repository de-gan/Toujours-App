import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { locale, t } = await getI18n();
  return (
    <main id="main" className="flex min-h-dvh flex-col justify-center px-gutter">
      <div className="flex max-w-measure flex-col items-start gap-4">
        <h1 className="type-title">{t.errors.notFoundTitle}</h1>
        <p className="text-ink-soft">{t.errors.notFoundBody}</p>
        <Button asChild className="mt-4">
          <Link href={`/${locale}`}>{t.errors.backHome}</Link>
        </Button>
      </div>
    </main>
  );
}
