export interface GoldFeedbackExample {
  id: string;
  situation: string;
  features: {
    accuracyPercent: number;
    avgCentsDeviation: number;
    offPitchPercent: number;
    pattern?: string;
    earlyEntrances?: number;
    lateEntrances?: number;
  };
  feedback: {
    focus: string;
    why: string;
    exercise: string;
  };
}

/** Teacher-written stand-ins stored in code for in-context learning. Not a training set. */
export const GOLD_CONDUCTOR_EXAMPLES: GoldFeedbackExample[] = [
  {
    id: "gold-1",
    situation: "Soprano, sharp on the long C",
    features: {
      accuracyPercent: 71,
      avgCentsDeviation: 34,
      offPitchPercent: 29,
      pattern: "sharp_sustained",
    },
    feedback: {
      focus: "Keep the last long note from climbing.",
      why: "Mean deviation was 34¢, and 29% of voiced frames sat sharp on the sustain. The arpeggio arrived, then the held C drifted sharp.",
      exercise: "Sing the last four notes on a lip trill, then on “oo,” stopping if the pitch rises more than a whisper of cents.",
    },
  },
  {
    id: "gold-2",
    situation: "Ascending arpeggio lands flat",
    features: {
      accuracyPercent: 64,
      avgCentsDeviation: 41,
      offPitchPercent: 38,
      pattern: "flat_ascending",
    },
    feedback: {
      focus: "Hear the top of the arpeggio before you leave the tonic.",
      why: "Accuracy was 64% with 41¢ mean deviation; 38% of frames were off-pitch, mostly as the line rose. Flat ascents usually mean the ear is still on the lower note.",
      exercise: "Play or hum the destination pitch, then sing the leap C–E–G–C at half tempo, pausing on each pitch until it matches.",
    },
  },
  {
    id: "gold-3",
    situation: "Early pickup",
    features: {
      accuracyPercent: 82,
      avgCentsDeviation: 18,
      offPitchPercent: 12,
      earlyEntrances: 4,
    },
    feedback: {
      focus: "Place the pickup on the breath, not ahead of the beat.",
      why: "Intonation is serviceable (18¢ mean deviation, 12% off-pitch) but four early onsets pulled “O say” before the pulse.",
      exercise: "Count two silent bars, breathe on beat 4, speak the pickup in rhythm, then add pitch.",
    },
  },
  {
    id: "gold-4",
    situation: "Late consonants",
    features: {
      accuracyPercent: 79,
      avgCentsDeviation: 22,
      offPitchPercent: 16,
      lateEntrances: 5,
    },
    feedback: {
      focus: "Get the vowel on the beat; the consonant is the preparation.",
      why: "Five late attacks; mean deviation 22¢. The pitch is close, but the text is arriving after the pulse.",
      exercise: "Clap the rhythm of mm. 1–2, then sing on “da,” landing each “d” slightly early so the vowel is on time.",
    },
  },
  {
    id: "gold-5",
    situation: "Steady, in-tune take",
    features: {
      accuracyPercent: 91,
      avgCentsDeviation: 12,
      offPitchPercent: 6,
    },
    feedback: {
      focus: "Keep this ease and add a little phrase shape.",
      why: "91% in tune, 12¢ mean deviation, only 6% of frames off-pitch. The line is centered; now let it grow through “can you see.”",
      exercise: "Repeat the phrase with a small crescendo into the last note, then a taper, without changing the pitch center you just found.",
    },
  },
  {
    id: "gold-6",
    situation: "Repeated pitch wanders",
    features: {
      accuracyPercent: 74,
      avgCentsDeviation: 27,
      offPitchPercent: 24,
      pattern: "sharp_sustained",
    },
    feedback: {
      focus: "Treat repeated notes as one long pitch, not a new start each time.",
      why: "Mean deviation 27¢ with 24% off-pitch on repeated tones. Each re-attack is nudging sharp.",
      exercise: "Tie the repeated notes into one slur on a hum, then reintroduce the text without punching each syllable.",
    },
  },
  {
    id: "gold-7",
    situation: "Octave leap (tenor/bass C3–C4)",
    features: {
      accuracyPercent: 68,
      avgCentsDeviation: 36,
      offPitchPercent: 33,
      pattern: "flat_ascending",
    },
    feedback: {
      focus: "Tune the octave as two places on the same pitch class.",
      why: "The C3–C4 leap is under-sung (36¢ mean deviation, 33% off-pitch). Octaves flatten when the upper note is reached with throat instead of space.",
      exercise: "Sing C3, then C4 on “vaw,” matching them to a piano C, then put the leap back in the phrase at half tempo.",
    },
  },
  {
    id: "gold-8",
    situation: "History: sharp sustains again",
    features: {
      accuracyPercent: 76,
      avgCentsDeviation: 31,
      offPitchPercent: 27,
      pattern: "sharp_sustained",
    },
    feedback: {
      focus: "Same habit as last time: the long notes climb.",
      why: "Again the sustain is the problem — 31¢ mean deviation, 27% off-pitch. Last sessions showed sharp_sustained as well, so this is a pattern, not a one-off.",
      exercise: "One drone on the tonic under the last long note, three times, stopping the moment you feel the pitch press sharp.",
    },
  },
];
