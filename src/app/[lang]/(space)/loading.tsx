import { PageLoading } from "@/components/layout/page-loading";

/**
 * Shown while a page in this segment loads its private data, on first load
 * and on navigation between sibling pages (the layout above persists, so its
 * own boundary would not show again).
 */
export default function Loading() {
  return <PageLoading />;
}
