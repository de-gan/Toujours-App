"use client";

/**
 * The design page's stage: one sample present of each kind, played from
 * the page (a local source and checker), with a drawn photo and a
 * synthesised recording so nothing comes from Storage. Development only.
 */
import { useMemo, useState } from "react";
import { waveformPeaks, WAVEFORM_BARS } from "@/features/media/client/prepare";
import { SurprisesStage } from "@/features/surprises/components/surprises-stage";
import { localSource } from "@/features/surprises/experiences/local";
import type { PresentType } from "@/features/surprises/experiences/schemas";
import type { MediaView, PresentContentsView } from "@/features/surprises/experiences/types";
import { CHRISTMAS_WRAPPINGS } from "@/features/surprises/themes/christmas/wrappings";
import type { ExperienceView, PresentView } from "@/features/surprises/types";
import { useI18n } from "@/i18n/client";

const PHOTO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2b4a"/><stop offset="0.6" stop-color="#b9637a"/><stop offset="1" stop-color="#f2c38b"/></linearGradient>
<radialGradient id="sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff4d6"/><stop offset="1" stop-color="#fff4d6" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="900" fill="url(#sky)"/><circle cx="820" cy="520" r="260" fill="url(#sun)"/><circle cx="820" cy="560" r="90" fill="#ffe7b0"/>
<path d="M0 640 C200 560 380 600 560 650 S900 720 1200 620 V900 H0Z" fill="#3d2b3f"/>
<path d="M0 720 C260 660 520 700 760 760 S1060 800 1200 740 V900 H0Z" fill="#24192a"/>
${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137) % 1200}" cy="${(i * 71) % 380}" r="${1 + (i % 3)}" fill="#fff" opacity="0.7"/>`).join("")}
<g fill="#1a1220"><path d="M180 760 l40 -150 l40 150z"/><path d="M250 770 l30 -110 l30 110z"/><path d="M980 780 l45 -170 l45 170z"/></g>
</svg>`;

const PHOTO: MediaView = {
  kind: "photo",
  urls: { display: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PHOTO_SVG)}` },
  width: 1200,
  height: 900,
  duration: null,
};

/** A few seconds of a little tune, as a WAV in memory, with its waveform. */
function synthesise(): { url: string; peaks: number[]; duration: number } {
  const rate = 16000;
  const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 783.99, 659.25, 523.25];
  const noteLength = 0.42;
  const samples = new Float32Array(Math.round(rate * noteLength * notes.length));
  notes.forEach((frequency, n) => {
    const start = Math.round(n * noteLength * rate);
    const length = Math.round(noteLength * rate);
    for (let i = 0; i < length; i++) {
      const envelope = Math.min(1, i / 300) * Math.exp(-i / (rate * 0.18)) * (0.5 + 0.5 * ((n % 3) / 2));
      samples[start + i] = envelope * (Math.sin((2 * Math.PI * frequency * i) / rate) + 0.3 * Math.sin((4 * Math.PI * frequency * i) / rate)) * 0.6;
    }
  });
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 0x7fff, true));
  return {
    url: URL.createObjectURL(new Blob([buffer], { type: "audio/wav" })),
    peaks: waveformPeaks(samples, WAVEFORM_BARS),
    duration: samples.length / rate,
  };
}

type Entry = { contents: PresentContentsView; secret?: unknown; secretMedia?: MediaView | null };
type Sample = Omit<Entry, "contents"> & { contents: Omit<PresentContentsView, "presentId"> };

