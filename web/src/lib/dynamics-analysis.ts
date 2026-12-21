export type DynamicsTechnique = "accent" | "crescendo" | "decrescendo";

export interface DynamicsEvent {
  type: DynamicsTechnique;
  startTime: number;
  endTime: number;
  deltaDb: number;
  description: string;
  severity: "low" | "medium" | "high";
}

export interface DynamicsEnvelopePoint {
  time: number;
  db: number;
  rms: number;
  voiced: boolean;
}

export interface DynamicsAnalysisResult {
  events: DynamicsEvent[];
  meanDb: number;
  peakDb: number;
  dynamicRangeDb: number;
  /** 0–1 index of loudness variation, not score-relative accuracy. */
  expressionScore: number;
  envelope: DynamicsEnvelopePoint[];
}

const FRAME_SEC = 0.02;
const HOP_SEC = 0.01;
const SMOOTH_SEC = 0.12;
const SILENCE_RMS = 0.012;
const MIN_DB = -80;

const ACCENT_PROMINENCE_DB = 6.5;
const ACCENT_MAX_WIDTH_SEC = 0.25;
const ACCENT_DEBOUNCE_SEC = 0.16;

const SHAPE_MIN_DURATION_SEC = 0.7;
const SHAPE_MIN_DELTA_DB = 5;
const SHAPE_MIN_CORR = 0.62;
const SHAPE_MIN_SLOPE_DB_SEC = 2.4;

function rmsOf(samples: ArrayLike<number>, start: number, length: number): number {
  const end = Math.min(start + length, samples.length);
  if (end <= start) return 0;
  let sum = 0;
  for (let i = start; i < end; i++) {
    const s = samples[i];
    sum += s * s;
  }
  return Math.sqrt(sum / (end - start));
}

function toDb(rms: number): number {
  return 20 * Math.log10(Math.max(rms, 1e-8));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function movingAverage(values: number[], radius: number): number[] {
  if (radius <= 0) return [...values];
  return values.map((_, i) => {
    const lo = Math.max(0, i - radius);
    const hi = Math.min(values.length - 1, i + radius);
    let sum = 0;
    for (let j = lo; j <= hi; j++) sum += values[j];
    return sum / (hi - lo + 1);
  });
}

function pearsonVsTime(values: number[]): number {
  const n = values.length;
  if (n < 4) return 0;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    const dy = values[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return 0;
  return num / Math.sqrt(denX * denY);
}

function slopeDbPerSec(values: number[], hopSec: number): number {
  const n = values.length;
  if (n < 2) return 0;
  let sumT = 0;
  let sumY = 0;
  let sumTY = 0;
  let sumT2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i * hopSec;
    sumT += t;
    sumY += values[i];
    sumTY += t * values[i];
    sumT2 += t * t;
  }
  const den = n * sumT2 - sumT * sumT;
  if (Math.abs(den) < 1e-12) return 0;
  return (n * sumTY - sumT * sumY) / den;
}

function voicedSegments(voiced: boolean[]): Array<{ start: number; end: number }> {
  const segments: Array<{ start: number; end: number }> = [];
  let start = -1;
  for (let i = 0; i <= voiced.length; i++) {
    const on = i < voiced.length && voiced[i];
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      segments.push({ start, end: i });
      start = -1;
    }
  }
  return segments;
}

function tertileMedians(values: number[]): [number, number, number] {
  const third = Math.max(2, Math.floor(values.length / 3));
  return [
    median(values.slice(0, third)),
    median(values.slice(third, third * 2)),
    median(values.slice(third * 2)),
  ];
}

function isGradualRise(values: number[]): boolean {
  const [a, b, c] = tertileMedians(values);
  return b - a >= 1 && c - b >= 1;
}

function isGradualFall(values: number[]): boolean {
  const [a, b, c] = tertileMedians(values);
  return a - b >= 1 && b - c >= 1;
}

function mergeEvents(events: DynamicsEvent[]): DynamicsEvent[] {
  const sorted = [...events].sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);
  const merged: DynamicsEvent[] = [];
  for (const event of sorted) {
    const last = merged[merged.length - 1];
    if (last && last.type === event.type && event.startTime <= last.endTime + 0.1) {
      last.endTime = Math.max(last.endTime, event.endTime);
      last.deltaDb = Math.max(last.deltaDb, event.deltaDb);
      if (event.severity === "high" || (event.severity === "medium" && last.severity === "low")) {
        last.severity = event.severity;
      }
      last.description = describeEvent(last);
    } else {
      merged.push({ ...event });
    }
  }
  return merged;
}

