"use client";

/** The colorings this person has started and the ones shared with them: under way, or finished. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { joinChannel } from "@/lib/realtime/join-channel";
import { coloringPath, workPath } from "../paths";
import type { WorkCard } from "../types";
import { NewColoring } from "./new-coloring";
import { CardCaption, CardPicture, galleryGrid } from "./work-card";

export function Gallery({ works, spaceId, view }: { works: WorkCard[]; spaceId: string; view: "going" | "finished" }) {
  const { locale, t } = useI18n();
  const tc = t.coloring;
  const router = useRouter();

  // My partner started or shared something, or coloured in something shared.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };
    const leave = joinChannel((supabase) => supabase.channel(`coloring:${spaceId}`, { config: { private: true } }).on("broadcast", { event: "changed" }, soon), soon);
    return () => {
      clearTimeout(timer);
      leave();
    };
  }, [spaceId, router]);

  const shown = works.filter((work) => Boolean(work.completedAt) === (view === "finished"));

  if (view === "finished" && shown.length === 0) {
    return (
      <EmptyState
        title={tc.gallery.emptyTitle}
        body={tc.gallery.emptyBody}
        action={<Button asChild><Link href={coloringPath(locale)}>{tc.gallery.emptyAction}</Link></Button>}
      />
    );
  }

  return (
    <ul className={galleryGrid}>
      {view === "going" ? <li><NewColoring works={works} /></li> : null}
      {shown.map((work) => {
        const share = work.filled / work.regions;
        return (
          <li key={work.id}>
            <Link href={workPath(locale, work.id)} className="group block rounded-media">
              <CardPicture src={work.thumb} alt="" width={work.width} height={work.height} finished={Boolean(work.completedAt)} />
              <CardCaption
                title={work.source.kind === "illustration" ? tc.illustrations[work.source.id] : work.source.title}
                detail={
                  work.completedAt
                    ? formatDate(new Date(work.completedAt), locale, "long")
                    : share > 0
                      ? interpolate(tc.percentDone, { percent: Math.floor(share * 100) })
                      : tc.gallery.notStarted
                }
                share={share > 0 ? share : null}
                finished={Boolean(work.completedAt)}
                shared={work.shared}
                finishedLabel={tc.done}
                sharedLabel={tc.share.badge}
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
