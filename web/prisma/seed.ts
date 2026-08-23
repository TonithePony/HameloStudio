import { PrismaClient } from "@prisma/client";
import { DEMO_SCORE } from "../src/lib/score-data";

const prisma = new PrismaClient();

async function main() {
  await prisma.journalEntry.deleteMany(); 
  await prisma.recording.deleteMany();
  await prisma.rehearsalSession.deleteMany();
  await prisma.note.deleteMany();
  await prisma.piece.deleteMany();
  await prisma.member.deleteMany();
  await prisma.choir.deleteMany();

  const choir = await prisma.choir.create({
    data: { name: "Monta Vista High School Choir" },
  });

  const members = await Promise.all(
    [
      { name: "Emma C", voicePart: "SOPRANO" as const, email: "emma@demo.local" },
      { name: "Sophia M", voicePart: "SOPRANO" as const, email: "sophia@demo.local" },
      { name: "Olivia P", voicePart: "ALTO" as const, email: "olivia@demo.local" },
      { name: "James B", voicePart: "TENOR" as const, email: "james@demo.local" },
      { name: "Marcus D", voicePart: "BASS" as const, email: "marcus@demo.local" },
      { name: "Demo Hamelo Studio", voicePart: "SOPRANO" as const, email: "demo@hamelostudio.local" },
    ].map((m) =>
      prisma.member.create({
        data: { ...m, choirId: choir.id },
      })
    )
  );

  const piece = await prisma.piece.create({
    data: {
      title: "Star Spangled Banner (Measure 1-2)",
      composer: "Traditional / Arr. Demo",
      choirId: choir.id,
      tempo: 100,
      timeSignature: "4/4",
      keySignature: "G",
    },
  });

  await prisma.note.createMany({
    data: DEMO_SCORE.map((n) => ({
      pieceId: piece.id,
      voicePart: n.voicePart,
      pitch: n.pitch,
      startBeat: n.startBeat,
      duration: n.duration,
      measure: n.measure,
    })),
  });

  const demoMember = members.find((m) => m.email === "demo@hamelostudio.local")!;

  const sessions = [
    { pitch: 0.72, rhythm: 0.68, daysAgo: 14 },
    { pitch: 0.78, rhythm: 0.74, daysAgo: 7 },
    { pitch: 0.85, rhythm: 0.82, daysAgo: 0 },
  ];

  for (const s of sessions) {
    const date = new Date();
    date.setDate(date.getDate() - s.daysAgo);

    const session = await prisma.rehearsalSession.create({
      data: {
        choirId: choir.id,
        pieceId: piece.id,
        memberId: demoMember.id,
        title: "Star Spangled Banner (Measure 1-2)",
        pitchScore: s.pitch,
        rhythmScore: s.rhythm,
        coachFeedback:
          "Your intonation is improving steadily. Focus on breath support during sustained phrases.",
        createdAt: date,
      },
    });

    if (s.daysAgo === 0) {
      await prisma.journalEntry.create({
        data: {
          memberId: demoMember.id,
          sessionId: session.id,
          summary:
            "Today's rehearsal showed good progress. Interval accuracy improved by 18% compared with last week's rehearsal.",
          highlights: JSON.stringify([
            "Interval accuracy improved by 18% compared with last week's rehearsal.",
            "You entered confidently throughout the second phrase for the first time.",
          ]),
          pitchDelta: 0.07,
          rhythmDelta: 0.08,
        },
      });
    }
  }

  console.log("Seed complete:", { choir: choir.name, members: members.length });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
