"use client";

import { useState, useRef, useEffect } from "react";
import { Mic, Square, Users, Download, Play, Waves, AudioLines } from "lucide-react";
import { Card, Button } from "@/components/ui";
import { ChoirAcousticsLab } from "@/components/choir-acoustics-lab";
import { AcousticVisualizer } from "@/components/acoustic-visualizer";
import type { DemoInstrumentId } from "@/lib/choir-acoustics";
import {
  AudioRecorder,
  mixRecordings,
  audioBufferToWav,
} from "@/lib/audio-engine";
import { VOICE_PARTS, VOICE_LABELS, VOICE_COLORS, type VoicePart } from "@/lib/utils";

interface EnsembleMember {
  id: string;
  name: string;
  voicePart: VoicePart;
  blob?: Blob;
  offsetMs: number;
}

export default function VirtualChoirPage() {
  const [members, setMembers] = useState<EnsembleMember[]>([
    { id: "1", name: "You", voicePart: "SOPRANO", offsetMs: 0 },
  ]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingMember, setRecordingMember] = useState<string | null>(null);
  const [mixedUrl, setMixedUrl] = useState<string | null>(null);
  const [isMixing, setIsMixing] = useState(false);
  const [tab, setTab] = useState<"mix" | "acoustics" | "visualizer">("acoustics");
  const [instrument, setInstrument] = useState<DemoInstrumentId>("piano");

  const recorderRef = useRef(new AudioRecorder());

  useEffect(() => {
    return () => {
      if (mixedUrl) URL.revokeObjectURL(mixedUrl);
    };
  }, [mixedUrl]);

  const startRecording = async (memberId: string) => {
    setRecordingMember(memberId);
    setIsRecording(true);
    await recorderRef.current.start();
  };

  const stopRecording = async () => {
    const blob = await recorderRef.current.stop();
    setIsRecording(false);
    if (recordingMember) {
      setMembers((prev) =>
        prev.map((m) => (m.id === recordingMember ? { ...m, blob } : m))
      );
    }
    setRecordingMember(null);
  };

  const addMember = () => {
    const parts: VoicePart[] = ["SOPRANO", "ALTO", "TENOR", "BASS"];
    const usedParts = members.map((m) => m.voicePart);
    const nextPart = parts.find((p) => !usedParts.includes(p)) ?? "ALTO";
    setMembers((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        name: `Singer ${prev.length + 1}`,
        voicePart: nextPart,
        offsetMs: 0,
      },
    ]);
  };

  const mixEnsemble = async () => {
    const blobs = members.filter((m) => m.blob).map((m) => m.blob!);
    if (blobs.length === 0) return;

    setIsMixing(true);
    try {
      const mixed = await mixRecordings(blobs);
      const wav = audioBufferToWav(mixed);
      if (mixedUrl) URL.revokeObjectURL(mixedUrl);
      setMixedUrl(URL.createObjectURL(wav));
    } finally {
      setIsMixing(false);
    }
  };

  const recordedCount = members.filter((m) => m.blob).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Virtual Choir</h1>
        <p className="mt-2 text-gray-400">
          Mix recorded parts, synthesize a SATB chord, or inspect the Banner excerpt as pYIN, spectrogram, and envelope.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("acoustics")}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
              tab === "acoustics"
                ? "bg-choir-600/30 text-choir-200"
                : "text-gray-400 hover:bg-stage-card hover:text-white"
            }`}
          >
            <Waves className="h-4 w-4" /> Acoustics lab
          </button>
          <button
            type="button"
            onClick={() => setTab("visualizer")}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
              tab === "visualizer"
                ? "bg-choir-600/30 text-choir-200"
                : "text-gray-400 hover:bg-stage-card hover:text-white"
            }`}
          >
            <AudioLines className="h-4 w-4" /> Acoustic Visualizer
          </button>
          <button
            type="button"
            onClick={() => setTab("mix")}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
              tab === "mix"
                ? "bg-choir-600/30 text-choir-200"
                : "text-gray-400 hover:bg-stage-card hover:text-white"
            }`}
          >
            <Users className="h-4 w-4" /> Record &amp; mix
          </button>
        </div>
      </div>

      {tab === "acoustics" ? (
        <ChoirAcousticsLab instrument={instrument} onInstrumentChange={setInstrument} />
      ) : null}
      {tab === "visualizer" ? (
        <AcousticVisualizer instrument={instrument} onInstrumentChange={setInstrument} />
      ) : null}
      {tab === "mix" ? (
        <>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Ensemble Members">
          <div className="space-y-3">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex items-center gap-4 rounded-lg border border-stage-border bg-stage-dark/50 p-4"
              >
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ backgroundColor: VOICE_COLORS[member.voicePart] }}
                >
                  {VOICE_LABELS[member.voicePart][0]}
                </div>
                <div className="flex-1">
                  <p className="font-medium text-white">{member.name}</p>
                  <p className="text-xs text-gray-400">{VOICE_LABELS[member.voicePart]}</p>
                </div>
                {member.blob ? (
                  <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs text-emerald-400">
                    Recorded
                  </span>
                ) : recordingMember === member.id ? (
                  <Button variant="danger" size="sm" onClick={stopRecording}>
                    <Square className="h-4 w-4" /> Stop
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => startRecording(member.id)}
                    disabled={isRecording}
                  >
                    <Mic className="h-4 w-4" /> Record
                  </Button>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 flex gap-3">
            <Button variant="secondary" size="sm" onClick={addMember}>
              <Users className="h-4 w-4" /> Add Singer
            </Button>
          </div>
        </Card>

        <Card title="Ensemble Mix">
          <div className="flex flex-col items-center py-8">
            <div className="mb-6 flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-choir-600/30 to-choir-800/30">
              <Users className="h-16 w-16 text-choir-400" />
            </div>
            <p className="mb-2 text-lg font-medium text-white">
              {recordedCount} of {members.length} parts recorded
            </p>
            <p className="mb-6 text-sm text-gray-400">
              Record each voice part, then mix into a virtual choir performance
            </p>

            <Button
              onClick={mixEnsemble}
              disabled={recordedCount === 0 || isMixing}
              size="lg"
            >
              <Play className="h-5 w-5" />
              {isMixing ? "Mixing…" : "Create Virtual Choir"}
            </Button>

            {mixedUrl && (
              <div className="mt-6 w-full space-y-3">
                <audio controls src={mixedUrl} className="w-full" />
                <a
                  href={mixedUrl}
                  download="virtual-choir.wav"
                  className="inline-flex items-center gap-2 text-sm text-choir-400 hover:text-choir-300"
                >
                  <Download className="h-4 w-4" /> Download WAV
                </a>
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card title="How It Works" className="mt-6">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              step: "1",
              title: "Record Parts",
              desc: "Each singer records their vocal line individually",
            },
            {
              step: "2",
              title: "Synchronize",
              desc: "Hamelo Studio aligns timing and balances levels automatically",
            },
            {
              step: "3",
              title: "Perform Together",
              desc: "Experience the musical interaction of singing as an ensemble",
            },
          ].map(({ step, title, desc }) => (
            <div key={step} className="rounded-lg bg-stage-dark/50 p-4">
              <span className="text-2xl font-bold text-choir-500">{step}</span>
              <h4 className="mt-2 font-medium text-white">{title}</h4>
              <p className="mt-1 text-sm text-gray-400">{desc}</p>
            </div>
          ))}
        </div>
      </Card>
        </>
      ) : null}
    </div>
  );
}
