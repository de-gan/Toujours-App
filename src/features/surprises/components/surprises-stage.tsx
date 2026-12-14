"use client";

/**
 * The Surprises page body: the occasion's scene, full-bleed, with its
 * presents. Opening an open present plays the reveal and (for the partner)
 * records the first opening; tapping a locked one says when it opens. The
 * page refreshes itself when a present appears or unlocks while it is open.
 *
 * Nothing here decides what may be opened: no present arrives with its
 * contents; they are fetched when it is opened, and the server (RLS)
 * answers only for open ones, so there is nothing to reveal early.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { useTimeZone } from "@/lib/use-time-zone";
import { markPresentOpened } from "../actions";
import { untilText } from "../format";
import { getTheme } from "../themes/registry";
import type { ContentsSource } from "../experiences/source";
import type { ExperienceView, PresentView } from "../types";
import { PresentReveal } from "./present-reveal";

const PEEK_MS = 4500;

export function SurprisesStage({
  experience,
  presents,
  preview,
  nextChangeAt,
  timeZone: fallbackZone,
  source,
}: {
  experience: ExperienceView;
  presents: PresentView[];
  preview: boolean;
  nextChangeAt: number | null;
  timeZone: string | null;
  /** Where opened contents come from; the server unless given (design page). */
  source?: ContentsSource;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const timeZone = useTimeZone(fallbackZone);
  const theme = getTheme(experience.occasion);

  const [active, setActive] = useState<PresentView | null>(null);
  const [skipOpening, setSkipOpening] = useState(false);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set());
  const [peek, setPeek] = useState<{ id: string; message: string; nonce: number } | null>(null);
  const peekTimer = useRef<number | undefined>(undefined);

  // Refresh when something appears or unlocks while the page is open.
  useEffect(() => {
    if (nextChangeAt === null) return;
    const delay = Math.min(Math.max(nextChangeAt - Date.now() + 1000, 1000), 2_147_000_000);
    const timer = window.setTimeout(() => router.refresh(), delay);
    return () => window.clearTimeout(timer);
  }, [nextChangeAt, router]);

  useEffect(() => () => window.clearTimeout(peekTimer.current), []);

  const onOpen = useCallback(
    (present: PresentView) => {
      setSkipOpening(opened.has(present.id));
      setActive(present);
      setPeek(null);
      if (!opened.has(present.id)) {
        setOpened((current) => new Set(current).add(present.id));
        if (!preview && present.openedAt === null) void markPresentOpened(present.id);
      }
    },
    [opened, preview],
  );

  const onLocked = useCallback(
    (present: PresentView) => {
      if (!present.revealAt) return;
      const message = interpolate(t.surprises.scene.peek, {
        date: formatDate(present.revealAt, locale, "long", timeZone),
        time: formatDate(present.revealAt, locale, "time", timeZone),
        until: untilText(present.revealAt, Date.now(), locale),
      });
      setPeek((current) => ({ id: present.id, message, nonce: (current?.nonce ?? 0) + 1 }));
      window.clearTimeout(peekTimer.current);
      peekTimer.current = window.setTimeout(() => setPeek(null), PEEK_MS);
    },
    [locale, t, timeZone],
  );

  if (!theme) return null;
  const { Scene } = theme;
  const anyOpen = presents.some((present) => present.openable);

  return (
    <>
      <Scene
        title={experience.title}
        description={experience.description}
        presents={presents}
        opened={opened}
        onOpen={onOpen}
        onLocked={onLocked}
        peek={peek}
        timeZone={timeZone}
        emptyMessage={presents.length === 0 ? t.surprises.scene.empty : null}
      />
      <p className="sr-only" aria-live="polite">
        {peek?.message ?? ""}
      </p>
      {presents.length > 0 && !anyOpen ? <p className="sr-only">{t.surprises.scene.allLocked}</p> : null}
      {theme ? (
        <PresentReveal
          theme={theme}
          present={active}
          skipOpening={skipOpening}
          source={source}
          onClose={() => {
            setActive(null);
            if (!preview) router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
