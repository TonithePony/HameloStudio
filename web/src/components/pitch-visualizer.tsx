"use client";

import { cn, formatCents } from "@/lib/utils";

interface PitchVisualizerProps {
  frequency: number;
  clarity: number;
  targetNote?: string;
  className?: string;
}

export function PitchVisualizer({
  frequency,
  clarity,
  targetNote,
  className,
}: PitchVisualizerProps) {
  const isActive = clarity > 0.85 && frequency > 80;
  const midi = isActive ? 69 + 12 * Math.log2(frequency / 440) : 60;
  const normalized = ((midi - 48) / 36) * 100;
  const clamped = Math.max(5, Math.min(95, normalized));

  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const rounded = Math.round(midi);
  const noteName = isActive
    ? `${NOTE_NAMES[((rounded % 12) + 12) % 12]}${Math.floor(rounded / 12) - 1}`
    : "—";
  const cents = isActive ? (midi - rounded) * 100 : 0;

  const centsColor =
    Math.abs(cents) < 15
      ? "text-emerald-400"
      : Math.abs(cents) < 30
        ? "text-amber-400"
        : "text-red-400";

  return (
    <div className={cn("space-y-4", className)}>
      <div className="relative h-48 overflow-hidden rounded-lg bg-stage-dark">
        <div className="absolute inset-x-0 top-1/2 h-px bg-stage-border" />
        {[...Array(13)].map((_, i) => (
          <div
            key={i}
            className="absolute left-0 right-0 h-px bg-stage-border/50"
            style={{ top: `${(i / 12) * 100}%` }}
          />
        ))}
        <div
          className={cn(
            "absolute left-1/2 h-4 w-4 -translate-x-1/2 rounded-full transition-all duration-75",
            isActive ? "bg-choir-400 shadow-lg shadow-choir-500/50" : "bg-gray-600"
          )}
          style={{ top: `${100 - clamped}%` }}
        />
        {targetNote && (
          <div className="absolute bottom-2 left-2 text-xs text-gray-500">
            Target: {targetNote}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <div>
          <span className="text-3xl font-bold text-white">{noteName}</span>
          <span className={cn("ml-3 text-lg", centsColor)}>
            {isActive ? formatCents(cents) : "—"}
          </span>
        </div>
        <div className="text-right text-sm text-gray-400">
          {isActive ? `${frequency.toFixed(1)} Hz` : "Listening..."}
        </div>
      </div>
    </div>
  );
}

interface ScoreRingProps {
  value: number;
  label: string;
  color?: string;
}

export function ScoreRing({ value, label, color = "#8b5cf6" }: ScoreRingProps) {
  const pct = Math.round(value * 100);
  const circumference = 2 * Math.PI * 45;
  const offset = circumference - (value * circumference);

  return (
    <div className="flex flex-col items-center">
      <svg width="120" height="120" className="-rotate-90">
        <circle cx="60" cy="60" r="45" fill="none" stroke="#2d2440" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r="45"
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute mt-[42px] text-center">
        <span className="text-2xl font-bold text-white">{pct}%</span>
      </div>
      <span className="mt-2 text-sm text-gray-400">{label}</span>
    </div>
  );
}
