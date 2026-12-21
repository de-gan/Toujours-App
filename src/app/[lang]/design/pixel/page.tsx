import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isLocale } from "@/i18n/config";
import { PixelReview } from "./_pixel/review";

/**
 * PROTOTYPE: a pixel-art direction for Our Little World, for review.
 * Development only (404 in production). Nothing here is used by the app:
 * no data is read or written; the scenes are drawn from code on the live
 * geometry (scene/meadow.ts, the living room's grid) to show they fit.
 *
 *   ?scene=garden|house|grove|system  ?phase=day|evening|night  ?native=1
 */
export const metadata: Metadata = { title: "Pixel art prototype" };

async function Review({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <PixelReview locale={isLocale(lang) ? lang : "en"} />;
}

export default function PixelPrototypePage({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <Review params={params} />
    </Suspense>
  );
}
