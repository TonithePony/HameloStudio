/**
 * Dump synthetic (or live DB) rehearsal sessions to CSV for paper plots.
 *
 *   npx tsx prisma/export-sessions-csv.ts
 *   npx tsx prisma/export-sessions-csv.ts --from-db
 */
import { writeFileSync } from "fs";
import { join } from "path";
import { PrismaClient } from "@prisma/client";
import { syntheticSessionsToCsv } from "./synthetic-choir";

const OUT = join(process.cwd(), "../paper/figures/synthetic_sessions.csv");

function csvEscape(value: string | number | boolean | null): string {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

async function fromDb() {
  const prisma = new PrismaClient();
  try {
    const sessions = await prisma.rehearsalSession.findMany({
      orderBy: [{ createdAt: "asc" }],
    });
    const members = await prisma.member.findMany();
    const byId = new Map(members.map((m) => [m.id, m]));
    const weekBySession = new Map<string, number>();
    const grouped = new Map<string, typeof sessions>();
    for (const session of sessions) {
      const key = session.memberId ?? session.id;
      const list = grouped.get(key) ?? [];
      list.push(session);
      grouped.set(key, list);
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      list.forEach((session, weekIndex) => weekBySession.set(session.id, weekIndex));
    }
    const now = Date.now();
    const headers = [
      "synthetic",
      "memberName",
      "email",
      "voicePart",
      "weekIndex",
      "daysAgo",
      "sessionId",
      "createdAt",
      "title",
      "pitchScore",
      "rhythmScore",
      "patternTypes",
      "patternDescriptions",
    ];
    const lines = [headers.join(",")];
    for (const session of sessions) {
      const member = session.memberId ? byId.get(session.memberId) : undefined;
      let patternTypes = "";
      let patternDescriptions = "";
      if (session.patterns) {
        try {
          const parsed = JSON.parse(session.patterns) as Array<{ type?: string; description?: string }>;
          patternTypes = parsed.map((p) => p.type ?? "").join("|");
          patternDescriptions = parsed.map((p) => p.description ?? "").join(" || ");
        } catch {
          /* ignore */
        }
      }
      const synthetic = (session.title ?? "").includes("SYNTHETIC") || (session.coachFeedback ?? "").includes("SYNTHETIC");
      const daysAgo = Math.round((now - session.createdAt.getTime()) / 86_400_000);
      lines.push(
        [
          csvEscape(synthetic),
          csvEscape(member?.name ?? ""),
          csvEscape(member?.email ?? ""),
          csvEscape(member?.voicePart ?? ""),
          csvEscape(weekBySession.get(session.id) ?? 0),
          csvEscape(daysAgo),
          csvEscape(session.id),
          csvEscape(session.createdAt.toISOString()),
          csvEscape(session.title),
          csvEscape(session.pitchScore),
          csvEscape(session.rhythmScore),
          csvEscape(patternTypes),
          csvEscape(patternDescriptions),
        ].join(",")
      );
    }
    writeFileSync(OUT, `${lines.join("\n")}\n`);
    console.log(`Wrote ${sessions.length} DB rows to ${OUT}`);
  } finally {
    await prisma.$disconnect();
  }
}

function fromModule() {
  writeFileSync(OUT, syntheticSessionsToCsv());
  console.log(`Wrote authored synthetic rows to ${OUT}`);
}

if (process.argv.includes("--from-db")) {
  fromDb().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  fromModule();
}
