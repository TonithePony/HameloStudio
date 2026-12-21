import type { DynamicsAnalysisResult } from "./dynamics-analysis";
import {
  PITCH_CORRECT_CENTS,
  type PitchAnalysisResult,
  type PitchFrame,
} from "./pitch-analysis";
import type { RhythmAnalysisResult } from "./rhythm-analysis";
import { DEMO_SCORE, getNotesForPart } from "./score-data";
import type { VoicePart } from "./utils";

export interface CentsSample {
  time: number;
  measure?: number;
  targetNote?: string;
  sungNote: string;
  targetCents?: number;
  inTune: boolean;
}

export interface SessionHistoryItem {
  date: string;
  title: string;
  pitchScore: number | null;
  rhythmScore: number | null;
  patterns: Array<{ type?: string; severity?: string; description?: string }>;
}

export interface CoachFeaturePayload {
  pieceTitle: string;
  voicePart: string;
  tempo: number;
  pitch: {
    accuracy: number;
    accuracyPercent: number;
    avgCentsDeviation: number;
    stability: number;
    frameCount: number;
    offPitchCount: number;
    offPitchPercent: number;
    offPitchPerSecond: number;
    durationSeconds: number;
    correctCentsWindow: number;
    patterns: Array<{
      type: string;
      severity: string;
      measureRange?: string;
      description: string;
    }>;
      centsOverTime: CentsSample[];
      offPitchMeasures: number[];
    };
  rhythm: {
    rhythmScore: number;
    tempoStability: number;
    avgDeviationMs: number;
    earlyEntrances: number;
    lateEntrances: number;
    issues: Array<{ type: string; severity: string; description: string }>;
  } | null;
  dynamics: {
    dynamicRangeDb: number;
    peakDb: number;
    expressionScore: number;
    techniques: Array<{
      type: string;
      severity: string;
      deltaDb: number;
      startTime: number;
      endTime: number;
    }>;
  } | null;
  history: SessionHistoryItem[];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function frameDeviation(frame: PitchFrame): number {
  return Math.abs(frame.targetCents ?? frame.cents);
}

function timeToMeasure(time: number, tempo: number, voicePart?: string): number | undefined {
  const beat = time * (tempo / 60);
  const part = voicePart?.toUpperCase();
  const notes =
    part === "SOPRANO" || part === "ALTO" || part === "TENOR" || part === "BASS"
      ? getNotesForPart(DEMO_SCORE, part as VoicePart)
      : DEMO_SCORE;
  let best = notes[0];
  let bestDist = Infinity;
  for (const note of notes) {
    const mid = note.startBeat + note.duration / 2;
    const dist = Math.abs(beat - mid);
    if (dist < bestDist) {
      bestDist = dist;
      best = note;
    }
  }
  return best && bestDist < 2 ? best.measure : undefined;
}

function downsampleCents(
  frames: PitchFrame[],
  tempo: number,
  voicePart: string,
  maxPoints = 24
): CentsSample[] {
  if (frames.length === 0) return [];
  const step = Math.max(1, Math.ceil(frames.length / maxPoints));
  const samples: CentsSample[] = [];
  for (let i = 0; i < frames.length; i += step) {
    const frame = frames[i];
    const deviation = frameDeviation(frame);
    samples.push({
      time: round3(frame.time),
      measure: timeToMeasure(frame.time, tempo, voicePart),
      targetNote: frame.targetNote,
      sungNote: frame.note,
      targetCents: frame.targetCents !== undefined ? round1(frame.targetCents) : round1(frame.cents),
      inTune: deviation <= PITCH_CORRECT_CENTS,
    });
  }
  return samples;
}

export function buildCoachFeatures(input: {
  pieceTitle?: string;
  voicePart?: string;
  tempo?: number;
  pitchAnalysis?: PitchAnalysisResult;
  rhythmAnalysis?: RhythmAnalysisResult;
  dynamicsAnalysis?: DynamicsAnalysisResult;
  history?: SessionHistoryItem[];
}): CoachFeaturePayload {
  const frames = input.pitchAnalysis?.frames ?? [];
  const durationSeconds =
    frames.length > 0 ? Math.max(frames[frames.length - 1].time, 0.001) : 0;
  const deviations = frames.map(frameDeviation);
  const offPitchCount = deviations.filter((d) => d > PITCH_CORRECT_CENTS).length;
  const frameCount = frames.length;
  const accuracy = input.pitchAnalysis?.accuracy ?? 0;
  const avgCentsDeviation = input.pitchAnalysis?.avgCentsDeviation ?? 0;
  const tempo = input.tempo ?? 100;
  const voicePart = input.voicePart ?? "SOPRANO";

  const centsOverTime = downsampleCents(frames, tempo, voicePart);
  const offPitchMeasures = [
    ...new Set(
      centsOverTime
        .filter((s) => !s.inTune && s.measure != null)
        .map((s) => s.measure as number)
    ),
  ];

  return {
    pieceTitle: input.pieceTitle ?? "Practice Session",
    voicePart,
    tempo,
    pitch: {
      accuracy,
      accuracyPercent: round1(accuracy * 100),
      avgCentsDeviation: round1(avgCentsDeviation),
      stability: round3(input.pitchAnalysis?.stability ?? 0),
      frameCount,
      offPitchCount,
      offPitchPercent: frameCount ? round1((offPitchCount / frameCount) * 100) : 0,
      offPitchPerSecond: durationSeconds ? round3(offPitchCount / durationSeconds) : 0,
      durationSeconds: round3(durationSeconds),
      correctCentsWindow: PITCH_CORRECT_CENTS,
      patterns: (input.pitchAnalysis?.patterns ?? []).map((p) => ({
        type: p.type,
        severity: p.severity,
        measureRange: p.measureRange,
        description: p.description,
      })),
      centsOverTime,
      offPitchMeasures,
    },
    rhythm: input.rhythmAnalysis
      ? {
          rhythmScore: round3(input.rhythmAnalysis.rhythmScore),
          tempoStability: round3(input.rhythmAnalysis.tempoStability),
          avgDeviationMs: round1(input.rhythmAnalysis.avgDeviationMs),
          earlyEntrances: input.rhythmAnalysis.earlyEntrances,
          lateEntrances: input.rhythmAnalysis.lateEntrances,
          issues: input.rhythmAnalysis.issues.map((issue) => ({
            type: issue.type,
            severity: issue.severity,
            description: issue.description,
          })),
        }
      : null,
    dynamics: input.dynamicsAnalysis
      ? {
          dynamicRangeDb: input.dynamicsAnalysis.dynamicRangeDb,
          peakDb: input.dynamicsAnalysis.peakDb,
          expressionScore: input.dynamicsAnalysis.expressionScore,
          techniques: input.dynamicsAnalysis.events.map((event) => ({
            type: event.type,
            severity: event.severity,
            deltaDb: event.deltaDb,
            startTime: event.startTime,
            endTime: event.endTime,
          })),
        }
      : null,
    history: input.history ?? [],
  };
}
