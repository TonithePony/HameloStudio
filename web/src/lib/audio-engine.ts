import type { VoicePart } from "./utils";
import { noteToFrequency } from "./utils";
import {
  DEMO_SCORE,
  getNotesForPart,
  notesToTargets,
  type ScoreNote,
} from "./score-data";

export { DEMO_SCORE, getNotesForPart, notesToTargets, type ScoreNote };

export class DemoPianoPlayer {
  private ctx: AudioContext | null = null;
  private oscillators: OscillatorNode[] = [];
  private partGains = new Map<VoicePart, GainNode>();
  private notes: ScoreNote[] = [];
  private tempo = 100;
  private volumes: Record<VoicePart, number> = {
    SOPRANO: 100,
    ALTO: 100,
    TENOR: 100,
    BASS: 100,
  };
  private offsetSec = 0;
  private segmentStartCtxTime = 0;
  private durationSec = 0;
  private state: "stopped" | "playing" | "paused" = "stopped";
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private onEnded: (() => void) | null = null;

  getDuration() {
    return this.durationSec;
  }

  getCurrentTime() {
    if (!this.ctx || this.state === "stopped") return this.offsetSec;
    return Math.min(
      this.durationSec,
      this.offsetSec + Math.max(0, this.ctx.currentTime - this.segmentStartCtxTime)
    );
  }

  isPlaying() {
    return this.state === "playing";
  }

  isPaused() {
    return this.state === "paused";
  }

  async play(
    notes: ScoreNote[],
    tempo: number,
    volumes: Record<VoicePart, number>,
    startOffset = 0,
    onEnded?: () => void
  ) {
    this.notes = notes;
    this.tempo = tempo;
    this.volumes = { ...volumes };
    this.onEnded = onEnded ?? null;
    this.durationSec = this.computeDuration(notes, tempo);
    const offset = Math.max(0, Math.min(this.durationSec, startOffset));

    this.clearEndTimer();
    this.clearOscillators();
    await this.ensureContext();
    this.ensurePartGains();
    this.scheduleNotes(offset);
    this.offsetSec = offset;
    this.segmentStartCtxTime = this.ctx!.currentTime;
    this.state = "playing";
    if (this.ctx!.state === "suspended") await this.ctx!.resume();
    this.scheduleEndTimer();
  }

  async pause() {
    if (this.state !== "playing" || !this.ctx) return;
    this.clearEndTimer();
    await this.ctx.suspend();
    this.state = "paused";
  }

  async resume() {
    if (this.state !== "paused" || !this.ctx) return;
    await this.ctx.resume();
    this.state = "playing";
    this.scheduleEndTimer();
  }

  async seek(timeSec: number) {
    if (this.durationSec <= 0 && this.notes.length > 0) {
      this.durationSec = this.computeDuration(this.notes, this.tempo);
    }
    const offset = Math.max(0, Math.min(this.durationSec, timeSec));
    const wasPlaying = this.state === "playing";
    const wasPaused = this.state === "paused";

    if (!wasPlaying && !wasPaused) {
      this.offsetSec = offset;
      return;
    }

    this.clearEndTimer();
    this.clearOscillators();
    await this.ensureContext();
    this.ensurePartGains();
    this.scheduleNotes(offset);
    this.offsetSec = offset;
    this.segmentStartCtxTime = this.ctx!.currentTime;

    if (wasPaused) {
      await this.ctx!.suspend();
      this.state = "paused";
    } else {
      if (this.ctx!.state === "suspended") await this.ctx!.resume();
      this.state = "playing";
      this.scheduleEndTimer();
    }
  }

  setPartVolume(part: VoicePart, volume: number) {
    this.volumes[part] = volume;
    const gain = this.partGains.get(part);
    if (gain && this.ctx) {
      gain.gain.setTargetAtTime((volume / 100) * 0.18, this.ctx.currentTime, 0.02);
    }
  }

