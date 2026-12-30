import type { VoicePart } from "./utils";

export interface ScoreNote {
  pitch: string;
  startBeat: number;
  duration: number;
  measure: number;
  voicePart: VoicePart;
}

export const DEMO_SCORE: ScoreNote[] = [
  { pitch: "G4", startBeat: 3, duration: 0.5, measure: 1, voicePart: "SOPRANO" },
  { pitch: "E4", startBeat: 3.5, duration: 0.5, measure: 1, voicePart: "SOPRANO" },
  { pitch: "C4", startBeat: 4, duration: 1, measure: 2, voicePart: "SOPRANO" },
  { pitch: "E4", startBeat: 5, duration: 1, measure: 2, voicePart: "SOPRANO" },
  { pitch: "G4", startBeat: 6, duration: 1, measure: 2, voicePart: "SOPRANO" },
  { pitch: "C5", startBeat: 7, duration: 2, measure: 3, voicePart: "SOPRANO" },
 
  { pitch: "G4", startBeat: 3, duration: 0.5, measure: 1, voicePart: "ALTO" },
  { pitch: "E4", startBeat: 3.5, duration: 0.5, measure: 1, voicePart: "ALTO" },
  { pitch: "C4", startBeat: 4, duration: 1, measure: 2, voicePart: "ALTO" },
  { pitch: "E4", startBeat: 5, duration: 1, measure: 2, voicePart: "ALTO" },
  { pitch: "E4", startBeat: 6, duration: 1, measure: 2, voicePart: "ALTO" },
  { pitch: "E4", startBeat: 7, duration: 2, measure: 3, voicePart: "ALTO" },

  { pitch: "G3", startBeat: 3, duration: 0.5, measure: 1, voicePart: "TENOR" },
  { pitch: "E3", startBeat: 3.5, duration: 0.5, measure: 1, voicePart: "TENOR" },
  { pitch: "C3", startBeat: 4, duration: 1, measure: 2, voicePart: "TENOR" },
  { pitch: "C4", startBeat: 5, duration: 1, measure: 2, voicePart: "TENOR" },
  { pitch: "D4", startBeat: 6, duration: 1, measure: 2, voicePart: "TENOR" },
  { pitch: "C4", startBeat: 7, duration: 2, measure: 3, voicePart: "TENOR" },

  { pitch: "G3", startBeat: 3, duration: 0.5, measure: 1, voicePart: "BASS" },
  { pitch: "E3", startBeat: 3.5, duration: 0.5, measure: 1, voicePart: "BASS" },
  { pitch: "C3", startBeat: 4, duration: 1, measure: 2, voicePart: "BASS" },
  { pitch: "C4", startBeat: 5, duration: 1, measure: 2, voicePart: "BASS" },
  { pitch: "B3", startBeat: 6, duration: 1, measure: 2, voicePart: "BASS" },
  { pitch: "A3", startBeat: 7, duration: 2, measure: 3, voicePart: "BASS" },
  
];

export function getNotesForPart(notes: ScoreNote[], part: VoicePart): ScoreNote[] {
  return notes.filter((n) => n.voicePart === part).sort((a, b) => a.startBeat - b.startBeat);
}

export interface PitchTarget {
  time: number;
  duration: number;
  note: string;
}

export function notesToTargets(notes: ScoreNote[], tempo: number): PitchTarget[] {
  const beatDuration = 60 / tempo;
  return notes.map((n) => ({
    time: n.startBeat * beatDuration,
    duration: n.duration * beatDuration,
    note: n.pitch,
  }));
}

export function scoreNoteAt(
  time: number,
  targets: PitchTarget[],
  padSec = 0.04
): PitchTarget | null {
  for (const target of targets) {
    if (time >= target.time - padSec && time < target.time + target.duration + padSec) {
      return target;
    }
  }
  return null;
}
