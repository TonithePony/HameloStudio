"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Download, Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import type { ScoreNote } from "@/lib/score-data";
import { noteToFrequency, VOICE_COLORS, VOICE_LABELS, type VoicePart } from "@/lib/utils";

export interface UserF0Frame {
  time: number;
  f0: number;
  voicing: number;
}

const VIEW_SEC = 3.2;
const MIN_SPAN_SEC = 0.35;
const ZOOM_STEP = 1.28;
const PLAYHEAD_FRAC = 0.62;
const USER_COLOR = "#fbbf24";
const FMIN = 80;
const FMAX = 900;
const HZ_MAJOR = [80, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900];
const HZ_MINOR = [90, 110, 140, 160, 225, 275, 325, 375, 450, 550, 650, 750, 850];

interface ScoreSeg {
  t0: number;
  t1: number;
  f0: number;
  pitch: string;
}

function scoreSegments(notes: ScoreNote[], tempo: number): ScoreSeg[] {
  const beat = 60 / tempo;
  return notes
    .map((note) => ({
      t0: note.startBeat * beat,
      t1: (note.startBeat + note.duration) * beat,
      f0: noteToFrequency(note.pitch),
      pitch: note.pitch,
    }))
    .sort((a, b) => a.t0 - b.t0);
}

function yLog(freq: number, top: number, plotH: number, fmin: number, fmax: number) {
  const a = Math.log(fmin);
  const b = Math.log(fmax);
  const u = (Math.log(Math.max(fmin, Math.min(fmax, freq))) - a) / (b - a);
  return top + plotH - u * plotH;
}

