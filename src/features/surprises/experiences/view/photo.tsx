"use client";

/**
 * A photograph, as a Polaroid, in a gilt frame, or as a postcard. It
 * develops as it appears (from a pale, soft wash to the picture), and opens
 * full size on a tap.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { PhotoConfig } from "../schemas";
import type { MediaView } from "../types";
import { formatDay } from "./shared";

/** The picture itself, developing as it appears. */
export function DevelopingImage({
  media,
  alt,
  className,
}: {
  media: MediaView;
  alt: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [loaded, setLoaded] = useState(false);
  const src = media.urls.display ?? media.urls.original;
  return (
    <div
      className={cn("relative overflow-hidden bg-[#e7dccb]", className)}
      style={media.width && media.height ? { aspectRatio: `${media.width} / ${media.height}` } : { aspectRatio: "4 / 3" }}
    >
      {src ? (
        <motion.img
          src={src}
          alt={alt}
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 size-full object-cover"
          initial={false}
          animate={
            loaded
              ? { opacity: 1, filter: "brightness(1) saturate(1) blur(0px)" }
              : { opacity: 0, filter: "brightness(1.8) saturate(0) blur(6px)" }
          }
          transition={{ duration: reduce ? 0.2 : 2.2, ease: "easeOut" }}
        />
      ) : null}
    </div>
  );
}

export function PhotoExperience({ title, config, media }: { title: string; config: PhotoConfig; media: MediaView | null }) {
  const { t, locale } = useI18n();
  const tp = t.surprises.play.photo;
  const reduce = useReducedMotion();
  const [viewing, setViewing] = useState(false);
  if (!media) return <p className="text-center text-[#6b5847] italic">{t.surprises.contents.unavailable}</p>;
  const date = config.date ? formatDay(config.date, intlLocale[locale]) : null;
  const alt = config.caption ?? title;

  const picture = (
    <button
      type="button"
      onClick={() => setViewing(true)}
      aria-label={tp.enlarge}
      className="block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6e1f2c]"
    >
      <DevelopingImage media={media} alt={alt} className={config.style === "frame" ? "" : "rounded-[1px]"} />
    </button>
  );

  return (
    <motion.figure
      initial={reduce ? false : { opacity: 0, y: 30, rotate: config.style === "polaroid" ? -6 : 0 }}
      animate={{ opacity: 1, y: 0, rotate: config.style === "polaroid" ? -1.5 : 0 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto w-full max-w-[30rem]"
    >
      {config.style === "polaroid" ? (
        <div className="bg-[#fdfbf6] p-3 pb-4 shadow-[0_2px_3px_rgb(0_0_0/0.12),0_24px_40px_-18px_rgb(40_20_10/0.55)] sm:p-4">
          {picture}
          <figcaption className="flex min-h-14 flex-col items-center justify-center gap-0.5 px-2 pt-4 text-center">
            {config.caption ? <span className="font-serif text-[1.2rem] leading-snug text-[#2a1b13] italic">{config.caption}</span> : null}
            {date ? <span className="text-caption text-[#6b5847]">{date}</span> : null}
          </figcaption>
        </div>
      ) : config.style === "frame" ? (
        <>
          <div className="rounded-[3px] bg-[linear-gradient(135deg,#d9b56a,#a77a32_35%,#f0d58f_55%,#94672a)] p-3 shadow-[0_22px_40px_-20px_rgb(40_20_10/0.7)] sm:p-4">
            <div className="bg-[#f6eedd] p-4 shadow-[inset_0_0_0_1px_rgb(120_80_30/0.4),inset_0_2px_8px_rgb(60_40_10/0.35)] sm:p-6">
              {picture}
            </div>
          </div>
          {config.caption || date ? (
            <figcaption className="mx-auto mt-5 w-fit rounded-[2px] bg-[#c9a45c] px-4 py-1.5 text-center text-small text-[#2a1b13] shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]">
              {[config.caption, date].filter(Boolean).join(" · ")}
            </figcaption>
          ) : null}
        </>
      ) : (
        <div className="bg-[#fbf6ea] p-3 shadow-[0_2px_3px_rgb(0_0_0/0.1),0_20px_40px_-20px_rgb(40_20_10/0.5)] sm:p-4">
          <div className="relative">
            {picture}
            <span
              aria-hidden
              className="absolute top-2 right-2 grid size-14 rotate-6 place-items-center border-2 border-dashed border-[#fbf6ea] bg-[#6e1f2c] text-[#f3d6a0] shadow"
            >
              ✦
            </span>
          </div>
          {config.caption || date ? (
            <figcaption className="flex items-end justify-between gap-4 px-1 pt-4">
              <span className="font-serif text-[1.15rem] leading-snug text-[#2a1b13] italic">{config.caption}</span>
              {date ? <span className="shrink-0 text-caption text-[#6b5847]">{date}</span> : null}
            </figcaption>
          ) : null}
        </div>
      )}

      <DialogPrimitive.Root open={viewing} onOpenChange={setViewing}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-[#0f0906]/92" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 outline-none sm:p-10"
            onClick={() => setViewing(false)}
          >
            <DialogPrimitive.Title className="sr-only">{alt}</DialogPrimitive.Title>
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
            <img
              src={media.urls.original ?? media.urls.display}
              alt={alt}
              className="max-h-full max-w-full object-contain shadow-[0_30px_80px_rgb(0_0_0/0.6)]"
            />
            <DialogPrimitive.Close
              aria-label={t.surprises.reveal.close}
              className="fixed top-[max(1rem,env(safe-area-inset-top))] right-4 grid size-11 place-items-center rounded-full bg-[#1a100a]/70 text-[#f6efe1] ring-1 ring-[#f6efe1]/25 hover:bg-[#1a100a] focus-visible:ring-2 focus-visible:ring-[#ecd394] focus-visible:outline-none"
            >
              <X className="size-5" strokeWidth={1.5} />
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </motion.figure>
  );
}
