import type { DynamicsAnalysisResult } from "./dynamics-analysis";
import type { PitchAnalysisResult } from "./pitch-analysis";
import type { RhythmAnalysisResult } from "./rhythm-analysis";
import { formatRelativePercent, relativeScoreDelta } from "./utils";
import {
  buildCoachFeatures,
  type CoachFeaturePayload,
  type SessionHistoryItem,
} from "./coach-features";
import { GOLD_CONDUCTOR_EXAMPLES } from "./coach-gold-examples";
import {
  retrieveCoachKnowledge,
  type KnowledgeDoc,
} from "./coach-knowledge";

export const COACH_JSON_TEMPERATURE = 0.3;
export const COACH_PROSE_TEMPERATURE = 0.2;
const COACH_MODEL = "gpt-4o-mini";

export interface CoachContext {
  pieceTitle?: string;
  voicePart?: string;
  tempo?: number;
  pitchAnalysis?: PitchAnalysisResult;
  rhythmAnalysis?: RhythmAnalysisResult;
  dynamicsAnalysis?: DynamicsAnalysisResult;
  measure?: number;
  history?: SessionHistoryItem[];
}

export interface CoachPlan {
  focus: string;
  why: string;
  exercise: string;
  avgCentsDeviation: number;
  offPitchPercent: number;
  offPitchCount: number;
  offPitchPerSecond: number;
  accuracyPercent: number;
  earlyEntrances: number;
  lateEntrances: number;
  historyNote: string;
  ragIdsUsed: string[];
}

export interface CoachGeneration {
  feedback: string;
  plan: CoachPlan;
  features: CoachFeaturePayload;
  retrieved: KnowledgeDoc[];
  goldExamples: typeof GOLD_CONDUCTOR_EXAMPLES;
  usedLlm: boolean;
}

function repeatingHistoryNote(features: CoachFeaturePayload): string {
  const pastTypes = features.history.flatMap((item) =>
    item.patterns.map((p) => p.type).filter(Boolean)
  ) as string[];
  const currentTypes = features.pitch.patterns.map((p) => p.type);
  const repeats = [...new Set(currentTypes.filter((t) => pastTypes.includes(t)))];
  if (repeats.length === 0) return "";
  return `This matches earlier sessions: ${repeats.join(", ").replace(/_/g, " ")}.`;
}

export function buildRuleBasedPlan(features: CoachFeaturePayload): CoachPlan {
  const pitch = features.pitch;
  const topPattern = pitch.patterns[0];
  let focus = "Keep the line centered and in time.";
  let why = `Pitch accuracy ${pitch.accuracyPercent}% with a mean deviation of ${pitch.avgCentsDeviation}¢.`;
  let exercise =
    "Sing the phrase slowly with a tonic drone, then return to rehearsal tempo.";

  if (topPattern?.type === "flat_ascending") {
    focus = "Hear the top of each rising interval before you leave the lower note.";
    exercise =
      "Hum the destination pitch, then sing the leap at half tempo, pausing until it matches.";
  } else if (topPattern?.type === "sharp_sustained") {
    focus = "Keep sustained tones from climbing.";
    exercise =
      "Sing the long notes on a lip trill, then on the vowel, stopping if the pitch rises.";
  } else if (topPattern?.type === "general_flat") {
    focus = "Raise the overall pitch center with breath, not press.";
    exercise = "Tune to a tonic drone, then sing the phrase on a hum.";
  } else if (topPattern?.type === "general_sharp") {
    focus = "Ease the onset so the line does not sit sharp.";
    exercise = "Repeat the phrase with a softer onset and a slightly dropped jaw.";
  } else if ((features.rhythm?.earlyEntrances ?? 0) > 2) {
    focus = "Place the pickup on the pulse, not ahead of it.";
    exercise = "Count a silent bar, breathe on the last beat, speak the pickup, then add pitch.";
  } else if ((features.rhythm?.lateEntrances ?? 0) > 2) {
    focus = "Land the vowel on the beat.";
    exercise = "Clap the rhythm, then sing on “da,” putting the consonant slightly early.";
  } else if (pitch.accuracyPercent >= 85) {
    focus = "Keep this ease and add phrase shape.";
    exercise = "Add a small crescendo through the arpeggio and a taper on the last note.";
  }

  if (topPattern) {
    why = `${why} Pattern: ${topPattern.type.replace(/_/g, " ")} (${topPattern.severity}). ${pitch.offPitchPercent}% of voiced frames were off-pitch (${pitch.offPitchCount} of ${pitch.frameCount}; ${pitch.offPitchPerSecond}/s).`;
  } else {
    why = `${why} ${pitch.offPitchPercent}% of voiced frames were off-pitch (${pitch.offPitchCount} of ${pitch.frameCount}; ${pitch.offPitchPerSecond}/s).`;
  }

  return {
    focus,
    why,
    exercise,
    avgCentsDeviation: pitch.avgCentsDeviation,
    offPitchPercent: pitch.offPitchPercent,
    offPitchCount: pitch.offPitchCount,
    offPitchPerSecond: pitch.offPitchPerSecond,
    accuracyPercent: pitch.accuracyPercent,
    earlyEntrances: features.rhythm?.earlyEntrances ?? 0,
    lateEntrances: features.rhythm?.lateEntrances ?? 0,
    historyNote: repeatingHistoryNote(features),
    ragIdsUsed: [],
  };
}

