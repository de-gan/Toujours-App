import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { CreateFromPhoto } from "@/features/coloring/components/create-from-photo";
import { coloringPath } from "@/features/coloring/paths";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.coloring.create.title };
}

async function CreateContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const { partner } = await getSpacePeople(await createSupabaseServerClient(), member);
  return (
    <>
      <Link
        href={coloringPath(locale)}
        className="inline-flex min-h-11 items-center gap-2 text-small font-medium text-ink-soft transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" strokeWidth={1.5} />
        {t.coloring.create.back}
      </Link>
      <PageHeader title={t.coloring.create.title} className="mt-6 mb-8 lg:mb-10" />
      <CreateFromPhoto spaceId={member.spaceId} userId={member.id} partner={partner ? (partner.name ?? t.together.someone) : null} />
    </>
  );
}

export default function CreatePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CreateContent />
    </Suspense>
  );
}