function describeEvent(event: DynamicsEvent): string {
  const span = (event.endTime - event.startTime).toFixed(1);
  const delta = event.deltaDb.toFixed(0);
  if (event.type === "accent") {
    return `Accent at ${event.startTime.toFixed(1)}s — a ${delta} dB attack spike. Keep the stress in the line rather than punching every syllable.`;
  }
  if (event.type === "crescendo") {
    return `Crescendo over ${span}s (+${delta} dB). Let the sound grow with the phrase instead of leaping to the louder level.`;
  }
  return `Decrescendo over ${span}s (−${delta} dB). Taper with steady breath so the pitch stays centered as the sound recedes.`;
}

function detectAccents(
  rms: number[],
  dbSmooth: number[],
  voiced: boolean[],
  hopSec: number
): DynamicsEvent[] {
  const events: DynamicsEvent[] = [];
  const context = Math.max(4, Math.round(0.45 / hopSec));
  const exclude = Math.max(2, Math.round(0.06 / hopSec));
  const minIndex = Math.round(0.08 / hopSec);
  const maxIndex = rms.length - Math.round(0.08 / hopSec);

  for (let i = minIndex; i < maxIndex; i++) {
    if (!voiced[i]) continue;
    if (rms[i] <= rms[i - 1] || rms[i] < rms[i + 1]) continue;

    const around: number[] = [];
    for (let j = Math.max(0, i - context); j < Math.min(dbSmooth.length, i + context); j++) {
      if (Math.abs(j - i) <= exclude || !voiced[j]) continue;
      around.push(dbSmooth[j]);
    }
    if (around.length < 6) continue;

    const prominence = toDb(rms[i]) - median(around);
    if (prominence < ACCENT_PROMINENCE_DB) continue;

    let left = i;
    while (left > 0 && toDb(rms[left]) > toDb(rms[i]) - 3) left--;
    let right = i;
    while (right < rms.length - 1 && toDb(rms[right]) > toDb(rms[i]) - 3) right++;
    const width = (right - left) * hopSec;
    if (width > ACCENT_MAX_WIDTH_SEC) continue;

    const decayIndex = Math.min(rms.length - 1, i + Math.round(0.2 / hopSec));
    const decayDb = toDb(rms[i]) - toDb(Math.max(rms[decayIndex], SILENCE_RMS));
    if (decayDb < 4) continue;

    const startTime = left * hopSec;
    const last = events[events.length - 1];
    if (last && startTime - last.startTime < ACCENT_DEBOUNCE_SEC) {
      if (prominence > last.deltaDb) {
        events[events.length - 1] = makeEvent("accent", startTime, right * hopSec, prominence);
      }
      continue;
    }

    events.push(makeEvent("accent", startTime, right * hopSec, prominence));
  }

  return events;
}

function detectShapes(
  dbSmooth: number[],
  voiced: boolean[],
  hopSec: number,
  minDurationSec: number
): DynamicsEvent[] {
  const events: DynamicsEvent[] = [];
  const minLen = Math.max(8, Math.round(minDurationSec / hopSec));
  const windowLens = [
    minLen,
    Math.round(1.2 / hopSec),
    Math.round(2.0 / hopSec),
  ];
  const hop = Math.max(4, Math.round(0.12 / hopSec));

  for (const segment of voicedSegments(voiced)) {
    const len = segment.end - segment.start;
    if (len < minLen) continue;

    for (const win of windowLens) {
      if (win > len) continue;
      for (let start = segment.start; start + win <= segment.end; start += hop) {
        const slice = dbSmooth.slice(start, start + win);
        const corr = pearsonVsTime(slice);
        const delta = slice[slice.length - 1] - slice[0];
        const slope = slopeDbPerSec(slice, hopSec);
        const startTime = start * hopSec;
        const endTime = (start + win) * hopSec;

        if (
          delta >= SHAPE_MIN_DELTA_DB &&
          corr >= SHAPE_MIN_CORR &&
          slope >= SHAPE_MIN_SLOPE_DB_SEC &&
          isGradualRise(slice)
        ) {
          events.push(makeEvent("crescendo", startTime, endTime, delta));
        } else if (
          delta <= -SHAPE_MIN_DELTA_DB &&
          corr <= -SHAPE_MIN_CORR &&
          slope <= -SHAPE_MIN_SLOPE_DB_SEC &&
          isGradualFall(slice)
        ) {
          events.push(makeEvent("decrescendo", startTime, endTime, Math.abs(delta)));
        }
      }
    }
  }

  return events;
}