function numbersBlock(plan: CoachPlan): string {
  return [
    `Mean deviation: ${plan.avgCentsDeviation}¢.`,
    `Off-pitch: ${plan.offPitchPercent}% of voiced frames (${plan.offPitchCount} frames, ${plan.offPitchPerSecond} per second).`,
    `Pitch accuracy: ${plan.accuracyPercent}%.`,
    `Early onsets: ${plan.earlyEntrances}; late onsets: ${plan.lateEntrances}.`,
  ].join(" ");
}

export function renderCoachProse(
  plan: CoachPlan,
  retrieved: KnowledgeDoc[]
): string {
  const quoted = retrieved
    .filter((doc) => plan.ragIdsUsed.includes(doc.id) || plan.ragIdsUsed.length === 0)
    .slice(0, 3)
    .map((doc) => `${doc.title}: ${doc.text}`);

  const parts = [
    `Focus\n${plan.focus}`,
    `Why\n${plan.why}\n\n${numbersBlock(plan)}`,
    `Exercise\n${plan.exercise}`,
  ];
  if (plan.historyNote) {
    parts.push(`Since last time\n${plan.historyNote}`);
  }
  if (quoted.length > 0) {
    parts.push(`From the score and rehearsal notes\n${quoted.join("\n\n")}`);
  }
  return parts.join("\n\n");
}

function groundingPass(prose: string, plan: CoachPlan): string {
  const needed = [
    String(plan.avgCentsDeviation),
    String(plan.offPitchPercent),
    String(plan.offPitchCount),
  ];
  const missing = needed.some((token) => !prose.includes(token));
  if (!missing) return prose;
  return `${prose}\n\n${numbersBlock(plan)}`;
}

function parsePlan(raw: string, fallback: CoachPlan): CoachPlan {
  try {
    const json = JSON.parse(raw) as Partial<CoachPlan>;
    return {
      focus: String(json.focus ?? fallback.focus),
      why: String(json.why ?? fallback.why),
      exercise: String(json.exercise ?? fallback.exercise),
      avgCentsDeviation: fallback.avgCentsDeviation,
      offPitchPercent: fallback.offPitchPercent,
      offPitchCount: fallback.offPitchCount,
      offPitchPerSecond: fallback.offPitchPerSecond,
      accuracyPercent: fallback.accuracyPercent,
      earlyEntrances: fallback.earlyEntrances,
      lateEntrances: fallback.lateEntrances,
      historyNote: String(json.historyNote ?? fallback.historyNote),
      ragIdsUsed: Array.isArray(json.ragIdsUsed)
        ? json.ragIdsUsed.map(String)
        : fallback.ragIdsUsed,
    };
  } catch {
    return fallback;
  }
}

