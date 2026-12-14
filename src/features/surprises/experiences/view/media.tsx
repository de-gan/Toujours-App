"use client";

/**
 * A film or a recording, with Toujours's own controls: play and pause, a
 * progress line you can drag or step through with the keys, and the time.
 * Nothing loads before play beyond the film's first frame data
 * (preload="metadata"). Recordings play over their waveform, which fills as
 * they play.
 */
import { Maximize, Pause, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { MediaConfig } from "../schemas";
import type { MediaView } from "../types";
import { clock } from "../play";
import { Caption } from "./shared";

/** Playback state of an <audio> or <video>, kept in React. */
function usePlayback(ref: RefObject<HTMLMediaElement | null>, knownDuration: number | null) {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(knownDuration ?? 0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const sync = () => {
      setTime(element.currentTime);
      if (Number.isFinite(element.duration) && element.duration > 0) setDuration(element.duration);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onError = () => setFailed(true);
    element.addEventListener("timeupdate", sync);
    element.addEventListener("loadedmetadata", sync);
    element.addEventListener("durationchange", sync);
    element.addEventListener("play", onPlay);
    element.addEventListener("pause", onPause);
    element.addEventListener("ended", onPause);
    element.addEventListener("error", onError);
    return () => {
      element.removeEventListener("timeupdate", sync);
      element.removeEventListener("loadedmetadata", sync);
      element.removeEventListener("durationchange", sync);
      element.removeEventListener("play", onPlay);
      element.removeEventListener("pause", onPause);
      element.removeEventListener("ended", onPause);
      element.removeEventListener("error", onError);
    };
  }, [ref]);

  const toggle = () => {
    const element = ref.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => setFailed(true));
    else element.pause();
  };
  const seek = (seconds: number) => {
    const element = ref.current;
    if (!element) return;
    element.currentTime = Math.min(Math.max(seconds, 0), duration || 0);
    setTime(element.currentTime);
  };
  return { playing, time, duration, failed, toggle, seek };
}

/** The progress line: a native range (keys, screen readers) drawn as a slim bar. */
function Progress({
  time,
  duration,
  onSeek,
  label,
  dark = false,
}: {
  time: number;
  duration: number;
  onSeek: (seconds: number) => void;
  label: string;
  dark?: boolean;
}) {
  const fraction = duration > 0 ? Math.min(1, time / duration) : 0;
  return (
    <div className="relative flex h-6 flex-1 items-center">
      <div className={cn("h-1 w-full rounded-full", dark ? "bg-white/25" : "bg-[#2a1b13]/15")}>
        <div className={cn("h-full rounded-full", dark ? "bg-[#ecd394]" : "bg-[#6e1f2c]")} style={{ width: `${fraction * 100}%` }} />
      </div>
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.1}
        value={Math.min(time, duration || 0)}
        onChange={(event) => onSeek(Number(event.target.value))}
        aria-label={label}
        aria-valuetext={`${clock(time)} / ${clock(duration)}`}
        className="absolute inset-0 w-full cursor-pointer opacity-0"
      />
    </div>
  );
}

function VideoPlayer({ media }: { media: MediaView }) {
  const { t } = useI18n();
  const tp = t.surprises.play.media;
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const { playing, time, duration, failed, toggle, seek } = usePlayback(video, media.duration);
  const [started, setStarted] = useState(false);
  if (!media.urls.original || failed) return <p className="text-center text-[#6b5847] italic">{t.surprises.contents.unavailable}</p>;

  return (
    <div
      ref={frame}
      className="group relative w-full overflow-hidden rounded-[2px] bg-black shadow-[0_24px_48px_-24px_rgb(20_10_5/0.8)]"
      style={{ aspectRatio: media.width && media.height ? `${media.width} / ${media.height}` : "16 / 9" }}
    >
      <video
        ref={video}
        src={media.urls.original}
        poster={media.urls.poster}
        preload="metadata"
        playsInline
        onClick={toggle}
        onPlay={() => setStarted(true)}
        className="size-full object-contain"
      />
      {!playing ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={tp.play}
          className="absolute inset-0 m-auto grid size-18 cursor-pointer place-items-center rounded-full bg-[#f8f2e6]/90 text-[#6e1f2c] shadow-[0_8px_24px_rgb(0_0_0/0.4)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#ecd394]"
        >
          <Play className="ml-1 size-7" fill="currentColor" strokeWidth={0} />
        </button>
      ) : null}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-black/75 to-transparent px-3 pt-8 pb-2 text-[#f8f2e6] transition-opacity duration-300",
          started && playing ? "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" : "opacity-100",
        )}
      >
        <button type="button" onClick={toggle} aria-label={playing ? tp.pause : tp.play} className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#ecd394]">
          {playing ? <Pause className="size-5" fill="currentColor" strokeWidth={0} /> : <Play className="size-5" fill="currentColor" strokeWidth={0} />}
        </button>
        <Progress time={time} duration={duration} onSeek={seek} label={tp.progress} dark />
        <span className="shrink-0 text-caption tabular-nums">
          {clock(time)} / {clock(duration)}
        </span>
        <button
          type="button"
          aria-label={tp.fullscreen}
          onClick={() => void (frame.current?.requestFullscreen?.() ?? video.current?.requestFullscreen?.())?.catch(() => undefined)}
          className="hidden size-11 cursor-pointer place-items-center rounded-full hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#ecd394] sm:grid"
        >
          <Maximize className="size-4.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}

