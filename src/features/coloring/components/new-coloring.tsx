"use client";

/**
 * The empty place in the gallery, the size of a picture: it opens the choice
 * of what to color next, a photo of their own or one of the illustrations.
 * One already started opens where it was left.
 */
import { ImagePlus, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { startIllustration } from "../actions";
import { ILLUSTRATION_IDS, difficultyOf, type IllustrationId } from "../constants";
import { ILLUSTRATIONS, illustrationThumb } from "../illustrations";
import { createPath, workPath } from "../paths";
import type { WorkCard } from "../types";
import { CardCaption, CardPicture, cardPlaceholder } from "./work-card";

export function NewColoring({ works }: { works: WorkCard[] }) {
  const { locale, t } = useI18n();
  const tc = t.coloring;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState<IllustrationId | null>(null);
  const [busy, act] = useTransition();

  // The one the two of you share comes before your own.
  const started = new Map<IllustrationId, WorkCard>();
  for (const work of works) {
    if (work.source.kind === "illustration" && (work.shared || !started.has(work.source.id))) started.set(work.source.id, work);
  }

  const start = (id: IllustrationId) => {
    setOpening(id);
    act(async () => {
      const work = started.get(id);
      const result = work ? ({ ok: true, data: work.id } as const) : await startIllustration(id);
      if (!result.ok) return void toast.error(tc.errors[result.error]);
      // This page may be kept behind the next one: it comes back closed.
      setOpen(false);
      router.push(workPath(locale, result.data));
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="group block w-full cursor-pointer rounded-media text-center">
        <span className={cardPlaceholder}>
          <Plus aria-hidden strokeWidth={1.1} className="size-9 text-brand" />
          <span className="font-serif text-[1.375rem] leading-snug text-ink">{tc.new.label}</span>
        </span>
      </DialogTrigger>
      <DialogContent title={tc.new.title} description={tc.new.body} className="sm:w-[min(52rem,calc(100vw-3rem))]">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
          <li>
            <Link href={createPath(locale)} onClick={() => setOpen(false)} className="group block rounded-media">
              <span className={cardPlaceholder}>
                <ImagePlus aria-hidden strokeWidth={1.1} className="size-9 text-brand" />
              </span>
              <CardCaption title={tc.new.photo} detail={tc.new.photoDetail} share={null} finished={false} shared={false} finishedLabel="" sharedLabel="" />
            </Link>
          </li>
          {ILLUSTRATION_IDS.map((id) => {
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
                      finished
                        ? tc.done
                        : share !== null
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
      </DialogContent>
    </Dialog>
  );
}
