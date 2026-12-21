#!/usr/bin/env python3
"""Format the acoustic-tabs how-to as a readable PDF."""

from __future__ import annotations

from pathlib import Path

from reportlab.lib.colors import HexColor, black, white
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    PageBreak,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

OUT = Path(__file__).resolve().parent.parent / "Hamelo_Acoustic_Tabs_How_To.pdf"

NAVY = HexColor("#1f4e79")
TERR = HexColor("#b85c38")
TEAL = HexColor("#2a6f6f")
RULE = HexColor("#c8c8c8")
MUTED = HexColor("#444444")
CODE_BG = HexColor("#f4f1ea")
SUM_BG = HexColor("#eef3f8")


def styles():
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "T",
            parent=base["Title"],
            fontName="Times-Bold",
            fontSize=18,
            leading=22,
            textColor=NAVY,
            alignment=TA_CENTER,
            spaceAfter=8,
        ),
        "subtitle": ParagraphStyle(
            "S",
            parent=base["Normal"],
            fontName="Times-Italic",
            fontSize=11.5,
            leading=15,
            alignment=TA_CENTER,
            textColor=MUTED,
            spaceAfter=6,
        ),
        "meta": ParagraphStyle(
            "M",
            parent=base["Normal"],
            fontName="Times-Roman",
            fontSize=10,
            leading=13,
            alignment=TA_CENTER,
            textColor=MUTED,
            spaceAfter=16,
        ),
        "h1": ParagraphStyle(
            "H1",
            parent=base["Heading1"],
            fontName="Times-Bold",
            fontSize=13.5,
            leading=17,
            textColor=NAVY,
            spaceBefore=14,
            spaceAfter=8,
        ),
        "h2": ParagraphStyle(
            "H2",
            parent=base["Heading2"],
            fontName="Times-Bold",
            fontSize=11.5,
            leading=15,
            textColor=black,
            spaceBefore=10,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "B",
            parent=base["Normal"],
            fontName="Times-Roman",
            fontSize=10.5,
            leading=14.2,
            alignment=TA_JUSTIFY,
            spaceAfter=8,
        ),
        "sum": ParagraphStyle(
            "Sum",
            parent=base["Normal"],
            fontName="Times-Italic",
            fontSize=10.5,
            leading=14,
            alignment=TA_JUSTIFY,
            textColor=NAVY,
        ),
        "sumlab": ParagraphStyle(
            "SumLab",
            parent=base["Normal"],
            fontName="Times-Bold",
            fontSize=10,
            leading=13,
            textColor=NAVY,
            spaceAfter=4,
        ),
        "code": ParagraphStyle(
            "C",
            fontName="Courier",
            fontSize=7.4,
            leading=9.6,
            textColor=black,
            leftIndent=0,
        ),
        "caption": ParagraphStyle(
            "Cap",
            parent=base["Normal"],
            fontName="Times-Italic",
            fontSize=8.5,
            leading=11,
            textColor=MUTED,
            spaceBefore=2,
            spaceAfter=10,
        ),
        "cell": ParagraphStyle(
            "Cell",
            parent=base["Normal"],
            fontName="Times-Roman",
            fontSize=9,
            leading=12,
            spaceAfter=0,
        ),
        "cellh": ParagraphStyle(
            "CellH",
            parent=base["Normal"],
            fontName="Times-Bold",
            fontSize=9,
            leading=12,
            textColor=NAVY,
            spaceAfter=0,
        ),
        "file": ParagraphStyle(
            "File",
            parent=base["Normal"],
            fontName="Courier",
            fontSize=8,
            leading=11,
            textColor=MUTED,
            spaceAfter=6,
        ),
    }


