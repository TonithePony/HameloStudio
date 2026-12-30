"use client";

import { useState, useRef, useCallback, useEffect, useMemo, type KeyboardEvent } from "react";
import { Mic, Square, Sparkles, Timer, Music, Minus, Plus, Play } from "lucide-react";
import { Card, Button } from "@/components/ui";
import { CoachFeedbackPanel } from "@/components/coach-feedback";
import type { GoldFeedbackExample } from "@/lib/coach-gold-examples";
import { PitchVisualizer, ScoreRing } from "@/components/pitch-visualizer";
import {
  PracticePyinGraph,
  type UserF0Frame,
} from "@/components/practice-pyin-graph";
import {
  createPitchMonitor,
  analyzePitchFromBuffer,
  decodeAudioFile,
  type PitchAnalysisResult,
} from "@/lib/pitch-analysis";
import { estimatePyinF0, pyinTrack } from "@/lib/choir-acoustics-dsp";
import { analyzeRhythm, Metronome, type RhythmAnalysisResult } from "@/lib/rhythm-analysis";
import { analyzeDynamics, type DynamicsAnalysisResult } from "@/lib/dynamics-analysis";
import {
  DEMO_SCORE,
  getNotesForPart,
  notesToTargets,
  AudioRecorder,
  DemoPianoPlayer,
} from "@/lib/audio-engine";
import { scoreNoteAt } from "@/lib/score-data";
import { VOICE_PARTS, VOICE_LABELS, type VoicePart, formatPercent } from "@/lib/utils";

const MIN_TEMPO = 40;
const MAX_TEMPO = 240;
const TEMPO_STEP = 1;
const DEFAULT_PART_VOLUMES: Record<VoicePart, number> = {
  SOPRANO: 100,
  ALTO: 100,
  TENOR: 100,
  BASS: 100,
};

