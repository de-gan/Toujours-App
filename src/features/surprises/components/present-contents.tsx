"use client";

/**
 * What a present holds, in the owner's order: short notes, letters (with
 * the letters' own formatting), photographs and films. Text is shown as the
 * owner wrote it. Media URLs are short-lived and signed for this viewer.
 */
import { MediaImage } from "@/components/media/media-image";
import { LetterText } from "@/features/letters/components/letter-text";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { PresentItemView } from "../types";

function Photo({ item, alt }: { item: PresentItemView; alt: string }) {
  const media = item.media!;
  return (
    <MediaImage
      media={{
        kind: "photo",
        src: media.urls.display ?? media.urls.original,
        alt,
        width: media.width ?? undefined,
        height: media.height ?? undefined,
      }}
      ratio="intrinsic"
      fit="contain"
      sizes="(min-width: 768px) 40rem, 100vw"
      className="w-full rounded-[2px]"
    />
  );
}

function Video({ item }: { item: PresentItemView }) {
  const media = item.media!;
  const { t } = useI18n();
  if (!media.urls.original) {
    return <p className="text-small text-[#6b5847] italic">{t.surprises.contents.unavailable}</p>;
  }
  return (
    <video
      controls
      playsInline
      preload="metadata"
      poster={media.urls.poster}
      src={media.urls.original}
      className="w-full rounded-[2px] bg-black"
      style={media.width && media.height ? { aspectRatio: `${media.width} / ${media.height}` } : undefined}
    />
  );
}

export function PresentContents({
  title,
  items,
  className,
}: {
  title: string;
  items: PresentItemView[];
  className?: string;
}) {
  const { t } = useI18n();
  const tc = t.surprises.contents;
  const photoIds = items.filter((item) => item.kind === "photo").map((item) => item.id);

  return (
    <article className={cn("flex flex-col gap-8", className)}>
      <h2 className="text-center font-serif text-[clamp(1.6rem,1.2rem+1.4vw,2.4rem)] leading-tight font-light text-balance">
        {title}
      </h2>
      {items.length === 0 ? <p className="text-center text-[#6b5847] italic">{tc.empty}</p> : null}
      {items.map((item) => {
        switch (item.kind) {
          case "note":
            return (
              <p
                key={item.id}
                className="mx-auto max-w-[32ch] text-center font-serif text-[1.35rem] leading-relaxed whitespace-pre-line italic"
              >
                {item.text}
              </p>
            );
          case "letter":
            return (
              <div key={item.id} className="mx-auto w-full max-w-measure">
                <LetterText body={item.text ?? ""} className="text-[#2a1b13]" />
              </div>
            );
          case "photo":
            return (
              <figure key={item.id} className="w-full">
                <Photo
                  item={item}
                  alt={
                    photoIds.length > 1 ? `${tc.photo} ${photoIds.indexOf(item.id) + 1}/${photoIds.length}` : tc.photo
                  }
                />
              </figure>
            );
          case "video":
            return <Video key={item.id} item={item} />;
        }
      })}
    </article>
  );
}