def header_footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(RULE)
    canvas.setLineWidth(0.4)
    canvas.line(0.85 * inch, 10.55 * inch, 7.65 * inch, 10.55 * inch)
    canvas.line(0.85 * inch, 0.65 * inch, 7.65 * inch, 0.65 * inch)
    canvas.setFont("Times-Italic", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(0.85 * inch, 10.65 * inch, "Hamelo Studio — Acoustic tabs")
    canvas.drawRightString(7.65 * inch, 10.65 * inch, "How they are built")
    canvas.drawCentredString(4.25 * inch, 0.42 * inch, str(doc.page))
    canvas.restoreState()


def p(S, text):
    return Paragraph(text, S["body"])


def h1(S, text):
    return Paragraph(text, S["h1"])


def h2(S, text):
    return Paragraph(text, S["h2"])


def code_block(S, source: str, caption: str):
    pre = Preformatted(source.rstrip() + "\n", S["code"])
    inner = Table([[pre]], colWidths=[6.3 * inch])
    inner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CODE_BG),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("BOX", (0, 0), (-1, -1), 0.4, RULE),
            ]
        )
    )
    return KeepTogether([inner, Paragraph(caption, S["caption"])])


def summary_box(S, text: str):
    body = [
        Paragraph("Summary", S["sumlab"]),
        Paragraph(text, S["sum"]),
    ]
    tbl = Table([[body]], colWidths=[6.5 * inch])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SUM_BG),
                ("BOX", (0, 0), (-1, -1), 1.0, NAVY),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return KeepTogether([Spacer(1, 4), tbl, Spacer(1, 10)])


def simple_table(S, header: list[str], rows: list[list[str]], widths):
    data = [[Paragraph(c, S["cellh"]) for c in header]]
    for row in rows:
        data.append([Paragraph(c, S["cell"]) for c in row])
    tbl = Table(data, colWidths=widths)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), HexColor("#e8eef4")),
                ("GRID", (0, 0), (-1, -1), 0.3, RULE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, HexColor("#f7f7f7")]),
            ]
        )
    )
    return tbl


