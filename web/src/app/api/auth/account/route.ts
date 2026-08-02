import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clearSession, getCurrentMember } from "@/lib/auth";

export async function DELETE() {
  try {
    const current = await getCurrentMember();
    if (!current) {
      return NextResponse.json({ error: "Please log in first." }, { status: 401 });
    }

    await prisma.$transaction([
      prisma.recording.deleteMany({ where: { memberId: current.id } }),
      prisma.journalEntry.deleteMany({ where: { memberId: current.id } }),
      prisma.rehearsalSession.deleteMany({ where: { memberId: current.id } }),
      prisma.member.delete({ where: { id: current.id } }),
    ]);

    await clearSession();

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to delete account." }, { status: 500 });
  }
}
