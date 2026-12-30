import { noteToFrequency, VOICE_PARTS, type VoicePart } from "./utils";

/** Harmonics in the singer model (k = 1 … K). */
export const HARMONIC_COUNT = 8;
/** Extra partials for piano / string playback so the timbre is recognizable. */
export const SYNTH_PARTIALS = 16;

export type DemoInstrumentId = "piano" | "string" | "default";

export const DEMO_INSTRUMENTS: DemoInstrumentId[] = ["piano", "string", "default"];

export const DEMO_INSTRUMENT_LABELS: Record<DemoInstrumentId, string> = {
  piano: "Piano",
  string: "String",
  default: "Default (voice)",
};

export function synthPartialCount(instrument: DemoInstrumentId): number {
  return instrument === "default" ? HARMONIC_COUNT : SYNTH_PARTIALS;
}

export type TuningId = "equal" | "just" | "pythagorean";

export const TUNING_LABELS: Record<TuningId, string> = {
  equal: "Equal temperament (12-TET)",
  just: "Just intonation (5-limit)",
  pythagorean: "Pythagorean (3-limit)",
};

export interface SingerState {
  part: VoicePart;
  note: string;
  cents: number;
  delayMs: number;
  volume: number;
  muted: boolean;
}

export interface ResolvedSinger {
  part: VoicePart;
  note: string;
  f0: number;
  delaySec: number;
  gain: number;
}

/** C major open SATB: C3–E4–G4–C5. */
export const C_MAJOR_CHORD: Record<VoicePart, string> = {
  SOPRANO: "C5",
  ALTO: "G4",
  TENOR: "E4",
  BASS: "C3",
};

/** Last notes of the Star-Spangled Banner demo excerpt. */
export const DEMO_LANDING_CHORD: Record<VoicePart, string> = {
  SOPRANO: "C5",
  ALTO: "E4",
  TENOR: "C4",
  BASS: "A3",
};

const NOTE_CHOICES = [
  "C3",
  "E3",
  "G3",
  "A3",
  "C4",
  "E4",
  "G4",
  "A4",
  "C5",
  "E5",
  "G5",
] as const;

export const SINGER_NOTE_CHOICES: readonly string[] = NOTE_CHOICES;

/** 5-limit just ratios from the tonic pitch class. */
const JUST_RATIO: Record<number, number> = {
  0: 1,
  1: 16 / 15,
  2: 9 / 8,
  3: 6 / 5,
  4: 5 / 4,
  5: 4 / 3,
  6: 45 / 32,
  7: 3 / 2,
  8: 8 / 5,
  9: 5 / 3,
  10: 9 / 5,
  11: 15 / 8,
};

/** Pythagorean ratios (stacked 3/2 fifths). */
const PYTH_RATIO: Record<number, number> = {
  0: 1,
  1: 256 / 243,
  2: 9 / 8,
  3: 32 / 27,
  4: 81 / 64,
  5: 4 / 3,
  6: 729 / 512,
  7: 3 / 2,
  8: 128 / 81,
  9: 27 / 16,
  10: 16 / 9,
  11: 243 / 128,
};

export function midiFromNote(note: string): number {
  return 69 + 12 * Math.log2(noteToFrequency(note) / 440);
}

/**
 * Frequency of `note` in a tuning system, with `tonicNote` as 1/1.
 * Equal temperament uses A4 = 440 Hz for every pitch; just and Pythagorean
 * keep the tonic at its 12-TET frequency and retune the others.
 */
export function tunedFrequency(
  note: string,
  tuning: TuningId,
  tonicNote: string
): number {
  if (tuning === "equal") return noteToFrequency(note);
  const tonicF = noteToFrequency(tonicNote);
  const delta = Math.round(midiFromNote(note) - midiFromNote(tonicNote));
  const octaves = Math.floor(delta / 12);
  const pc = ((delta % 12) + 12) % 12;
  const table = tuning === "just" ? JUST_RATIO : PYTH_RATIO;
  return tonicF * 2 ** octaves * table[pc];
}

export function soundingFrequency(
  note: string,
  tuning: TuningId,
  tonicNote: string,
  cents: number
): number {
  return tunedFrequency(note, tuning, tonicNote) * 2 ** (cents / 1200);
}

/** Spectral envelope of one partial. Default is the singer model (1/k + ~2.8 kHz bump). */
export function harmonicAmplitude(
  k: number,
  f0: number,
  instrument: DemoInstrumentId = "default"
): number {
  const f = k * f0;
  if (f < 20 || f > 8000) return 0;
  if (instrument === "piano") {
    const hammer = k % 2 === 1 ? 1 : 0.7;
    return (1 / (k * k)) * hammer * Math.exp(-0.0016 * f) * 2.4;
  }
  if (instrument === "string") {
    return (1 / k) * Math.exp(-0.0004 * f) * 1.2;
  }
  const rolloff = 1 / k;
  const formant = Math.exp(-0.5 * ((Math.log(f) - Math.log(2800)) / 0.5) ** 2);
  return rolloff * (0.5 + 0.85 * formant);
}

export function defaultSingers(chord: Record<VoicePart, string> = C_MAJOR_CHORD): SingerState[] {
  return VOICE_PARTS.map((part) => ({
    part,
    note: chord[part],
    cents: 0,
    delayMs: 0,
    volume: 80,
    muted: false,
  }));
}

export function resolveSingers(
  singers: SingerState[],
  tuning: TuningId,
  tonicPart: VoicePart = "BASS"
): ResolvedSinger[] {
  const tonic = singers.find((s) => s.part === tonicPart)?.note ?? "C3";
  const minDelay = Math.min(...singers.map((s) => s.delayMs), 0);
  return singers.map((s) => ({
    part: s.part,
    note: s.note,
    f0: s.muted ? 0 : soundingFrequency(s.note, tuning, tonic, s.cents),
    delaySec: (s.delayMs - minDelay) / 1000,
    gain: s.muted ? 0 : (s.volume / 100) * 0.22,
  }));
}

