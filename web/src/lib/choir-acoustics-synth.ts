import {
  SYNTH_PARTIALS,
  harmonicAmplitude,
  resolveSingers,
  type DemoInstrumentId,
  type SingerState,
  type TuningId,
} from "./choir-acoustics";
import type { VoicePart } from "./utils";

/**
 * Additive SATB synth:
 *   x_i(t) = Σ_k A_ik sin(2π k f_i t + φ_ik)
 *   x(t)   = Σ_i x_i(t)
 */
export class ChoirAcousticsSynth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private instrument: DemoInstrumentId = "piano";
  private voices = new Map<
    VoicePart,
    {
      oscs: OscillatorNode[];
      harms: GainNode[];
      delay: DelayNode;
      partGain: GainNode;
    }
  >();

  get playing() {
    return this.ctx !== null && this.ctx.state !== "closed";
  }

  async start(
    singers: SingerState[],
    tuning: TuningId,
    instrument: DemoInstrumentId = "piano"
  ) {
    this.stop();
    this.instrument = instrument;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    for (const singer of singers) {
      const delay = this.ctx.createDelay(0.5);
      const partGain = this.ctx.createGain();
      delay.connect(partGain);
      partGain.connect(this.master);
      const oscs: OscillatorNode[] = [];
      const harms: GainNode[] = [];
      for (let k = 1; k <= SYNTH_PARTIALS; k++) {
        const osc = this.ctx.createOscillator();
        const harm = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 220 * k;
        harm.gain.value = 0;
        osc.connect(harm);
        harm.connect(delay);
        osc.start();
        oscs.push(osc);
        harms.push(harm);
      }
      this.voices.set(singer.part, { oscs, harms, delay, partGain });
    }

    this.update(singers, tuning, instrument);
    if (this.ctx.state === "suspended") await this.ctx.resume();
  }

  update(
    singers: SingerState[],
    tuning: TuningId,
    instrument: DemoInstrumentId = this.instrument
  ) {
    if (!this.ctx) return;
    this.instrument = instrument;
    const resolved = resolveSingers(singers, tuning);
    const now = this.ctx.currentTime;
    for (const singer of resolved) {
      const voice = this.voices.get(singer.part);
      if (!voice) continue;
      voice.partGain.gain.setTargetAtTime(singer.gain > 0 ? 1 : 0, now, 0.02);
      voice.delay.delayTime.setTargetAtTime(Math.max(0, singer.delaySec), now, 0.02);
      for (let k = 1; k <= SYNTH_PARTIALS; k++) {
        const osc = voice.oscs[k - 1];
        const harm = voice.harms[k - 1];
        if (!osc || !harm) continue;
        const f0 = singer.f0 > 0 ? singer.f0 : 110;
        osc.frequency.setTargetAtTime(k * f0, now, 0.01);
        const amp =
          singer.f0 > 0 ? harmonicAmplitude(k, singer.f0, instrument) * singer.gain : 0;
        harm.gain.setTargetAtTime(amp, now, 0.02);
      }
    }
  }

  stop() {
    for (const voice of this.voices.values()) {
      for (const osc of voice.oscs) {
        try {
          osc.stop();
        } catch {
          /* already stopped */
        }
      }
    }
    this.voices.clear();
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }
}