function compactFeatures(features: CoachFeaturePayload) {
  return {
    pieceTitle: features.pieceTitle,
    voicePart: features.voicePart,
    tempo: features.tempo,
    pitch: {
      accuracyPercent: features.pitch.accuracyPercent,
      avgCentsDeviation: features.pitch.avgCentsDeviation,
      stability: features.pitch.stability,
      frameCount: features.pitch.frameCount,
      offPitchCount: features.pitch.offPitchCount,
      offPitchPercent: features.pitch.offPitchPercent,
      offPitchPerSecond: features.pitch.offPitchPerSecond,
      durationSeconds: features.pitch.durationSeconds,
      correctCentsWindow: features.pitch.correctCentsWindow,
      patterns: features.pitch.patterns.map((p) => ({
        type: p.type,
        severity: p.severity,
        measureRange: p.measureRange ?? null,
      })),
      centsOverTime: features.pitch.centsOverTime,
      offPitchMeasures: features.pitch.offPitchMeasures,
    },
    rhythm: features.rhythm,
    dynamics: features.dynamics
      ? {
          dynamicRangeDb: features.dynamics.dynamicRangeDb,
          techniques: features.dynamics.techniques.map((t) => ({
            type: t.type,
            severity: t.severity,
            deltaDb: t.deltaDb,
          })),
        }
      : null,
    history: features.history.map((h) => ({
      date: h.date,
      pitchScore: h.pitchScore,
      rhythmScore: h.rhythmScore,
      patterns: h.patterns.map((p) => ({ type: p.type, severity: p.severity })),
    })),
  };
}

export function generateRuleBasedFeedback(ctx: CoachContext): string {
  const features = buildCoachFeatures(ctx);
  const retrieved = retrieveCoachKnowledge({
    pieceTitle: features.pieceTitle,
    voicePart: features.voicePart,
    patternTypes: features.pitch.patterns.map((p) => p.type),
    rhythmIssueTypes: features.rhythm?.issues.map((i) => i.type),
    dynamicsTypes: features.dynamics?.techniques.map((t) => t.type),
  });
  const plan = buildRuleBasedPlan(features);
  plan.ragIdsUsed = retrieved.map((d) => d.id).slice(0, 3);
  return renderCoachProse(plan, retrieved);
}

