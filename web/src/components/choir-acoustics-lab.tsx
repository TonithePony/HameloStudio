"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Square, Waves } from "lucide-react";
import { Button, Card } from "@/components/ui";
import {
  C_MAJOR_CHORD,
  DEMO_INSTRUMENTS,
  DEMO_INSTRUMENT_LABELS,
  DEMO_LANDING_CHORD,
  SINGER_NOTE_CHOICES,
  TUNING_LABELS,
  beatPairs,
  defaultSingers,
  intervalTable,
  mixBuffer,
  resolveSingers,
  sampleMix,
  sampleSinger,
  spectrum,
  type DemoInstrumentId,
  type SingerState,
  type TuningId,
} from "@/lib/choir-acoustics";
import { ChoirAcousticsSynth } from "@/lib/choir-acoustics-synth";
import {
  VOICE_COLORS,
  VOICE_LABELS,
  VOICE_PARTS,
  type VoicePart,
} from "@/lib/utils";

type PresetId = "in-tune" | "sharp-soprano" | "late-tenor" | "just" | "pythagorean" | "demo";

const PRESETS: { id: PresetId; label: string }[] = [
  { id: "in-tune", label: "C major, in tune" },
  { id: "sharp-soprano", label: "Soprano +12 ¢" },
  { id: "late-tenor", label: "Tenor +80 ms" },
  { id: "just", label: "Just major" },
  { id: "pythagorean", label: "Pythagorean third" },
  { id: "demo", label: "Banner landing" },
];

function applyPreset(id: PresetId): { singers: SingerState[]; tuning: TuningId } {
  if (id === "demo") {
    return { singers: defaultSingers(DEMO_LANDING_CHORD), tuning: "equal" };
  }
  if (id === "just") {
    return { singers: defaultSingers(C_MAJOR_CHORD), tuning: "just" };
  }
  if (id === "pythagorean") {
    return { singers: defaultSingers(C_MAJOR_CHORD), tuning: "pythagorean" };
  }
  const singers = defaultSingers(C_MAJOR_CHORD);
  if (id === "sharp-soprano") {
    const sop = singers.find((s) => s.part === "SOPRANO");
    if (sop) sop.cents = 12;
  }
  if (id === "late-tenor") {
    const ten = singers.find((s) => s.part === "TENOR");
    if (ten) ten.delayMs = 80;
  }
  return { singers, tuning: "equal" };
}