def build():
    S = styles()
    doc = SimpleDocTemplate(
        str(OUT),
        pagesize=letter,
        leftMargin=0.85 * inch,
        rightMargin=0.85 * inch,
        topMargin=0.95 * inch,
        bottomMargin=0.85 * inch,
        title="How Hamelo’s Acoustic Tabs Are Built",
        author="Hamelo Studio",
    )
    story = []

    story.append(Spacer(1, 0.35 * inch))
    story.append(Paragraph("How the Acoustic Tabs Are Built", S["title"]))
    story.append(
        Paragraph(
            "A short implementation note covering construction, software,<br/>"
            "reproduction steps, and interactivity.",
            S["subtitle"],
        )
    )
    story.append(
        Paragraph(
            "Hamelo Studio · Virtual Choir · Acoustics lab and Acoustic Visualizer · 21 December 2026",
            S["meta"],
        )
    )
    story.append(HRFlowable(width="100%", thickness=0.8, color=NAVY, spaceAfter=12))
    story.append(
        p(
            S,
            "The two acoustic tabs live on <b>Virtual Choir</b>. "
            "<b>Acoustics lab</b> is a live SATB <i>drone</i> — one chord, Web Audio oscillators, "
            "closed-form beating. <b>Acoustic Visualizer</b> is a <i>take</i> — a synthesized "
            "Star-Spangled Banner excerpt or an uploaded file — with pYIN, a spectrogram, and LPC. "
            "They share the idea of singer sliders and a tuning map, but they do <i>not</i> share "
            "React state: each tab owns its own <font name='Courier'>singers</font> / "
            "<font name='Courier'>tuning</font>. A third tab, Record &amp; mix, is separate and "
            "is not described here.",
        )
    )
    story.append(
        p(
            S,
            "This note answers four questions in order: how the tabs are constructed; which "
            "software to use; how to reproduce them step by step; and how they are made "
            "interactive. Code is copied from the TypeScript product, not from a Python notebook. "
            "Nothing in either tab is a trained network.",
        )
    )

    # ------------------------------------------------------------------
    story.append(h1(S, "1. How the acoustic tabs are constructed"))
    story.append(
        p(
            S,
            "The page is a three-way switch. The default tab is the lab. Only one panel mounts "
            "at a time, so the lab drone and the visualizer player cannot fight for the speakers.",
        )
    )
    story.append(
        code_block(
            S,
            """const [tab, setTab] = useState<"mix" | "acoustics" | "visualizer">("acoustics");

<button type="button" onClick={() => setTab("acoustics")}>
  Acoustics lab
</button>
<button type="button" onClick={() => setTab("visualizer")}>
  Acoustic Visualizer
</button>

{tab === "acoustics" ? <ChoirAcousticsLab /> : null}
{tab === "visualizer" ? <AcousticVisualizer /> : null}""",
            "web/src/app/virtual-choir/page.tsx — tab state and conditional mount.",
        )
    )
    story.append(
        p(
            S,
            "Both tabs start from the same latent: four <font name='Courier'>SingerState</font>s "
            "(part, note, cents, delay, volume, mute) plus a <font name='Courier'>TuningId</font>. "
            "Frequencies are not “the MIDI note.” Equal temperament uses A4 = 440 Hz; just and "
            "Pythagorean hold the bass as 1/1 and retune the others from ratio tables; the cents "
            "slider then multiplies by 2<super>c/1200</super>. Each singer is eight sines with a "
            "1/k tilt and a log-Gaussian bump at 2.8 kHz — a singer’s-formant <i>proxy</i>, not "
            "a fitted vowel.",
        )
    )
    story.append(
        code_block(
            S,
            """export function tunedFrequency(note: string, tuning: TuningId, tonicNote: string): number {
  if (tuning === "equal") return noteToFrequency(note);
  const tonicF = noteToFrequency(tonicNote);
  const delta = Math.round(midiFromNote(note) - midiFromNote(tonicNote));
  const octaves = Math.floor(delta / 12);
  const pc = ((delta % 12) + 12) % 12;
  const table = tuning === "just" ? JUST_RATIO : PYTH_RATIO;
  return tonicF * 2 ** octaves * table[pc];
}

export function soundingFrequency(note, tuning, tonicNote, cents: number): number {
  return tunedFrequency(note, tuning, tonicNote) * 2 ** (cents / 1200);
}

/** Spectral envelope: 1/k rolloff plus a singer's-formant bump near 2.8 kHz. */
export function harmonicAmplitude(k: number, f0: number): number {
  const f = k * f0;
  if (f < 20 || f > 8000) return 0;
  const rolloff = 1 / k;
  const formant = Math.exp(-0.5 * ((Math.log(f) - Math.log(2800)) / 0.5) ** 2);
  return rolloff * (0.5 + 0.85 * formant);
}""",
            "web/src/lib/choir-acoustics.ts — tuning map, cents, and the additive envelope.",
        )
    )

    story.append(h2(S, "Lab construction"))
    story.append(
        p(
            S,
            "<font name='Courier'>ChoirAcousticsLab</font> resolves those sliders once, then "
            "(a) drives a live <font name='Courier'>ChoirAcousticsSynth</font> graph, "
            "(b) evaluates the closed-form mix on a canvas for the waveform, "
            "(c) FFTs a 180 ms buffer for the spectrum, and "
            "(d) lists slow beats |k f<sub>i</sub> − m f<sub>j</sub>| ≤ 18 Hz and interval cents. "
            "The sound is eight <font name='Courier'>OscillatorNode</font>s per part into a "
            "<font name='Courier'>DelayNode</font> (entrance asynchrony) into a master gain.",
        )
    )
    story.append(
        code_block(
            S,
            """async start(singers: SingerState[], tuning: TuningId) {
  this.stop();
  this.ctx = new AudioContext();
  this.master = this.ctx.createGain();
  this.master.gain.value = 0.55;
  this.master.connect(this.ctx.destination);

  for (const singer of singers) {
    const delay = this.ctx.createDelay(0.5);
    const partGain = this.ctx.createGain();
    delay.connect(partGain);
    partGain.connect(this.master);
    const oscs: OscillatorNode[] = [];
    const harms: GainNode[] = [];
    for (let k = 1; k <= HARMONIC_COUNT; k++) {
      const osc = this.ctx.createOscillator();
      const harm = this.ctx.createGain();
      osc.type = "sine";
      osc.connect(harm);
      harm.connect(delay);
      osc.start();
      oscs.push(osc);
      harms.push(harm);
    }
    this.voices.set(singer.part, { oscs, harms, delay, partGain });
  }
  this.update(singers, tuning);
  if (this.ctx.state === "suspended") await this.ctx.resume();
}

update(singers: SingerState[], tuning: TuningId) {
  const resolved = resolveSingers(singers, tuning);
  const now = this.ctx.currentTime;
  for (const singer of resolved) {
    // f_k ← k·f0,  A_k ← harmonicAmplitude(k, f0)·gain,  delay ← τ_i
    osc.frequency.setTargetAtTime(k * f0, now, 0.01);
    harm.gain.setTargetAtTime(amp, now, 0.02);
  }
}""",
            "web/src/lib/choir-acoustics-synth.ts — live additive SATB graph.",
        )
    )
    story.append(
        p(
            S,
            "The same sum is what the waveform plot draws. A late entrance is a time shift τ, "
            "so frequencies can match while the interference pattern still changes.",
        )
    )
    story.append(
        code_block(
            S,
            """/** Instantaneous mix: x(t) = Σ_i Σ_k A_ik sin(2π k f_i (t − τ_i)). */
export function sampleMix(t: number, resolved: ResolvedSinger[]): number {
  let x = 0;
  for (const singer of resolved) {
    if (singer.gain <= 0 || singer.f0 <= 0) continue;
    const tau = t - singer.delaySec;
    if (tau < 0) continue;
    for (let k = 1; k <= HARMONIC_COUNT; k++) {
      const amp = harmonicAmplitude(k, singer.f0);
      if (amp <= 0) continue;
      x += singer.gain * amp * Math.sin(2 * Math.PI * k * singer.f0 * tau);
    }
  }
  return x;
}""",
            "web/src/lib/choir-acoustics.ts — closed-form mix used by the waveform canvas.",
        )
    )

    story.append(h2(S, "Visualizer construction"))
    story.append(
        p(
            S,
            "<font name='Courier'>AcousticVisualizer</font> is a thin shell: it owns sliders and "
            "hands them to <font name='Courier'>BannerExcerpt</font>. That component synthesizes "
            "Star-Spangled Banner mm. 1–2 (beats 3–9 at 100 BPM) under the current sliders, "
            "<i>or</i> replaces that PCM with a decoded upload. Offline it computes an STFT strip "
            "and a pYIN-style F0 track. Online, a <font name='Courier'>requestAnimationFrame</font> "
            "loop pans a 2.2 s window and runs LPC on a 100 ms frame at the playhead.",
        )
    )
    story.append(
        code_block(
            S,
            """const demoMix = useMemo(
  () => synthesizeBanner(deferredSingers, deferredTuning),
  [deferredSingers, deferredTuning]
);
const mix = upload ?? demoMix;

useEffect(() => {
  const timer = window.setTimeout(() => {
    const spec = spectrogramWindow(
      mix.samples, mix.sampleRate, 0, mix.duration, 2048,
      spectrogramHop(mix.samples.length)
    );
    const yin = pyinWindow(
      mix.samples, mix.sampleRate, 0, mix.duration,
      pyinHopSec(mix.duration)
    );
    setAnalysis({ spec, yin, duration: mix.duration });
  }, 20);
  return () => window.clearTimeout(timer);
}, [mix]);""",
            "web/src/components/banner-excerpt.tsx — mix identity, then STFT + pYIN once.",
        )
    )
    story.append(
        p(
            S,
            "LPC is Levinson–Durbin order 24, then |1/A(e<super>jω</super>)|, then F1–F3 peak "
            "assignment and energy in 2.5–3.5 kHz. On a SATB mix those “formants” are "
            "mixture-envelope peaks, not a single vocal tract. A sustained-vowel upload is "
            "the intended scientific input.",
        )
    )
    story.append(
        code_block(
            S,
            """export function analyzeVocalResonance(samples, sampleRate, centerSec, f0, voicing) {
  const raw = extractSegment(samples, sampleRate, centerSec, LPC_SEGMENT_SEC);
  hammingInPlace(raw);
  const emphasized = preemphasize(raw);          // 1 − 0.97 z^{-1}
  const coeffs = lpc(emphasized, LPC_ORDER);     // p = 24, Levinson–Durbin
  const lpcCurve = lpcEnvelope(coeffs, sampleRate, 4000, 4096);
  const formants = assignFormants(localPeaks(lpcCurve, 180, 3900, minDist));
  // singer's formant = peak + energy ratio on 2500–3500 Hz
  return { f0, voicing, note, cents, spectrum, lpc, formants, ... };
}""",
            "web/src/lib/choir-acoustics-dsp.ts — vocal-resonance analyzer at the playhead.",
        )
    )
    story.append(
        summary_box(
            S,
            "The tabs are two UIs on one generative object (SATB additive sources plus tuning "
            "plus cents and delay). The lab renders that object as a live chord and closed-form "
            "beating; the visualizer renders it as a time-varying mix (or an upload) and runs "
            "YIN, STFT, and LPC. Nothing here is a trained network.",
        )
    )

    # ------------------------------------------------------------------
    story.append(h1(S, "2. Which software to use"))
    story.append(
        p(
            S,
            "The product is the browser stack already in <font name='Courier'>web/</font>. "
            "You do <b>not</b> need librosa, numpy, scipy, matplotlib, or soundfile to run the "
            "tabs. Those libraries described the science; Hamelo reimplements it in TypeScript "
            "and the Web Audio API so it can run live in Next.js.",
        )
    )
    story.append(
        simple_table(
            S,
            ["Layer", "What Hamelo actually uses"],
            [
                ["App", "Next.js 15, React 19, TypeScript"],
                ["UI", "Tailwind, canvas 2D, lucide-react"],
                [
                    "Sound",
                    "Web Audio API: AudioContext, OscillatorNode, DelayNode, GainNode, "
                    "AudioBufferSourceNode, decodeAudioData",
                ],
                [
                    "DSP",
                    "In-house: radix-2 FFT; YIN CMND + 20-threshold votes (pYIN observation, "
                    "no HMM); Levinson–Durbin LPC",
                ],
                [
                    "Paper figures only",
                    "Python 3 + matplotlib + numpy (paper/figures/generate_acoustics_figures.py)",
                ],
            ],
            [1.6 * inch, 4.9 * inch],
        )
    )
    story.append(Spacer(1, 8))
    story.append(
        code_block(
            S,
            """"scripts": {
  "dev": "next dev"
},
"dependencies": {
  "next": "^15.2.0",
  "react": "^19.0.0",
  "react-dom": "^19.0.0"
}""",
            "web/package.json — the acoustic tabs have no Python DSP dependency.",
        )
    )
    story.append(
        p(
            S,
            "A browser with Web Audio is required (Chrome, Safari, or Firefox). Playback must "
            "start from a click because <font name='Courier'>AudioContext</font> starts suspended. "
            "For uploads, the browser decoder is the “soundfile”: WAV, MP3, M4A, or audio inside "
            "MP4 / WebM / MOV, mixed to mono at 22 050 Hz and capped at 180 s.",
        )
    )
    story.append(
        p(
            S,
            "If you only wanted a static Python figure of LPC plus a spectrogram, then librosa / "
            "scipy / matplotlib would be enough. That is not how these tabs are built.",
        )
    )
    story.append(
        summary_box(
            S,
            "Code the tabs in TypeScript on Next and React, and do all audio in the Web Audio API "
            "plus canvas. Keep Python for offline paper plots; do not put librosa in the web app.",
        )
    )

    # ------------------------------------------------------------------
    story.append(h1(S, "3. How to reproduce them, step by step"))
    story.append(
        p(
            S,
            "Rebuild in this order. Each step is independently testable. The file map at the "
            "end of this section is the dependency order used in the product.",
        )
    )

    steps = [
        (
            "Step 1 — Note math",
            "Map note names such as C4 to hertz with A4 = 440, cents as 2<super>c/1200</super>, "
            "and the three tuning tables (<font name='Courier'>JUST_RATIO</font>, "
            "<font name='Courier'>PYTH_RATIO</font>) with bass as tonic. That is "
            "<font name='Courier'>noteToFrequency</font> in <font name='Courier'>utils.ts</font> "
            "plus <font name='Courier'>tunedFrequency</font> / "
            "<font name='Courier'>soundingFrequency</font> in "
            "<font name='Courier'>choir-acoustics.ts</font>.",
        ),
        (
            "Step 2 — Additive singer",
            "For each part, sum k = 1…8 of <font name='Courier'>harmonicAmplitude(k, f0) * "
            "sin(2π k f0 (t−τ))</font>. Confirm a single C3 looks like a harmonic series with "
            "extra energy near 2.8 kHz.",
        ),
        (
            "Step 3 — Resolve sliders",
            "<font name='Courier'>resolveSingers</font> turns UI state into "
            "{f0, delaySec, gain}. Mute zeros both f0 and gain. Shift delays so the earliest "
            "singer is at τ = 0 — DelayNode cannot go negative.",
        ),
        (
            "Step 4 — Acoustics lab",
            "Build <font name='Courier'>ChoirAcousticsSynth</font>: 4 parts × 8 sines → delay → "
            "part gain → master. On Play, <font name='Courier'>start()</font>; on every slider "
            "change, <font name='Courier'>update()</font> with "
            "<font name='Courier'>setTargetAtTime</font> so retuning does not click. Draw "
            "<font name='Courier'>sampleMix</font> / <font name='Courier'>sampleSinger</font> "
            "on a canvas; FFT a short <font name='Courier'>mixBuffer</font>; list "
            "<font name='Courier'>beatPairs</font> and <font name='Courier'>intervalTable</font>. "
            "Wire presets (in-tune C major, soprano +12 ¢, tenor +80 ms, just, Pythagorean).",
        ),
        (
            "Step 5 — Demo score to PCM",
            "Put SATB notes in <font name='Courier'>DEMO_SCORE</font>. "
            "<font name='Courier'>synthesizeBanner</font> walks each note, applies the same "
            "<font name='Courier'>soundingFrequency</font> + "
            "<font name='Courier'>harmonicAmplitude</font>, a 12 ms attack, and peak-normalizes "
            "to 0.92. This is what the visualizer plays, not a recording.",
        ),
        (
            "Step 6 — Analysis on that PCM",
            "(a) STFT, N = 2048, hop max(64, n/1800), log-f 80 Hz–3.5 kHz, −64 dB floor. "
            "(b) YIN difference function → CMND → 20 thresholds, vote; voicing = 1 − CMND. "
            "(c) Overlay <font name='Courier'>modelF0At</font> only when the PCM came from the "
            "score. (d) LPC order 24 on 100 ms Hamming + pre-emphasis 0.97; peak-pick F1–F3; "
            "singer’s-formant band 2.5–3.5 kHz.",
        ),
        (
            "Step 7 — Tape window",
            "Pre-paint the spectrogram into an offscreen strip. Each frame blit 2.2 s with the "
            "playhead at 86% from the left so the image scrolls right to left while listening.",
        ),
        (
            "Step 8 — Player and upload",
            "<font name='Courier'>AudioBufferSourceNode.start(0, offset)</font> for Listen; "
            "pointer-capture on the overview waveform for scrub. "
            "<font name='Courier'>decodeAudioData</font> → mono → resample 22050 → cap 180 s. "
            "If an upload is set, hide SATB overlays and disable sliders.",
        ),
        (
            "Step 9 — Page chrome",
            "Tab buttons, <font name='Courier'>\"use client\"</font>, mount lab vs visualizer. "
            "Run <font name='Courier'>cd web &amp;&amp; npm install &amp;&amp; npm run dev</font>, "
            "open /virtual-choir.",
        ),
    ]
    for title, body in steps:
        story.append(h2(S, title))
        story.append(p(S, body))

    story.append(
        code_block(
            S,
            """const resolved = useMemo(() => resolveSingers(singers, tuning), [singers, tuning]);
const beats = useMemo(() => beatPairs(resolved), [resolved]);
const intervals = useMemo(() => intervalTable(resolved), [resolved]);

useEffect(() => {
  if (synthRef.current.playing) synthRef.current.update(singers, tuning);
}, [singers, tuning]);

const togglePlay = async () => {
  if (playing) {
    synthRef.current.stop();
    setPlaying(false);
    return;
  }
  setPlaying(true);
  await synthRef.current.start(singers, tuning);
};""",
            "web/src/components/choir-acoustics-lab.tsx — Step 4: live update on slider change.",
        )
    )
    story.append(
        code_block(
            S,
            """function viewWindow(playhead: number, duration: number): ViewWin {
  const width = Math.min(DISPLAY_WINDOW_SEC, Math.max(0.5, duration));
  let start = playhead - width * PLAYHEAD_FRAC;   // PLAYHEAD_FRAC = 0.86
  let end = start + width;
  if (start < 0) { start = 0; end = Math.min(width, duration); }
  if (end > duration) { end = duration; start = Math.max(0, duration - width); }
  return { start, end, playhead, span: Math.max(1e-6, end - start) };
}""",
            "web/src/components/banner-excerpt.tsx — Step 7: 2.2 s window, playhead near the right edge.",
        )
    )

    story.append(h2(S, "File map"))
    story.append(
        simple_table(
            S,
            ["Concept", "Lab", "Visualizer", "File"],
            [
                ["note ↔ Hz, cents", "yes", "yes", "utils.ts"],
                ["tuning maps, A(k, f0)", "yes", "yes", "choir-acoustics.ts"],
                ["beatPairs, intervalTable", "yes", "no", "choir-acoustics.ts"],
                ["sampleMix / mixBuffer", "yes", "no", "choir-acoustics.ts"],
                ["Web Audio drone graph", "yes", "no", "choir-acoustics-synth.ts"],
                ["DEMO_SCORE, Banner synth", "no", "yes", "score-data.ts, choir-acoustics-dsp.ts"],
                ["YIN CMND + 20-threshold vote", "no", "yes", "dsp.ts pyinFrame"],
                ["STFT strip, turbo, log-f", "no", "yes", "dsp.ts, banner-excerpt.tsx"],
                ["viewWindow 2.2 s / 0.86", "no", "yes", "banner-excerpt.tsx"],
                ["LPC p=24, F1–F3, SF band", "no", "yes", "dsp.ts analyzeVocalResonance"],
                ["decodeAudioData + resample", "no", "yes", "dsp.ts decodeMediaToMix"],
                ["rAF player / scrub", "canvas", "yes", "lab.tsx / banner-excerpt.tsx"],
                ["Tab chrome", "yes", "yes", "virtual-choir/page.tsx"],
            ],
            [2.15 * inch, 0.85 * inch, 1.15 * inch, 2.35 * inch],
        )
    )
    story.append(Spacer(1, 8))
    story.append(
        summary_box(
            S,
            "First get frequencies and the eight-partial singer right, then hang a live oscillator "
            "graph on it for the lab. Then render the score to PCM and attach STFT, YIN, and LPC "
            "plus a scrolling window for the visualizer. Tabs are the last twenty lines, not the first.",
        )
    )

    # ------------------------------------------------------------------
    story.append(h1(S, "4. How to make it interactive"))
    story.append(
        p(
            S,
            "Interactivity is: the latent is React state, and both sound and plots are functions "
            "of that state. In the lab, sliders call <font name='Courier'>patch</font>, which "
            "writes <font name='Courier'>singers</font>; <font name='Courier'>useMemo</font> "
            "recomputes resolved singers, beats, and intervals; a "
            "<font name='Courier'>useEffect</font> calls <font name='Courier'>synth.update</font> "
            "so the drone retunes in about 10–20 ms; a "
            "<font name='Courier'>requestAnimationFrame</font> loop keeps drawing the waveform "
            "so you can see the beat you are hearing.",
        )
    )
    story.append(
        code_block(
            S,
            """const patch = (part: VoicePart, update: Partial<SingerState>) => {
  setSingers((prev) => prev.map((s) => (s.part === part ? { ...s, ...update } : s)));
};""",
            "web/src/components/choir-acoustics-lab.tsx — every slider is an edit to SingerState.",
        )
    )
    story.append(
        p(
            S,
            "Beating is not a psychoacoustic model. The lab enumerates nearby partials and keeps "
            "difference frequencies that fall between 0.2 Hz and 18 Hz — slow enough to hear as "
            "wobble. The just-intonation preset is the same C major chord with a different map "
            "to frequency, which is why the 5·C3 versus 2·E4 beat vanishes.",
        )
    )
    story.append(
        code_block(
            S,
            """export function beatPairs(resolved: ResolvedSinger[], maxHz = 18): BeatPair[] {
  // for every pair of singers, every k, m ≤ 8:
  //   beatHz = |k * f_i − m * f_j|
  // keep 0.2 < beatHz ≤ 18, the six slowest unique pairs
}""",
            "web/src/lib/choir-acoustics.ts — the Beating panel is this list, recomputed on each slider.",
        )
    )
    story.append(
        p(
            S,
            "In the visualizer, the same sliders rebuild the Banner mix. "
            "<font name='Courier'>useDeferredValue</font> stops a drag from resynthesizing on "
            "every pointer sample. Mix identity changes trigger STFT and pYIN once (deferred "
            "20 ms). The animation loop is the live feel: clock → view window → blit strip → "
            "LPC at the playhead → React chips at most every 80 ms.",
        )
    )
    story.append(
        code_block(
            S,
            """useEffect(() => {
  let raf = 0;
  let lastLabel = 0;
  const tick = () => {
    if (player.playing) playheadRef.current = player.current();
    const t = playheadRef.current;
    const view = viewWindow(t, mix.duration);
    drawOverview(...);
    drawPyin(...);
    drawSpec(...);
    const pitch = f0AtTime(analysis.yin, t);
    const vocal = analyzeVocalResonance(
      mix.samples, mix.sampleRate, t, pitch.f0, pitch.voicing
    );
    drawEnv(envRef.current, vocal);
    if (performance.now() - lastLabel > 80) {
      if (player.playing) setGraphAt(t);
      setResonance(vocal);
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}, [peaks, mix.duration, analysis, model, mix]);""",
            "web/src/components/banner-excerpt.tsx — per-frame pan and LPC; heavy STFT is not here.",
        )
    )
    story.append(
        p(
            S,
            "Scrub is pointer-to-time on the full take (<font name='Courier'>seekTo</font>). "
            "Listen starts an <font name='Courier'>AudioBufferSourceNode</font> at that offset. "
            "Upload swaps <font name='Courier'>mix</font> and turns sliders into a no-op "
            "(<font name='Courier'>pointer-events-none</font>), because those sliders cannot "
            "edit someone else’s file. Presets in the lab are one-click writes of the same "
            "state. Always <font name='Courier'>resume()</font> the AudioContext from a user "
            "gesture.",
        )
    )
    story.append(
        p(
            S,
            "Two rules keep interaction cheap. First, smooth Web Audio parameters "
            "(<font name='Courier'>setTargetAtTime</font>) so pitch and delay glide instead of "
            "clicking. Second, do not recompute the spectrogram or pYIN on every animation "
            "frame: hop counts already scale with duration "
            "(about 1800 STFT columns and 350 F0 frames even on a three-minute upload), and "
            "LPC on 100 ms is small enough for rAF.",
        )
    )
    story.append(
        summary_box(
            S,
            "Treat every control as an edit to SingerState, tuning, playhead, or upload, then "
            "let memoized DSP and requestAnimationFrame redraw. Smooth Web Audio parameters so "
            "interaction is continuous; recompute heavy STFT and YIN only when the mix identity "
            "changes. That is what makes the tabs feel like instruments rather than batch plots.",
        )
    )

    story.append(h1(S, "Load-bearing constants"))
    story.append(
        code_block(
            S,
            """HARMONIC_COUNT = 8                 // partials per singer
singer's-formant bump = 2800 Hz    // log-Gaussian, σ_log = 0.5   (synth)
SINGER_FORMANT_LO/HI = 2500/3500   // analysis band               (LPC)
LPC_ORDER = 24, segment = 0.1 s, pre-emphasis = 0.97
FFT spectrogram N = 2048, analysis f_s = 22050
DISPLAY_WINDOW_SEC = 2.2, PLAYHEAD_FRAC = 0.86, STRIP_H = 640
YIN frame = 46 ms, fmin/fmax = 80/900 Hz, 20 thresholds × 0.01
Banner: 100 BPM, score beats 3–9, peak normalize 0.92
Upload: mono, 22050 Hz, max 180 s""",
            "Values wired through choir-acoustics.ts and choir-acoustics-dsp.ts.",
        )
    )
    story.append(
        p(
            S,
            "Related document: <font name='Courier'>paper/Hamelo_Acoustics_Lab_and_Visualizer.pdf</font> "
            "is the longer faculty briefing with 32 figures computed from the same model.",
        )
    )

    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    print(f"wrote {OUT}")


if __name__ == "__main__":
    build()
