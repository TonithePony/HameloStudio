/**
 * SYNTHETIC choir rehearsal rows for dashboard/paper demos.
 * Not a user study. Not recorded audio. Values are authored for illustration.
 */

export const SYNTHETIC_LABEL = "SYNTHETIC SEED — not a live recording";

export const PATTERN_LIBRARY: Record<
  string,
  { type: string; severity: "low" | "medium" | "high"; description: string }
> = {
  flat_ascending: {
    type: "flat_ascending",
    severity: "medium",
    description:
      "You tend to sing flat during ascending intervals. Try hearing the destination note before singing the leap.",
  },
  sharp_sustained: {
    type: "sharp_sustained",
    severity: "medium",
    description:
      "Pitch drifts sharp during sustained phrases. Focus on steady breath support throughout longer notes.",
  },
  general_flat: {
    type: "general_flat",
    severity: "low",
    description:
      "Overall intonation runs slightly flat. Check your posture and ensure adequate breath support.",
  },
  general_sharp: {
    type: "general_sharp",
    severity: "low",
    description:
      "Overall intonation runs slightly sharp. Relax your jaw and avoid pushing the sound.",
  },
  early: {
    type: "early",
    severity: "medium",
    description:
      "Several notes start before the beat. Count silently before entering and feel the pulse in your body.",
  },
  late: {
    type: "late",
    severity: "medium",
    description:
      "Delayed attacks detected. Anticipate the beat slightly and breathe earlier before phrase beginnings.",
  },
  tempo_drift: {
    type: "tempo_drift",
    severity: "medium",
    description:
      "Tempo fluctuates during longer phrases. Practice with a metronome at a slower tempo first.",
  },
};

/** Six weekly rehearsals, oldest first. daysAgo: 35 … 0. */
export const WEEK_DAYS_AGO = [35, 28, 21, 14, 7, 0] as const;

export interface SyntheticSessionSpec {
  pitch: number;
  rhythm: number;
  patternKeys: string[];
}

export interface SyntheticMemberSpec {
  name: string;
  email: string;
  voicePart: "SOPRANO" | "ALTO" | "TENOR" | "BASS";
  sessions: SyntheticSessionSpec[];
}

