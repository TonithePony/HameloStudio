"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Play, Square, Upload, X } from "lucide-react";
import { Button, Card } from "@/components/ui";
import {
  DISPLAY_WINDOW_SEC,
  analyzeVocalResonance,
  decodeMediaToMix,
  f0AtTime,
  modelF0At,
  overviewPeaks,
  pyinHopSec,
  pyinWindow,
  spectrogramHop,
  spectrogramWindow,
  synthesizeBanner,
  type BannerMix,
  type VocalResonance,
} from "@/lib/choir-acoustics-dsp";
import {
  DEMO_INSTRUMENTS,
  DEMO_INSTRUMENT_LABELS,
  type DemoInstrumentId,
  type SingerState,
  type TuningId,
} from "@/lib/choir-acoustics";
import { VOICE_COLORS, VOICE_LABELS, type VoicePart } from "@/lib/utils";

class ExcerptPlayer {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private startedAt = 0;
  offset = 0;
  playing = false;
  duration = 0;
  private samples = new Float32Array(1);
  private sr = 22050;
  onEnded: (() => void) | null = null;

  load(samples: Float32Array, sampleRate: number, duration: number) {
    this.samples = new Float32Array(samples.length);
    this.samples.set(samples);
    this.sr = sampleRate;
    this.duration = duration;
    this.offset = Math.min(this.offset, Math.max(0, duration - 0.01));
  }

  current() {
    if (!this.playing || !this.ctx) return this.offset;
    return Math.min(this.duration, this.offset + (this.ctx.currentTime - this.startedAt));
  }

  async playFrom(t: number) {
    this.halt();
    this.offset = Math.max(0, Math.min(t, Math.max(0, this.duration - 0.02)));
    this.ctx ??= new AudioContext();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    const buffer = this.ctx.createBuffer(1, this.samples.length, this.sr);
    buffer.getChannelData(0).set(this.samples);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    source.onended = () => {
      if (this.source === source) {
        this.playing = false;
        this.offset = this.duration;
        this.onEnded?.();
      }
    };
    source.start(0, this.offset);
    this.source = source;
    this.startedAt = this.ctx.currentTime;
    this.playing = true;
  }

  halt() {
    if (this.playing && this.ctx) this.offset = this.current();
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source = null;
    this.playing = false;
  }
}

const SPEC_FMIN = 80;
const SPEC_FMAX = 3500;
const ENV_FMAX = 4000;

/** Turbo-style stops. t=0 is near-black (no energy / no pitch). */
const SPEC_STOPS: [number, number, number, number][] = [
  [0.0, 0, 0, 0],
  [0.04, 4, 2, 12],
  [0.1, 28, 12, 90],
  [0.18, 42, 58, 170],
  [0.28, 28, 130, 215],
  [0.4, 32, 188, 160],
  [0.52, 90, 210, 55],
  [0.64, 200, 200, 28],
  [0.76, 245, 140, 22],
  [0.88, 230, 48, 18],
  [1.0, 130, 8, 0],
];

const SPEC_MAJOR_HZ = [
  80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 3500,
];
const SPEC_MINOR_HZ = [
  90, 110, 140, 180, 220, 280, 355, 450, 560, 710, 900, 1120, 1400, 1800, 2240, 2800, 3350,
];
function specRgb(t: number): [number, number, number] {
  if (t <= 0.015) return [0, 0, 0];
  const u = Math.max(0, Math.min(1, t));
  let i = 0;
  while (i < SPEC_STOPS.length - 2 && u > SPEC_STOPS[i + 1][0]) i += 1;
  const a = SPEC_STOPS[i];
  const b = SPEC_STOPS[i + 1];
  const f = (u - a[0]) / (b[0] - a[0] || 1);
  return [
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
    Math.round(a[3] + (b[3] - a[3]) * f),
  ];
}

function formatHz(hz: number): string {
  if (hz <= 0) return "0";
  if (hz >= 1000) {
    const k = hz / 1000;
    const text = Number.isInteger(k) ? String(k) : k.toFixed(2).replace(/\.?0+$/, "");
    return `${text}k`;
  }
  return String(Math.round(hz));
}

function interpBin(bins: Float32Array, binIdx: number): number {
  if (binIdx <= 0) return bins[0] ?? 0;
  if (binIdx >= bins.length - 1) return bins[bins.length - 1] ?? 0;
  const i = Math.floor(binIdx);
  const f = binIdx - i;
  return bins[i] * (1 - f) + bins[i + 1] * f;
}

