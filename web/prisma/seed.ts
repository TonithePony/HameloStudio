/**
 * SYNTHETIC seed. Not a user study. Scores and patterns are authored for the
 * dashboard and paper figures, not computed from recordings.
 */
import { writeFileSync } from "fs";
import { join } from "path";
import { PrismaClient } from "@prisma/client";
import { DEMO_SCORE } from "../src/lib/score-data";
import {
  SYNTHETIC_LABEL,
  SYNTHETIC_MEMBERS,
  WEEK_DAYS_AGO,
  patternsFromKeys,
  syntheticSessionsToCsv,
} from "./synthetic-choir";

const prisma = new PrismaClient();

function csvOutPath() {
  return join(process.cwd(), "../paper/figures/synthetic_sessions.csv");
}

async function main() {
  await prisma.coachFeedbackRating.deleteMany();
  await prisma.journalEntry.deleteMany();
  await prisma.recording.deleteMany();
  await prisma.rehearsalSession.deleteMany();
  await prisma.note.deleteMany();
  await prisma.piece.deleteMany();
  await prisma.member.deleteMany();
  await prisma.choir.deleteMany();

  const choir = await prisma.choir.create({
    data: { name: "Monta Vista High School Choir (synthetic demo)" },
  });

  const members = await Promise.all(
    SYNTHETIC_MEMBERS.map((m) =>
      prisma.member.create({
        data: {
          name: m.name,
          email: m.email,
          voicePart: m.voicePart,
          choirId: choir.id,
        },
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

  let sessionCount = 0;
  for (const spec of SYNTHETIC_MEMBERS) {
    const member = members.find((m) => m.email === spec.email)!;
    for (let weekIndex = 0; weekIndex < spec.sessions.length; weekIndex++) {
      const take = spec.sessions[weekIndex];
      const date = new Date();
      date.setDate(date.getDate() - WEEK_DAYS_AGO[weekIndex]);
      const patterns = patternsFromKeys(take.patternKeys);

      const session = await prisma.rehearsalSession.create({
        data: {
          choirId: choir.id,
          pieceId: piece.id,
          memberId: member.id,
          title: `[SYNTHETIC] Star Spangled Banner (Measure 1-2)`,
          pitchScore: take.pitch,
          rhythmScore: take.rhythm,
          coachFeedback: `${SYNTHETIC_LABEL}. Authored illustration for dashboard and Results figures.`,
          patterns: JSON.stringify(patterns),
          createdAt: date,
        },
      });
      sessionCount += 1;

      if (spec.email === "demo@hamelostudio.local" && WEEK_DAYS_AGO[weekIndex] === 0) {
        await prisma.journalEntry.create({
          data: {
            memberId: member.id,
            sessionId: session.id,
            summary:
              "Today's rehearsal showed good progress. Interval accuracy improved by 18.1% compared with last week's rehearsal.",
            highlights: JSON.stringify([
              "Interval accuracy improved by 18.1% compared with last week's rehearsal.",
              "You entered confidently throughout the second phrase for the first time.",
            ]),
            pitchDelta: (0.85 - 0.72) / 0.72,
            rhythmDelta: 0.08,
          },
        });
      }
    }
  }

  const csvPath = csvOutPath();
  writeFileSync(csvPath, syntheticSessionsToCsv());

  console.log("SYNTHETIC seed complete (not a user study):", {
    choir: choir.name,
    members: members.length,
    sessions: sessionCount,
    csv: csvPath,
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