function drawWaveform(
  canvas: HTMLCanvasElement,
  singers: ReturnType<typeof resolveSingers>,
  overlay: VoicePart[],
  t0: number,
  windowSec: number,
  instrument: DemoInstrumentId
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0f0a1a";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#2d2440";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  const series: { color: string; width: number; sample: (t: number) => number }[] = [];
  for (const part of overlay) {
    const singer = singers.find((s) => s.part === part);
    if (!singer) continue;
    series.push({
      color: VOICE_COLORS[part],
      width: 1.2,
      sample: (t) => sampleSinger(t, singer, instrument),
    });
  }
  series.push({
    color: "#e2e8f0",
    width: 1.8,
    sample: (t) => sampleMix(t, singers, instrument),
  });

  let peak = 0.08;
  const points = 480;
  for (const s of series) {
    for (let i = 0; i < points; i++) {
      const t = t0 + (i / (points - 1)) * windowSec;
      peak = Math.max(peak, Math.abs(s.sample(t)));
    }
  }
  const scale = (h * 0.42) / peak;

  for (const s of series) {
    ctx.beginPath();
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = s.color === "#e2e8f0" ? 1 : 0.7;
    ctx.lineWidth = s.width;
    for (let i = 0; i < points; i++) {
      const t = t0 + (i / (points - 1)) * windowSec;
      const x = (i / (points - 1)) * w;
      const y = h / 2 - s.sample(t) * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawSpectrum(canvas: HTMLCanvasElement, mag: { hz: number; mag: number }[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0f0a1a";
  ctx.fillRect(0, 0, w, h);
  if (mag.length === 0) return;
  const maxMag = Math.max(...mag.map((b) => b.mag), 1e-6);
  const maxHz = mag[mag.length - 1]?.hz ?? 4000;
  ctx.beginPath();
  ctx.fillStyle = "#7c3aed";
  for (let i = 0; i < mag.length; i++) {
    const x = (mag[i].hz / maxHz) * w;
    const y = h - (mag[i].mag / maxMag) * (h - 8);
    const barW = Math.max(1, w / mag.length);
    ctx.fillRect(x, y, barW, h - y);
  }
}

export function ChoirAcousticsLab({
  instrument,
  onInstrumentChange,
}: {
  instrument: DemoInstrumentId;
  onInstrumentChange: (id: DemoInstrumentId) => void;
}) {
  const [singers, setSingers] = useState<SingerState[]>(() => defaultSingers());
  const [tuning, setTuning] = useState<TuningId>("equal");
  const [playing, setPlaying] = useState(false);
  const [overlay, setOverlay] = useState<VoicePart[]>(["SOPRANO", "ALTO"]);
  const [preset, setPreset] = useState<PresetId>("in-tune");
  const synthRef = useRef(new ChoirAcousticsSynth());
  const waveRef = useRef<HTMLCanvasElement>(null);
  const specRef = useRef<HTMLCanvasElement>(null);
  const tRef = useRef(0);

  const resolved = useMemo(() => resolveSingers(singers, tuning), [singers, tuning]);
  const beats = useMemo(() => beatPairs(resolved), [resolved]);
  const intervals = useMemo(() => intervalTable(resolved), [resolved]);

  useEffect(() => {
    if (synthRef.current.playing) synthRef.current.update(singers, tuning, instrument);
  }, [singers, tuning, instrument]);

  useEffect(() => {
    return () => synthRef.current.stop();
  }, []);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      tRef.current += 1 / 60;
      const wave = waveRef.current;
      const spec = specRef.current;
      if (wave) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const rect = wave.getBoundingClientRect();
        wave.width = Math.max(1, Math.floor(rect.width * dpr));
        wave.height = Math.max(1, Math.floor(rect.height * dpr));
        const windowSec = beats[0] ? Math.min(0.6, Math.max(0.12, 3 / beats[0].beatHz)) : 0.18;
        drawWaveform(wave, resolved, overlay, tRef.current, windowSec, instrument);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [resolved, overlay, beats, instrument]);

  useEffect(() => {
    const canvas = specRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const buf = mixBuffer(resolved, 44100, 0.18, instrument);
    drawSpectrum(canvas, spectrum(buf, 44100, 3500));
  }, [resolved, instrument]);

  const togglePlay = async () => {
    if (playing) {
      synthRef.current.stop();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    await synthRef.current.start(singers, tuning, instrument);
  };

  const loadPreset = (id: PresetId) => {
    const next = applyPreset(id);
    setPreset(id);
    setSingers(next.singers);
    setTuning(next.tuning);
  };

  const patch = (part: VoicePart, update: Partial<SingerState>) => {
    setSingers((prev) => prev.map((s) => (s.part === part ? { ...s, ...update } : s)));
  };

  const toggleOverlay = (part: VoicePart) => {
    setOverlay((prev) =>
      prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part].slice(-2)
    );
  };

  return (
    <div className="space-y-6">
      <Card
        title="Acoustics lab"
        description="Additive SATB model. Each singer is a harmonic series; the mix is their superposition. Audio is synthesized — not a recording."
      >
        <p className="mb-4 font-mono text-xs leading-relaxed text-gray-400">
          x<sub>i</sub>(t) = Σ<sub>k</sub> A<sub>ik</sub> sin(2π k f<sub>i</sub> t + φ<sub>ik</sub>)
          &nbsp;&nbsp;·&nbsp;&nbsp; x(t) = Σ<sub>i</sub> x<sub>i</sub>(t)
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void togglePlay()}>
            {playing ? (
              <>
                <Square className="h-4 w-4" /> Stop chord
              </>
            ) : (
              <>
                <Play className="h-4 w-4" /> Play chord
              </>
            )}
          </Button>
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
          <label className="text-sm text-gray-400">
            Tuning
            <select
              value={tuning}
              onChange={(e) => setTuning(e.target.value as TuningId)}
              className="ml-2 rounded-lg border border-stage-border bg-stage-dark px-2 py-1.5 text-sm text-white"
            >
              {(Object.keys(TUNING_LABELS) as TuningId[]).map((id) => (
                <option key={id} value={id}>
                  {TUNING_LABELS[id]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => loadPreset(item.id)}
              className={`rounded-full border px-3 py-1 text-xs ${
                preset === item.id
                  ? "border-choir-500 bg-choir-600/20 text-choir-200"
                  : "border-stage-border text-gray-400 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {singers.map((singer) => (
          <Card key={singer.part}>
            <div className="mb-3 flex items-center gap-3">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: VOICE_COLORS[singer.part] }}
              />
              <h3 className="font-semibold text-white">{VOICE_LABELS[singer.part]}</h3>
              <select
                value={singer.note}
                onChange={(e) => patch(singer.part, { note: e.target.value })}
                className="ml-auto rounded border border-stage-border bg-stage-dark px-2 py-1 font-mono text-sm text-white"
              >
                {SINGER_NOTE_CHOICES.map((note) => (
                  <option key={note} value={note}>
                    {note}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => patch(singer.part, { muted: !singer.muted })}
                className={`rounded px-2 py-1 text-xs ${
                  singer.muted ? "bg-stage-border text-gray-500" : "bg-choir-600/20 text-choir-200"
                }`}
              >
                {singer.muted ? "Muted" : "On"}
              </button>
            </div>
            <p className="mb-3 font-mono text-xs text-gray-500">
              f₀ = {resolved.find((r) => r.part === singer.part)?.f0.toFixed(1) ?? "—"} Hz
            </p>
            <label className="block text-xs text-gray-400">
              Pitch deviation {singer.cents >= 0 ? "+" : ""}
              {singer.cents} ¢
              <input
                type="range"
                min={-40}
                max={40}
                step={1}
                value={singer.cents}
                onChange={(e) => patch(singer.part, { cents: Number(e.target.value) })}
                className="mt-1 w-full"
              />
            </label>
            <label className="mt-3 block text-xs text-gray-400">
              Entrance delay {singer.delayMs >= 0 ? "+" : ""}
              {singer.delayMs} ms
              <input
                type="range"
                min={-120}
                max={180}
                step={5}
                value={singer.delayMs}
                onChange={(e) => patch(singer.part, { delayMs: Number(e.target.value) })}
                className="mt-1 w-full"
              />
            </label>
            <label className="mt-3 block text-xs text-gray-400">
              Volume {singer.volume}%
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={singer.volume}
                onChange={(e) => patch(singer.part, { volume: Number(e.target.value) })}
                className="mt-1 w-full"
              />
            </label>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Waveform interference" description="White = mix. Colored traces = up to two selected parts (water-surface superposition).">
          <div className="mb-3 flex flex-wrap gap-2">
            {VOICE_PARTS.map((part) => (
              <button
                key={part}
                type="button"
                onClick={() => toggleOverlay(part)}
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  overlay.includes(part)
                    ? "border-transparent text-white"
                    : "border-stage-border text-gray-500"
                }`}
                style={
                  overlay.includes(part)
                    ? { backgroundColor: VOICE_COLORS[part] }
                    : undefined
                }
              >
                {VOICE_LABELS[part]}
              </button>
            ))}
          </div>
          <canvas ref={waveRef} className="h-40 w-full rounded-lg border border-stage-border" />
        </Card>

        <Card title="Frequency spectrum" description="Magnitude of the mixed chord, 0–3.5 kHz (Hanning-windowed FFT).">
          <canvas ref={specRef} className="h-40 w-full rounded-lg border border-stage-border" />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Beating" description="Difference frequencies below 18 Hz between nearby partials. Slow beats are the “wobble” of a mistuned unison or third.">
          {beats.length === 0 ? (
            <p className="text-sm text-gray-400">
              No slow beats in this voicing. Detune a singer or compare 12-TET with just intonation on the major third (E against harmonics of C).
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {beats.map((beat) => (
                <li
                  key={`${beat.a}-${beat.b}-${beat.harmonicA}-${beat.harmonicB}`}
                  className="flex justify-between gap-3 rounded-lg bg-stage-dark/50 px-3 py-2 text-gray-300"
                >
                  <span>
                    {VOICE_LABELS[beat.a]} h{beat.harmonicA} ↔ {VOICE_LABELS[beat.b]} h
                    {beat.harmonicB}
                  </span>
                  <span className="font-mono text-choir-300">{beat.beatHz.toFixed(2)} Hz</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Sounding intervals" description="Cents between sounding fundamentals (after tuning system and slider cents).">
          <ul className="space-y-2 text-sm">
            {intervals.map((row) => (
              <li
                key={`${row.a}-${row.b}`}
                className="flex justify-between gap-3 rounded-lg bg-stage-dark/50 px-3 py-2 text-gray-300"
              >
                <span>
                  {VOICE_LABELS[row.a]} – {VOICE_LABELS[row.b]}
                </span>
                <span className="font-mono text-white">{row.cents.toFixed(1)} ¢</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <div className="flex items-start gap-3">
          <Waves className="mt-0.5 h-5 w-5 shrink-0 text-choir-400" />
          <div className="text-sm text-gray-400">
            <p>
              In 12-TET a just major third (5:4 = 386.3 ¢) is narrowed to 400 ¢, so the fifth
              harmonic of C beats against the second harmonic of E. Switch to just intonation
              to cancel that beat. A late entrance shifts the phase of one summand and changes
              the interference pattern even when frequencies match.
            </p>
            <p className="mt-2">
              This is a monophonic additive model with a singer’s-formant bump near 2.8 kHz — not
              room acoustics, vibrato, or Dagstuhl ChoirSet recordings.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
