import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { generateJournalSummary } from "@/lib/ai-coach";
import { relativeScoreDelta } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const memberId = request.nextUrl.searchParams.get("memberId");
  if (!memberId) {
    return NextResponse.json({ error: "memberId required" }, { status: 400 });
  }

  const entries = await prisma.journalEntry.findMany({
    where: { memberId },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { session: true },
  });

  return NextResponse.json({ entries });
}

export async function POST(request: NextRequest) {
  try {
    const { memberId, sessionId, pitchScore, rhythmScore } = await request.json();

    const currentSession = sessionId
      ? await prisma.rehearsalSession.findUnique({ where: { id: sessionId } })
      : null;

    const baseline = await prisma.rehearsalSession.findFirst({
      where: {
        memberId,
        pitchScore: { not: null },
        ...(currentSession
          ? { createdAt: { lt: currentSession.createdAt } }
          : sessionId
            ? { id: { not: sessionId } }
            : {}),
      },
      orderBy: { createdAt: "asc" },
    });

    const prevScores = baseline
      ? {
          pitch: baseline.pitchScore ?? 0,
          rhythm: baseline.rhythmScore ?? 0,
        }
      : undefined;

    const { summary, highlights } = generateJournalSummary(
      { pitch: pitchScore ?? 0, rhythm: rhythmScore ?? 0 },
      prevScores
    );

    const pitchDelta = prevScores
      ? relativeScoreDelta(pitchScore ?? 0, prevScores.pitch)
      : null;
    const rhythmDelta = prevScores ? (rhythmScore ?? 0) - prevScores.rhythm : null;

    const entry = await prisma.journalEntry.create({
      data: {
        memberId,
        sessionId: sessionId || null,
        summary,
        highlights: JSON.stringify(highlights),
        pitchDelta,
        rhythmDelta,
      },
    });

    return NextResponse.json({ entry, highlights });
  } catch (error) {
    console.error("Journal API error:", error);
    return NextResponse.json({ error: "Failed to create journal entry" }, { status: 500 });
  }
}
