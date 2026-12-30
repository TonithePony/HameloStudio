import { DEMO_SCORE, type ScoreNote } from "./score-data";
import {
  fft,
  harmonicAmplitude,
  nextPow2,
  soundingFrequency,
  synthPartialCount,
  type DemoInstrumentId,
  type SingerState,
  type TuningId,
} from "./choir-acoustics";
import { VOICE_PARTS, frequencyToNote, type VoicePart } from "./utils";

const BANNER_TEMPO = 100;
const BANNER_START_BEAT = 3;
const BANNER_END_BEAT = 9;
const PART_PHASE: Record<VoicePart, number> = {
  SOPRANO: 0.15,
  ALTO: 0.8,
  TENOR: 1.55,
  BASS: 2.2,
};

export const ANALYSIS_WINDOW_SEC = 0.32;
/** Visible time span on the scrolling visualizer plots. */
export const DISPLAY_WINDOW_SEC = 2.2;

const SINE_LEN = 4096;
const SINE = new Float32Array(SINE_LEN);
for (let i = 0; i < SINE_LEN; i++) SINE[i] = Math.sin((2 * Math.PI * i) / SINE_LEN);

function sineCycles(phase: number): number {
  const x = (phase - Math.floor(phase)) * SINE_LEN;
  const i = x | 0;
  const f = x - i;
  const a = SINE[i];
  const b = SINE[(i + 1) & (SINE_LEN - 1)];
  return a + (b - a) * f;
}

