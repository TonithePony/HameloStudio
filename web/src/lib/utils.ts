import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** Relative change (current − previous) / previous. */
export function relativeScoreDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return (current - previous) / previous;
}

export function formatRelativePercent(delta: number, digits = 1): string {
  return `${(delta * 100).toFixed(digits)}%`;
}

export function formatCents(cents: number): string {
  const sign = cents >= 0 ? "+" : "";
  return `${sign}${cents.toFixed(0)}¢`;
}

export const VOICE_PARTS = ["SOPRANO", "ALTO", "TENOR", "BASS"] as const;
export type VoicePart = (typeof VOICE_PARTS)[number];

export const VOICE_LABELS: Record<VoicePart, string> = {
  SOPRANO: "Soprano",
  ALTO: "Alto",
  TENOR: "Tenor",
  BASS: "Bass",
};

export const VOICE_COLORS: Record<VoicePart, string> = {
  SOPRANO: "#f472b6",
  ALTO: "#a78bfa",
  TENOR: "#60a5fa",
  BASS: "#34d399",
};

export function displayVoicePart(
  voicePart: VoicePart | string,
  customVoicePart?: string | null
): string {
  const custom = customVoicePart?.trim();
  if (custom) return custom;
  if ((VOICE_PARTS as readonly string[]).includes(voicePart)) {
    return VOICE_LABELS[voicePart as VoicePart];
  }
  return String(voicePart);
}

export function noteToFrequency(note: string): number {
  const match = note.match(/^([A-G])(#|b)?(\d)$/);
  if (!match) return 440;
  const [, letter, accidental, octaveStr] = match;
  const semitones: Record<string, number> = {
    C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
  };
  let semitone = semitones[letter];
  if (accidental === "#") semitone += 1;
  if (accidental === "b") semitone -= 1;
  const octave = parseInt(octaveStr, 10);
  const midi = (octave + 1) * 12 + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToNote(freq: number): { note: string; cents: number } {
  if (freq <= 0) return { note: "—", cents: 0 };
  const midi = 69 + 12 * Math.log2(freq / 440);
  const rounded = Math.round(midi);
  const cents = (midi - rounded) * 100;
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const octave = Math.floor(rounded / 12) - 1;
  const name = names[((rounded % 12) + 12) % 12];
  return { note: `${name}${octave}`, cents };
}

export function centsBetween(freq1: number, freq2: number): number {
  if (freq1 <= 0 || freq2 <= 0) return 0;
  return 1200 * Math.log2(freq1 / freq2);
}