function sizeCanvas(canvas: HTMLCanvasElement) {
  if (!canvas.isConnected) {
    return { w: canvas.width, h: canvas.height, dpr: 1 };
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  return { w, h, dpr };
}

function timeTicks(start: number, end: number): number[] {
  const span = end - start;
  const step = span > 4 ? 1 : span > 2 ? 0.5 : span > 0.8 ? 0.2 : span > 0.4 ? 0.1 : 0.05;
  const first = Math.ceil((start + 1e-6) / step) * step;
  const out: number[] = [];
  for (let t = first; t <= end + 1e-6; t += step) out.push(Number(t.toFixed(3)));
  return out;
}

function formatClock(seconds: number) {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${mins}:${secs.toString().padStart(2, "0")}.${tenths}`;
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

function viewWindow(playhead: number, duration: number, spanSec: number, frac = PLAYHEAD_FRAC) {
  const span = clamp(spanSec, MIN_SPAN_SEC, Math.max(duration, MIN_SPAN_SEC));
  const maxStart = Math.max(0, duration - span);
  const start = clamp(playhead - span * frac, 0, maxStart);
  return { start, end: start + span, span, playhead };
}

function drawGraph(
  canvas: HTMLCanvasElement,
  opts: {
    segs: ScoreSeg[];
    user: UserF0Frame[];
    view: { start: number; end: number; span: number; playhead: number };
    partColor: string;
    showPlayhead: boolean;
    large?: boolean;
  }
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { w, h, dpr } = sizeCanvas(canvas);
  ctx.fillStyle = "#0f0a1a";
  ctx.fillRect(0, 0, w, h);

  const large = Boolean(opts.large);
  const padL = Math.round((large ? 72 : 58) * dpr);
  const padR = Math.round((large ? 18 : 12) * dpr);
  const padT = Math.round((large ? 18 : 12) * dpr);
  const padB = Math.round((large ? 38 : 30) * dpr);
  const plotW = Math.max(1, w - padL - padR);
  const plotH = Math.max(1, h - padT - padB);
  const xAt = (t: number) => padL + ((t - opts.view.start) / opts.view.span) * plotW;

  ctx.font = `${Math.round((large ? 13 : 10) * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const hz of HZ_MINOR) {
    const y = yLog(hz, padT, plotH, FMIN, FMAX);
    ctx.strokeStyle = "rgba(203, 213, 225, 0.18)";
    ctx.lineWidth = dpr * 0.6;
    ctx.beginPath();
    ctx.moveTo(padL - 4 * dpr, y);
    ctx.lineTo(padL, y);
    ctx.stroke();
  }
  for (const hz of HZ_MAJOR) {
    const y = yLog(hz, padT, plotH, FMIN, FMAX);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = dpr * 0.7;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`${hz}`, padL - 8 * dpr, y);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const t of timeTicks(opts.view.start, opts.view.end)) {
    const x = xAt(t);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`${t.toFixed(1)}s`, x, padT + plotH + 8 * dpr);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, plotH);
  ctx.clip();

  ctx.strokeStyle = opts.partColor;
  ctx.lineWidth = Math.max(3, (large ? 4.2 : 3.2) * dpr);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const seg of opts.segs) {
    if (seg.t1 < opts.view.start || seg.t0 > opts.view.end) continue;
    const y = yLog(seg.f0, padT, plotH, FMIN, FMAX);
    ctx.beginPath();
    ctx.moveTo(xAt(seg.t0), y);
    ctx.lineTo(xAt(seg.t1), y);
    ctx.stroke();
  }

  ctx.font = `${Math.round((large ? 12 : 9.5) * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = opts.partColor;
  for (const seg of opts.segs) {
    if (seg.t0 < opts.view.start - 0.05 || seg.t0 > opts.view.end) continue;
    ctx.fillText(seg.pitch, xAt(seg.t0) + 3 * dpr, yLog(seg.f0, padT, plotH, FMIN, FMAX) - 5 * dpr);
  }

  const voiced = opts.user.filter((f) => f.voicing >= 0.12 && f.f0 > 85 && f.f0 <= FMAX);
  ctx.lineWidth = Math.max(2, (large ? 2.8 : 2.1) * dpr);
  ctx.strokeStyle = USER_COLOR;
  ctx.lineJoin = "round";
  for (let i = 1; i < voiced.length; i++) {
    const a = voiced[i - 1];
    const b = voiced[i];
    if (b.time < opts.view.start || a.time > opts.view.end) continue;
    if (b.time - a.time > 0.12) continue;
    if (Math.abs(Math.log2(b.f0 / a.f0)) > 0.7) continue;
    ctx.globalAlpha = 0.45 + 0.55 * b.voicing;
    ctx.beginPath();
    ctx.moveTo(xAt(a.time), yLog(a.f0, padT, plotH, FMIN, FMAX));
    ctx.lineTo(xAt(b.time), yLog(b.f0, padT, plotH, FMIN, FMAX));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const frame of voiced) {
    if (frame.time < opts.view.start || frame.time > opts.view.end) continue;
    ctx.fillStyle = USER_COLOR;
    ctx.globalAlpha = 0.4 + 0.6 * frame.voicing;
    ctx.beginPath();
    ctx.arc(
      xAt(frame.time),
      yLog(frame.f0, padT, plotH, FMIN, FMAX),
      (large ? 3.4 : 2.4 + 1.6 * frame.voicing) * dpr,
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

  if (opts.showPlayhead) {
    const px = xAt(opts.view.playhead);
    ctx.strokeStyle = "rgba(248, 250, 252, 0.9)";
    ctx.lineWidth = 1.5 * dpr;
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.font = `${Math.round((large ? 12 : 9.5) * dpr)}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("Hz", 8 * dpr, padT);
}

interface PracticePyinGraphProps {
  voicePart: VoicePart;
  notes: ScoreNote[];
  tempo: number;
  songDuration: number;
  recording: boolean;
  recordingStartedAt: number | null;
  countdown: number | null;
  userFrames: UserF0Frame[];
  saved: boolean;
  sessionId: number;
}