const FLAT = Array.from({ length: 48 }, (_, i) => 0.25 + 0.15 * Math.sin(i / 2));

function AudioPlayer({ media, peaks }: { media: MediaView; peaks: number[] }) {
  const { t } = useI18n();
  const tp = t.surprises.play.media;
  const reduce = useReducedMotion();
  const audio = useRef<HTMLAudioElement>(null);
  const { playing, time, duration, failed, toggle, seek } = usePlayback(audio, media.duration);
  const bars = peaks.length > 0 ? peaks : FLAT;
  const fraction = duration > 0 ? time / duration : 0;
  if (!media.urls.original || failed) return <p className="text-center text-[#6b5847] italic">{t.surprises.contents.unavailable}</p>;

  return (
    <div className="flex w-full flex-col gap-4 rounded-[3px] bg-[linear-gradient(160deg,#3a2418,#24150e)] p-5 text-[#f8f2e6] shadow-[0_24px_48px_-24px_rgb(20_10_5/0.8)] sm:p-7">
      <audio ref={audio} src={media.urls.original} preload="metadata" />
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? tp.pause : tp.play}
          className="grid size-14 shrink-0 cursor-pointer place-items-center rounded-full bg-[#ecd394] text-[#4f141f] shadow-[0_4px_14px_rgb(236_211_148/0.35)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecd394]"
        >
          {playing ? <Pause className="size-6" fill="currentColor" strokeWidth={0} /> : <Play className="ml-0.5 size-6" fill="currentColor" strokeWidth={0} />}
        </button>
        {/* The waveform: bars fill with gold as it plays; drag or use the keys to move. */}
        <div className="relative flex h-16 flex-1 items-center gap-[2px]">
          {bars.map((peak, i) => {
            const played = (i + 0.5) / bars.length <= fraction;
            return (
              <motion.span
                key={i}
                aria-hidden
                className={cn("flex-1 rounded-full", played ? "bg-[#ecd394]" : "bg-[#f8f2e6]/25")}
                style={{ height: `${Math.max(8, peak * 100)}%` }}
                animate={playing && !reduce ? { scaleY: [1, 0.82, 1] } : { scaleY: 1 }}
                transition={playing && !reduce ? { duration: 0.9, repeat: Infinity, delay: (i % 7) * 0.08 } : { duration: 0.2 }}
              />
            );
          })}
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(time, duration || 0)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label={tp.progress}
            aria-valuetext={`${clock(time)} / ${clock(duration)}`}
            className="absolute inset-0 w-full cursor-pointer opacity-0"
          />
        </div>
      </div>
      <div className="flex justify-between text-caption text-[#f8f2e6]/75 tabular-nums">
        <span>{clock(time)}</span>
        <span>{clock(duration)}</span>
      </div>
    </div>
  );
}

export function MediaExperience({ config, media }: { config: MediaConfig; media: MediaView | null }) {
  const { t } = useI18n();
  if (!media) return <p className="text-center text-[#6b5847] italic">{t.surprises.contents.unavailable}</p>;
  return (
    <div className="flex w-full flex-col gap-5">
      {media.kind === "audio" ? <AudioPlayer media={media} peaks={config.peaks} /> : <VideoPlayer media={media} />}
      {config.description ? <Caption className="mx-auto max-w-measure font-serif text-[1.1rem] whitespace-pre-line text-[#2a1b13] italic">{config.description}</Caption> : null}
    </div>
  );
}
