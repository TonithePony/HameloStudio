import { NextRequest, NextResponse } from "next/server";
import { getCurrentMember } from "@/lib/auth";
import { prisma } from "@/lib/db";

const RATINGS = new Set(["thumbs_up", "thumbs_down", "needs_development", "conductor_edit"]);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      sessionId,
      memberId,
      choirId,
      rating,
      conductorEdit,
      userComment,
      featuresJson,
      feedbackText,
    } = body;

    if (!RATINGS.has(rating)) {
      return NextResponse.json({ error: "Invalid rating" }, { status: 400 });
    }

    const member = await getCurrentMember();

    const entry = await prisma.coachFeedbackRating.create({
      data: {
        sessionId: sessionId || null,
        memberId: member?.id || memberId || null,
        choirId: choirId || member?.choirId || null,
        rating,
        conductorEdit: conductorEdit?.trim() ? String(conductorEdit) : null,
        userComment: userComment?.trim() ? String(userComment) : null,
        featuresJson: typeof featuresJson === "string" ? featuresJson : JSON.stringify(featuresJson ?? {}),
        feedbackText: String(feedbackText ?? ""),
      },
    });

    return NextResponse.json({ ok: true, id: entry.id });
  } catch (error) {
    console.error("Coach rating error:", error);
    return NextResponse.json({ error: "Failed to save rating" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }

    try {
      await prisma.coachFeedbackRating.delete({ where: { id } });
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error ? (error as { code: string }).code : "";
      if (code !== "P2025") throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Coach rating delete error:", error);
    return NextResponse.json({ error: "Failed to remove rating" }, { status: 500 });
  }
}
