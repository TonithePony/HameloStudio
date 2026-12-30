import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateAICoachFeedback } from "@/lib/ai-coach";
import type { SessionHistoryItem } from "@/lib/coach-features";
import type { DynamicsAnalysisResult } from "@/lib/dynamics-analysis";
import type { PitchAnalysisResult } from "@/lib/pitch-analysis";
import type { RhythmAnalysisResult } from "@/lib/rhythm-analysis";

function parsePatterns(raw: string | null): SessionHistoryItem["patterns"] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const row = item as { type?: string; severity?: string; description?: string };
      return {
        type: row.type,
        severity: row.severity,
        description: row.description,
      };
    });
  } catch {
    return [];
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      pieceTitle,
      voicePart,
      tempo,
      pitchAnalysis,
      rhythmAnalysis,
      dynamicsAnalysis,
      measure,
      memberId,
      choirId,
      pieceId,
    } = body;

    let history: SessionHistoryItem[] = [];
    if (memberId) {
      try {
        const prior = await prisma.rehearsalSession.findMany({
          where: {
            memberId,
            pitchScore: { not: null },
          },
          orderBy: { createdAt: "desc" },
          take: 3,
          select: {
            createdAt: true,
            title: true,
            pitchScore: true,
            rhythmScore: true,
            patterns: true,
          },
        });
        history = prior.map((session) => ({
          date: session.createdAt.toISOString().slice(0, 10),
          title: session.title,
          pitchScore: session.pitchScore,
          rhythmScore: session.rhythmScore,
          patterns: parsePatterns(session.patterns),
        }));
      } catch (error) {
        console.error("Coach history lookup failed:", error);
      }
    }

    const result = await generateAICoachFeedback({
      pieceTitle,
      voicePart,
      tempo: typeof tempo === "number" ? tempo : 100,
      pitchAnalysis: pitchAnalysis as PitchAnalysisResult,
      rhythmAnalysis: rhythmAnalysis as RhythmAnalysisResult,
      dynamicsAnalysis: dynamicsAnalysis as DynamicsAnalysisResult | undefined,
      measure,
      history,
    });

    let session = null;
    if (choirId) {
      try {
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
            coachFeedback: result.feedback,
            coachFeatures: JSON.stringify(result.features),
            patterns: JSON.stringify([
              ...(pitchAnalysis?.patterns ?? []),
              ...(dynamicsAnalysis?.events ?? []).map(
                (event: { type: string; description: string; severity: string }) => ({
                  type: event.type,
                  description: event.description,
                  severity: event.severity,
                })
              ),
            ]),
          },
        });
      } catch (error) {
        console.error("Coach session save failed:", error);
      }
    }

    return NextResponse.json({
      feedback: result.feedback,
      plan: result.plan,
      features: result.features,
      goldExamples: result.goldExamples,
      retrieved: result.retrieved.map((d) => ({ id: d.id, title: d.title, text: d.text })),
      usedLlm: result.usedLlm,
      sessionId: session?.id,
    });
  } catch (error) {
    console.error("Coach API error:", error);
    return NextResponse.json({ error: "Failed to generate feedback" }, { status: 500 });
  }
}
