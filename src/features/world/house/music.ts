/**
 * The music corner: four short original tunes, played by the browser itself
 * (Web Audio), so there is nothing to download and nothing to license. Each
 * tune is a few bars of notes on a scale over a chord loop, written out
 * below; a music box plays them as small plucked bells, the record cabinet
 * as a soft piano with a warm hum and a little crackle.
 *
 * It never starts by itself: only `play`, from a press. It stops when the
 * page goes away and is suspended while the tab is hidden. What plays is on
 * this screen only (it isn't shared: a partner may be elsewhere, and two
 * clocks never agree on a beat). The volume is remembered on this device.
 */
import type { TrackId } from "../constants";

export type Voice = "box" | "record";

type Tune = {
  /** Beats per minute. */
  tempo: number;
  /** MIDI notes the melody walks over. */
  scale: number[];
  /** The melody: steps on the scale (null: a rest), one per half beat. */
  melody: (number | null)[];
  /** One chord (MIDI roots and thirds) per bar of eight half beats. */
  chords: number[][];
};

/** Written for the house; any likeness to a known tune is chance. */
const TUNES: Record<TrackId, Tune> = {
  "meadow-morning": {
    tempo: 92,
    scale: [67, 69, 71, 74, 76, 79, 81],
    melody: [0, 2, 4, null, 3, 2, 1, null, 2, 4, 5, 4, 3, null, 2, null, 1, 2, 3, null, 2, 1, 0, null, 1, 3, 2, 1, 0, null, null, null],
    chords: [
      [43, 55, 59],
      [48, 55, 64],
      [45, 52, 60],
      [50, 57, 62],
    ],
  },
  "lantern-waltz": {
    tempo: 120,
    scale: [62, 64, 65, 67, 69, 70, 72, 74],
    melody: [4, null, 2, 3, null, 4, 5, null, 4, 3, null, 2, 1, null, null, 2, null, 3, 4, null, 6, 5, null, 4, 3, null, 1, 0, null, null],
    chords: [
      [38, 50, 53],
      [43, 50, 55],
      [45, 52, 57],
      [38, 45, 53],
    ],
  },
  "rain-on-the-thatch": {
    tempo: 70,
    scale: [57, 60, 62, 64, 67, 69, 72],
    melody: [4, 3, null, 2, 3, null, null, null, 2, 1, null, 0, 1, null, null, null, 3, 4, 5, null, 4, 3, null, 2, 1, null, 2, null, 0, null, null, null],
    chords: [
      [45, 52, 60],
      [41, 53, 57],
      [36, 48, 55],
      [43, 50, 55],
    ],
  },
  "starlit-lullaby": {
    tempo: 60,
    scale: [65, 67, 69, 72, 74, 77, 79],
    melody: [3, null, 4, null, 3, 2, null, null, 1, null, 2, null, 0, null, null, null, 2, null, 3, 4, 5, null, 4, null, 3, null, 1, null, 2, null, null, null],
    chords: [
      [41, 53, 57],
      [46, 53, 58],
      [43, 50, 58],
      [48, 55, 60],
    ],
  },
};

const VOLUME_KEY = "toujours.world.house.volume";
const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export function storedVolume(): number {
  if (typeof window === "undefined") return 0.5;
  const v = Number(window.localStorage.getItem(VOLUME_KEY));
  return Number.isFinite(v) && v >= 0 && v <= 1 && window.localStorage.getItem(VOLUME_KEY) !== null ? v : 0.5;
}

export class HouseMusic {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hum: AudioScheduledSourceNode[] = [];
  private timer: number | null = null;
  private step = 0;
  private nextAt = 0;
  private tune: Tune | null = null;
  private voice: Voice = "box";
  private volume = storedVolume();

  static supported(): boolean {
    return typeof window !== "undefined" && "AudioContext" in window;
  }

  get level(): number {
    return this.volume;
  }

