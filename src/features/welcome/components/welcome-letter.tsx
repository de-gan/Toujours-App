"use client";

/**
 * The welcome letter: a single sheet of paper that rises over the page the
 * first time someone signs in, greets them and walks through the pages.
 *
 * The words are the `welcome` entry of the dictionaries (en.ts, fr.ts).
 * Closing it, by the button, Escape or a tap outside, records that the
 * person has read it (markWelcomed), so it is never shown again. If that
 * save fails it simply comes back next time.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { motion, useReducedMotion } from "motion/react";
import { Gift, House, Infinity as InfinityIcon, Mail, Palette, TreeDeciduous, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Ornament } from "@/components/brand/ornament";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { duration, ease } from "@/lib/motion";
import { markWelcomed } from "../actions";
import { WELCOME_PAGES, type WelcomePage } from "../constants";

const icons: Record<WelcomePage, LucideIcon> = {
  home: House,
  together: InfinityIcon,
  letters: Mail,
  coloring: Palette,
  tree: TreeDeciduous,
  surprises: Gift,
};

export function WelcomeLetter({
  name,
  revisit = false,
  onClose,
}: {
  name: string | null;
  /** Opened again on purpose: closing it records nothing. */
  revisit?: boolean;
  onClose?: () => void;
}) {
  const { t } = useI18n();
  const tw = t.welcome;
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(true);
  const firstName = name?.trim().split(/\s+/)[0] ?? "";

  const close = () => {
    setOpen(false);
    if (!revisit) void markWelcomed();
    onClose?.();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay asChild>
          <motion.div
            className="fixed inset-0 z-50 bg-wine/50 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: duration.slow, ease: ease.outSoft }}
          />
        </DialogPrimitive.Overlay>
        <DialogPrimitive.Content asChild aria-describedby={undefined}>
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 36, clipPath: "inset(12% 0% 0% 0%)" }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, clipPath: "inset(0% 0% 0% 0%)" }}
            transition={{ duration: duration.reveal, ease: ease.outSoft, delay: reduce ? 0 : 0.12 }}
            className="fixed inset-x-4 inset-y-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] max-w-[36rem] flex-col overflow-y-auto overscroll-contain rounded-media bg-ivory text-ink shadow-float outline-none"
          >
            <div className="relative isolate flex flex-col gap-7 px-6 pt-8 pb-6 sm:px-10 sm:pt-10">
              <Ornament
                name="sprig"
                className="absolute right-3 bottom-24 -z-10 size-40 -rotate-12 text-gold opacity-25"
              />

              {/* The stamp and the postmark line, as on an envelope. */}
              <div className="flex items-start justify-between gap-6">
                <p className="type-label pt-1 text-gold-text">{tw.label}</p>
                <div
                  aria-hidden
                  className="grid size-14 shrink-0 rotate-3 place-items-center rounded-media bg-paper text-brand outline-1 -outline-offset-4 outline-dashed outline-stone"
                >
                  <Ornament name="infinity" className="size-8" />
                </div>
              </div>

              <header className="flex flex-col gap-4">
                <DialogPrimitive.Title className="type-title text-ink">
                  {firstName ? interpolate(tw.greeting, { name: firstName }) : tw.greetingNoName}
                </DialogPrimitive.Title>
                {tw.intro.map((paragraph) => (
                  <p key={paragraph} className="max-w-measure text-ink-soft">
                    {paragraph}
                  </p>
                ))}
              </header>

              <ol className="flex flex-col">
                {WELCOME_PAGES.map((page) => {
                  const Icon = icons[page];
                  return (
                    <li key={page} data-native-hidden={page === "surprises" || undefined} className="flex gap-4 border-t border-line py-4">
                      <Icon aria-hidden strokeWidth={1.5} className="mt-1 size-5 shrink-0 text-brand" />
                      <div className="flex flex-col gap-1">
                        <h3 className="font-serif text-subheading text-ink">{tw.pages[page].title}</h3>
                        <p className="text-small text-ink-soft">{tw.pages[page].body}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <p className="max-w-measure text-small text-ink-soft">{tw.settings}</p>

              <div className="flex flex-col gap-1">
                <p className="max-w-measure text-ink">{tw.closing}</p>
                <p className="mt-4 font-serif text-ink-soft italic">{tw.signoff}</p>
                <p className="font-serif text-subheading text-brand italic">{tw.signature}</p>
              </div>
            </div>

            <div className="sticky bottom-0 mt-auto bg-ivory px-6 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-10">
              <Button onClick={close} className="w-full sm:w-auto">
                {tw.begin}
              </Button>
            </div>
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
