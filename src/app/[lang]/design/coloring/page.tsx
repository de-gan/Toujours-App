import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ILLUSTRATION_IDS } from "@/features/coloring/constants";
import { loadIllustration } from "@/features/coloring/server/illustrations";
import { getI18n } from "@/i18n/server";
import { ColoringDemo } from "./demo";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: `${t.design.title} · ${t.coloring.title}` };
}

/**
 * Development only (404 in production): the real colouring screen and photo
 * conversion, kept in memory. Nothing is saved or uploaded.
 */
export default async function ColoringDesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const pages = await Promise.all(ILLUSTRATION_IDS.map(async (id) => ({ id, page: await loadIllustration(id) })));
  return <ColoringDemo pages={pages} />;
}