export interface BannerMix {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

function noteEnvelope(
  into: number,
  dur: number,
  instrument: DemoInstrumentId = "default"
): number {
  if (into < 0 || into > dur) return 0;
  if (instrument === "piano") {
    const attack = 0.004;
    if (into < attack) return into / attack;
    const decay = Math.exp(-2.6 * (into - attack));
    const release = Math.min(0.06, dur * 0.22);
    const rel = into > dur - release ? Math.max(0, (dur - into) / release) : 1;
    return decay * rel;
  }
  if (instrument === "string") {
    const attack = 0.08;
    const release = Math.min(0.14, dur * 0.28);
    if (into < attack) return into / attack;
    if (into > dur - release) return Math.max(0, (dur - into) / release);
    return 1;
  }
  const attack = 0.012;
  const release = Math.min(0.05, dur * 0.25);
  if (into < attack) return into / attack;
  if (into > dur - release) return Math.max(0, (dur - into) / release);
  return 1;
}

function activeNote(notes: ScoreNote[], tAbs: number, beat: number): ScoreNote | null {
  for (const note of notes) {
    const start = note.startBeat * beat;
    const end = start + note.duration * beat;
    if (tAbs >= start && tAbs < end) return note;
  }
  return null;
}

/** SATB Star-Spangled Banner mm. 1–2, rendered with current slider params. */
export function synthesizeBanner(
  singers: SingerState[],
  tuning: TuningId,
  sampleRate = 22050,
  instrument: DemoInstrumentId = "piano"
): BannerMix {
  const beat = 60 / BANNER_TEMPO;
  const minDelay = Math.min(...singers.map((s) => s.delayMs), 0) / 1000;
  const maxDelay = Math.max(...singers.map((s) => (s.delayMs - minDelay * 1000) / 1000), 0);
  const duration = (BANNER_END_BEAT - BANNER_START_BEAT) * beat + maxDelay + 0.08;
  const n = Math.max(1, Math.floor(duration * sampleRate));
  const samples = new Float32Array(n);
  const notesByPart = Object.fromEntries(
    VOICE_PARTS.map((part) => [part, DEMO_SCORE.filter((note) => note.voicePart === part)])
  ) as Record<VoicePart, ScoreNote[]>;
  const tonic = "C3";
  const twoPi = 2 * Math.PI;

  for (const singer of singers) {
    if (singer.muted || singer.volume <= 0) continue;
    const delay = (singer.delayMs - minDelay * 1000) / 1000;
    const gain = (singer.volume / 100) * 0.16;
    const phiCycles = PART_PHASE[singer.part] / twoPi;
    for (const note of notesByPart[singer.part]) {
      const mixStart = (note.startBeat - BANNER_START_BEAT) * beat + delay;
      const noteDur = note.duration * beat;
      const i0 = Math.max(0, Math.floor(mixStart * sampleRate));
      const i1 = Math.min(n, Math.floor((mixStart + noteDur) * sampleRate));
      if (i1 <= i0) continue;
      const f0 = soundingFrequency(note.pitch, tuning, tonic, singer.cents);
      const tau0 = i0 / sampleRate - delay;
      const kMax = synthPartialCount(instrument);
      const amps = new Float32Array(kMax);
      const phases = new Float64Array(kMax);
      const incs = new Float64Array(kMax);
      for (let k = 1; k <= kMax; k++) {
        amps[k - 1] = harmonicAmplitude(k, f0, instrument);
        incs[k - 1] = (k * f0) / sampleRate;
        phases[k - 1] = k * f0 * tau0 + phiCycles;
      }
      for (let i = i0; i < i1; i++) {
        const env = noteEnvelope(i / sampleRate - mixStart, noteDur, instrument);
        let x = 0;
        for (let h = 0; h < kMax; h++) {
          if (amps[h] > 0) x += amps[h] * sineCycles(phases[h]);
          phases[h] += incs[h];
        }
        samples[i] += gain * env * x;
      }
    }
  }

  let peak = 1e-6;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const scale = 0.92 / peak;
  for (let i = 0; i < n; i++) samples[i] *= scale;
  return { samples, sampleRate, duration };
}

export function modelF0At(
  t: number,
  singers: SingerState[],
  tuning: TuningId
): { part: VoicePart; f0: number }[] {
  const beat = 60 / BANNER_TEMPO;
  const minDelay = Math.min(...singers.map((s) => s.delayMs), 0) / 1000;
  const out: { part: VoicePart; f0: number }[] = [];
  for (const singer of singers) {
    if (singer.muted || singer.volume <= 0) continue;
    const delay = (singer.delayMs - minDelay * 1000) / 1000;
    const tau = t - delay;
    if (tau < 0) continue;
    const tAbs = tau + BANNER_START_BEAT * beat;
    const notes = DEMO_SCORE.filter((n) => n.voicePart === singer.part);
    const note = activeNote(notes, tAbs, beat);
    if (!note) continue;
    out.push({
      part: singer.part,
      f0: soundingFrequency(note.pitch, tuning, "C3", singer.cents),
    });
  }
  return out;
}

export interface YinFrame {
  time: number;
  f0: number;
  voicing: number;
}

/** pYIN-style observation: YIN CMND over several thresholds, no HMM. */
export function pyinWindow(
  samples: Float32Array,
  sampleRate: number,
  startSec: number,
  windowSec = ANALYSIS_WINDOW_SEC,
  hopSec = 0.01
): YinFrame[] {
  const start = Math.max(0, Math.floor(startSec * sampleRate));
  const end = Math.min(samples.length, start + Math.floor(windowSec * sampleRate));
  const hop = Math.max(1, Math.floor(sampleRate * hopSec));
  const frame = Math.max(512, Math.floor(sampleRate * 0.046));
  const frames: YinFrame[] = [];
  for (let i = start; i + frame < end; i += hop) {
    const slice = samples.subarray(i, i + frame);
    const est = pyinFrame(slice, sampleRate);
    frames.push({
      time: i / sampleRate,
      f0: est.f0,
      voicing: est.voicing,
    });
  }
  return frames;
}

export function estimatePyinF0(
  frame: ArrayLike<number>,
  sampleRate: number,
  fmin = 80,
  fmax = 900
) {
  return pyinFrame(frame, sampleRate, fmin, fmax);
}

function pyinFrame(
  frame: ArrayLike<number>,
  sampleRate: number,
  fmin = 80,
  fmax = 900
): { f0: number; voicing: number } {
  const n = frame.length;
  const tauMin = Math.max(2, Math.floor(sampleRate / fmax));
  const tauMax = Math.min(Math.floor(sampleRate / fmin), Math.floor(n / 2) - 2);
  if (tauMax <= tauMin + 2) return { f0: 0, voicing: 0 };

  const d = new Float64Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    const last = n - tau;
    for (let j = 0; j < last; j++) {
      const diff = frame[j] - frame[j + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }

  const cmnd = new Float64Array(tauMax + 1);
  cmnd[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    run += d[tau];
    cmnd[tau] = (d[tau] * tau) / (run || 1);
  }

  const votes = new Map<number, number>();
  for (let t = 1; t <= 20; t++) {
    const thresh = t * 0.01;
    let tauHat = -1;
    for (let tau = tauMin; tau < tauMax; tau++) {
      if (cmnd[tau] < thresh && cmnd[tau] <= cmnd[tau + 1]) {
        tauHat = tau;
        break;
      }
    }
    if (tauHat < 0) continue;
    const s0 = cmnd[Math.max(tauMin, tauHat - 1)];
    const s1 = cmnd[tauHat];
    const s2 = cmnd[Math.min(tauMax, tauHat + 1)];
    const denom = 2 * s1 - s0 - s2;
    const adj = Math.abs(denom) < 1e-12 ? 0 : (s0 - s2) / (2 * denom);
    const tauPar = tauHat + adj;
    const bin = Math.round(tauPar * 4);
    votes.set(bin, (votes.get(bin) ?? 0) + (1 - s1));
  }

  let bestBin = -1;
  let bestW = 0;
  for (const [bin, w] of votes) {
    if (w > bestW) {
      bestW = w;
      bestBin = bin;
    }
  }
  if (bestBin < 0) {
    let minC = Infinity;
    let tauMinC = tauMin;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (cmnd[tau] < minC) {
        minC = cmnd[tau];
        tauMinC = tau;
      }
    }
    return {
      f0: sampleRate / tauMinC,
      voicing: Math.max(0, Math.min(1, 1 - minC)),
    };
  }
  const tau = bestBin / 4;
  const tauI = Math.max(tauMin, Math.min(tauMax, Math.round(tau)));
  return {
    f0: sampleRate / tau,
    voicing: Math.max(0, Math.min(1, 1 - cmnd[tauI])),
  };
}

export interface SpecFrame {
  time: number;
  bins: Float32Array;
}

export function spectrogramWindow(
  samples: Float32Array,
  sampleRate: number,
  startSec: number,
  windowSec = ANALYSIS_WINDOW_SEC,
  fftSize = 2048,
  hopSize?: number
): { frames: SpecFrame[]; binHz: number; fftSize: number } {
  const start = Math.max(0, Math.floor(startSec * sampleRate));
  const end = Math.min(samples.length, start + Math.floor(windowSec * sampleRate));
  const hop = hopSize ?? Math.max(16, Math.floor(fftSize / 32));
  const frames: SpecFrame[] = [];
  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);
  const last = Math.max(start, end - fftSize);
  for (let i = start; i <= last; i += hop) {
    real.fill(0);
    imag.fill(0);
    for (let j = 0; j < fftSize; j++) {
      const src = i + j;
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * j) / (fftSize - 1)));
      real[j] = (src >= 0 && src < samples.length ? samples[src] : 0) * w;
    }
    fft(real, imag);
    const bins = new Float32Array(fftSize / 2);
    for (let k = 0; k < bins.length; k++) {
      bins[k] = Math.hypot(real[k], imag[k]);
    }
    frames.push({ time: (i - start) / sampleRate, bins });
  }
  return { frames, binHz: sampleRate / fftSize, fftSize };
}

