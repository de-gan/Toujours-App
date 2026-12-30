import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { getI18n } from "@/i18n/server";

/**
 * The loading state of a page in the space: the shape of a page header
 * (hairline title, standfirst, actions) and the top of its content, so
 * nothing jumps when the page arrives. It fades in after a moment, so a page
 * that is ready quickly doesn't flash it. Deterministic, as fallbacks must be.
 */
export async function PageLoading() {
  const { t } = await getI18n();
  return (
    <div role="status" className="loading-late flex flex-col gap-8 lg:gap-10">
      <span className="sr-only">{t.common.loading}</span>
      <Skeleton className="h-[clamp(3rem,0.6rem+10vw,10rem)] w-3/4 max-w-3xl" />
      <SkeletonText lines={2} className="max-w-measure" />
      <div aria-hidden className="flex gap-3">
        <Skeleton className="h-12 w-40" />
        <Skeleton className="h-12 w-32" />
      </div>
      <Skeleton className="mt-section h-[clamp(15rem,10rem+22vw,30rem)] w-full" />
    </div>
  );
}
