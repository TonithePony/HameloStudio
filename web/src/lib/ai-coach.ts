import type { PitchAnalysisResult, PitchPattern } from "./pitch-analysis";
import type { RhythmAnalysisResult } from "./rhythm-analysis";

export interface CoachContext {
  pieceTitle?: string;
  voicePart?: string;
  pitchAnalysis?: PitchAnalysisResult;
  rhythmAnalysis?: RhythmAnalysisResult;
  measure?: number;
}

export function generateRuleBasedFeedback(ctx: CoachContext): string {
  const parts: string[] = [];

  if (ctx.pieceTitle) {
    parts.push(`Rehearsal notes for "${ctx.pieceTitle}"${ctx.voicePart ? ` (${ctx.voicePart} part)` : ""}:`);
  }

  if (ctx.pitchAnalysis) {
    const { accuracy, patterns, stability, avgCentsDeviation } = ctx.pitchAnalysis;
    if (accuracy > 0.85) {
      parts.push(
        "Your intonation is strong today — most intervals land confidently in tune."
      );
    } else if (accuracy > 0.65) {
      parts.push(
        "You're close on most pitches. A few intervals need attention, but the foundation is solid."
      );
    } else {
      parts.push(
        "Focus on intonation today. Slow practice with a reference pitch will help lock in each note."
      );
    }

    if (stability > 0.8) {
      parts.push("Pitch stability is excellent — your sustained tones hold steady.");
    } else if (stability < 0.6) {
      parts.push(
        "Your breath support weakens near the end of longer phrases, causing pitch to waver. Try taking slightly deeper breaths before long sustained notes."
      );
    }

    patterns.forEach((p) => {
      parts.push(p.description);
    });

    if (avgCentsDeviation > 30 && patterns.length === 0) {
      parts.push(
        "Consider using a tuning drone on the key center before beginning — this helps calibrate your ear."
      );
    }
  }

  if (ctx.rhythmAnalysis) {
    const { rhythmScore, issues, tempoStability } = ctx.rhythmAnalysis;
    if (rhythmScore > 0.85) {
      parts.push("Your rhythm is accurate and steady — well done.");
    } else if (rhythmScore > 0.65) {
      parts.push("Rhythm is mostly solid with a few moments that need tightening.");
    } else {
      parts.push("Rhythm needs focused work today. Start at half tempo with a metronome.");
    }

    if (tempoStability > 0.85) {
      parts.push("Tempo remains consistent throughout — this shows good internal pulse.");
    }

    issues.forEach((issue) => {
      parts.push(issue.description);
    });
  }

  if (ctx.measure) {
    parts.push(
      `The passage around measure ${ctx.measure} may benefit from isolated practice — sing it slowly, then gradually increase tempo.`
    );
  }

  if (parts.length === 0) {
    return "Welcome to your rehearsal! Record a passage and I'll provide personalized guidance on pitch, rhythm, and musical expression.";
  }

  return parts.join("\n\n");
}

export async function generateAICoachFeedback(ctx: CoachContext): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return generateRuleBasedFeedback(ctx);
  }

  try {
    const OpenAI = (await import("openai")).default;
    const openai = new OpenAI({ apiKey });

    const systemPrompt = `You are a warm, encouraging choir conductor providing educational feedback to a student singer. 
Your tone is supportive, never judgmental. Focus on growth and specific, actionable advice.
Avoid numerical scores. Speak as a conductor would in rehearsal — concise, musical, inspiring.
Never say AI or algorithm. Refer to musical concepts naturally.`;

    const userContent = JSON.stringify({
      piece: ctx.pieceTitle,
      voicePart: ctx.voicePart,
      pitchAccuracy: ctx.pitchAnalysis?.accuracy,
      pitchPatterns: ctx.pitchAnalysis?.patterns?.map((p: PitchPattern) => p.description),
      pitchStability: ctx.pitchAnalysis?.stability,
      rhythmScore: ctx.rhythmAnalysis?.rhythmScore,
      rhythmIssues: ctx.rhythmAnalysis?.issues?.map((i) => i.description),
      focusMeasure: ctx.measure,
    });

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Provide personalized rehearsal feedback based on this performance data:\n${userContent}`,
        },
      ],
      max_tokens: 400,
      temperature: 0.7,
    });

    return response.choices[0]?.message?.content ?? generateRuleBasedFeedback(ctx);
  } catch {
    return generateRuleBasedFeedback(ctx);
  }
}

export function generateJournalSummary(
  current: { pitch: number; rhythm: number },
  previous?: { pitch: number; rhythm: number }
): { summary: string; highlights: string[] } {
  const highlights: string[] = [];

  if (previous) {
    const pitchDelta = current.pitch - previous.pitch;
    const rhythmDelta = current.rhythm - previous.rhythm;

    if (pitchDelta > 0.05) {
      highlights.push(
        `Interval accuracy improved by ${Math.round(pitchDelta * 100)}% compared with last week's rehearsal.`
      );
    }
    if (rhythmDelta > 0.05) {
      highlights.push(
        `Rhythmic consistency improved by ${Math.round(rhythmDelta * 100)}% — your internal pulse is strengthening.`
      );
    }
    if (pitchDelta < -0.05) {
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
