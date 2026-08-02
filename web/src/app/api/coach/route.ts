import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateAICoachFeedback } from "@/lib/ai-coach";
import type { PitchAnalysisResult } from "@/lib/pitch-analysis";
import type { RhythmAnalysisResult } from "@/lib/rhythm-analysis";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      pieceTitle,
      voicePart,
      pitchAnalysis,
      rhythmAnalysis,
      measure,
      memberId,
      choirId,
      pieceId,
    } = body;

    const feedback = await generateAICoachFeedback({
      pieceTitle,
      voicePart,
      pitchAnalysis: pitchAnalysis as PitchAnalysisResult,
      rhythmAnalysis: rhythmAnalysis as RhythmAnalysisResult,
      measure,
    });

    let session = null;
    if (choirId) {
      session = await prisma.rehearsalSession.create({
        data: {
          choirId,
          pieceId: pieceId || null,
          memberId: memberId || null,
          title: pieceTitle || "Practice Session",
          pitchScore: pitchAnalysis?.accuracy ?? null,
          rhythmScore: rhythmAnalysis?.rhythmScore ?? null,
          pitchAnalysis: pitchAnalysis ? JSON.stringify(pitchAnalysis) : null,
          rhythmAnalysis: rhythmAnalysis ? JSON.stringify(rhythmAnalysis) : null,
          coachFeedback: feedback,
          patterns: pitchAnalysis?.patterns
            ? JSON.stringify(pitchAnalysis.patterns)
            : null,
        },
      });
    }

    return NextResponse.json({ feedback, sessionId: session?.id });
  } catch (error) {
    console.error("Coach API error:", error);
    return NextResponse.json({ error: "Failed to generate feedback" }, { status: 500 });
  }
}