  stop() {
    this.clearEndTimer();
    this.clearOscillators();
    this.partGains.clear();
    void this.ctx?.close();
    this.ctx = null;
    this.offsetSec = 0;
    this.segmentStartCtxTime = 0;
    this.state = "stopped";
  }

  private computeDuration(notes: ScoreNote[], tempo: number) {
    if (notes.length === 0) return 0;
    const lastBeat = Math.max(...notes.map((note) => note.startBeat + note.duration));
    return (lastBeat * 60) / tempo;
  }

  private async ensureContext() {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext();
      this.partGains.clear();
    }
  }

  private ensurePartGains() {
    if (!this.ctx) return;
    const parts: VoicePart[] = ["SOPRANO", "ALTO", "TENOR", "BASS"];
    for (const part of parts) {
      let partGain = this.partGains.get(part);
      if (!partGain) {
        partGain = this.ctx.createGain();
        partGain.connect(this.ctx.destination);
        this.partGains.set(part, partGain);
      }
      partGain.gain.value = (this.volumes[part] / 100) * 0.18;
    }
  }

  private scheduleNotes(offsetSec: number) {
    if (!this.ctx) return;
    const beatDuration = 60 / this.tempo;
    const now = this.ctx.currentTime + 0.02;
    const attack = 0.01;

    for (const note of this.notes) {
      const noteStart = note.startBeat * beatDuration;
      const release = Math.min(note.duration * beatDuration + 0.6, 1.8);
      const noteEnd = noteStart + release;
      if (noteEnd <= offsetSec) continue;

      const intoNote = Math.max(0, offsetSec - noteStart);
      const remaining = release - intoNote;
      const start = now + Math.max(0, noteStart - offsetSec);
      const noteGain = this.ctx.createGain();

      if (intoNote <= 0) {
        noteGain.gain.setValueAtTime(0.001, start);
        noteGain.gain.exponentialRampToValueAtTime(0.8, start + attack);
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + release);
      } else if (intoNote < attack) {
        const level = Math.max(0.001, 0.001 + (0.8 - 0.001) * (intoNote / attack));
        noteGain.gain.setValueAtTime(level, start);
        noteGain.gain.exponentialRampToValueAtTime(0.8, start + (attack - intoNote));
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + remaining);
      } else {
        const level = Math.max(0.001, 0.8 * Math.exp(-intoNote / release));
        noteGain.gain.setValueAtTime(level, start);
        noteGain.gain.exponentialRampToValueAtTime(0.001, start + remaining);
      }

      noteGain.connect(this.partGains.get(note.voicePart)!);

      [
        { multiple: 1, gain: 1 },
        { multiple: 2, gain: 0.3 },
        { multiple: 3, gain: 0.12 },
      ].forEach(({ multiple, gain }) => {
        const oscillator = this.ctx!.createOscillator();
        const harmonicGain = this.ctx!.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = noteToFrequency(note.pitch) * multiple;
        harmonicGain.gain.value = gain;
        oscillator.connect(harmonicGain);
        harmonicGain.connect(noteGain);
        oscillator.start(start);
        oscillator.stop(start + remaining + 0.02);
        this.oscillators.push(oscillator);
      });
    }
  }

  private scheduleEndTimer() {
    this.clearEndTimer();
    const remainingMs = Math.max(0, (this.durationSec - this.getCurrentTime()) * 1000);
    this.endTimer = setTimeout(() => {
      this.clearOscillators();
      this.offsetSec = 0;
      this.segmentStartCtxTime = this.ctx?.currentTime ?? 0;
      this.state = "stopped";
      this.onEnded?.();
    }, remainingMs + 50);
  }

  private clearEndTimer() {
    if (this.endTimer) {
      clearTimeout(this.endTimer);
      this.endTimer = null;
    }
  }

  private clearOscillators() {
    this.oscillators.forEach((oscillator) => {
      try {
        oscillator.stop();
      } catch {
        // The note has already ended.
      }
    });
    this.oscillators = [];
  }
}

