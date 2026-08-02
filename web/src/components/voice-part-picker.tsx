"use client";

import { VOICE_PARTS, VOICE_LABELS, type VoicePart } from "@/lib/utils";

export type VoiceSelection =
  | { mode: "standard"; voicePart: VoicePart }
  | { mode: "custom"; customVoicePart: string };

interface VoicePartPickerProps {
  value: VoiceSelection;
  onChange: (value: VoiceSelection) => void;
}

export function VoicePartPicker({ value, onChange }: VoicePartPickerProps) {
  const isCustom = value.mode === "custom";

  return (
    <div className="space-y-2">
      <span className="block text-sm text-gray-400">Voice part</span>
      <div className="space-y-2 rounded-lg border border-stage-border bg-stage-dark/50 p-3">
        {VOICE_PARTS.map((part) => (
          <label key={part} className="flex items-center gap-2 text-sm text-gray-300">
            <input
              type="radio"
              name="voice-part"
              checked={!isCustom && value.mode === "standard" && value.voicePart === part}
              onChange={() => onChange({ mode: "standard", voicePart: part })}
              className="accent-choir-500"
            />
            {VOICE_LABELS[part]}
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm text-gray-300">
          <input
            type="radio"
            name="voice-part"
            checked={isCustom}
            onChange={() =>
              onChange({
                mode: "custom",
                customVoicePart: isCustom ? value.customVoicePart : "",
              })
            }
            className="accent-choir-500"
          />
          <span className="shrink-0">Customize:</span>
          <input
            type="text"
            value={isCustom ? value.customVoicePart : ""}
            disabled={!isCustom}
            onChange={(e) =>
              onChange({ mode: "custom", customVoicePart: e.target.value })
            }
            onFocus={() => {
              if (!isCustom) {
                onChange({ mode: "custom", customVoicePart: "" });
              }
            }}
            placeholder="e.g. Mezzo-soprano"
            className="min-w-0 flex-1 rounded-md border border-stage-border bg-stage-card px-2 py-1 text-sm text-white outline-none focus:border-choir-500 disabled:opacity-40"
          />
        </label>
      </div>
    </div>
  );
}

export function voiceSelectionToPayload(selection: VoiceSelection): {
  voicePart: VoicePart;
  customVoicePart: string | null;
} {
  if (selection.mode === "custom") {
    return {
      voicePart: "SOPRANO",
      customVoicePart: selection.customVoicePart.trim(),
    };
  }
  return {
    voicePart: selection.voicePart,
    customVoicePart: null,
  };
}
