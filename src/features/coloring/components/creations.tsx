"use client";

/** Everything started, shared or finished, and every photo turned into a page. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { joinChannel } from "@/lib/realtime/join-channel";
import { coloringPath, createPath, workPath } from "../paths";
import type { WorkCard } from "../types";
import { CardCaption, CardPicture, galleryGrid } from "./work-card";

export function Creations({ works, spaceId }: { works: WorkCard[]; spaceId: string }) {
  const { locale, t } = useI18n();
  const tc = t.coloring;
  const router = useRouter();

  // My partner shared something, or coloured in something shared.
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

  if (works.length === 0) {
    return (
      <EmptyState
        title={tc.creations.emptyTitle}
        body={tc.creations.emptyBody}
        action={
          <div className="flex flex-wrap gap-3">
            <Button asChild><Link href={coloringPath(locale)}>{tc.creations.choose}</Link></Button>
            <Button asChild variant="secondary"><Link href={createPath(locale)}>{tc.tabs.create}</Link></Button>
          </div>
        }
      />
    );
  }

  const groups = [
    { id: "going", works: works.filter((work) => !work.completedAt && work.filled > 0) },
    { id: "waiting", works: works.filter((work) => !work.completedAt && work.filled === 0) },
    { id: "finished", works: works.filter((work) => work.completedAt) },
  ] as const;

  return (
    <div className="flex flex-col gap-subsection">
      {groups.filter((group) => group.works.length > 0).map((group) => (
        <section key={group.id} aria-labelledby={`creations-${group.id}`}>
          <h2 id={`creations-${group.id}`} className="mb-5 type-heading">{tc.creations[group.id]}</h2>
          <ul className={galleryGrid}>
            {group.works.map((work) => {
              const title = work.source.kind === "illustration" ? tc.illustrations[work.source.id] : work.source.title;
              const share = work.filled / work.regions;
              return (
                <li key={work.id}>
                  <Link href={workPath(locale, work.id)} className="group block rounded-media">
                    <CardPicture src={work.thumb} alt="" width={work.width} height={work.height} finished={Boolean(work.completedAt)} />
                    <CardCaption
                      title={title}
                      detail={
                        work.completedAt
                          ? formatDate(new Date(work.completedAt), locale, "long")
                          : share > 0
                            ? interpolate(tc.percentDone, { percent: Math.floor(share * 100) })
                            : work.source.kind === "photo" ? tc.creations.fromPhoto : tc.creations.notStarted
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
        </section>
      ))}
    </div>
  );
}