export function spectralEnvelope(
  samples: Float32Array,
  sampleRate: number,
  centerSec: number,
  fftSize = 1024
): { hz: number; mag: number; env: number }[] {
  const n = nextPow2(fftSize);
  const center = Math.floor(centerSec * sampleRate);
  const half = Math.floor(n / 2);
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const src = center - half + j;
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * j) / (n - 1)));
    real[j] = (src >= 0 && src < samples.length ? samples[src] : 0) * w;
  }
  fft(real, imag);
  const mag = new Float32Array(n / 2);
  const logm = new Float32Array(n / 2);
  for (let k = 0; k < mag.length; k++) {
    mag[k] = Math.hypot(real[k], imag[k]);
    logm[k] = Math.log(mag[k] + 1e-8);
  }
  const radius = 12;
  const env = new Float32Array(mag.length);
  for (let k = 0; k < mag.length; k++) {
    let sum = 0;
    let count = 0;
    for (let j = k - radius; j <= k + radius; j++) {
      if (j >= 0 && j < logm.length) {
        sum += logm[j];
        count += 1;
      }
    }
    env[k] = Math.exp(sum / Math.max(1, count));
  }
  const out: { hz: number; mag: number; env: number }[] = [];
  const maxBin = Math.min(mag.length, Math.floor((4000 * n) / sampleRate));
  for (let k = 1; k < maxBin; k++) {
    out.push({
      hz: (k * sampleRate) / n,
      mag: mag[k],
      env: env[k],
    });
  }
  return out;
}