export const SYNTHETIC_MEMBERS: SyntheticMemberSpec[] = [
  {
    name: "Emma C",
    email: "emma@demo.local",
    voicePart: "SOPRANO",
    sessions: [
      { pitch: 0.61, rhythm: 0.58, patternKeys: ["flat_ascending", "early"] },
      { pitch: 0.66, rhythm: 0.63, patternKeys: ["flat_ascending"] },
      { pitch: 0.7, rhythm: 0.67, patternKeys: ["flat_ascending"] },
      { pitch: 0.74, rhythm: 0.71, patternKeys: ["flat_ascending"] },
      { pitch: 0.79, rhythm: 0.75, patternKeys: [] },
      { pitch: 0.83, rhythm: 0.8, patternKeys: [] },
    ],
  },
  {
    name: "Sophia M",
    email: "sophia@demo.local",
    voicePart: "SOPRANO",
    sessions: [
      { pitch: 0.7, rhythm: 0.72, patternKeys: ["sharp_sustained"] },
      { pitch: 0.73, rhythm: 0.74, patternKeys: ["sharp_sustained"] },
      { pitch: 0.76, rhythm: 0.77, patternKeys: ["sharp_sustained"] },
      { pitch: 0.8, rhythm: 0.8, patternKeys: ["sharp_sustained"] },
      { pitch: 0.84, rhythm: 0.83, patternKeys: ["sharp_sustained"] },
      { pitch: 0.88, rhythm: 0.86, patternKeys: [] },
    ],
  },
  {
    name: "Demo Hamelo Studio",
    email: "demo@hamelostudio.local",
    voicePart: "SOPRANO",
    sessions: [
      { pitch: 0.64, rhythm: 0.6, patternKeys: ["flat_ascending", "general_flat"] },
      { pitch: 0.68, rhythm: 0.64, patternKeys: ["flat_ascending"] },
      { pitch: 0.7, rhythm: 0.66, patternKeys: ["flat_ascending"] },
      { pitch: 0.72, rhythm: 0.68, patternKeys: ["flat_ascending"] },
      { pitch: 0.78, rhythm: 0.74, patternKeys: [] },
      { pitch: 0.85, rhythm: 0.82, patternKeys: [] },
    ],
  },
  {
    name: "Olivia P",
    email: "olivia@demo.local",
    voicePart: "ALTO",
    sessions: [
      { pitch: 0.65, rhythm: 0.55, patternKeys: ["early", "late"] },
      { pitch: 0.68, rhythm: 0.6, patternKeys: ["early"] },
      { pitch: 0.72, rhythm: 0.64, patternKeys: ["early"] },
      { pitch: 0.75, rhythm: 0.69, patternKeys: ["late"] },
      { pitch: 0.78, rhythm: 0.73, patternKeys: [] },
      { pitch: 0.81, rhythm: 0.78, patternKeys: [] },
    ],
  },
  {
    name: "Maya R",
    email: "maya@demo.local",
    voicePart: "ALTO",
    sessions: [
      { pitch: 0.67, rhythm: 0.66, patternKeys: ["general_sharp"] },
      { pitch: 0.7, rhythm: 0.69, patternKeys: ["general_sharp"] },
      { pitch: 0.73, rhythm: 0.72, patternKeys: ["general_sharp"] },
      { pitch: 0.77, rhythm: 0.76, patternKeys: [] },
      { pitch: 0.8, rhythm: 0.79, patternKeys: [] },
      { pitch: 0.84, rhythm: 0.83, patternKeys: [] },
    ],
  },
  {
    name: "James B",
    email: "james@demo.local",
    voicePart: "TENOR",
    sessions: [
      { pitch: 0.58, rhythm: 0.62, patternKeys: ["flat_ascending"] },
      { pitch: 0.63, rhythm: 0.66, patternKeys: ["flat_ascending"] },
      { pitch: 0.67, rhythm: 0.7, patternKeys: ["flat_ascending"] },
      { pitch: 0.71, rhythm: 0.73, patternKeys: ["flat_ascending"] },
      { pitch: 0.76, rhythm: 0.77, patternKeys: [] },
      { pitch: 0.8, rhythm: 0.81, patternKeys: [] },
    ],
  },
  {
    name: "Aiden K",
    email: "aiden@demo.local",
    voicePart: "TENOR",
    sessions: [
      { pitch: 0.63, rhythm: 0.59, patternKeys: ["late", "tempo_drift"] },
      { pitch: 0.66, rhythm: 0.63, patternKeys: ["late"] },
      { pitch: 0.7, rhythm: 0.68, patternKeys: ["late"] },
      { pitch: 0.74, rhythm: 0.72, patternKeys: ["tempo_drift"] },
      { pitch: 0.77, rhythm: 0.76, patternKeys: [] },
      { pitch: 0.81, rhythm: 0.8, patternKeys: [] },
    ],
  },
  {
    name: "Marcus D",
    email: "marcus@demo.local",
    voicePart: "BASS",
    sessions: [
      { pitch: 0.6, rhythm: 0.64, patternKeys: ["general_flat"] },
      { pitch: 0.64, rhythm: 0.67, patternKeys: ["general_flat"] },
      { pitch: 0.68, rhythm: 0.71, patternKeys: ["general_flat"] },
      { pitch: 0.72, rhythm: 0.74, patternKeys: ["general_flat"] },
      { pitch: 0.75, rhythm: 0.78, patternKeys: [] },
      { pitch: 0.79, rhythm: 0.82, patternKeys: [] },
    ],
  },
  {
    name: "Luis F",
    email: "luis@demo.local",
    voicePart: "BASS",
    sessions: [
      { pitch: 0.69, rhythm: 0.7, patternKeys: ["sharp_sustained"] },
      { pitch: 0.72, rhythm: 0.73, patternKeys: ["sharp_sustained"] },
      { pitch: 0.75, rhythm: 0.76, patternKeys: [] },
      { pitch: 0.78, rhythm: 0.79, patternKeys: [] },
      { pitch: 0.81, rhythm: 0.82, patternKeys: [] },
      { pitch: 0.84, rhythm: 0.85, patternKeys: [] },
    ],
  },
];

export function patternsFromKeys(keys: string[]) {
  return keys.map((key) => {
    const row = PATTERN_LIBRARY[key];
    if (!row) throw new Error(`Unknown synthetic pattern key: ${key}`);
    return row;
  });
}

export function flattenSyntheticSessions() {
  return SYNTHETIC_MEMBERS.flatMap((member) =>
    member.sessions.map((session, weekIndex) => ({
      synthetic: true,
      memberName: member.name,
      email: member.email,
      voicePart: member.voicePart,
      weekIndex,
      daysAgo: WEEK_DAYS_AGO[weekIndex],
      pitchScore: session.pitch,
      rhythmScore: session.rhythm,
      patternTypes: session.patternKeys.join("|"),
      patternDescriptions: patternsFromKeys(session.patternKeys)
        .map((p) => p.description)
        .join(" || "),
    }))
  );
}

function csvEscape(value: string | number | boolean): string {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function syntheticSessionsToCsv(): string {
  const rows = flattenSyntheticSessions();
  const headers = [
    "synthetic",
    "memberName",
    "email",
    "voicePart",
    "weekIndex",
    "daysAgo",
    "pitchScore",
    "rhythmScore",
    "patternTypes",
    "patternDescriptions",
  ];
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h as keyof typeof row])).join(","));
  }
  return `${lines.join("\n")}\n`;
}
