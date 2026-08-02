import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(request: NextRequest) {
  try {
    const { sessionId, memberId, voicePart, audioBase64, offsetMs } = await request.json();

    const recording = await prisma.recording.create({
      data: {
        sessionId,
        memberId,
        voicePart,
        audioData: audioBase64 || null,
        offsetMs: offsetMs ?? 0,
      },
    });

    const allRecordings = await prisma.recording.findMany({
      where: { sessionId },
      include: { member: true },
    });

    return NextResponse.json({
      recording,
      ensemble: allRecordings.map((r) => ({
        id: r.id,
        member: r.member.name,
        voicePart: r.voicePart,
        offsetMs: r.offsetMs,
      })),
    });
  } catch (error) {
    console.error("Virtual choir API error:", error);
    return NextResponse.json({ error: "Failed to save recording" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const sessionId = request.nextUrl.searchParams.get("sessionId");
  if (!sessionId) {
    return NextResponse.json({ error: "sessionId required" }, { status: 400 });
  }

  const recordings = await prisma.recording.findMany({
    where: { sessionId },
    include: { member: true },
  });

  return NextResponse.json({ recordings });
}
