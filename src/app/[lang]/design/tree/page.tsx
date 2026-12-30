import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { TreeReview } from "./review";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: `${t.design.title} · ${t.tree.title}` };
}

/**
 * Development only (404 in production): the real tree page kept in memory,
 * with its age and its light to choose. Nothing is saved or sent.
 */
export default function TreeDesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <TreeReview />;
}