export function sliceWindow(
  samples: Float32Array,
  sampleRate: number,
  centerSec: number,
  windowSec = ANALYSIS_WINDOW_SEC
): { startSec: number; segment: Float32Array } {
  const half = windowSec / 2;
  const startSec = Math.max(0, centerSec - half);
  const start = Math.floor(startSec * sampleRate);
  const len = Math.floor(windowSec * sampleRate);
  const segment = samples.subarray(start, Math.min(samples.length, start + len));
  return { startSec, segment: segment.length ? segment : new Float32Array(1) };
}

export function overviewPeaks(samples: Float32Array, buckets = 720): { min: number; max: number }[] {
  const out: { min: number; max: number }[] = [];
  const step = samples.length / buckets;
  for (let b = 0; b < buckets; b++) {
    const lo = Math.floor(b * step);
    const hi = Math.min(samples.length, Math.floor((b + 1) * step));
    let min = 0;
    let max = 0;
    for (let i = lo; i < hi; i++) {
      const v = samples[i];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    out.push({ min, max });
  }
  return out;
}

const UPLOAD_SR = 22050;
const MAX_UPLOAD_SEC = 180;

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (Math.abs(fromRate - toRate) < 1) return input;
  const ratio = fromRate / toRate;
  const n = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio;
    const j = Math.floor(x);
    const f = x - j;
    const a = input[j] ?? 0;
    const b = input[Math.min(input.length - 1, j + 1)] ?? a;
    out[i] = a + (b - a) * f;
  }
  return out;
}

/** Decode wav / mp3 / m4a / video containers to a mono mix for the visualizer. */
export async function decodeMediaToMix(file: File): Promise<BannerMix> {
  const ctx = new AudioContext();
  try {
    const raw = await file.arrayBuffer();
    let audio: AudioBuffer;
    try {
      audio = await ctx.decodeAudioData(raw.slice(0));
    } catch {
      throw new Error(
        "Could not decode audio from this file. Use WAV, MP3, M4A, or a video (MP4, WebM, MOV) that has an audio track."
      );
    }
    const n = audio.length;
    const ch = Math.max(1, audio.numberOfChannels);
    const mono = new Float32Array(n);
    for (let c = 0; c < ch; c++) {
      const data = audio.getChannelData(c);
      const w = 1 / ch;
      for (let i = 0; i < n; i++) mono[i] += data[i] * w;
    }
    let samples = resampleLinear(mono, audio.sampleRate, UPLOAD_SR);
    const maxN = Math.floor(MAX_UPLOAD_SEC * UPLOAD_SR);
    if (samples.length > maxN) samples = samples.subarray(0, maxN);
    let peak = 1e-6;
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    const out = new Float32Array(samples.length);
    const scale = 0.92 / peak;
    for (let i = 0; i < samples.length; i++) out[i] = samples[i] * scale;
    return { samples: out, sampleRate: UPLOAD_SR, duration: out.length / UPLOAD_SR };
  } finally {
    await ctx.close().catch(() => {
      /* ignore */
    });
  }
}

export function spectrogramHop(sampleCount: number): number {
  return Math.max(64, Math.floor(sampleCount / 1800));
}

export function pyinHopSec(durationSec: number): number {
  return Math.max(0.014, durationSec / 350);
}

/** pYIN-style F0 track over a whole buffer (recording time starts at 0). */
export function pyinTrack(
  samples: Float32Array,
  sampleRate: number,
  hopSec?: number
): YinFrame[] {
  const duration = samples.length / sampleRate;
  return pyinWindow(samples, sampleRate, 0, duration, hopSec ?? pyinHopSec(duration));
}

const LPC_ORDER = 24;
const LPC_SEGMENT_SEC = 0.1;
const SINGER_FORMANT_LO = 2500;
const SINGER_FORMANT_HI = 3500;

