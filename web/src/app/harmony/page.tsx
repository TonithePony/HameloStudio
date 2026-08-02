"use client";

import { useState, useRef, useEffect } from "react";
import { Play, Square, Volume2, VolumeX } from "lucide-react";
import { Card, Button } from "@/components/ui";
import {
  DEMO_SCORE,
  getNotesForPart,
  HarmonyEngine,
  type ScoreNote,
} from "@/lib/audio-engine";
import {
  VOICE_PARTS,
  VOICE_LABELS,
  VOICE_COLORS,
  type VoicePart,
} from "@/lib/utils";

export default function HarmonyPage() {
  const [userPart, setUserPart] = useState<VoicePart>("SOPRANO");
  const [enabledParts, setEnabledParts] = useState<VoicePart[]>([
    "SOPRANO",
    "ALTO",
    "TENOR",
    "BASS",
  ]);
  const [isPlaying, setIsPlaying] = useState(false);
  const engineRef = useRef(new HarmonyEngine());

  useEffect(() => {
    return () => engineRef.current.stop();
  }, []);

  const togglePart = (part: VoicePart) => {
    if (part === userPart) return;
    setEnabledParts((prev) =>
      prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part]
    );
  };

  const playHarmony = async () => {
    if (isPlaying) {
      engineRef.current.stop();
      setIsPlaying(false);
    } else {
      await engineRef.current.playHarmony(DEMO_SCORE, userPart, 100, enabledParts);
      setIsPlaying(true);
      const duration = (8 * 60) / 100 * 1000 + 500;
      setTimeout(() => setIsPlaying(false), duration);
    }
  };

  const userNotes = getNotesForPart(DEMO_SCORE, userPart);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Harmony Simulation</h1>
        <p className="mt-2 text-gray-400">
          Practice your part while AI generates the remaining choir voices
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Your Part" className="lg:col-span-1">
          <p className="mb-4 text-sm text-gray-400">
            Select the voice part you are singing. Other parts can be toggled on/off
            as AI accompaniment.
          </p>
          <div className="space-y-2">
            {VOICE_PARTS.map((part) => (
              <button
                key={part}
                onClick={() => setUserPart(part)}
                className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-all ${
                  userPart === part
                    ? "border-choir-500 bg-choir-600/20"
                    : "border-stage-border hover:border-stage-border/80"
                }`}
              >
                <div
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: VOICE_COLORS[part] }}
                />
                <span className="font-medium text-white">{VOICE_LABELS[part]}</span>
                {userPart === part && (
                  <span className="ml-auto text-xs text-choir-400">You</span>
                )}
              </button>
            ))}
          </div>
        </Card>

        <Card title="AI Accompaniment" className="lg:col-span-2">
          <p className="mb-4 text-sm text-gray-400">
            Toggle which choir parts the AI plays. Gradually remove support as your
            confidence increases.
          </p>
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {VOICE_PARTS.filter((p) => p !== userPart).map((part) => {
              const enabled = enabledParts.includes(part);
              return (
                <button
                  key={part}
                  onClick={() => togglePart(part)}
                  className={`flex flex-col items-center gap-2 rounded-lg border p-4 transition-all ${
                    enabled
                      ? "border-stage-border bg-stage-dark/50"
                      : "border-stage-border/50 opacity-50"
                  }`}
                >
                  {enabled ? (
                    <Volume2 className="h-5 w-5" style={{ color: VOICE_COLORS[part] }} />
                  ) : (
                    <VolumeX className="h-5 w-5 text-gray-500" />
                  )}
                  <span className="text-sm font-medium text-white">
                    {VOICE_LABELS[part]}
                  </span>
                  <span className="text-xs text-gray-500">
                    {enabled ? "AI on" : "Muted"}
                  </span>
                </button>
              );
            })}
          </div>

          <Button onClick={playHarmony} size="lg">
            {isPlaying ? (
              <>
                <Square className="h-5 w-5" /> Stop
              </>
            ) : (
              <>
                <Play className="h-5 w-5" /> Play with Harmony
              </>
            )}
          </Button>
        </Card>
      </div>

      <Card title={`${VOICE_LABELS[userPart]} Line — Star Spangled Banner (Measure 1-2)`} className="mt-6">
        <ScoreDisplay notes={userNotes} allNotes={DEMO_SCORE} userPart={userPart} />
      </Card>
    </div>
  );
}

function ScoreDisplay({
  notes,
  allNotes,
  userPart,
}: {
  notes: ScoreNote[];
  allNotes: ScoreNote[];
  userPart: VoicePart;
}) {
  const measures = [...new Set(allNotes.map((n) => n.measure))].sort();

  return (
    <div className="overflow-x-auto">
      {measures.map((m) => (
        <div key={m} className="mb-6">
          <p className="mb-2 text-xs font-medium text-gray-500">Measure {m}</p>
          <div className="flex gap-2">
            {VOICE_PARTS.map((part) => {
              const partNotes = allNotes.filter(
                (n) => n.measure === m && n.voicePart === part
              );
              return (
                <div
                  key={part}
                  className={`flex-1 rounded-lg p-3 ${
                    part === userPart ? "bg-choir-600/10 ring-1 ring-choir-500/30" : "bg-stage-dark/30"
                  }`}
                >
                  <p
                    className="mb-2 text-xs font-medium"
                    style={{ color: VOICE_COLORS[part] }}
                  >
                    {VOICE_LABELS[part]}
                  </p>
                  <div className="flex gap-1">
                    {partNotes.map((n, i) => (
                      <span
                        key={i}
                        className={`rounded px-2 py-1 text-sm font-mono ${
                          part === userPart
                            ? "bg-choir-600/30 text-white"
                            : "bg-stage-border/50 text-gray-400"
                        }`}
                      >
                        {n.pitch}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