function magToSpecT(mag: number, ref: number): number {
  const db = 20 * Math.log10(mag / ref + 1e-12);
  if (db < -64) return 0;
  const linear = (db + 64) / 58;
  return Math.pow(Math.max(0, Math.min(1, linear)), 1.7);
}

const STRIP_H = 640;
const PLAYHEAD_FRAC = 0.86;

type ViewWin = { start: number; end: number; playhead: number; span: number };
type SpecData = { frames: { time: number; bins: Float32Array }[]; binHz: number };

function viewWindow(playhead: number, duration: number): ViewWin {
  const width = Math.min(DISPLAY_WINDOW_SEC, Math.max(0.5, duration));
  let start = playhead - width * PLAYHEAD_FRAC;
  let end = start + width;
  if (start < 0) {
    start = 0;
    end = Math.min(width, duration);
  }
  if (end > duration) {
    end = duration;
    start = Math.max(0, duration - width);
  }
  return { start, end, playhead, span: Math.max(1e-6, end - start) };
}

function paintStrip(
  canvas: HTMLCanvasElement,
  spec: SpecData,
  mode: "raw" | "env",
  fmin: number,
  fmax: number
) {
  const frames = spec.frames;
  const nF = Math.max(1, frames.length);
  const nY = STRIP_H;
  if (canvas.width !== nF) canvas.width = nF;
  if (canvas.height !== nY) canvas.height = nY;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const logMin = Math.log(fmin);
  const logSpan = Math.log(fmax) - logMin;
  let peak = 1e-12;
  for (const frame of frames) {
    for (let k = 1; k < frame.bins.length; k++) {
      const hz = k * spec.binHz;
      if (hz >= fmin && hz <= fmax) peak = Math.max(peak, frame.bins[k]);
    }
  }
  const img = ctx.createImageData(nF, nY);
  const col = new Float32Array(nY);
  const smooth = new Float32Array(nY);
  const radius = mode === "env" ? 12 : 0;
  for (let i = 0; i < nF; i++) {
    const bins = frames[i]?.bins ?? col;
    for (let y = 0; y < nY; y++) {
      const u = 1 - y / Math.max(1, nY - 1);
      const hz = Math.exp(logMin + u * logSpan);
      col[y] = interpBin(bins, hz / spec.binHz);
    }
    if (radius > 0) {
      for (let y = 0; y < nY; y++) {
        let sum = 0;
        let count = 0;
        for (let j = y - radius; j <= y + radius; j++) {
          if (j >= 0 && j < nY) {
            sum += Math.log(col[j] + 1e-8);
            count += 1;
          }
        }
        smooth[y] = Math.exp(sum / Math.max(1, count));
      }
    }
    const src = radius > 0 ? smooth : col;
    for (let y = 0; y < nY; y++) {
      const [r, g, b] = specRgb(magToSpecT(src[y], peak));
      const p = (y * nF + i) * 4;
      img.data[p] = r;
      img.data[p + 1] = g;
      img.data[p + 2] = b;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function blitStrip(
  ctx: CanvasRenderingContext2D,
  strip: HTMLCanvasElement | null,
  spec: SpecData,
  view: ViewWin,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (!strip || spec.frames.length === 0) return;
  const t0 = spec.frames[0].time;
  const t1 = spec.frames[spec.frames.length - 1].time;
  const total = t1 - t0 || 1;
  const sx = ((view.start - t0) / total) * strip.width;
  const sw = Math.max(0.75, ((view.end - view.start) / total) * strip.width);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(strip, sx, 0, sw, strip.height, x, y, w, h);
}

function timeTicks(start: number, end: number): number[] {
  const span = end - start;
  const step = span > 3 ? 0.5 : span > 1.2 ? 0.2 : 0.1;
  const first = Math.ceil((start + 1e-6) / step) * step;
  const out: number[] = [];
  for (let t = first; t <= end + 1e-6; t += step) out.push(Number(t.toFixed(3)));
  return out;
}

function freqHue(f0: number): string {
  const midi = 69 + 12 * Math.log2(Math.max(80, f0) / 440);
  const t = Math.max(0, Math.min(1, (midi - 48) / 36));
  const h = 280 - t * 260;
  return `hsl(${h} 85% 62%)`;
}

function yLogIn(freq: number, top: number, plotH: number, fmin: number, fmax: number) {
  const a = Math.log(fmin);
  const b = Math.log(fmax);
  const u = (Math.log(Math.max(fmin, Math.min(fmax, freq))) - a) / (b - a);
  return top + plotH - u * plotH;
}

function sizeCanvas(canvas: HTMLCanvasElement) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  return { w, h, dpr };
}

const MEDIA_ACCEPT =
  "audio/wav,audio/x-wav,audio/mpeg,audio/mp3,audio/mp4,audio/aac,audio/x-m4a,audio/ogg,video/mp4,video/webm,video/quicktime,video/x-matroska,.wav,.mp3,.m4a,.aac,.ogg,.oga,.mp4,.m4v,.webm,.mov,.mkv";

export function BannerExcerpt({
  singers,
  tuning,
  instrument = "piano",
  onInstrumentChange,
  onListen,
  chordPlaying = false,
  onUsingUpload,
}: {
  singers: SingerState[];
  tuning: TuningId;
  instrument?: DemoInstrumentId;
  onInstrumentChange?: (id: DemoInstrumentId) => void;
  onListen?: () => void;
  chordPlaying?: boolean;
  onUsingUpload?: (using: boolean) => void;
}) {
  const deferredSingers = useDeferredValue(singers);
  const deferredTuning = useDeferredValue(tuning);
  const deferredInstrument = useDeferredValue(instrument);
  const [upload, setUpload] = useState<(BannerMix & { name: string }) | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const demoMix = useMemo(
    () => synthesizeBanner(deferredSingers, deferredTuning, 22050, deferredInstrument),
    [deferredSingers, deferredTuning, deferredInstrument]
  );
  const mix = upload ?? demoMix;
  const peaks = useMemo(() => overviewPeaks(mix.samples), [mix]);
  const playerRef = useRef(new ExcerptPlayer());
  const playheadRef = useRef(0.4);
  const [graphAt, setGraphAt] = useState(0.4);
  const [resonance, setResonance] = useState<VocalResonance | null>(null);
  const [listening, setListening] = useState(false);
  const overviewRef = useRef<HTMLCanvasElement>(null);
  const pyinRef = useRef<HTMLCanvasElement>(null);
  const specRef = useRef<HTMLCanvasElement>(null);
  const envRef = useRef<HTMLCanvasElement>(null);
  const specStripRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef(false);
  const wasPlayingRef = useRef(false);
  const listeningRef = useRef(false);
  listeningRef.current = listening;

  const [analysis, setAnalysis] = useState(() => ({
    spec: { frames: [] as { time: number; bins: Float32Array }[], binHz: 1 },
    yin: [] as { time: number; f0: number; voicing: number }[],
    duration: 0,
  }));
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setAnalyzing(true);
    const timer = window.setTimeout(() => {
      const spec = spectrogramWindow(
        mix.samples,
        mix.sampleRate,
        0,
        mix.duration,
        2048,
        spectrogramHop(mix.samples.length)
      );
      const yin = pyinWindow(
        mix.samples,
        mix.sampleRate,
        0,
        mix.duration,
        pyinHopSec(mix.duration)
      );
      if (cancelled) return;
      setAnalysis({ spec, yin, duration: mix.duration });
      setAnalyzing(false);
    }, 20);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mix]);

  const model = useMemo(() => {
    if (upload) return [];
    return analysis.yin.map((frame) => ({
      time: frame.time,
      parts: modelF0At(frame.time, deferredSingers, deferredTuning),
    }));
  }, [upload, analysis.yin, deferredSingers, deferredTuning]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    specStripRef.current ??= document.createElement("canvas");
    paintStrip(specStripRef.current, analysis.spec, "raw", SPEC_FMIN, SPEC_FMAX);
  }, [analysis]);

  useEffect(() => {
    onUsingUpload?.(Boolean(upload));
  }, [upload, onUsingUpload]);

  useEffect(() => {
    const player = playerRef.current;
    player.load(mix.samples, mix.sampleRate, mix.duration);
    player.onEnded = () => setListening(false);
    if (player.playing) void player.playFrom(Math.min(player.current(), mix.duration * 0.98));
  }, [mix]);

  useEffect(() => {
    if (!chordPlaying) return;
    if (!playerRef.current.playing && !listeningRef.current) return;
    playerRef.current.halt();
    setListening(false);
    playheadRef.current = playerRef.current.offset;
    setGraphAt(playerRef.current.offset);
  }, [chordPlaying]);

  useEffect(() => {
    return () => playerRef.current.halt();
  }, []);

  useEffect(() => {
    let raf = 0;
    let lastLabel = 0;
    const tick = () => {
      const player = playerRef.current;
      if (player.playing) playheadRef.current = player.current();
      const t = playheadRef.current;
      const view = viewWindow(t, mix.duration);
      drawOverview(overviewRef.current, peaks, mix.duration, view);
      drawPyin(pyinRef.current, { yin: analysis.yin, model }, view);
      drawSpec(specRef.current, analysis.spec, specStripRef.current, view);
      const pitch = f0AtTime(analysis.yin, t);
      const vocal = analyzeVocalResonance(
        mix.samples,
        mix.sampleRate,
        t,
        pitch.f0,
        pitch.voicing
      );
      drawEnv(envRef.current, vocal);
      const now = performance.now();
      if (now - lastLabel > 80) {
        lastLabel = now;
        if (player.playing) setGraphAt(t);
        setResonance(vocal);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [peaks, mix.duration, analysis, model, mix]);

  const seekTo = (t: number, resume: boolean) => {
    const clamped = Math.max(0, Math.min(mix.duration, t));
    playheadRef.current = clamped;
    setGraphAt(clamped);
    playerRef.current.offset = clamped;
    if (resume) {
      onListen?.();
      void playerRef.current.playFrom(clamped);
      setListening(true);
    }
  };

  const pointerTime = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    return x * mix.duration;
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadBusy(true);
    setUploadError(null);
    playerRef.current.halt();
    setListening(false);
    try {
      const decoded = await decodeMediaToMix(file);
      setUpload({ ...decoded, name: file.name });
      playheadRef.current = 0;
      setGraphAt(0);
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "Could not read this file."
      );
    } finally {
      setUploadBusy(false);
    }
  };

  const clearUpload = () => {
    playerRef.current.halt();
    setListening(false);
    setUpload(null);
    setUploadError(null);
    playheadRef.current = 0.4;
    setGraphAt(0.4);
    if (fileRef.current) fileRef.current.value = "";
  };

  const toggleListen = async () => {
    const player = playerRef.current;
    if (player.playing) {
      player.halt();
      setListening(false);
      playheadRef.current = player.offset;
      setGraphAt(player.offset);
      return;
    }
    onListen?.();
    const t = playheadRef.current >= mix.duration - 0.05 ? 0 : playheadRef.current;
    await player.playFrom(t);
    setListening(true);
  };

  return (
    <Card
      title={
        upload
          ? `Uploaded — ${upload.name}`
          : "Star-Spangled Banner — SATB recording"
      }
      description={
        upload
          ? "Graphs analyze the uploaded file. Drag the strip to scrub; Listen plays the file. The first 3 minutes are used if the take is longer."
          : "All four parts of mm. 1–2, synthesized from the score. Drag the strip left or right to move the instant; the sliders below retune, delay, and rebalance the same take. Plots show a 2.2 s window that scrolls right-to-left while you listen."
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => void toggleListen()}>
          {listening ? (
            <>
              <Square className="h-4 w-4" /> Stop excerpt
            </>
          ) : (
            <>
              <Play className="h-4 w-4" /> Listen
            </>
          )}
        </Button>
        {!upload && onInstrumentChange ? (
          <label className="text-sm text-gray-400">
            Select demo instruments
            <select
              value={instrument}
              onChange={(e) => onInstrumentChange(e.target.value as DemoInstrumentId)}
              className="ml-2 rounded-lg border border-stage-border bg-stage-dark px-2 py-1.5 text-sm text-white"
            >
              {DEMO_INSTRUMENTS.map((id) => (
                <option key={id} value={id}>
                  {DEMO_INSTRUMENT_LABELS[id]}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <span className="font-mono text-sm text-choir-300">
          t = {graphAt.toFixed(2)} s / {mix.duration.toFixed(2)} s
        </span>
        <span className="text-xs text-gray-500">
          Window {DISPLAY_WINDOW_SEC.toFixed(1)} s · scrolls with playhead
        </span>
      </div>

      <p className="mb-1 text-xs font-medium text-gray-400">Drag recording</p>
      <canvas
        ref={overviewRef}
        className="h-28 w-full cursor-ew-resize rounded-lg border border-stage-border"
        onPointerDown={(event) => {
          dragRef.current = true;
          wasPlayingRef.current = playerRef.current.playing || listening;
          if (playerRef.current.playing) playerRef.current.halt();
          event.currentTarget.setPointerCapture(event.pointerId);
          seekTo(pointerTime(event), false);
        }}
        onPointerMove={(event) => {
          if (!dragRef.current) return;
          seekTo(pointerTime(event), false);
        }}
        onPointerUp={() => {
          dragRef.current = false;
          if (wasPlayingRef.current) seekTo(playheadRef.current, true);
        }}
        onPointerCancel={() => {
          dragRef.current = false;
        }}
      />

      <div
        className="mt-4 rounded-lg border border-dashed border-stage-border bg-stage-dark/40 p-4"
        onDragOver={(event) => {
          event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files?.[0];
          void loadFile(file);
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept={MEDIA_ACCEPT}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            void loadFile(file);
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => fileRef.current?.click()}
            disabled={uploadBusy || analyzing}
          >
            <Upload className="h-4 w-4" />
            {uploadBusy || analyzing ? "Working…" : "Upload audio or video"}
          </Button>
          {upload ? (
            <button
              type="button"
              onClick={clearUpload}
              className="inline-flex items-center gap-1 text-sm text-gray-400 hover:text-white"
            >
              <X className="h-4 w-4" /> Use demo mix
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-gray-500">
          WAV, MP3, M4A, or video with audio (MP4, WebM, MOV). Graphs below switch to the
          uploaded take.
        </p>
        {uploadBusy ? (
          <p className="mt-2 text-xs text-choir-300">Decoding audio…</p>
        ) : analyzing ? (
          <p className="mt-2 text-xs text-choir-300">Computing pYIN, spectrogram, and envelope…</p>
        ) : null}
        {uploadError ? <p className="mt-2 text-xs text-red-400">{uploadError}</p> : null}
      </div>

      <div className="mt-6 space-y-5">
        <div>
          <h4 className="mb-1 text-sm font-semibold text-white">pYIN fundamental frequency</h4>
          <p className="mb-2 text-xs text-gray-500">
            YIN CMND with pYIN-style threshold voting on the mix, over the scrolling 2.2 s window.
            Color = estimated F0
            {upload ? "." : "; SATB traces are the score + sliders."}
          </p>
          <canvas ref={pyinRef} className="h-72 w-full rounded-lg border border-stage-border" />
        </div>
        <div>
          <h4 className="mb-1 text-sm font-semibold text-white">Source spectrogram</h4>
          <p className="mb-2 text-xs text-gray-500">
            High-overlap STFT over the take (log frequency 80 Hz–3.5 kHz). While listening, the
            window scrolls right to left; the playhead stays near the right edge.
          </p>
          <canvas
            ref={specRef}
            className="h-[40rem] w-full rounded-lg border border-stage-border md:h-[52rem]"
          />
        </div>
        <div>
          <h4 className="mb-1 text-sm font-semibold text-white">
            Spectral envelope (LPC) — vocal resonance
          </h4>
          <p className="mb-2 text-xs text-gray-500">
            100 ms Hamming frame: FFT (violet), LPC envelope order 24 (white), harmonics at k·F0,
            formant peaks F1–F3, and the singer’s-formant band 2.5–3.5 kHz. LPC peaks on high F0
            can be spurious — treat them as estimates.
          </p>
          {resonance ? (
            <div className="mb-2 flex flex-wrap gap-2 font-mono text-xs text-gray-300">
              <span className="rounded bg-stage-dark px-2 py-1">
                F0 {resonance.voicing > 0.12 ? `${resonance.f0.toFixed(1)} Hz` : "—"}{" "}
                {resonance.voicing > 0.12
                  ? `${resonance.note} ${resonance.cents >= 0 ? "+" : ""}${resonance.cents.toFixed(0)} ¢`
                  : ""}
              </span>
              {resonance.formants.map((f) => (
                <span key={f.label} className="rounded bg-stage-dark px-2 py-1">
                  {f.label} {Math.round(f.hz)} Hz
                </span>
              ))}
              <span className="rounded bg-stage-dark px-2 py-1">
                Singer’s formant{" "}
                {resonance.singerFormantHz ? `${Math.round(resonance.singerFormantHz)} Hz · ` : ""}
                {(resonance.singerFormantRatio * 100).toFixed(0)}% in 2.5–3.5 kHz
              </span>
            </div>
          ) : null}
          <canvas ref={envRef} className="h-96 w-full rounded-lg border border-stage-border" />
        </div>
      </div>
    </Card>
  );
}

function drawOverview(
  canvas: HTMLCanvasElement | null,
  peaks: { min: number; max: number }[],
  duration: number,
  view: ViewWin
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { w, h } = sizeCanvas(canvas);
  ctx.fillStyle = "#0f0a1a";
  ctx.fillRect(0, 0, w, h);
  const mid = h / 2;
  ctx.fillStyle = "#6d28d9";
  peaks.forEach((peak, i) => {
    const x = (i / peaks.length) * w;
    const y1 = mid - peak.max * mid * 0.9;
    const y2 = mid - peak.min * mid * 0.9;
    ctx.fillRect(x, y1, Math.max(1, w / peaks.length), Math.max(1, y2 - y1));
  });
  const x0 = (view.start / duration) * w;
  const x1 = (view.end / duration) * w;
  ctx.fillStyle = "rgba(167, 139, 250, 0.18)";
  ctx.fillRect(x0, 0, Math.max(2, x1 - x0), h);
  const px = (view.playhead / duration) * w;
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px, 0);
  ctx.lineTo(px, h);
  ctx.stroke();
}

function markPlayhead(
  ctx: CanvasRenderingContext2D,
  view: ViewWin,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) {
  const x = x0 + ((view.playhead - view.start) / view.span) * (x1 - x0);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(248, 250, 252, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTimeAxis(
  ctx: CanvasRenderingContext2D,
  view: ViewWin,
  padL: number,
  padT: number,
  plotW: number,
  plotH: number,
  dpr: number
) {
  ctx.font = `${Math.round(9.5 * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const t of timeTicks(view.start, view.end)) {
    const x = padL + ((t - view.start) / view.span) * plotW;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.strokeStyle = "rgba(203, 213, 225, 0.5)";
    ctx.beginPath();
    ctx.moveTo(x, padT + plotH);
    ctx.lineTo(x, padT + plotH + 6 * dpr);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`${t.toFixed(1)}s`, x, padT + plotH + 8 * dpr);
  }
}

function drawHzAxis(
  ctx: CanvasRenderingContext2D,
  padL: number,
  padT: number,
  plotH: number,
  dpr: number,
  fmin: number,
  fmax: number,
  major: number[],
  minor: number[]
) {
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = `${Math.round(10 * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  for (const hz of minor) {
    if (hz < fmin || hz > fmax) continue;
    const y = yLogIn(hz, padT, plotH, fmin, fmax);
    ctx.strokeStyle = "rgba(203, 213, 225, 0.28)";
    ctx.beginPath();
    ctx.moveTo(padL - 5 * dpr, y);
    ctx.lineTo(padL, y);
    ctx.stroke();
  }
  for (const hz of major) {
    if (hz < fmin || hz > fmax) continue;
    const y = yLogIn(hz, padT, plotH, fmin, fmax);
    ctx.strokeStyle = "rgba(226, 232, 240, 0.5)";
    ctx.beginPath();
    ctx.moveTo(padL - 8 * dpr, y);
    ctx.lineTo(padL, y);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(formatHz(hz), padL - 10 * dpr, y);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("Hz", 6 * dpr, padT + 4 * dpr);
}

const PYIN_FMIN = 80;
const PYIN_FMAX = 900;
const PYIN_MAJOR = [80, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900];
const PYIN_MINOR = [90, 110, 140, 160, 225, 275, 325, 375, 450, 550, 650, 750, 850];
const ENV_MAJOR_HZ = [
  0, 200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800, 3000, 3200,
  3400, 3600, 3800, 4000,
];
const ENV_MINOR_HZ = [
  100, 300, 500, 700, 900, 1100, 1300, 1500, 1700, 1900, 2100, 2300, 2500, 2700, 2900, 3100, 3300,
  3500, 3700, 3900,
];

function toDb(mag: number, peak: number): number {
  return 20 * Math.log10(mag / peak + 1e-12);
}

function drawPyin(
  canvas: HTMLCanvasElement | null,
  analysis: {
    yin: { time: number; f0: number; voicing: number }[];
    model: { time: number; parts: { part: VoicePart; f0: number }[] }[];
  },
  view: ViewWin
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = sizeCanvas(canvas);
  ctx.fillStyle = "#0f0a1a";
  ctx.fillRect(0, 0, w, h);
  const padL = Math.round(62 * dpr);
  const padR = Math.round(12 * dpr);
  const padT = Math.round(14 * dpr);
  const padB = Math.round(32 * dpr);
  const plotW = Math.max(1, w - padL - padR);
  const plotH = Math.max(1, h - padT - padB);
  const xAt = (t: number) => padL + ((t - view.start) / view.span) * plotW;

  drawHzAxis(ctx, padL, padT, plotH, dpr, PYIN_FMIN, PYIN_FMAX, PYIN_MAJOR, PYIN_MINOR);
  drawTimeAxis(ctx, view, padL, padT, plotW, plotH, dpr);

  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, plotH);
  ctx.clip();

  const colW = Math.max(2, plotW / 140);
  for (const row of analysis.model) {
    if (row.time < view.start - 0.02 || row.time > view.end + 0.02) continue;
    const x = xAt(row.time);
    for (const part of row.parts) {
      ctx.fillStyle = VOICE_COLORS[part.part];
      ctx.fillRect(x, yLogIn(part.f0, padT, plotH, PYIN_FMIN, PYIN_FMAX) - 1.5 * dpr, colW, 3 * dpr);
    }
  }

  ctx.lineWidth = Math.max(2, 2.2 * dpr);
  ctx.lineJoin = "round";
  for (let i = 1; i < analysis.yin.length; i++) {
    const a = analysis.yin[i - 1];
    const b = analysis.yin[i];
    if (b.time < view.start || a.time > view.end) continue;
    if (a.voicing < 0.12 || b.voicing < 0.12 || a.f0 < PYIN_FMIN || b.f0 < PYIN_FMIN) continue;
    ctx.strokeStyle = freqHue(b.f0);
    ctx.globalAlpha = 0.4 + 0.6 * b.voicing;
    ctx.beginPath();
    ctx.moveTo(xAt(a.time), yLogIn(a.f0, padT, plotH, PYIN_FMIN, PYIN_FMAX));
    ctx.lineTo(xAt(b.time), yLogIn(b.f0, padT, plotH, PYIN_FMIN, PYIN_FMAX));
    ctx.stroke();
  }

  for (const frame of analysis.yin) {
    if (frame.time < view.start || frame.time > view.end) continue;
    if (frame.f0 < PYIN_FMIN || frame.voicing < 0.12) continue;
    ctx.globalAlpha = 0.35 + 0.65 * frame.voicing;
    ctx.fillStyle = freqHue(frame.f0);
    ctx.beginPath();
    ctx.arc(
      xAt(frame.time),
      yLogIn(frame.f0, padT, plotH, PYIN_FMIN, PYIN_FMAX),
      (3.2 + 2.2 * frame.voicing) * dpr * 0.7,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = Math.max(1, dpr * 0.75);
  ctx.strokeRect(padL + 0.5, padT + 0.5, plotW, plotH);
  markPlayhead(ctx, view, padL, padT, padL + plotW, padT + plotH);

  ctx.font = `${Math.round(10 * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  let legendX = padL + 8 * dpr;
  const legendY = padT + 6 * dpr;
  (["SOPRANO", "ALTO", "TENOR", "BASS"] as VoicePart[]).forEach((part) => {
    ctx.fillStyle = VOICE_COLORS[part];
    ctx.fillRect(legendX, legendY, 10 * dpr, 10 * dpr);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(VOICE_LABELS[part][0], legendX + 14 * dpr, legendY);
    legendX += 28 * dpr;
  });
}

function drawSpec(
  canvas: HTMLCanvasElement | null,
  spec: SpecData,
  strip: HTMLCanvasElement | null,
  view: ViewWin
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = sizeCanvas(canvas);
  ctx.fillStyle = "#07050d";
  ctx.fillRect(0, 0, w, h);
  const padL = Math.round(62 * dpr);
  const padR = Math.round(12 * dpr);
  const padT = Math.round(10 * dpr);
  const padB = Math.round(32 * dpr);
  const plotW = Math.max(1, w - padL - padR);
  const plotH = Math.max(1, h - padT - padB);
  blitStrip(ctx, strip, spec, view, padL, padT, plotW, plotH);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = Math.max(1, dpr * 0.75);
  ctx.strokeRect(padL + 0.5, padT + 0.5, plotW, plotH);
  drawHzAxis(ctx, padL, padT, plotH, dpr, SPEC_FMIN, SPEC_FMAX, SPEC_MAJOR_HZ, SPEC_MINOR_HZ);
  drawTimeAxis(ctx, view, padL, padT, plotW, plotH, dpr);
  markPlayhead(ctx, view, padL, padT, padL + plotW, padT + plotH);
}

function drawEnv(canvas: HTMLCanvasElement | null, vocal: VocalResonance) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = sizeCanvas(canvas);
  ctx.fillStyle = "#0f0a1a";
  ctx.fillRect(0, 0, w, h);
  if (vocal.lpc.length === 0) return;

  const padL = Math.round(52 * dpr);
  const padR = Math.round(36 * dpr);
  const padT = Math.round(16 * dpr);
  const padB = Math.round(36 * dpr);
  const plotW = Math.max(1, w - padL - padR);
  const plotH = Math.max(1, h - padT - padB);
  const maxHz = ENV_FMAX;
  const dbMin = -60;
  const dbMax = 3;
  const xAt = (hz: number) => padL + (hz / maxHz) * plotW;
  const yAt = (db: number) =>
    padT + ((dbMax - Math.max(dbMin, Math.min(dbMax, db))) / (dbMax - dbMin)) * plotH;

  const specPeak = Math.max(...vocal.spectrum.map((b) => b.mag), 1e-6);
  const lpcPeak = Math.max(...vocal.lpc.map((b) => b.mag), 1e-6);

  const sfX0 = xAt(2500);
  const sfX1 = xAt(3500);
  ctx.fillStyle = "rgba(251, 191, 36, 0.12)";
  ctx.fillRect(sfX0, padT, Math.max(1, sfX1 - sfX0), plotH);
  ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
  ctx.font = `${Math.round(9 * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("singer’s formant", (sfX0 + sfX1) / 2, padT + 4 * dpr);

  ctx.lineWidth = Math.max(1, dpr * 0.6);
  for (const hz of ENV_MINOR_HZ) {
    const x = xAt(hz);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.beginPath();
    ctx.moveTo(x, padT + plotH);
    ctx.lineTo(x, padT + plotH + 4 * dpr);
    ctx.stroke();
  }
  for (const hz of ENV_MAJOR_HZ) {
    const x = xAt(hz);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.strokeStyle = "rgba(203, 213, 225, 0.55)";
    ctx.beginPath();
    ctx.moveTo(x, padT + plotH);
    ctx.lineTo(x, padT + plotH + 7 * dpr);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(formatHz(hz), x, padT + plotH + 10 * dpr);
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const db of [0, -10, -20, -30, -40, -50, -60]) {
    const y = yAt(db);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`${db}`, padL - 8 * dpr, y);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, plotH);
  ctx.clip();

  if (vocal.voicing > 0.12) {
    vocal.harmonics.forEach((hz, i) => {
      const x = xAt(hz);
      ctx.strokeStyle = "rgba(167, 139, 250, 0.35)";
      ctx.setLineDash([3 * dpr, 3 * dpr]);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      if (i < 12 && i % 1 === 0) {
        ctx.fillStyle = "rgba(196, 181, 253, 0.9)";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.font = `${Math.round(8.5 * dpr)}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillText(`H${i + 1}`, x, padT + plotH - 4 * dpr);
      }
    });
  }

  ctx.setLineDash([]);
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.strokeStyle = "#a78bfa";
  ctx.lineWidth = 1.15 * dpr;
  vocal.spectrum.forEach((bin, i) => {
    const x = xAt(bin.hz);
    const y = yAt(toDb(bin.mag, specPeak));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 2.2 * dpr;
  vocal.lpc.forEach((bin, i) => {
    const x = xAt(bin.hz);
    const y = yAt(toDb(bin.mag, lpcPeak));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  const formantColor: Record<string, string> = {
    F1: "#34d399",
    F2: "#60a5fa",
    F3: "#f472b6",
  };
  for (const formant of vocal.formants) {
    const nearest = vocal.lpc.reduce((best, bin) =>
      Math.abs(bin.hz - formant.hz) < Math.abs(best.hz - formant.hz) ? bin : best
    );
    const x = xAt(formant.hz);
    const y = yAt(toDb(nearest.mag, lpcPeak));
    ctx.fillStyle = formantColor[formant.label] ?? "#f8fafc";
    ctx.beginPath();
    ctx.arc(x, y, 5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = formantColor[formant.label] ?? "#f8fafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.font = `${Math.round(11 * dpr)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(`${formant.label} ${Math.round(formant.hz)}`, x, y - 8 * dpr);
  }

  if (vocal.singerFormantHz) {
    const x = xAt(vocal.singerFormantHz);
    ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
    ctx.lineWidth = 1.5 * dpr;
    ctx.setLineDash([4 * dpr, 3 * dpr]);
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();

  ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
  ctx.lineWidth = Math.max(1, dpr * 0.75);
  ctx.strokeRect(padL + 0.5, padT + 0.5, plotW, plotH);
  ctx.fillStyle = "#94a3b8";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `${Math.round(10 * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText("dB", 8 * dpr, padT + 8 * dpr);
  ctx.fillText("Hz", padL + plotW - 18 * dpr, h - 6 * dpr);
}
