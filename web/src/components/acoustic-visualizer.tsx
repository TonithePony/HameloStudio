"use client";

import { useState } from "react";
import { Card } from "@/components/ui";
import { BannerExcerpt } from "@/components/banner-excerpt";
import {
  TUNING_LABELS,
  defaultSingers,
  type DemoInstrumentId,
  type SingerState,
  type TuningId,
} from "@/lib/choir-acoustics";
import { VOICE_COLORS, VOICE_LABELS, type VoicePart } from "@/lib/utils";

export function AcousticVisualizer({
  instrument,
  onInstrumentChange,
}: {
  instrument: DemoInstrumentId;
  onInstrumentChange: (id: DemoInstrumentId) => void;
}) {
  const [singers, setSingers] = useState<SingerState[]>(() => defaultSingers());
  const [tuning, setTuning] = useState<TuningId>("equal");
  const [usingUpload, setUsingUpload] = useState(false);

  const patch = (part: VoicePart, update: Partial<SingerState>) => {
    setSingers((prev) => prev.map((s) => (s.part === part ? { ...s, ...update } : s)));
  };

  return (
    <div className="space-y-6">
      <BannerExcerpt
        singers={singers}
        tuning={tuning}
        instrument={instrument}
        onInstrumentChange={onInstrumentChange}
        onUsingUpload={setUsingUpload}
      />

      {usingUpload ? (
        <p className="text-sm text-gray-500">
          Singer sliders apply to the demo mix. Clear the upload to retune the Banner excerpt.
        </p>
      ) : null}

      <div className={`flex flex-wrap items-center gap-3 ${usingUpload ? "pointer-events-none opacity-40" : ""}`}>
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
        <p className="text-xs text-gray-500">
          Pitch, delay, and volume rebuild the mix and redraw the graphs.
        </p>
      </div>

      <div className={`grid gap-4 md:grid-cols-2 ${usingUpload ? "pointer-events-none opacity-40" : ""}`}>
        {singers.map((singer) => (
          <Card key={singer.part}>
            <div className="mb-3 flex items-center gap-3">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: VOICE_COLORS[singer.part] }}
              />
              <h3 className="font-semibold text-white">{VOICE_LABELS[singer.part]}</h3>
              <button
                type="button"
                onClick={() => patch(singer.part, { muted: !singer.muted })}
                className={`ml-auto rounded px-2 py-1 text-xs ${
                  singer.muted ? "bg-stage-border text-gray-500" : "bg-choir-600/20 text-choir-200"
                }`}
              >
                {singer.muted ? "Muted" : "On"}
              </button>
            </div>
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
    </div>
  );
}
