"use client";

/** The built-in illustrations, by category. Opening one starts it, or goes on where it was left. */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { startIllustration } from "../actions";
import { CATEGORY_IDS, ILLUSTRATION_CATEGORY, ILLUSTRATION_IDS, difficultyOf, type CategoryId, type IllustrationId } from "../constants";
import { ILLUSTRATIONS, illustrationThumb } from "../illustrations";
import { workPath } from "../paths";
import type { WorkCard } from "../types";
import { CardCaption, CardPicture, galleryGrid } from "./work-card";

export function Discover({ works }: { works: WorkCard[] }) {
  const { locale, t } = useI18n();
  const tc = t.coloring;
  const router = useRouter();
  const [category, setCategory] = useState<CategoryId | null>(null);
  const [opening, setOpening] = useState<IllustrationId | null>(null);
  const [busy, open] = useTransition();

  // The one the two of you share comes before your own.
  const started = new Map<IllustrationId, WorkCard>();
  for (const work of works) {
    if (work.source.kind === "illustration" && (work.shared || !started.has(work.source.id))) started.set(work.source.id, work);
  }

  const start = (id: IllustrationId) => {
    setOpening(id);
    open(async () => {
      const work = started.get(id);
      const result = work ? ({ ok: true, data: work.id } as const) : await startIllustration(id);
      if (result.ok) router.push(workPath(locale, result.data));
      else toast.error(tc.errors[result.error]);
    });
  };

  return (
    <>
      <div role="group" aria-label={tc.categories.label} className="-mx-gutter mb-8 flex [scrollbar-width:none] gap-2 overflow-x-auto px-gutter [&::-webkit-scrollbar]:hidden">
        {([null, ...CATEGORY_IDS] as const).map((id) => (
          <button
            key={id ?? "all"}
            type="button"
            aria-pressed={category === id}
            onClick={() => setCategory(id)}
            className={cn(
              "min-h-11 shrink-0 cursor-pointer rounded-control px-4 text-small font-medium transition-colors duration-200",
              category === id ? "bg-primary text-on-primary" : "bg-ivory text-ink-soft hover:text-ink",
            )}
          >
            {id ? tc.categories[id] : tc.categories.all}
          </button>
        ))}
      </div>
      <ul className={galleryGrid}>
        {ILLUSTRATION_IDS.filter((id) => !category || ILLUSTRATION_CATEGORY[id] === category).map((id) => {
          const { w, h, regions, colors } = ILLUSTRATIONS[id];
          const work = started.get(id);
          const finished = Boolean(work?.completedAt);
          const share = work ? work.filled / work.regions : null;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => start(id)}
                disabled={busy}
                className={cn("group block w-full cursor-pointer rounded-media text-left transition-opacity duration-200", busy && opening !== id && "opacity-60")}
              >
                <CardPicture src={illustrationThumb(id)} alt="" width={w} height={h} finished={finished} />
                <CardCaption
                  title={tc.illustrations[id]}
                  detail={
                    share !== null && !finished
                      ? interpolate(tc.percentDone, { percent: Math.floor(share * 100) })
                      : `${tc.difficulty[difficultyOf(regions)]} · ${plural(tc.colors, colors, locale)}`
                  }
                  share={share}
                  finished={finished}
                  shared={Boolean(work?.shared)}
                  finishedLabel={tc.done}
                  sharedLabel={tc.share.badge}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
