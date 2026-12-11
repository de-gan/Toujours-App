import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SurprisesStage } from "@/features/surprises/components/surprises-stage";
import { CHRISTMAS_WRAPPINGS } from "@/features/surprises/themes/christmas/wrappings";
import type { ExperienceView, PresentView } from "@/features/surprises/types";
import { getI18n } from "@/i18n/server";

/**
 * The Christmas scene with sample presents, to review the art and the
 * opening without touching the database. Development only: 404 in
 * production, and nothing here is saved or recorded (preview mode).
 */
export const metadata: Metadata = { title: "Christmas scene" };

type Dictionary = Awaited<ReturnType<typeof getI18n>>["t"];

/** Sample data around the current moment (a plain function: it reads the clock). */
function sample(t: Dictionary, count: number) {
  const now = Date.now();
  const labels = Object.values(t.surprises.labels);
  const experience: ExperienceView = {
    id: "00000000-0000-4000-8000-000000000000",
    occasion: "christmas",
    title: t.surprises.themes.christmas.defaultTitle,
    description: t.surprises.themes.christmas.defaultIntro,
    status: "published",
    publishAt: new Date(now).toISOString(),
  };
  const presents: PresentView[] = Array.from({ length: count }, (_, i) => {
    const locked = i % 3 === 1;
    return {
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      label: i % 4 === 3 ? null : labels[i % labels.length],
      wrapping: CHRISTMAS_WRAPPINGS[i % CHRISTMAS_WRAPPINGS.length],
      position: i,
      revealAt: locked ? new Date(now + (i + 1) * 86_400_000).toISOString() : null,
      contents: locked
        ? null
        : {
            title: t.surprises.editor.defaultTitle,
            items: [
              { id: `n${i}`, kind: "note", text: t.design.specimenQuote, media: null },
              { id: `l${i}`, kind: "letter", text: t.design.specimenLetter, media: null },
            ],
          },
      openedAt: i === 2 ? new Date(now).toISOString() : null,
    };
  });
  return { experience, presents };
}

async function Preview({ searchParams }: { searchParams: PageProps<"/[lang]/design/christmas">["searchParams"] }) {
  await connection();
  const { count } = await searchParams;
  const n = Math.min(12, Math.max(0, Number(count ?? 9) || 0));
  const { t } = await getI18n();
  const { experience, presents } = sample(t, n);
  return <SurprisesStage experience={experience} presents={presents} preview nextChangeAt={null} timeZone={null} />;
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
