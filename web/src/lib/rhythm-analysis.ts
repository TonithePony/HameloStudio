export interface RhythmEvent {
  time: number;
  type: "onset" | "beat";
  expected?: number;
  deviationMs?: number;
}

export interface RhythmAnalysisResult {
  events: RhythmEvent[];
  tempoStability: number;
  avgDeviationMs: number;
  earlyEntrances: number;
  lateEntrances: number;
  rhythmScore: number;
  issues: RhythmIssue[];
}

export interface RhythmIssue {
  type: "early" | "late" | "tempo_drift" | "instability";
  description: string;
  time?: number;
  severity: "low" | "medium" | "high";
}

function detectOnsets(channelData: Float32Array, sampleRate: number): number[] {
  const onsets: number[] = [];
  const frameSize = Math.floor(sampleRate * 0.02);
  const hop = Math.floor(frameSize / 2);
  let prevEnergy = 0;

  for (let i = 0; i + frameSize < channelData.length; i += hop) {
    let energy = 0;
    for (let j = 0; j < frameSize; j++) {
      energy += channelData[i + j] ** 2;
    }
    energy = Math.sqrt(energy / frameSize);
    const flux = Math.max(0, energy - prevEnergy);
    if (flux > 0.015 && energy > 0.02) {
      const time = i / sampleRate;
      if (onsets.length === 0 || time - onsets[onsets.length - 1] > 0.15) {
        onsets.push(time);
      }
    }
    prevEnergy = energy * 0.9 + energy * 0.1;
  }
  return onsets;
}

export function analyzeRhythm(
  audioBuffer: AudioBuffer,
  tempo: number = 120,
  timeSignature: string = "4/4"
): RhythmAnalysisResult {
  const sampleRate = audioBuffer.sampleRate;
  const channelData = audioBuffer.getChannelData(0);
  const onsets = detectOnsets(channelData, sampleRate);
  const beatDuration = 60 / tempo;
  const beatsPerMeasure = parseInt(timeSignature.split("/")[0], 10) || 4;

  const events: RhythmEvent[] = [];
  let earlyEntrances = 0;
  let lateEntrances = 0;
  const deviations: number[] = [];

  onsets.forEach((onset, i) => {
    const nearestBeat = Math.round(onset / beatDuration) * beatDuration;
    const deviationMs = (onset - nearestBeat) * 1000;
    deviations.push(Math.abs(deviationMs));

    if (deviationMs < -50) earlyEntrances++;
    if (deviationMs > 50) lateEntrances++;

    events.push({
      time: onset,
      type: "onset",
      expected: nearestBeat,
      deviationMs,
    });
  });

  const intervals: number[] = [];
  for (let i = 1; i < onsets.length; i++) {
    intervals.push(onsets[i] - onsets[i - 1]);
  }

  const avgInterval =
    intervals.length > 0
      ? intervals.reduce((a, b) => a + b, 0) / intervals.length
      : beatDuration;
  const intervalVariance =
    intervals.length > 1
      ? intervals.reduce((s, iv) => s + (iv - avgInterval) ** 2, 0) / intervals.length
      : 0;
  const tempoStability = Math.max(0, 1 - Math.sqrt(intervalVariance) / beatDuration);

  const avgDeviationMs =
    deviations.length > 0 ? deviations.reduce((a, b) => a + b, 0) / deviations.length : 0;

  const timingScore = Math.max(0, 1 - avgDeviationMs / 200);
  const rhythmScore = timingScore * 0.6 + tempoStability * 0.4;

  const issues: RhythmIssue[] = [];
  if (earlyEntrances > onsets.length * 0.2) {
    issues.push({
      type: "early",
      description:
        "Several notes start before the beat. Count silently before entering and feel the pulse in your body.",
      severity: earlyEntrances > onsets.length * 0.35 ? "high" : "medium",
    });
  }
  if (lateEntrances > onsets.length * 0.2) {
    issues.push({
      type: "late",
      description:
        "Delayed attacks detected. Anticipate the beat slightly and breathe earlier before phrase beginnings.",
      severity: lateEntrances > onsets.length * 0.35 ? "high" : "medium",
    });
  }
  if (tempoStability < 0.7) {
    issues.push({
      type: "tempo_drift",
      description:
        "Tempo fluctuates during longer phrases. Practice with a metronome at a slower tempo first.",
      severity: tempoStability < 0.5 ? "high" : "medium",
    });
  }
  if (intervalVariance > 0.1 && tempoStability >= 0.7) {
    issues.push({
      type: "instability",
      description:
        "Rhythmic consistency wavers between notes. Clap the rhythm separately before adding pitch.",
      severity: "low",
    });
  }

  return {
    events,
    tempoStability,
    avgDeviationMs,
    earlyEntrances,
    lateEntrances,
    rhythmScore,
    issues,
  };
}

export class Metronome {
  private ctx: AudioContext | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private tempo = 100; //default

  start(tempo: number, onBeat?: (beat: number) => void) {
    this.stop();//reset metronome at start of new beat
    this.tempo = tempo;
    this.ctx = new AudioContext();
    let beat = 0;
    const ms = (60 / tempo) * 1000; //time in milliseconds for each beat

    const tick = () => {
      if (!this.ctx) return; //if audio is not allowed by website browser then return
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      // osc.frequency.value = beat % 4 === 0 ? 1000 : 800;
      osc.frequency.value = 800;
      gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);
      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + 0.05);
      onBeat?.(beat);
      beat++;
    };

    tick(); //play tick sound at specific tempo
    this.intervalId = setInterval(tick, ms);
  }

  stop() {
    if (this.intervalId) clearInterval(this.intervalId);
    this.ctx?.close();
    this.ctx = null;
    this.intervalId = null;
  }
}
