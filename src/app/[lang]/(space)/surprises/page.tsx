import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { Button } from "@/components/ui/button";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { StartPreparing } from "@/features/surprises/components/start-preparing";
import { SurprisesStage } from "@/features/surprises/components/surprises-stage";
import { managePath } from "@/features/surprises/paths";
import { loadStage } from "@/features/surprises/server/queries";
import { getI18n } from "@/i18n/server";
import { formatDate, interpolate } from "@/i18n/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.surprises };
}

/**
 * Surprises: the current occasion as a scene to step into. The partner sees
 * what is ready for them (locked presents only as wrapping); the owner sees
 * the same thing as a preview, with a way into the workshop.
 */
async function SurprisesPageContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();
  const [stage, people, timeZone] = await Promise.all([
    loadStage(supabase, member),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
  ]);
  const owner = member.role === "owner";
  const partnerName = people.partner?.name ?? t.surprises.partner;

  if (!stage) {
    return (
      <>
        <PageHeader title={t.nav.surprises} standfirst={t.pages.surprisesIntro} />
        <EmptyState
          className="mt-section"
          title={owner ? t.surprises.empty.ownerTitle : t.surprises.empty.title}
          body={owner ? interpolate(t.surprises.empty.ownerBody, { name: partnerName }) : t.surprises.empty.body}
          action={owner ? <StartPreparing occasion="christmas" /> : undefined}
        />
      </>
    );
  }

  const { experience } = stage;
  return (
    <>
      {owner ? (
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-measure text-small text-ink-soft">
            <span className="type-label mr-2 text-ink">{t.surprises.preview.label}</span>
            {stage.visibleToPartner
              ? interpolate(t.surprises.preview.visible, { name: partnerName })
              : experience.status === "draft"
                ? interpolate(t.surprises.preview.draft, { name: partnerName })
                : interpolate(t.surprises.preview.scheduled, {
                    name: partnerName,
                    date: formatDate(experience.publishAt, locale, "long", timeZone ?? undefined),
                  })}
          </p>
          <Button asChild variant="secondary" size="sm" className="self-start sm:self-auto">
            <Link href={managePath(locale)}>{t.surprises.preview.manage}</Link>
          </Button>
        </div>
      ) : null}
      {/* Full-bleed: the scene runs edge to edge under the navigation. */}
      <div
        className={owner ? "mx-[calc(50%-50vw)] lg:-mb-section" : "mx-[calc(50%-50vw)] -mt-8 lg:-mt-20 lg:-mb-section"}
      >
        <SurprisesStage
          experience={experience}
          presents={stage.presents}
          preview={stage.preview}
          nextChangeAt={stage.nextChangeAt}
          timeZone={timeZone}
        />
      </div>
    </>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function SurprisesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <SurprisesPageContent />
    </Suspense>
  );
}