export class HarmonyEngine {
  private ctx: AudioContext | null = null;
  private oscillators: OscillatorNode[] = [];
  private gainNodes: GainNode[] = [];

  async playHarmony(
    notes: ScoreNote[],
    userPart: VoicePart,
    tempo: number,
    enabledParts: VoicePart[]
  ) {
    this.stop();
    this.ctx = new AudioContext();
    const beatDuration = 60 / tempo;
    const now = this.ctx.currentTime + 0.1;

    const parts = enabledParts.filter((p) => p !== userPart);
    for (const part of parts) {
      const partNotes = getNotesForPart(notes, part);
      const partGain = this.ctx.createGain();
      partGain.gain.value = part === userPart ? 0 : 0.15;
      partGain.connect(this.ctx.destination);
      this.gainNodes.push(partGain);

      for (const note of partNotes) {
        const osc = this.ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = noteToFrequency(note.pitch);
        const noteGain = this.ctx.createGain();
        osc.connect(noteGain);
        noteGain.connect(partGain);

        const start = now + note.startBeat * beatDuration;
        const dur = note.duration * beatDuration;
        noteGain.gain.setValueAtTime(0, start);
        noteGain.gain.linearRampToValueAtTime(0.8, start + 0.02);
        noteGain.gain.setValueAtTime(0.8, start + dur - 0.05);
        noteGain.gain.linearRampToValueAtTime(0, start + dur);

        osc.start(start);
        osc.stop(start + dur + 0.01);
        this.oscillators.push(osc);
      }
    }
  }

  setPartVolume(part: VoicePart, volume: number, notes: ScoreNote[], allParts: VoicePart[]) {
    // Volume controlled via enabledParts in playHarmony
    void part;
    void volume;
    void notes;
    void allParts;
  }

  stop() {
    this.oscillators.forEach((o) => {
      try { o.stop(); } catch { /* already stopped */ }
    });
    this.oscillators = [];
    this.gainNodes = [];
    this.ctx?.close();
    this.ctx = null;
  }
}

export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];

  async start(): Promise<MediaStream> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.mediaRecorder = new MediaRecorder(stream);
    this.chunks = [];
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.mediaRecorder.start(100);
    return stream;
  }

  stop(): Promise<Blob> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder) {
        resolve(new Blob());
        return;
      }
      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: "audio/webm" });
        this.mediaRecorder?.stream.getTracks().forEach((t) => t.stop());
        resolve(blob);
      };
      this.mediaRecorder.stop();
    });
  }

  isRecording(): boolean {
    return this.mediaRecorder?.state === "recording";
  }
}

export async function mixRecordings(blobs: Blob[]): Promise<AudioBuffer> {
  const ctx = new AudioContext();
  const buffers = await Promise.all(
    blobs.map(async (blob) => {
      const ab = await blob.arrayBuffer();
      return ctx.decodeAudioData(ab);
    })
  );

  const maxLength = Math.max(...buffers.map((b) => b.length));
  const sampleRate = buffers[0]?.sampleRate ?? 44100;
  const mixed = ctx.createBuffer(1, maxLength, sampleRate);
  const out = mixed.getChannelData(0);

  for (const buf of buffers) {
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      out[i] += data[i] / blobs.length;
    }
  }

  let max = 0;
  for (let i = 0; i < out.length; i++) {
    max = Math.max(max, Math.abs(out[i]));
  }
  if (max > 0) {
    for (let i = 0; i < out.length; i++) out[i] /= max;
  }

  return mixed;
}

export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1;
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;

  const dataLength = buffer.length * blockAlign;
  const bufferLength = 44 + dataLength;
  const arrayBuffer = new ArrayBuffer(bufferLength);
  const view = new DataView(arrayBuffer);

  function writeString(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  }

  writeString(0, "RIFF");
  view.setUint32(4, bufferLength - 8, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < channel.length; i++) {
    const s = Math.max(-1, Math.min(1, channel[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}