export interface VocalResonance {
  f0: number;
  voicing: number;
  note: string;
  cents: number;
  spectrum: { hz: number; mag: number }[];
  lpc: { hz: number; mag: number }[];
  formants: { label: "F1" | "F2" | "F3"; hz: number }[];
  singerFormantHz: number | null;
  singerFormantRatio: number;
  harmonics: number[];
}

function extractSegment(
  samples: Float32Array,
  sampleRate: number,
  centerSec: number,
  durationSec: number
): Float32Array {
  const n = Math.max(32, Math.floor(durationSec * sampleRate));
  const center = Math.floor(centerSec * sampleRate);
  const start = center - Math.floor(n / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const src = start + i;
    out[i] = src >= 0 && src < samples.length ? samples[src] : 0;
  }
  return out;
}

function hammingInPlace(x: Float32Array) {
  const n = x.length;
  for (let i = 0; i < n; i++) {
    x[i] *= 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (n - 1));
  }
}

function preemphasize(x: Float32Array, coef = 0.97): Float32Array {
  const out = new Float32Array(x.length);
  out[0] = x[0];
  for (let i = 1; i < x.length; i++) out[i] = x[i] - coef * x[i - 1];
  return out;
}

function autocorr(x: Float32Array, maxLag: number): Float64Array {
  const r = new Float64Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < x.length; i++) sum += x[i] * x[i + lag];
    r[lag] = sum;
  }
  return r;
}

/** Levinson–Durbin LPC coefficients a[0]=1, A(z)=Σ a[k] z^{-k}. */
export function lpc(x: Float32Array, order: number): Float64Array {
  const a = new Float64Array(order + 1);
  a[0] = 1;
  const r = autocorr(x, order);
  if (r[0] < 1e-12) return a;
  const prev = new Float64Array(order + 1);
  let err = r[0];
  for (let m = 1; m <= order; m++) {
    let acc = r[m];
    for (let j = 1; j < m; j++) acc += a[j] * r[m - j];
    const k = -acc / err;
    prev.set(a);
    a[m] = k;
    for (let j = 1; j < m; j++) a[j] = prev[j] + k * prev[m - j];
    err *= 1 - k * k;
    if (err < 1e-18 || !Number.isFinite(err)) break;
  }
  return a;
}

/** |1/A(e^{jω})| on 0…fmax, matching scipy.signal.freqz([1], a, worN, fs). */
export function lpcEnvelope(
  a: Float64Array,
  sampleRate: number,
  fmax: number,
  nfft = 4096
): { hz: number; mag: number }[] {
  const out: { hz: number; mag: number }[] = [];
  const nyquist = sampleRate / 2;
  const nPts = nfft;
  for (let k = 1; k < nPts; k++) {
    const hz = (k / (nPts - 1)) * nyquist;
    if (hz > fmax) break;
    const omega = (hz / nyquist) * Math.PI;
    let re = 0;
    let im = 0;
    for (let p = 0; p < a.length; p++) {
      re += a[p] * Math.cos(omega * p);
      im -= a[p] * Math.sin(omega * p);
    }
    const den = Math.hypot(re, im);
    out.push({ hz, mag: 1 / Math.max(den, 1e-12) });
  }
  return out;
}

function localPeaks(
  curve: { hz: number; mag: number }[],
  minHz: number,
  maxHz: number,
  minDistHz: number
): { hz: number; mag: number }[] {
  const peaks: { hz: number; mag: number }[] = [];
  for (let i = 2; i < curve.length - 2; i++) {
    const y = curve[i].mag;
    if (curve[i].hz < minHz || curve[i].hz > maxHz) continue;
    if (y <= curve[i - 1].mag || y <= curve[i + 1].mag) continue;
    if (y <= curve[i - 2].mag || y <= curve[i + 2].mag) continue;
    const last = peaks[peaks.length - 1];
    if (last && curve[i].hz - last.hz < minDistHz) {
      if (y > last.mag) peaks[peaks.length - 1] = curve[i];
      continue;
    }
    peaks.push(curve[i]);
  }
  return peaks;
}

