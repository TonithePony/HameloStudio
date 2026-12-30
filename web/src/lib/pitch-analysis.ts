import { PitchDetector } from "pitchy";

export interface PitchFrame {
  time: number;
  frequency: number;
  clarity: number;
  note: string;
  cents: number;
  targetNote?: string;
  targetCents?: number;
}

export interface PitchPattern {
  type: "flat_ascending" | "sharp_sustained" | "flat_descending" | "sharp_leap" | "general_flat" | "general_sharp";
  description: string;
  severity: "low" | "medium" | "high";
  measureRange?: string;
}

export interface PitchAnalysisResult {
  frames: PitchFrame[];
  accuracy: number;
  avgCentsDeviation: number;
  patterns: PitchPattern[];
  stability: number;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const PITCH_CORRECT_CENTS = 30;

function freqToNote(freq: number): { note: string; cents: number } {
  if (freq <= 0) return { note: "—", cents: 0 };
  const midi = 69 + 12 * Math.log2(freq / 440);
  const rounded = Math.round(midi);
  const cents = (midi - rounded) * 100;
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return { note: `${name}${octave}`, cents };
}

function noteToMidi(note: string): number {
  const match = note.match(/^([A-G])(#|b)?(\d)$/);
  if (!match) return 60;
  const [, letter, accidental, octaveStr] = match;
  const semitones: Record<string, number> = {
    C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
  };
  let s = semitones[letter];
  if (accidental === "#") s += 1;
  if (accidental === "b") s -= 1;
  return (parseInt(octaveStr, 10) + 1) * 12 + s;
}

export function analyzePitchFromBuffer(
  audioBuffer: AudioBuffer,
  targetNotes?: { time: number; note: string; duration?: number }[]
): PitchAnalysisResult {
  const sampleRate = audioBuffer.sampleRate;
  const channelData = audioBuffer.getChannelData(0);
  const bufferSize = 2048;
  const detector = PitchDetector.forFloat32Array(bufferSize);
  const frames: PitchFrame[] = [];
  const hopSize = Math.floor(sampleRate * 0.05);

  for (let i = 0; i + bufferSize < channelData.length; i += hopSize) {
    const slice = channelData.slice(i, i + bufferSize);
    const [frequency, clarity] = detector.findPitch(slice, sampleRate);
    const time = i / sampleRate;
    if (clarity > 0.85 && frequency > 80 && frequency < 1200) {
      const { note, cents } = freqToNote(frequency);
      const frame: PitchFrame = { time, frequency, clarity, note, cents };
      if (targetNotes?.length) {
        const target = findActiveTarget(time, targetNotes);
        if (!target) continue;
        frame.targetNote = target.note;
        const targetFreq = 440 * Math.pow(2, (noteToMidi(target.note) - 69) / 12);
        frame.targetCents = 1200 * Math.log2(frequency / targetFreq);
      }
      frames.push(frame);
    }
  }

  return buildAnalysis(frames);
}

function findActiveTarget(
  time: number,
  targets: { time: number; note: string; duration?: number }[]
): { time: number; note: string; duration?: number } | null {
  for (const target of targets) {
    const duration = target.duration ?? 0.3;
    if (time >= target.time - 0.04 && time < target.time + duration + 0.04) {
      return target;
    }
  }
  return null;
}

function buildAnalysis(frames: PitchFrame[]): PitchAnalysisResult {
  if (frames.length === 0) {
    return {
      frames: [],
      accuracy: 0,
      avgCentsDeviation: 0,
      patterns: [],
      stability: 0,
    };
  }

  const scored = frames.filter((f) => f.targetCents !== undefined);
  const used = scored.length ? scored : frames;
  const deviations = used.map((f) =>
    f.targetCents !== undefined ? Math.abs(f.targetCents) : Math.abs(f.cents)
  );
  const avgCentsDeviation =
    deviations.reduce((a, b) => a + b, 0) / deviations.length;
  const accurate = deviations.filter((d) => d <= PITCH_CORRECT_CENTS).length;
  const accuracy = accurate / deviations.length;

  const pitchChanges = frames.slice(1).map((f, i) => ({
    delta: noteToMidi(f.note) - noteToMidi(frames[i].note),
    cents: f.targetCents ?? f.cents,
    ascending: noteToMidi(f.note) > noteToMidi(frames[i].note),
  }));

  const patterns: PitchPattern[] = [];
  const ascendingFlat = pitchChanges.filter(
    (p) => p.ascending && p.delta > 0 && p.cents < -15
  );
  if (ascendingFlat.length > pitchChanges.length * 0.2) {
    patterns.push({
      type: "flat_ascending",
      description:
        "You tend to sing flat during ascending intervals. Try hearing the destination note before singing the leap.",
      severity: ascendingFlat.length > pitchChanges.length * 0.35 ? "high" : "medium",
    });
  }

  const sustained = frames.filter((_, i, arr) => {
    if (i === 0) return false;
    return arr[i].note === arr[i - 1].note;
  });
  const sharpSustained = sustained.filter((f) => (f.targetCents ?? f.cents) > 20);
  if (sharpSustained.length > sustained.length * 0.25) {
    patterns.push({
      type: "sharp_sustained",
      description:
        "Pitch drifts sharp during sustained phrases. Focus on steady breath support throughout longer notes.",
      severity: "medium",
    });
  }

  const avgCents = frames.reduce((s, f) => s + (f.targetCents ?? f.cents), 0) / frames.length;
  if (avgCents < -12 && !patterns.some((p) => p.type === "flat_ascending")) {
    patterns.push({
      type: "general_flat",
      description: "Overall intonation runs slightly flat. Check your posture and ensure adequate breath support.",
      severity: "low",
    });
  } else if (avgCents > 12 && !patterns.some((p) => p.type === "sharp_sustained")) {
    patterns.push({
      type: "general_sharp",
      description: "Overall intonation runs slightly sharp. Relax your jaw and avoid pushing the sound.",
      severity: "low",
    });
  }

  const stabilityValues = frames.slice(1).map((f, i) => Math.abs(f.cents - frames[i].cents));
  const stability =
    1 - Math.min(1, stabilityValues.reduce((a, b) => a + b, 0) / stabilityValues.length / 50);

  return { frames, accuracy, avgCentsDeviation, patterns, stability };
}

export async function decodeAudioFile(file: File | Blob): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const ctx = new AudioContext();
  return ctx.decodeAudioData(arrayBuffer);
}

export function createPitchMonitor(
  onPitch: (freq: number, clarity: number) => void
): { start: () => Promise<void>; stop: () => void } {
  let audioContext: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let stream: MediaStream | null = null;
  let rafId: number | null = null;
  const bufferSize = 2048;
  const detector = PitchDetector.forFloat32Array(bufferSize);

  async function start() {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(stream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = bufferSize * 2;
    source.connect(analyser);
    const buf = new Float32Array(bufferSize);

    function tick() {
      if (!analyser || !audioContext) return;
      analyser.getFloatTimeDomainData(buf);
      const [frequency, clarity] = detector.findPitch(buf, audioContext.sampleRate);
      onPitch(frequency, clarity);
      rafId = requestAnimationFrame(tick);
    }
    tick();
  }

  function stop() {
    if (rafId) cancelAnimationFrame(rafId);
    stream?.getTracks().forEach((t) => t.stop());
    audioContext?.close();
    audioContext = null;
    analyser = null;
    stream = null;
  }

  return { start, stop };
}
