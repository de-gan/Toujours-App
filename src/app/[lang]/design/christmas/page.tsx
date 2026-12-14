import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { isPresentType } from "@/features/surprises/experiences/schemas";
import { SampleStage } from "./sample-stage";

/**
 * The Christmas scene with one sample present of each kind (and, past
 * nine, wrapped ones), to review the art, the openings and the games
 * without touching the database. Development only: 404 in production, and
 * nothing here is saved or recorded (preview mode).
 */
export const metadata: Metadata = { title: "Christmas scene" };

async function Preview({ searchParams }: { searchParams: PageProps<"/[lang]/design/christmas">["searchParams"] }) {
  await connection();
  const { count, kind } = await searchParams;
  const n = Math.min(12, Math.max(0, Number(count ?? 9) || 0));
  // ?kind=quiz puts that kind first (with ?count=1, alone under the tree): for tests and review.
  return <SampleStage count={n} first={isPresentType(kind) ? kind : null} />;
}

export default function ChristmasDesignPage({ searchParams }: PageProps<"/[lang]/design/christmas">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="min-h-dvh bg-[#2a1b13]">
      <Suspense>
        <Preview searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