export async function generateAICoachFeedback(
  ctx: CoachContext
): Promise<CoachGeneration> {
  const features = buildCoachFeatures(ctx);
  const retrieved = retrieveCoachKnowledge({
    pieceTitle: features.pieceTitle,
    voicePart: features.voicePart,
    patternTypes: features.pitch.patterns.map((p) => p.type),
    rhythmIssueTypes: features.rhythm?.issues.map((i) => i.type),
    dynamicsTypes: features.dynamics?.techniques.map((t) => t.type),
  });
  const fallback = buildRuleBasedPlan(features);
  fallback.ragIdsUsed = retrieved.map((d) => d.id).slice(0, 3);

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return {
      feedback: renderCoachProse(fallback, retrieved),
      plan: fallback,
      features,
      retrieved,
      goldExamples: GOLD_CONDUCTOR_EXAMPLES,
      usedLlm: false,
    };
  }

  try {
    const OpenAI = (await import("openai")).default;
    const openai = new OpenAI({ apiKey });

    const jsonSystem = `You are a choir conductor planner. Reply with JSON only, no markdown.
Schema:
{
  "focus": string,
  "why": string,
  "exercise": string,
  "historyNote": string,
  "ragIdsUsed": string[]
}
Rules:
- Copy the evaluation numbers from FEATURES. Do not invent counts, cents, percents, pitches, or lyrics.
- In "why", mention avgCentsDeviation, offPitchPercent, and offPitchCount.
- ragIdsUsed must be ids from RETRIEVED_KNOWLEDGE only. If nothing fits, use [].
- You may use GOLD_EXAMPLES only as style. Do not copy a gold example that does not match FEATURES.
- Never mention AI, models, or algorithms.
- If HISTORY shows the same pattern type as today, say so in historyNote (e.g. sharps on sustains again).`;

    const jsonUser = JSON.stringify({
      FEATURES: compactFeatures(features),
      RETRIEVED_KNOWLEDGE: retrieved.map((d) => ({ id: d.id, title: d.title, text: d.text })),
      GOLD_EXAMPLES: GOLD_CONDUCTOR_EXAMPLES.map((g) => ({
        situation: g.situation,
        features: g.features,
        feedback: g.feedback,
      })),
    });

    const jsonResponse = await openai.chat.completions.create({
      model: COACH_MODEL,
      temperature: COACH_JSON_TEMPERATURE,
      max_tokens: 500,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: jsonSystem },
        { role: "user", content: jsonUser },
      ],
    });

    const plan = parsePlan(jsonResponse.choices[0]?.message?.content ?? "", fallback);
    plan.ragIdsUsed = plan.ragIdsUsed.filter((id) =>
      retrieved.some((doc) => doc.id === id)
    );
    const draft = renderCoachProse(plan, retrieved);

    const proseSystem = `You are the same choir conductor. Rewrite DRAFT into warm rehearsal prose.
Keep the structure Focus / Why / Exercise (and Since last time if present).
You must keep every number from DRAFT unchanged (cents, percents, counts, per-second rate).
You may only add musical advice that already appears in DRAFT or in RETRIEVED_KNOWLEDGE.
Do not add new pitches, lyrics, or statistics. Do not mention AI.`;

    const proseResponse = await openai.chat.completions.create({
      model: COACH_MODEL,
      temperature: COACH_PROSE_TEMPERATURE,
      max_tokens: 550,
      messages: [
        { role: "system", content: proseSystem },
        {
          role: "user",
          content: JSON.stringify({
            DRAFT: draft,
            RETRIEVED_KNOWLEDGE: retrieved
              .filter((d) => plan.ragIdsUsed.includes(d.id))
              .map((d) => ({ id: d.id, text: d.text })),
          }),
        },
      ],
    });

    const polished = proseResponse.choices[0]?.message?.content?.trim();
    const feedback = groundingPass(polished || draft, plan);

    return {
      feedback,
      plan,
      features,
      retrieved,
      goldExamples: GOLD_CONDUCTOR_EXAMPLES,
      usedLlm: true,
    };
  } catch {
    return {
      feedback: renderCoachProse(fallback, retrieved),
      plan: fallback,
      features,
      retrieved,
      goldExamples: GOLD_CONDUCTOR_EXAMPLES,
      usedLlm: false,
    };
  }
}

export function generateJournalSummary(
  current: { pitch: number; rhythm: number },
  previous?: { pitch: number; rhythm: number }
): { summary: string; highlights: string[] } {
  const highlights: string[] = [];

  if (previous) {
    const pitchDelta = relativeScoreDelta(current.pitch, previous.pitch);
    const rhythmDelta = current.rhythm - previous.rhythm;

    if (pitchDelta != null && pitchDelta > 0.05) {
      highlights.push(
        `Interval accuracy improved by ${formatRelativePercent(pitchDelta)} compared with last week's rehearsal.`
      );
    }
    if (rhythmDelta > 0.05) {
      highlights.push(
        `Rhythmic consistency improved by ${Math.round(rhythmDelta * 100)}% — your internal pulse is strengthening.`
      );
    }
    if (pitchDelta != null && pitchDelta < -0.05) {
      highlights.push(
        "Intonation was challenging today — that's normal when tackling new repertoire. Keep listening and adjusting."
      );
    }
  }

  if (current.pitch > 0.85) {
    highlights.push("You sang with confident intonation throughout most of the piece.");
  }
  if (current.rhythm > 0.85) {
    highlights.push("Your rhythm was steady and reliable — the ensemble would trust your entrance.");
  }
  if (current.pitch > 0.7 && current.rhythm > 0.7) {
    highlights.push("You entered confidently and contributed musically to the whole.");
  }

  if (highlights.length === 0) {
    highlights.push("Every rehearsal builds your musicianship. Consistency matters more than perfection.");
    highlights.push("You showed up to practice — that dedication is the foundation of growth.");
  }

  const summary =
    highlights.length >= 2
      ? `Today's rehearsal showed meaningful progress. ${highlights[0]} ${highlights[1]}`
      : highlights[0];

  return { summary, highlights };
}
