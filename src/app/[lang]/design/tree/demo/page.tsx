import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { TreeDemo } from "./demo";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: `${t.design.title} · ${t.tree.title}` };
}

/**
 * Development only (404 in production): the tree on any day to come, and a
 * proposal for what Dewdrops could buy. In memory: nothing is saved or sent.
 */
export default function TreeDemoPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <TreeDemo />;
}
