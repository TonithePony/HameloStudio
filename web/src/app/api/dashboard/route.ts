import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const choir = await prisma.choir.findFirst({
    include: {
      members: true,
      pieces: { include: { notes: true } },
      sessions: {
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });

  if (!choir) {
    return NextResponse.json({ analytics: null });
  }

  const sessions = choir.sessions.filter((s) => s.pitchScore !== null);
  const bySection: Record<string, { pitch: number[]; rhythm: number[] }> = {
    SOPRANO: { pitch: [], rhythm: [] },
    ALTO: { pitch: [], rhythm: [] },
    TENOR: { pitch: [], rhythm: [] },
    BASS: { pitch: [], rhythm: [] },
  };

  for (const member of choir.members) {
    const memberSessions = sessions.filter((s) => s.memberId === member.id);
    for (const s of memberSessions) {
      if (s.pitchScore != null) bySection[member.voicePart].pitch.push(s.pitchScore);
      if (s.rhythmScore != null) bySection[member.voicePart].rhythm.push(s.rhythmScore);
    }
  }

  const sectionStats = Object.entries(bySection).map(([part, data]) => ({
    part,
    avgPitch: data.pitch.length
      ? data.pitch.reduce((a, b) => a + b, 0) / data.pitch.length
      : 0,
    avgRhythm: data.rhythm.length
      ? data.rhythm.reduce((a, b) => a + b, 0) / data.rhythm.length
      : 0,
    sessionCount: Math.max(data.pitch.length, data.rhythm.length),
  }));

  const progressOverTime = sessions
    .slice(0, 10)
    .reverse()
    .map((s) => ({
      date: s.createdAt.toISOString().split("T")[0],
      pitch: s.pitchScore ?? 0,
      rhythm: s.rhythmScore ?? 0,
      title: s.title,
    }));

  const allPatterns: string[] = [];
  for (const s of sessions) {
    if (s.patterns) {
      try {
        const p = JSON.parse(s.patterns);
        p.forEach((pat: { description: string }) => allPatterns.push(pat.description));
      } catch { /* ignore */ }
    }
  }

  const patternCounts = allPatterns.reduce(
    (acc, desc) => {
      const key = desc.slice(0, 40);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const commonErrors = Object.entries(patternCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([desc, count]) => ({ description: desc, count }));

  return NextResponse.json({
    analytics: {
      choirName: choir.name,
      memberCount: choir.members.length,
      totalSessions: sessions.length,
      sectionStats,
      progressOverTime,
      commonErrors,
      difficultPassages: [
        { measure: "27", issue: "Interval leap — pitch tends flat", section: "SOPRANO" },
        { measure: "14–16", issue: "Syncopated rhythm — early entrances", section: "ALTO" },
        { measure: "32", issue: "Sustained phrase — breath support", section: "TENOR" },
      ],
    },
  });
}