function makeEvent(
  type: DynamicsTechnique,
  startTime: number,
  endTime: number,
  deltaDb: number
): DynamicsEvent {
  const severity: DynamicsEvent["severity"] =
    deltaDb >= 12 ? "high" : deltaDb >= 8 ? "medium" : "low";
  const event: DynamicsEvent = {
    type,
    startTime: round3(startTime),
    endTime: round3(endTime),
    deltaDb: round1(deltaDb),
    description: "",
    severity,
  };
  event.description = describeEvent(event);
  return event;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function downsampleEnvelope(points: DynamicsEnvelopePoint[], maxPoints: number): DynamicsEnvelopePoint[] {
  if (points.length <= maxPoints) return points;
  const step = points.length / maxPoints;
  const out: DynamicsEnvelopePoint[] = [];
  for (let i = 0; i < maxPoints; i++) {
    out.push(points[Math.min(points.length - 1, Math.floor(i * step))]);
  }
  return out;
}

export function analyzeDynamicsFromSamples(
  samples: ArrayLike<number>,
  sampleRate: number,
  tempo: number = 120
): DynamicsAnalysisResult {
  const empty: DynamicsAnalysisResult = {
    events: [],
    meanDb: MIN_DB,
    peakDb: MIN_DB,
    dynamicRangeDb: 0,
    expressionScore: 0,
    envelope: [],
  };

  if (samples.length === 0 || sampleRate <= 0) return empty;

  const frameSize = Math.max(1, Math.floor(sampleRate * FRAME_SEC));
  const hopSize = Math.max(1, Math.floor(sampleRate * HOP_SEC));
  const hopSec = hopSize / sampleRate;
  const rms: number[] = [];
  const times: number[] = [];

  for (let i = 0; i + frameSize < samples.length; i += hopSize) {
    rms.push(rmsOf(samples, i, frameSize));
    times.push(i / sampleRate);
  }

  if (rms.length < 8) return empty;

  const smoothRadius = Math.max(1, Math.round(SMOOTH_SEC / hopSec / 2));
  const rmsSmooth = movingAverage(rms, smoothRadius);
  const voiced = rmsSmooth.map((value) => value > SILENCE_RMS);
  const dbSmooth = rmsSmooth.map((value, i) => (voiced[i] ? toDb(value) : MIN_DB));

  const voicedDb = dbSmooth.filter((_, i) => voiced[i]);
  if (voicedDb.length < 8) return empty;

  const peakDb = round1(Math.max(...voicedDb));
  const minDb = Math.min(...voicedDb);
  const meanDb = round1(voicedDb.reduce((a, b) => a + b, 0) / voicedDb.length);
  const dynamicRangeDb = round1(peakDb - minDb);
  const expressionScore = Math.max(0, Math.min(1, (dynamicRangeDb - 2) / 16));

  const minShapeDuration = Math.max(SHAPE_MIN_DURATION_SEC, 60 / Math.max(tempo, 40));
  const accents = detectAccents(rms, dbSmooth, voiced, hopSec);
  const shapes = detectShapes(dbSmooth, voiced, hopSec, minShapeDuration).filter((shape) => {
    return !accents.some((accent) => {
      const a0 = accent.startTime - 0.12;
      const a1 = accent.endTime + 0.12;
      return shape.startTime < a1 && shape.endTime > a0;
    });
  });
  const events = mergeEvents([...accents, ...shapes])
    .filter((event) => {
      if (event.type === "accent") return true;
      return event.endTime - event.startTime >= minShapeDuration * 0.85;
    })
    .slice(0, 12);

  const envelope = downsampleEnvelope(
    times.map((time, i) => ({
      time: round3(time),
      rms: round3(rmsSmooth[i]),
      db: round1(dbSmooth[i]),
      voiced: voiced[i],
    })),
    80
  );

  return {
    events,
    meanDb,
    peakDb,
    dynamicRangeDb,
    expressionScore: round3(expressionScore),
    envelope,
  };
}

export function analyzeDynamics(
  audioBuffer: AudioBuffer,
  tempo: number = 120
): DynamicsAnalysisResult {
  return analyzeDynamicsFromSamples(audioBuffer.getChannelData(0), audioBuffer.sampleRate, tempo);
}