function samples(t: ReturnType<typeof useI18n>["t"], tune: { url: string; peaks: number[]; duration: number } | null): Sample[] {
  const s = t.design.presents;
  const audio: MediaView | null = tune ? { kind: "audio", urls: { original: tune.url }, width: null, height: null, duration: tune.duration } : null;
  return [
    { contents: { itemId: null, title: s.letter, content: { type: "letter", config: { date: "2026-12-24", body: t.design.specimenLetter } }, media: null } },
    { contents: { itemId: null, title: s.photo, content: { type: "photo", config: { caption: t.design.specimenQuote, date: "2026-08-14", style: "polaroid" } }, media: PHOTO } },
    { contents: { itemId: null, title: s.media, content: { type: "media", config: { kind: "audio", description: s.mediaDescription, peaks: tune?.peaks ?? [] } }, media: audio } },
    {
      contents: {
        itemId: null,
        title: s.quiz,
        content: {
          type: "quiz",
          config: {
            intro: s.quizIntro,
            questions: [
              { prompt: s.quizQ1, format: "choice", options: [s.quizQ1a, s.quizQ1b, s.quizQ1c] },
              { prompt: s.quizQ2, format: "truefalse", options: [] },
              { prompt: s.quizQ3, format: "typed", options: [] },
            ],
            ending: s.quizEnding,
          },
        },
        media: null,
      },
      secret: {
        answers: [
          { correct: 1, explanation: s.quizQ1why },
          { correct: 0, explanation: null },
          { correct: 0, accepted: [...s.quizQ3answers], explanation: null },
        ],
      },
    },
    { contents: { itemId: null, title: s.puzzle, content: { type: "puzzle", config: { difficulty: "easy", message: s.puzzleMessage } }, media: PHOTO } },
    { contents: { itemId: null, title: s.scratch, content: { type: "scratch", config: { content: "message", message: s.scratchMessage, caption: null } }, media: null } },
    {
      contents: {
        itemId: null,
        title: s.wheel,
        content: {
          type: "wheel",
          config: {
            segments: s.wheelSegments.map(({ label, result }) => ({ label, result })),
            ending: s.wheelEnding,
          },
        },
        media: null,
      },
    },
    {
      contents: {
        itemId: null,
        title: s.mystery,
        content: {
          type: "mystery",
          config: { intro: s.mysteryIntro, clues: s.mysteryClues.map(({ text, hint }) => ({ text, hint: hint || null })), prompt: s.mysteryPrompt },
        },
        media: null,
      },
      secret: { answers: s.mysteryAnswers, caseSensitive: false, reveal: s.mysteryReveal },
      secretMedia: PHOTO,
    },
    {
      contents: {
        itemId: null,
        title: s.lesson,
        content: {
          type: "lesson",
          config: {
            lesson: s.lessonBody,
            questions: [
              { prompt: s.lessonQ1, format: "choice", options: [s.lessonQ1a, s.lessonQ1b, s.lessonQ1c] },
              { prompt: s.lessonQ2, format: "truefalse", options: [] },
            ],
            closing: s.lessonClosing,
          },
        },
        media: null,
      },
      secret: { answers: [{ correct: 0, explanation: s.lessonQ1why }, { correct: 1, explanation: null }] },
    },
  ];
}

export function SampleStage({ count, first }: { count: number; first: PresentType | null }) {
  const { t } = useI18n();
  const [now] = useState(() => Date.now());
  // Made once in the browser (nothing in the scene depends on it, only opened contents).
  // Kept for the page's life: a development page, and Strict Mode would revoke it early.
  const [tune] = useState(() => (typeof window === "undefined" ? null : synthesise()));

  const { experience, presents, source } = useMemo(() => {
    const labels = Object.values(t.surprises.labels);
    const experience: ExperienceView = {
      id: "00000000-0000-4000-8000-000000000000",
      occasion: "christmas",
      title: t.surprises.themes.christmas.defaultTitle,
      description: t.surprises.themes.christmas.defaultIntro,
      status: "published",
      publishAt: new Date(now).toISOString(),
    };
    const all = samples(t, tune);
    const at = first ? all.findIndex((sample) => sample.contents.content?.type === first) : 0;
    const kinds = [...all.slice(at), ...all.slice(0, at)];
    const entries: Record<string, Entry> = {};
    const presents: PresentView[] = Array.from({ length: count }, (_, i) => {
      const id = `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
      // One of each kind first; any more are still wrapped, to show locked presents.
      const locked = i >= kinds.length;
      if (!locked) entries[id] = { ...kinds[i], contents: { ...kinds[i].contents, presentId: id } };
      return {
        id,
        label: i % 4 === 3 ? null : labels[i % labels.length],
        wrapping: CHRISTMAS_WRAPPINGS[i % CHRISTMAS_WRAPPINGS.length],
        position: i,
        revealAt: locked ? new Date(now + (i + 1) * 86_400_000).toISOString() : null,
        openable: !locked,
        openedAt: i === 2 ? new Date(now).toISOString() : null,
      };
    });
    return { experience, presents, source: localSource(entries) };
  }, [count, first, now, t, tune]);

  return <SurprisesStage experience={experience} presents={presents} preview nextChangeAt={null} timeZone={null} source={source} />;
}
