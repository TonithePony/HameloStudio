export interface KnowledgeDoc {
  id: string;
  title: string;
  tags: string[];
  text: string;
}

export const COACH_KNOWLEDGE: KnowledgeDoc[] = [
  {
    id: "score-ssb-lyrics",
    title: "Star-Spangled Banner, mm. 1–2 — lyrics",
    tags: ["star", "spangled", "banner", "lyrics", "piece"],
    text: "Excerpt (mm. 1–2): pickup “O say” into “can you see, by the dawn’s early light.” Keep the text forward; do not punch every syllable. The thought is one question, not four separate words.",
  },
  {
    id: "score-ssb-soprano",
    title: "Soprano line — intervals",
    tags: ["soprano", "interval", "octave", "arpeggio", "c5", "g4"],
    text: "Soprano mm. 1–2: G4–E4 (pickup), then C4–E4–G4–C5. The C4 to C5 span is an octave across the tonic arpeggio. The last note (C5, two beats) is the landing — tune the G4 that precedes it so the fourth G4–C5 does not sharpen.",
  },
  {
    id: "score-ssb-alto",
    title: "Alto line — intervals",
    tags: ["alto", "interval", "e4"],
    text: "Alto mm. 1–2: G4–E4 pickup, then C4–E4–E4–E4. The line stays on E4 for the last two notes. Do not let the repeated E’s drift sharp; they are the same pitch, not a rise.",
  },
  {
    id: "score-ssb-tenor",
    title: "Tenor line — intervals",
    tags: ["tenor", "interval", "octave", "c4"],
    text: "Tenor mm. 1–2: G3–E3 pickup, then C3–C4–D4–C4. The C3 to C4 octave is the main leap. Land C4 in the center; D4 is a neighbor, not a new key center.",
  },
  {
    id: "score-ssb-bass",
    title: "Bass line — intervals",
    tags: ["bass", "interval", "octave", "a3"],
    text: "Bass mm. 1–2: G3–E3 pickup, then C3–C4–B3–A3. After the octave C3–C4, the line walks down B3–A3. Keep the descent in tune; do not flatten the A3 as the phrase ends.",
  },
  {
    id: "tip-ascent-flat",
    title: "Flat on ascending intervals",
    tags: ["flat_ascending", "flat", "ascent", "leap", "interval"],
    text: "If the ascent is flat: hear the destination pitch before you leave the lower note. Support the leap with breath, not throat. Hum the upper pitch, then sing the interval slowly on a vowel.",
  },
  {
    id: "tip-sustain-sharp",
    title: "Sharp on sustained tones",
    tags: ["sharp_sustained", "sharp", "sustain", "held"],
    text: "If sustained tones drift sharp: lessen press at the glottis, keep the jaw easy, and spin the breath. Practice the long note on a lip trill, then on the vowel, watching that the pitch does not climb as the air thins.",
  },
  {
    id: "tip-general-flat",
    title: "Overall flat intonation",
    tags: ["general_flat", "flat", "posture"],
    text: "Overall flat singing often follows shallow breath or a collapsed sternum. Stand tall, inhale low, and tune to a drone on the tonic before the phrase.",
  },
  {
    id: "tip-general-sharp",
    title: "Overall sharp intonation",
    tags: ["general_sharp", "sharp"],
    text: "Overall sharp singing often comes from pushing. Lighten the onset, drop the jaw slightly, and think “ease” on the brightest vowels.",
  },
  {
    id: "tip-early",
    title: "Early entrances",
    tags: ["early", "entrance", "rhythm"],
    text: "Early attacks: count the silent beats in the body. Breathe on the beat before the entrance, not on the entrance itself. Clap the pickup, then add pitch.",
  },
  {
    id: "tip-late",
    title: "Late attacks",
    tags: ["late", "entrance", "rhythm"],
    text: "Late attacks: anticipate the beat. The breath finishes before the note; the consonant is on time, the vowel sits on the pulse.",
  },
  {
    id: "tip-tempo",
    title: "Tempo stability",
    tags: ["tempo_drift", "instability", "metronome"],
    text: "If tempo drifts: take the phrase at half tempo with a metronome, then at written speed. Feel the larger beat, not each subdivision.",
  },
  {
    id: "tip-dynamics",
    title: "Crescendo and decrescendo",
    tags: ["crescendo", "decrescendo", "accent", "dynamics"],
    text: "Shape the phrase: grow through the arpeggio, do not accent every note. Accents belong on the grammatical stress (“say,” “see,” “dawn”), not on every attack. Taper the last long note without losing pitch center.",
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
}

export function retrieveCoachKnowledge(query: {
  pieceTitle?: string;
  voicePart?: string;
  patternTypes?: string[];
  rhythmIssueTypes?: string[];
  dynamicsTypes?: string[];
  limit?: number;
}): KnowledgeDoc[] {
  const bag = [
    query.pieceTitle ?? "",
    query.voicePart ?? "",
    ...(query.patternTypes ?? []),
    ...(query.rhythmIssueTypes ?? []),
    ...(query.dynamicsTypes ?? []),
  ]
    .join(" ")
    .toLowerCase();
  const qTokens = new Set(tokenize(bag));

  const scored = COACH_KNOWLEDGE.map((doc) => {
    let score = 0;
    for (const tag of doc.tags) {
      if (bag.includes(tag.toLowerCase())) score += 3;
    }
    for (const token of tokenize(`${doc.title} ${doc.text}`)) {
      if (qTokens.has(token)) score += 1;
    }
    if ((query.voicePart ?? "").toLowerCase() && doc.id.includes(query.voicePart!.toLowerCase())) {
      score += 5;
    }
    if ((query.pieceTitle ?? "").toLowerCase().includes("spangled") && doc.id.startsWith("score-ssb")) {
      score += 2;
    }
    return { doc, score };
  })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);

  const limit = query.limit ?? 5;
  const picked = scored.slice(0, limit).map((row) => row.doc);
  if (picked.length === 0) {
    return COACH_KNOWLEDGE.filter((d) => d.id === "score-ssb-lyrics" || d.id === "tip-dynamics").slice(0, 2);
  }
  return picked;
}
