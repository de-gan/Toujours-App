import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PageLoading } from "@/components/layout/page-loading";
import { getSpacePeople } from "@/features/auth/people";
import { requireMember } from "@/features/auth/session";
import { viewerTimeZone } from "@/features/letters/server/queries";
import { TogetherExperience } from "@/features/together/components/together-experience";
import { loadDistanceUnit } from "@/features/settings/server/queries";
import { getDistance, listBucket, listMoods } from "@/features/together/server/queries";
import { getI18n } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.together };
}

/**
 * Together: the distance between you, how you both feel, and what you want
 * to do together. Everything is read as the member under RLS; the partner's
 * coordinates never leave the database (get_together_distance).
 */
async function TogetherPageContent() {
  const { locale, t } = await getI18n();
  const member = await requireMember(locale);
  const supabase = await createSupabaseServerClient();

  const [moods, bucket, distance, people, timeZone, distanceUnit] = await Promise.all([
    listMoods(supabase, member, 90),
    listBucket(supabase, member),
    getDistance(supabase, member),
    getSpacePeople(supabase, member),
    viewerTimeZone(supabase, member),
    loadDistanceUnit(supabase, member),
  ]);

  return (
    <>
      <PageHeader title={t.nav.together} standfirst={t.pages.togetherIntro} />
      <TogetherExperience
        spaceId={member.spaceId}
        me={people.me}
        partner={people.partner}
        moods={moods}
        bucket={bucket}
        distance={distance}
        distanceUnit={distanceUnit}
        timeZone={timeZone}
      />
    </>
  );
}

/** The boundary lives in the page so navigations show the fallback at once. */
export default function TogetherPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <TogetherPageContent />
    </Suspense>
  );
}