function formatPlaybackTime(seconds: number) {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function PracticePage() {
  const [voicePart, setVoicePart] = useState<VoicePart>("SOPRANO");
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [frequency, setFrequency] = useState(0);
  const [clarity, setClarity] = useState(0);
  const [pitchResult, setPitchResult] = useState<PitchAnalysisResult | null>(null);
  const [rhythmResult, setRhythmResult] = useState<RhythmAnalysisResult | null>(null);
  const [dynamicsResult, setDynamicsResult] = useState<DynamicsAnalysisResult | null>(null);
  const [coachFeedback, setCoachFeedback] = useState<string | null>(null);
  const [coachSessionId, setCoachSessionId] = useState<string | null>(null);
  const [coachFeatures, setCoachFeatures] = useState<unknown>(null);
  const [goldExamples, setGoldExamples] = useState<GoldFeedbackExample[]>([]);
  const [choirId, setChoirId] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [loadingCoach, setLoadingCoach] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [tempo, setTempo] = useState(100);
  const [tempoInput, setTempoInput] = useState("100");
  const [partVolumes, setPartVolumes] = useState(DEFAULT_PART_VOLUMES);
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [demoProgress, setDemoProgress] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recordStartedAt, setRecordStartedAt] = useState<number | null>(null);
  const [userF0, setUserF0] = useState<UserF0Frame[]>([]);
  const [graphSaved, setGraphSaved] = useState(false);
  const [savingGraph, setSavingGraph] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordSession, setRecordSession] = useState(0);

  const monitorRef = useRef<ReturnType<typeof createPitchMonitor> | null>(null);
  const recorderRef = useRef(new AudioRecorder());
  const metronomeRef = useRef(new Metronome());
  const demoPlayerRef = useRef(new DemoPianoPlayer());
  const demoRafRef = useRef<number | null>(null);
  const scrubbingRef = useRef(false);
  const cancelCountdownRef = useRef(false);
  const recordPhaseRef = useRef<"idle" | "countdown" | "recording">("idle");
  const liveTapCleanupRef = useRef<(() => void) | null>(null);
  const liveFramesRef = useRef<UserF0Frame[]>([]);
  const pitchWindowsRef = useRef(notesToTargets(getNotesForPart(DEMO_SCORE, voicePart), tempo));

  const partNotes = getNotesForPart(DEMO_SCORE, voicePart);
  const targets = notesToTargets(partNotes, tempo);
  const demoDuration = useMemo(() => {
    const lastBeat = Math.max(
      ...DEMO_SCORE.map((note) => note.startBeat + note.duration)
    );
    return (lastBeat * 60) / tempo;
  }, [tempo]);

  const stopDemoProgressLoop = () => {
    if (demoRafRef.current !== null) {
      cancelAnimationFrame(demoRafRef.current);
      demoRafRef.current = null;
    }
  };

  const startDemoProgressLoop = () => {
    stopDemoProgressLoop();
    const tick = () => {
      if (!scrubbingRef.current) {
        setDemoProgress(demoPlayerRef.current.getCurrentTime());
      }
      if (demoPlayerRef.current.isPlaying()) {
        demoRafRef.current = requestAnimationFrame(tick);
      } else {
        demoRafRef.current = null;
      }
    };
    demoRafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      monitorRef.current?.stop();
      metronomeRef.current.stop();
      demoPlayerRef.current.stop();
      stopDemoProgressLoop();
      liveTapCleanupRef.current?.();
    };
  }, []);

  const stopLiveTap = () => {
    liveTapCleanupRef.current?.();
    liveTapCleanupRef.current = null;
    setRecordStartedAt(null);
  };

  const attachLivePyin = (stream: MediaStream) => {
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const started = performance.now();
    const handle = { raf: 0, stopped: false };
    let last = 0;
    liveFramesRef.current = [];
    setRecordStartedAt(started);
    void ctx.resume();

    const tick = (now: number) => {
      if (handle.stopped) return;
      handle.raf = requestAnimationFrame(tick);
      if (now - last < 40) return;
      last = now;
      const t = (now - started) / 1000;
      if (!scoreNoteAt(t, pitchWindowsRef.current)) return;
      analyser.getFloatTimeDomainData(buf);
      let energy = 0;
      for (let i = 0; i < buf.length; i++) energy += buf[i] * buf[i];
      const rms = Math.sqrt(energy / buf.length);
      if (rms < 0.004) return;
      const est = estimatePyinF0(buf, ctx.sampleRate);
      if (est.voicing < 0.18 || est.f0 < 85 || est.f0 > 900) return;
      liveFramesRef.current.push({
        time: t,
        f0: est.f0,
        voicing: est.voicing,
      });
      setUserF0(liveFramesRef.current.slice());
    };
    handle.raf = requestAnimationFrame(tick);
    liveTapCleanupRef.current = () => {
      handle.stopped = true;
      cancelAnimationFrame(handle.raf);
      void ctx.close();
    };
  };

  const toggleMonitor = async () => {
    if (isMonitoring) {
      monitorRef.current?.stop();
      setIsMonitoring(false);
    } else {
      monitorRef.current = createPitchMonitor((freq, clr) => {
        setFrequency(freq);
        setClarity(clr);
      });
      await monitorRef.current.start();
      setIsMonitoring(true);
    }
  };

  const toggleMetronome = () => {
    if (metronomeOn) {
      metronomeRef.current.stop();
      setMetronomeOn(false);
    } else {
      metronomeRef.current.start(tempo);
      setMetronomeOn(true);
    }
  };

  const applyTempo = (next: number) => {
    setTempo((prev) => {
      if (next === prev) return prev;
      if (metronomeOn) {
        metronomeRef.current.start(next);
      }
      return next;
    });
    setTempoInput(String(next));
  };

  const adjustTempo = (delta: number) => {
    applyTempo(Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, tempo + delta)));
  };

  const handleTempoInputChange = (value: string) => {
    setTempoInput(value);

    if (!/^\d+$/.test(value)) return;

    const parsed = Number(value);
    if (parsed < MIN_TEMPO || parsed > MAX_TEMPO) return;

    applyTempo(parsed);
  };

  const handleTempoInputBlur = () => {
    setTempoInput(String(tempo));
  };

  const handleTempoInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
    }
  };

  const toggleDemoPlayback = async () => {
    const player = demoPlayerRef.current;

    if (player.isPlaying()) {
      await player.pause();
      stopDemoProgressLoop();
      setDemoProgress(player.getCurrentTime());
      setDemoPlaying(false);
      return;
    }

    if (player.isPaused()) {
      await player.resume();
      setDemoPlaying(true);
      startDemoProgressLoop();
      return;
    }

    await player.play(DEMO_SCORE, tempo, partVolumes, demoProgress, () => {
      stopDemoProgressLoop();
      setDemoPlaying(false);
      setDemoProgress(0);
    });
    setDemoPlaying(true);
    startDemoProgressLoop();
  };

  const handleDemoSeek = async (value: number) => {
    const next = Math.max(0, Math.min(demoDuration, value));
    setDemoProgress(next);
    await demoPlayerRef.current.seek(next);
    if (demoPlayerRef.current.isPlaying()) {
      startDemoProgressLoop();
    }
  };

  const changePartVolume = (part: VoicePart, volume: number) => {
    setPartVolumes((current) => ({ ...current, [part]: volume }));
    demoPlayerRef.current.setPartVolume(part, volume);
  };

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, ms);
    });

  const finishRecording = async () => {
    recordPhaseRef.current = "idle";
    setIsRecording(false);
    stopLiveTap();
    setSavingGraph(true);
    let buffer: AudioBuffer | null = null;
    try {
      const blob = await recorderRef.current.stop();
      buffer = await decodeAudioFile(blob);
      const samples = new Float32Array(buffer.getChannelData(0));
      const tracked = pyinTrack(samples, buffer.sampleRate).filter((frame) =>
        scoreNoteAt(frame.time, pitchWindowsRef.current)
      );
      liveFramesRef.current = tracked;
      setUserF0(tracked);
      setGraphSaved(true);
    } catch {
      setUserF0(liveFramesRef.current.slice());
      setGraphSaved(true);
      setRecordError("Could not decode the recording. The live pYIN trace was saved.");
      setSavingGraph(false);
      return;
    }
    setSavingGraph(false);
    try {
      const pitch = analyzePitchFromBuffer(buffer, targets);
      const rhythm = analyzeRhythm(buffer, tempo);
      const dynamics = analyzeDynamics(buffer, tempo);
      setPitchResult(pitch);
      setRhythmResult(rhythm);
      setDynamicsResult(dynamics);
      await fetchCoachFeedback(pitch, rhythm, dynamics);
    } catch {
      setRecordError("Graph saved, but analysis could not finish.");
    }
  };

  const handleRecord = async () => {
    if (recordPhaseRef.current === "countdown") {
      cancelCountdownRef.current = true;
      recordPhaseRef.current = "idle";
      setCountdown(null);
      return;
    }

    if (recordPhaseRef.current === "recording" || isRecording) {
      await finishRecording();
      return;
    }

    cancelCountdownRef.current = false;
    recordPhaseRef.current = "countdown";
    setRecordError(null);
    setPitchResult(null);
    setRhythmResult(null);
    setDynamicsResult(null);
    setCoachFeedback(null);
    setCoachSessionId(null);
    setCoachFeatures(null);
    setGoldExamples([]);
    liveFramesRef.current = [];
    pitchWindowsRef.current = notesToTargets(partNotes, tempo);
    setUserF0([]);
    setGraphSaved(false);
    setSavingGraph(false);
    setRecordStartedAt(null);
    setRecordSession((n) => n + 1);

    demoPlayerRef.current.stop();
    stopDemoProgressLoop();
    setDemoPlaying(false);
    setDemoProgress(0);

    for (const n of [3, 2, 1] as const) {
      if (cancelCountdownRef.current) {
        setCountdown(null);
        recordPhaseRef.current = "idle";
        return;
      }
      setCountdown(n);
      await sleep(1000);
    }
    if (cancelCountdownRef.current) {
      setCountdown(null);
      recordPhaseRef.current = "idle";
      return;
    }
    setCountdown(null);

    try {
      if (isMonitoring) {
        monitorRef.current?.stop();
        setIsMonitoring(false);
      }
      const stream = await recorderRef.current.start();
      attachLivePyin(stream);
      recordPhaseRef.current = "recording";
      setIsRecording(true);
    } catch {
      recordPhaseRef.current = "idle";
      setRecordError("Microphone access is required to record.");
    }
  };

  const fetchCoachFeedback = async (
    pitch: PitchAnalysisResult,
    rhythm: RhythmAnalysisResult,
    dynamics: DynamicsAnalysisResult
  ) => {
    setLoadingCoach(true);
    try {
      let choirIdValue: string | null = null;
      let memberIdValue: string | null = null;
      try {
        choirIdValue = await getChoirId();
        memberIdValue = await getMemberId();
      } catch {
        /* Coach still works without a persisted choir / member. */
      }
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pieceTitle: "Star Spangled Banner (Measure 1-2)",
          voicePart: VOICE_LABELS[voicePart],
          tempo,
          pitchAnalysis: pitch,
          rhythmAnalysis: rhythm,
          dynamicsAnalysis: dynamics,
          choirId: choirIdValue,
          memberId: memberIdValue,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.feedback) {
        setCoachFeedback("Unable to reach the vocal coach. Please try again.");
        return;
      }
      setCoachFeedback(data.feedback);
      setCoachSessionId(data.sessionId ?? null);
      setCoachFeatures(data.features ?? null);
      setGoldExamples(data.goldExamples ?? []);

      if (data.sessionId) {
        await fetch("/api/journal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId: memberIdValue,
            sessionId: data.sessionId,
            pitchScore: pitch.accuracy,
            rhythmScore: rhythm.rhythmScore,
          }),
        });
      }
    } catch {
      setCoachFeedback("Unable to reach the vocal coach. Please try again.");
    } finally {
      setLoadingCoach(false);
    }
  };

  const getChoirId = useCallback(async () => {
    const res = await fetch("/api/choir");
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const id = data?.choir?.id ?? null;
    setChoirId(id);
    return id;
  }, []);

  const getMemberId = useCallback(async () => {
    const meRes = await fetch("/api/auth/me");
    const meData = await meRes.json().catch(() => null);
    if (meData?.member?.id) {
      setMemberId(meData.member.id);
      return meData.member.id;
    }
    const res = await fetch("/api/choir");
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const id =
      data?.choir?.members?.find(
        (m: { email: string }) => m.email === "demo@hamelostudio.local"
      )?.id ?? null;
    setMemberId(id);
    return id;
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Practice Room</h1>
        <p className="mt-2 text-gray-400">
          Intelligent pitch, rhythm, and dynamics analysis with AI vocal guidance
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <Music className="h-4 w-4 text-gray-400" />
          <span className="text-sm text-gray-400">Voice part:</span>
          <select
            value={voicePart}
            onChange={(e) => setVoicePart(e.target.value as VoicePart)}
            className="rounded-lg border border-stage-border bg-stage-card px-3 py-1.5 text-sm text-white"
          >
            {VOICE_PARTS.map((p) => (
              <option key={p} value={p}>
                {VOICE_LABELS[p]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={metronomeOn ? "primary" : "secondary"}
            size="sm"
            onClick={toggleMetronome}
          >
            <Timer className="h-4 w-4" />
            Metronome
          </Button>
          <div className="flex items-center rounded-lg border border-stage-border bg-stage-card">
            <button
              type="button"
              aria-label="Decrease tempo"
              disabled={tempo <= MIN_TEMPO}
              onClick={() => adjustTempo(-TEMPO_STEP)}
              className="flex h-8 w-8 items-center justify-center text-gray-300 transition-colors hover:bg-stage-border hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-300"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <div className="flex min-w-[5.25rem] items-center justify-center gap-1 px-1">
              <input
                type="text"
                inputMode="numeric"
                aria-label="Metronome tempo"
                value={tempoInput}
                onChange={(e) => handleTempoInputChange(e.target.value)}
                onBlur={handleTempoInputBlur}
                onKeyDown={handleTempoInputKeyDown}
                className="w-10 bg-transparent text-center text-sm font-medium tabular-nums text-white outline-none"
              />
              <span className="text-sm font-medium text-gray-400">BPM</span>
            </div>
            <button
              type="button"
              aria-label="Increase tempo"
              disabled={tempo >= MAX_TEMPO}
              onClick={() => adjustTempo(TEMPO_STEP)}
              className="flex h-8 w-8 items-center justify-center text-gray-300 transition-colors hover:bg-stage-border hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-300"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid items-stretch gap-6 lg:grid-cols-2">
        <Card
          title="Live Pitch Monitor"
          description="Real-time intonation feedback"
          className="h-full"
        >
          <PitchVisualizer
            frequency={frequency}
            clarity={clarity}
            targetNote={partNotes[0]?.pitch}
          />
          <div className="mt-4 flex gap-3">
            <Button
              variant={isMonitoring ? "danger" : "primary"}
              onClick={toggleMonitor}
              disabled={isRecording || countdown !== null || savingGraph}
            >
              <Mic className="h-4 w-4" />
              {isMonitoring ? "Stop Monitor" : "Start Monitor"}
            </Button>
            <Button
              variant={isRecording || countdown !== null ? "danger" : "secondary"}
              onClick={handleRecord}
              disabled={savingGraph}
            >
              {countdown !== null ? (
                <>Cancel</>
              ) : isRecording ? (
                <>
                  <Square className="h-4 w-4" /> Stop Recording
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" /> Record Passage
                </>
              )}
            </Button>
          </div>
          {countdown !== null && (
            <p className="mt-3 text-sm text-choir-300">
              Get ready… recording starts after 1
            </p>
          )}
          {isRecording && (
            <p className="mt-3 animate-pulse-soft text-sm text-red-400">
              Recording… pitch is scored only while a note is written
            </p>
          )}
          {savingGraph && (
            <p className="mt-3 text-sm text-gray-400">Saving pYIN graph…</p>
          )}
          {recordError && (
            <p className="mt-3 text-sm text-red-400">{recordError}</p>
          )}
          <PracticePyinGraph
            voicePart={voicePart}
            notes={partNotes}
            tempo={tempo}
            songDuration={demoDuration}
            recording={isRecording}
            recordingStartedAt={recordStartedAt}
            countdown={countdown}
            userFrames={userF0}
            saved={graphSaved}
            sessionId={recordSession}
          />
        </Card>

        <div className="grid gap-6 lg:grid-rows-2">
          <Card title="Hear your demo" className="h-full">
            <div className="mb-4 flex items-center gap-3">
              <Button onClick={toggleDemoPlayback} size="sm">
                {demoPlaying ? (
                  <>
                    <Square className="h-4 w-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Play
                  </>
                )}
              </Button>
              <div className="min-w-0 flex-1">
                <input
                  type="range"
                  min={0}
                  max={demoDuration || 1}
                  step={0.01}
                  value={Math.min(demoProgress, demoDuration || 1)}
                  aria-label="Song progress"
                  onPointerDown={() => {
                    scrubbingRef.current = true;
                  }}
                  onChange={(e) => setDemoProgress(Number(e.target.value))}
                  onPointerUp={(e) => {
                    scrubbingRef.current = false;
                    void handleDemoSeek(Number(e.currentTarget.value));
                  }}
                  onPointerCancel={() => {
                    scrubbingRef.current = false;
                  }}
                  onKeyUp={(e) => {
                    void handleDemoSeek(Number(e.currentTarget.value));
                  }}
                  className="h-4 w-full cursor-pointer accent-choir-500"
                />
                <div className="mt-1 flex justify-between text-[10px] tabular-nums text-gray-500">
                  <span>{formatPlaybackTime(demoProgress)}</span>
                  <span>{formatPlaybackTime(demoDuration)}</span>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              {VOICE_PARTS.map((part) => (
                <div
                  key={part}
                  className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.75rem] items-start gap-3"
                >
                  <label
                    htmlFor={`demo-volume-${part}`}
                    className="pt-0.5 text-sm text-gray-300"
                  >
                    {VOICE_LABELS[part]}
                  </label>
                  <div>
                    <input
                      id={`demo-volume-${part}`}
                      type="range"
                      min="0"
                      max="100"
                      step="20"
                      value={partVolumes[part]}
                      onChange={(e) => changePartVolume(part, Number(e.target.value))}
                      aria-label={`${VOICE_LABELS[part]} volume`}
                      className="h-4 w-full cursor-pointer accent-choir-500"
                    />
                    <div className="flex justify-between text-[9px] leading-none text-gray-500">
                      {[0, 20, 40, 60, 80, 100].map((tick) => (
                        <span key={tick}>{tick}</span>
                      ))}
                    </div>
                  </div>
                  <span className="pt-0.5 text-right text-xs tabular-nums text-gray-400">
                    {partVolumes[part]}%
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card
            title="Your Score"
            description="Star Spangled Banner (Measure 1-2)"
            className="h-full"
          >
            {pitchResult ? (
              <div className="space-y-6">
                <div className="flex justify-around">
                  <div className="relative">
                    <ScoreRing
                      value={pitchResult.accuracy}
                      label="Pitch"
                      color="#a78bfa"
                    />
                  </div>
                  <div className="relative">
                    <ScoreRing
                      value={rhythmResult?.rhythmScore ?? 0}
                      label="Rhythm"
                      color="#60a5fa"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div className="rounded-lg bg-stage-dark/50 p-3">
                    <p className="text-xs text-gray-400">Avg deviation</p>
                    <p className="text-lg font-semibold text-white">
                      {pitchResult.avgCentsDeviation.toFixed(0)}¢
                    </p>
                  </div>
                  <div className="rounded-lg bg-stage-dark/50 p-3">
                    <p className="text-xs text-gray-400">Stability</p>
                    <p className="text-lg font-semibold text-white">
                      {formatPercent(pitchResult.stability)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-stage-dark/50 p-3">
                    <p className="text-xs text-gray-400">Dynamic range</p>
                    <p className="text-lg font-semibold text-white">
                      {dynamicsResult ? `${dynamicsResult.dynamicRangeDb.toFixed(0)} dB` : "—"}
                    </p>
                  </div>
                  <div className="rounded-lg bg-stage-dark/50 p-3">
                    <p className="text-xs text-gray-400">Peak intensity</p>
                    <p className="text-lg font-semibold text-white">
                      {dynamicsResult ? `${dynamicsResult.peakDb.toFixed(0)} dB` : "—"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-48 items-center justify-center text-gray-500">
                Record a passage to see your analysis
              </div>
            )}
          </Card>
        </div>
      </div>

      {pitchResult && pitchResult.patterns.length > 0 && (
        <Card title="Pattern Recognition" className="mt-6">
          <div className="space-y-3">
            {pitchResult.patterns.map((p, i) => (
              <div
                key={i}
                className="rounded-lg border border-stage-border bg-stage-dark/50 p-4"
              >
                <div className="flex items-center gap-2">
                  {p.severity === "low" ? (
                    <span
                      aria-label="low severity"
                      className="inline-block rounded bg-yellow-500/20 px-2 py-0.5 text-xs font-bold text-yellow-300"
                    >
                      low
                    </span>
                  ) : (
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${
                        p.severity === "high"
                          ? "bg-red-500/20 text-red-400"
                          : "bg-amber-500/20 text-amber-400"
                      }`}
                    >
                      {p.severity}
                    </span>
                  )}
                  <span className="inline-block rounded bg-stage-border/50 px-2 py-0.5 text-xs font-bold text-white">
                    {p.type.replace(/_/g, " ")}
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold text-gray-100">
                  {p.description}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {dynamicsResult && (
        <Card
          title="Dynamics & Expression"
          description="Detected from RMS intensity — not score-relative accuracy"
          className="mt-6"
        >
          {dynamicsResult.events.length > 0 ? (
            <div className="space-y-3">
              {dynamicsResult.events.map((event, i) => (
                <div
                  key={`${event.type}-${event.startTime}-${i}`}
                  className="rounded-lg border border-stage-border bg-stage-dark/50 p-4"
                >
                  <div className="flex items-center gap-2">
                    {event.severity === "low" ? (
                      <span
                        aria-label="low severity"
                        className="inline-block rounded bg-yellow-500/20 px-2 py-0.5 text-xs font-bold text-yellow-300"
                      >
                        low
                      </span>
                    ) : (
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${
                          event.severity === "high"
                            ? "bg-red-500/20 text-red-400"
                            : "bg-amber-500/20 text-amber-400"
                        }`}
                      >
                        {event.severity}
                      </span>
                    )}
                    <span className="inline-block rounded bg-stage-border/50 px-2 py-0.5 text-xs font-bold text-white">
                      {event.type}
                    </span>
                    <span className="text-xs text-gray-400">
                      {event.deltaDb.toFixed(0)} dB
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-gray-100">
                    {event.description}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-300">
              {dynamicsResult.dynamicRangeDb < 4
                ? "No accent, crescendo, or decrescendo detected — loudness stayed fairly even."
                : "Loudness varied, but no clear accent spike or sustained crescendo/decrescendo was classified."}
            </p>
          )}
        </Card>
      )}

      {rhythmResult && rhythmResult.issues.length > 0 && (
        <Card title="Rhythm & Timing" className="mt-6">
          <div className="space-y-3">
            {rhythmResult.issues.map((issue, i) => (
              <div
                key={i}
                className="rounded-lg border border-stage-border bg-stage-dark/50 p-4"
              >
                <p className="text-sm text-gray-300">{issue.description}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card
        title="AI Vocal Coach"
        description="Personalized conductor-style guidance"
        className="mt-6"
      >
        {loadingCoach ? (
          <div className="flex items-center gap-3 text-gray-400">
            <Sparkles className="h-5 w-5 animate-pulse text-choir-400" />
            Preparing your feedback…
          </div>
        ) : coachFeedback ? (
          <CoachFeedbackPanel
            feedback={coachFeedback}
            sessionId={coachSessionId}
            memberId={memberId}
            choirId={choirId}
            features={coachFeatures}
            goldExamples={goldExamples}
          />
        ) : (
          <p className="text-gray-500">
            Complete a recording to receive personalized rehearsal guidance from your AI
            vocal coach.
          </p>
        )}
      </Card>
    </div>
  );
}