function assignFormants(
  peaks: { hz: number; mag: number }[]
): { label: "F1" | "F2" | "F3"; hz: number }[] {
  const f1 = peaks.find((p) => p.hz >= 200 && p.hz <= 1200);
  const afterF1 = f1 ? peaks.filter((p) => p.hz > f1.hz + 180) : peaks;
  const f2 = afterF1.find((p) => p.hz >= 600 && p.hz <= 2800);
  const afterF2 = f2 ? peaks.filter((p) => p.hz > f2.hz + 180) : afterF1;
  const f3 = afterF2.find((p) => p.hz >= 1400 && p.hz <= 3800);
  const out: { label: "F1" | "F2" | "F3"; hz: number }[] = [];
  if (f1) out.push({ label: "F1", hz: f1.hz });
  if (f2) out.push({ label: "F2", hz: f2.hz });
  if (f3) out.push({ label: "F3", hz: f3.hz });
  return out;
}

function fftSpectrum(
  segment: Float32Array,
  sampleRate: number,
  fmax: number
): { hz: number; mag: number }[] {
  const n = nextPow2(Math.max(segment.length, 2048));
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  real.set(segment.subarray(0, Math.min(segment.length, n)));
  fft(real, imag);
  const out: { hz: number; mag: number }[] = [];
  const maxBin = Math.min(n / 2, Math.floor((fmax * n) / sampleRate));
  for (let k = 1; k < maxBin; k++) {
    out.push({ hz: (k * sampleRate) / n, mag: Math.hypot(real[k], imag[k]) });
  }
  return out;
}

function bandRatio(
  curve: { hz: number; mag: number }[],
  lo: number,
  hi: number,
  totLo: number,
  totHi: number
): number {
  let band = 0;
  let tot = 0;
  for (const bin of curve) {
    const p = bin.mag * bin.mag;
    if (bin.hz >= totLo && bin.hz <= totHi) tot += p;
    if (bin.hz >= lo && bin.hz <= hi) band += p;
  }
  return tot > 0 ? band / tot : 0;
}

/**
 * LPC spectral envelope + formants on a 100 ms Hamming frame (librosa.lpc / scipy.freqz).
 * Formants are the first three LPC peaks in typical F1–F3 ranges; singer's formant is
 * energy (and peak) in 2.5–3.5 kHz. High-F0 singing can create spurious LPC peaks.
 */
export function analyzeVocalResonance(
  samples: Float32Array,
  sampleRate: number,
  centerSec: number,
  f0: number,
  voicing: number
): VocalResonance {
  const raw = extractSegment(samples, sampleRate, centerSec, LPC_SEGMENT_SEC);
  hammingInPlace(raw);
  const emphasized = preemphasize(raw);
  const coeffs = lpc(emphasized, LPC_ORDER);
  const lpcCurve = lpcEnvelope(coeffs, sampleRate, 4000, 4096);
  const spectrum = fftSpectrum(raw, sampleRate, 4000);
  const minDist = f0 > 80 ? Math.max(180, f0 * 0.65) : 180;
  const peaks = localPeaks(lpcCurve, 180, 3900, minDist);
  const formants = assignFormants(peaks);
  const sfPeaks = peaks.filter(
    (p) => p.hz >= SINGER_FORMANT_LO && p.hz <= SINGER_FORMANT_HI
  );
  const singerPeak = sfPeaks.sort((a, b) => b.mag - a.mag)[0] ?? null;
  const harmonics: number[] = [];
  if (f0 >= 70 && voicing > 0.12) {
    for (let k = 1; k * f0 <= 4000; k++) harmonics.push(k * f0);
  }
  const pitch = frequencyToNote(f0 > 0 && voicing > 0.12 ? f0 : 0);
  return {
    f0,
    voicing,
    note: pitch.note,
    cents: pitch.cents,
    spectrum,
    lpc: lpcCurve,
    formants,
    singerFormantHz: singerPeak?.hz ?? null,
    singerFormantRatio: bandRatio(lpcCurve, SINGER_FORMANT_LO, SINGER_FORMANT_HI, 80, 4000),
    harmonics,
  };
}

export function f0AtTime(frames: YinFrame[], t: number): { f0: number; voicing: number } {
  if (frames.length === 0) return { f0: 0, voicing: 0 };
  let best = frames[0];
  let bestD = Math.abs(frames[0].time - t);
  for (const frame of frames) {
    const d = Math.abs(frame.time - t);
    if (d < bestD) {
      best = frame;
      bestD = d;
    }
  }
  return { f0: best.f0, voicing: best.voicing };
}