export interface BeatPair {
  a: VoicePart;
  b: VoicePart;
  harmonicA: number;
  harmonicB: number;
  freqA: number;
  freqB: number;
  beatHz: number;
}

/** Near-unison partials whose difference frequency is a slow audible beat. */
export function beatPairs(resolved: ResolvedSinger[], maxHz = 18): BeatPair[] {
  const active = resolved.filter((s) => s.f0 > 0 && s.gain > 0);
  const pairs: BeatPair[] = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      for (let ka = 1; ka <= HARMONIC_COUNT; ka++) {
        for (let kb = 1; kb <= HARMONIC_COUNT; kb++) {
          const freqA = active[i].f0 * ka;
          const freqB = active[j].f0 * kb;
          const beatHz = Math.abs(freqA - freqB);
          if (beatHz > 0.2 && beatHz <= maxHz) {
            pairs.push({
              a: active[i].part,
              b: active[j].part,
              harmonicA: ka,
              harmonicB: kb,
              freqA,
              freqB,
              beatHz,
            });
          }
        }
      }
    }
  }
  pairs.sort((p, q) => p.beatHz - q.beatHz);
  const seen = new Set<string>();
  const unique: BeatPair[] = [];
  for (const pair of pairs) {
    const key = [pair.a, pair.b, pair.harmonicA, pair.harmonicB].join(":");
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(pair);
    if (unique.length >= 6) break;
  }
  return unique;
}

/** Instantaneous mix: x(t) = Σ_i Σ_k A_ik sin(2π k f_i (t − τ_i)). */
export function sampleMix(
  t: number,
  resolved: ResolvedSinger[],
  instrument: DemoInstrumentId = "default"
): number {
  let x = 0;
  const kMax = synthPartialCount(instrument);
  for (const singer of resolved) {
    if (singer.gain <= 0 || singer.f0 <= 0) continue;
    const tau = t - singer.delaySec;
    if (tau < 0) continue;
    for (let k = 1; k <= kMax; k++) {
      const amp = harmonicAmplitude(k, singer.f0, instrument);
      if (amp <= 0) continue;
      x += singer.gain * amp * Math.sin(2 * Math.PI * k * singer.f0 * tau);
    }
  }
  return x;
}

export function sampleSinger(
  t: number,
  singer: ResolvedSinger,
  instrument: DemoInstrumentId = "default"
): number {
  if (singer.gain <= 0 || singer.f0 <= 0) return 0;
  const tau = t - singer.delaySec;
  if (tau < 0) return 0;
  let x = 0;
  const kMax = synthPartialCount(instrument);
  for (let k = 1; k <= kMax; k++) {
    const amp = harmonicAmplitude(k, singer.f0, instrument);
    if (amp <= 0) continue;
    x += singer.gain * amp * Math.sin(2 * Math.PI * k * singer.f0 * tau);
  }
  return x;
}

export function mixBuffer(
  resolved: ResolvedSinger[],
  sampleRate: number,
  durationSec: number,
  instrument: DemoInstrumentId = "default"
): Float32Array {
  const n = Math.max(1, Math.floor(sampleRate * durationSec));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = sampleMix(i / sampleRate, resolved, instrument);
  }
  return out;
}

export function nextPow2(n: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(2, n)));
}

export function fft(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < len / 2; j++) {
        const uRe = real[i + j];
        const uIm = imag[i + j];
        const vRe = real[i + j + len / 2] * wRe - imag[i + j + len / 2] * wIm;
        const vIm = real[i + j + len / 2] * wIm + imag[i + j + len / 2] * wRe;
        real[i + j] = uRe + vRe;
        imag[i + j] = uIm + vIm;
        real[i + j + len / 2] = uRe - vRe;
        imag[i + j + len / 2] = uIm - vIm;
        const nextRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextRe;
      }
    }
  }
}

export interface SpectrumBin {
  hz: number;
  mag: number;
}

export function spectrum(
  samples: Float32Array,
  sampleRate: number,
  maxHz = 4000
): SpectrumBin[] {
  const n = nextPow2(samples.length);
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  const copy = Math.min(samples.length, n);
  for (let i = 0; i < copy; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (copy - 1 || 1)));
    real[i] = samples[i] * w;
  }
  fft(real, imag);
  const bins: SpectrumBin[] = [];
  const nyquist = n / 2;
  const limit = Math.min(nyquist, Math.floor((maxHz * n) / sampleRate));
  for (let k = 1; k < limit; k++) {
    bins.push({
      hz: (k * sampleRate) / n,
      mag: Math.hypot(real[k], imag[k]) / (copy / 2),
    });
  }
  return bins;
}

export interface IntervalRow {
  a: VoicePart;
  b: VoicePart;
  cents: number;
  ratio: string;
}

export function intervalTable(resolved: ResolvedSinger[]): IntervalRow[] {
  const active = resolved.filter((s) => s.f0 > 0);
  const rows: IntervalRow[] = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const lo = active[i].f0 <= active[j].f0 ? active[i] : active[j];
      const hi = lo === active[i] ? active[j] : active[i];
      const cents = 1200 * Math.log2(hi.f0 / lo.f0);
      rows.push({
        a: lo.part,
        b: hi.part,
        cents,
        ratio: `${hi.f0.toFixed(1)} / ${lo.f0.toFixed(1)} Hz`,
      });
    }
  }
  return rows;
}