  /** Starts a tune (from a press: browsers only allow sound after one). */
  async play(track: TrackId, voice: Voice): Promise<boolean> {
    if (!HouseMusic.supported()) return false;
    this.stop();
    this.ctx ??= new AudioContext();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.gain.linearRampToValueAtTime(this.volume * 0.5, ctx.currentTime + 0.6);
    this.master.connect(ctx.destination);
    this.tune = TUNES[track];
    this.voice = voice;
    this.step = 0;
    this.nextAt = ctx.currentTime + 0.1;
    if (voice === "record") this.startHum();
    this.timer = window.setInterval(() => this.schedule(), 120);
    this.schedule();
    return true;
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    for (const h of this.hum) {
      try {
        h.stop();
      } catch {
        /* already stopped */
      }
    }
    this.hum = [];
    if (this.master && this.ctx) {
      const m = this.master;
      m.gain.cancelScheduledValues(this.ctx.currentTime);
      m.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      window.setTimeout(() => m.disconnect(), 400);
    }
    this.master = null;
    this.tune = null;
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    window.localStorage.setItem(VOLUME_KEY, String(this.volume));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume * 0.5, this.ctx.currentTime, 0.05);
  }

  /** While the tab is hidden, the music waits. */
  async pause(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden && this.ctx.state === "running") await this.ctx.suspend();
    else if (!hidden && this.ctx.state === "suspended" && this.tune) await this.ctx.resume();
  }

  close() {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }

  /** Lays the next notes on the audio clock, a little ahead (so a busy page never makes it stumble). */
  private schedule() {
    const ctx = this.ctx;
    const tune = this.tune;
    if (!ctx || !tune || !this.master) return;
    const half = 30 / tune.tempo;
    while (this.nextAt < ctx.currentTime + 0.4) {
      const i = this.step % tune.melody.length;
      const bar = Math.floor(this.step / 8) % tune.chords.length;
      const note = tune.melody[i];
      if (note !== null && note !== undefined) this.note(freq(tune.scale[note % tune.scale.length]!), this.nextAt, half * 2.4, 0.22);
      if (this.step % 8 === 0) for (const n of tune.chords[bar]!) this.note(freq(n), this.nextAt, half * 7.5, 0.07);
      else if (this.voice === "box" && this.step % 4 === 2) this.note(freq(tune.chords[bar]![0]! + 24), this.nextAt, half * 2, 0.05);
      this.step += 1;
      this.nextAt += half;
    }
  }

  private note(hz: number, at: number, length: number, loud: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(this.master!);
    const o = ctx.createOscillator();
    if (this.voice === "box") {
      // A tine: bright, quick to fade, an octave up, with a faint overtone.
      o.type = "sine";
      o.frequency.value = hz * 2;
      const over = ctx.createOscillator();
      const og = ctx.createGain();
      over.frequency.value = hz * 6.02;
      og.gain.value = 0.12;
      over.connect(og).connect(g);
      over.start(at);
      over.stop(at + length);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud, at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0008, at + length * 0.8);
    } else {
      // A soft felt piano: a rounded triangle through a low-pass, a slower fade.
      o.type = "triangle";
      o.frequency.value = hz;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 1800;
      o.connect(lp).connect(g);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * 1.1, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, at + length);
      o.start(at);
      o.stop(at + length + 0.05);
      o.onended = () => g.disconnect();
      return;
    }
    o.connect(g);
    o.start(at);
    o.stop(at + length);
    o.onended = () => g.disconnect();
  }

  /** The record's warmth: a little hiss and crackle, very quiet. */
  private startHum() {
    const ctx = this.ctx!;
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      const r = seed / 2147483647;
      data[i] = (r - 0.5) * 0.02 + (r > 0.9993 ? (r - 0.9993) * 400 : 0);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "bandpass";
    lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.value = 0.35;
    src.connect(lp).connect(g).connect(this.master!);
    src.start();
    this.hum.push(src);
  }
}
