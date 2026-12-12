"use client";

/**
 * Lately: the photos newest on the board as a row of pictures, then a few lines about
 * what else happened (letters that reached you, how you both feel, things
 * done together, presents). Each line leads to where it lives.
 */
import Link from "next/link";
import { MediaImage } from "@/components/media/media-image";
import { EmptyState } from "@/components/layout/empty-state";
import { letterLabel } from "@/features/letters/format";
import { letterPath } from "@/features/letters/paths";
import { surprisesPath } from "@/features/surprises/paths";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { memoriesPath, togetherPath } from "../paths";
import type { LatelyLine, LatelyPhoto } from "../types";

export function Lately({
  photos,
  lines,
  timeZone,
}: {
  photos: LatelyPhoto[];
  lines: LatelyLine[];
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tl = t.home.lately;
  const zone = useTimeZone(timeZone);
  const someone = t.surprises.partner;

  if (photos.length === 0 && lines.length === 0) {
    return <EmptyState title={tl.empty} />;
  }

  const line = (item: LatelyLine): { text: string; href?: string; meta?: string } => {
    switch (item.kind) {
      case "letter":
        return {
          text: letterLabel(t.letters, { title: item.title, type: item.letterType, category: item.category }),
          href: letterPath(locale, item.id),
          meta: [interpolate(tl.letterFrom, { name: item.authorName ?? someone }), item.unread ? tl.unread : null]
            .filter(Boolean)
            .join(" · "),
        };
      case "mood":
        return {
          text: interpolate(tl.mood, {
            name: item.mine ? tl.you : (item.name ?? someone),
            mood: t.together.moods.labels[item.mood],
          }),
          href: togetherPath(locale),
        };
      case "bucket":
        return { text: interpolate(tl.bucket, { title: item.title }), href: togetherPath(locale) };
      case "update":
        return { text: item.title, meta: item.body ?? undefined };
      case "presentsWaiting":
        return { text: plural(tl.presentsWaiting, item.count, locale), href: surprisesPath(locale) };
      case "presentsOpened":
        return {
          text: interpolate(tl.presentsOpened, { name: item.name ?? someone, opened: item.opened, total: item.total }),
          href: surprisesPath(locale),
        };
    }
  };

  return (
    <div className="flex flex-col gap-12">
      {photos.length > 0 ? (
        <div className="flex flex-col gap-4">
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {photos.map((photo) => (
              <li key={photo.id}>
                <Link href={memoriesPath(locale)} className="group block overflow-hidden rounded-media">
                  <MediaImage
                    media={{ kind: "photo", src: photo.src, alt: photo.caption ?? t.media.photo }}
                    ratio="portrait"
                    fit="cover"
                    sizes="(min-width: 1024px) 20vw, 50vw"
                    imageClassName="transition-opacity group-hover:opacity-90"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={memoriesPath(locale)}
            className="self-start text-small text-ink-soft underline-offset-[6px] hover:text-ink hover:underline"
          >
            {tl.allMemories}
          </Link>
        </div>
      ) : null}

      {lines.length > 0 ? (
        <ul className="max-w-content divide-y divide-line border-y border-line">
          {lines.map((item) => {
            const view = line(item);
            const body = (
              <>
                <span className="font-serif text-subheading text-ink group-hover:underline group-hover:underline-offset-[6px]">
                  {view.text}
                </span>
                <time dateTime={item.at} className="text-caption text-ink-soft numerals-tabular">
                  {formatDate(item.at, locale, "short", zone)}
                </time>
                {view.meta ? <span className="col-span-2 text-small text-ink-soft">{view.meta}</span> : null}
              </>
            );
            const layout = "grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 py-4";
            return (
              <li key={`${item.kind}-${"id" in item ? item.id : item.at}`}>
                {view.href ? (
                  <Link href={view.href} className={`group ${layout} focus-visible:outline-offset-4`}>
                    {body}
                  </Link>
                ) : (
                  <div className={layout}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