export function PracticePyinGraph({
  voicePart,
  notes,
  tempo,
  songDuration,
  recording,
  recordingStartedAt,
  countdown,
  userFrames,
  saved,
  sessionId,
}: PracticePyinGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const durationRef = useRef(0.5);
  const viewRef = useRef({ start: 0, end: VIEW_SEC, span: VIEW_SEC, playhead: 0 });
  const dragRef = useRef<{ x: number; t: number } | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [spanSec, setSpanSec] = useState(VIEW_SEC);
  const [mounted, setMounted] = useState(false);
  const lastSession = useRef(sessionId);
  const spanRef = useRef(VIEW_SEC);
  const recordingRef = useRef(recording);
  recordingRef.current = recording;

  const segs = useMemo(() => scoreSegments(notes, tempo), [notes, tempo]);
  const lastUser = userFrames.length ? userFrames[userFrames.length - 1].time : 0;
  const duration = Math.max(songDuration, lastUser, playhead, 0.5);
  durationRef.current = duration;
  const activeSpan = fullscreen ? spanSec : VIEW_SEC;
  spanRef.current = activeSpan;
  const playheadFrac = fullscreen && !recording ? 0.5 : PLAYHEAD_FRAC;
  const view = viewWindow(playhead, duration, activeSpan, playheadFrac);
  viewRef.current = view;
  const partColor = VOICE_COLORS[voicePart];
  const maxSpan = Math.max(duration, VIEW_SEC);
  const latestRef = useRef({ segs, userFrames, view, partColor, countdown, large: fullscreen });
  latestRef.current = { segs, userFrames, view, partColor, countdown, large: fullscreen };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (sessionId !== lastSession.current) {
      lastSession.current = sessionId;
      setPlayhead(0);
      setSnapshotUrl(null);
      setSpanSec(VIEW_SEC);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!recording || recordingStartedAt == null) return;
    let raf = 0;
    const tick = () => {
      setPlayhead((performance.now() - recordingStartedAt) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [recording, recordingStartedAt]);

  const paintCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const latest = latestRef.current;
    drawGraph(canvas, {
      segs: latest.segs,
      user: latest.userFrames,
      view: latest.view,
      partColor: latest.partColor,
      showPlayhead: latest.countdown === null,
      large: latest.large,
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintCanvas();
    const ro = new ResizeObserver(paintCanvas);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [fullscreen, paintCanvas]);

  useEffect(() => {
    paintCanvas();
  }, [segs, userFrames, view.start, view.end, view.span, view.playhead, partColor, countdown, fullscreen, paintCanvas]);

  useEffect(() => {
    if (!saved || snapshotUrl) return;
    const off = document.createElement("canvas");
    off.width = 1400;
    off.height = 480;
    drawGraph(off, {
      segs,
      user: userFrames,
      view: { start: 0, end: duration, span: duration, playhead: 0 },
      partColor,
      showPlayhead: false,
    });
    setSnapshotUrl(off.toDataURL("image/png"));
  }, [saved, snapshotUrl, segs, userFrames, duration, partColor]);

  const zoomBy = useCallback((factor: number) => {
    const maxS = Math.max(durationRef.current, VIEW_SEC);
    const next = clamp(spanRef.current * factor, MIN_SPAN_SEC, maxS);
    if (!recordingRef.current) {
      const current = viewRef.current;
      const center = current.start + current.span / 2;
      const start = clamp(center - next / 2, 0, Math.max(0, durationRef.current - next));
      setPlayhead(clamp(start + next * 0.5, 0, durationRef.current));
    }
    setSpanSec(next);
  }, []);

  const exitFullscreen = useCallback(() => {
    setFullscreen(false);
    setSpanSec(VIEW_SEC);
  }, []);

  const enterFullscreen = useCallback(() => {
    setFullscreen(true);
    setSpanSec(VIEW_SEC);
    if (!recordingRef.current && playhead < 0.05) {
      const first = segs[0]?.t0 ?? durationRef.current / 2;
      setPlayhead(first);
    }
  }, [playhead, segs]);

  useEffect(() => {
    if (!fullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        exitFullscreen();
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        zoomBy(1 / ZOOM_STEP);
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        zoomBy(ZOOM_STEP);
      } else if (event.key === "0") {
        event.preventDefault();
        setSpanSec(VIEW_SEC);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [fullscreen, exitFullscreen, zoomBy]);

  useEffect(() => {
    if (!fullscreen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(event.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [fullscreen, zoomBy]);

  const onCanvasPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!fullscreen || recording || countdown !== null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, t: playhead };
  };

  const onCanvasPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const width = event.currentTarget.getBoundingClientRect().width || 1;
    const dt = ((dragRef.current.x - event.clientX) / width) * viewRef.current.span;
    setPlayhead(clamp(dragRef.current.t + dt, 0, durationRef.current));
  };

  const endDrag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  };

  const chrome = (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-white">
            pYIN · {VOICE_LABELS[voicePart]}
          </p>
          <p className="text-[10px] text-gray-500">
            {fullscreen
              ? "Scroll or use +/− to zoom · drag the plot or scroller to pan · Esc to exit"
              : "Your pitch is drawn only while a note is written"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-gray-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4 rounded"
              style={{ background: partColor }}
            />
            Score
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-4 rounded"
              style={{ background: USER_COLOR }}
            />
            Your voice
          </span>
          {saved ? (
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
              Saved
            </span>
          ) : null}
          {saved && snapshotUrl ? (
            <a
              href={snapshotUrl}
              download={`hamelo-pyin-${voicePart.toLowerCase()}.png`}
              className="inline-flex items-center gap-1 rounded-md border border-stage-border px-2 py-1 text-gray-200 hover:bg-stage-border"
            >
              <Download className="h-3 w-3" />
              Download
            </a>
          ) : null}
          {fullscreen ? (
            <>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => zoomBy(ZOOM_STEP)}
                disabled={spanSec >= maxSpan - 1e-6}
                className="inline-flex items-center gap-1 rounded-md border border-stage-border px-2 py-1 text-gray-200 hover:bg-stage-border disabled:opacity-40"
              >
                <ZoomOut className="h-3.5 w-3.5" />
                Out
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => zoomBy(1 / ZOOM_STEP)}
                disabled={spanSec <= MIN_SPAN_SEC + 1e-6}
                className="inline-flex items-center gap-1 rounded-md border border-stage-border px-2 py-1 text-gray-200 hover:bg-stage-border disabled:opacity-40"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                In
              </button>
              <span className="tabular-nums text-gray-400">{view.span.toFixed(1)}s</span>
              <button
                type="button"
                aria-label="Exit full screen"
                onClick={exitFullscreen}
                className="inline-flex items-center gap-1 rounded-md border border-stage-border px-2 py-1 text-gray-200 hover:bg-stage-border"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Exit
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-label="Full screen pYIN graph"
              onClick={enterFullscreen}
              className="inline-flex items-center gap-1 rounded-md border border-stage-border px-2 py-1 text-gray-200 hover:bg-stage-border"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Full screen
            </button>
          )}
        </div>
      </div>

      <div className={fullscreen ? "relative min-h-0 flex-1" : "relative"}>
        <canvas
          ref={canvasRef}
          className={
            fullscreen
              ? "h-full min-h-[16rem] w-full cursor-grab rounded-lg border border-stage-border bg-stage-dark touch-none active:cursor-grabbing"
              : "h-64 w-full rounded-lg border border-stage-border bg-stage-dark"
          }
          aria-label={`${VOICE_LABELS[voicePart]} pYIN frequency graph`}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
        {countdown !== null ? (
          <div
            className="absolute inset-0 flex items-center justify-center rounded-lg bg-stage-dark/55"
            aria-live="assertive"
            aria-atomic="true"
          >
            <span
              key={countdown}
              className="animate-countdown-pop font-display text-8xl font-bold tabular-nums text-choir-300 drop-shadow-[0_0_28px_rgba(167,139,250,0.55)]"
            >
              {countdown}
            </span>
          </div>
        ) : null}
      </div>

      <div className={fullscreen ? "mt-3 shrink-0" : "mt-2"}>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.01}
          value={Math.min(playhead, duration || 1)}
          disabled={recording || countdown !== null}
          aria-label="pYIN graph scroller"
          onChange={(e) => setPlayhead(Number(e.target.value))}
          className="h-4 w-full cursor-pointer accent-choir-500 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <div className="mt-1 flex justify-between text-[10px] tabular-nums text-gray-500">
          <span>{formatClock(playhead)}</span>
          <span>{formatClock(duration)}</span>
        </div>
      </div>
    </>
  );

  const shell = (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-[80] flex flex-col bg-[#0f0a1a] p-4 sm:p-6"
          : "mt-5"
      }
    >
      {chrome}
    </div>
  );

  if (fullscreen && mounted) {
    return (
      <>
        <div className="mt-5 h-80" aria-hidden />
        {createPortal(shell, document.body)}
      </>
    );
  }
  return shell;
}
