#!/usr/bin/env python3
"""Assemble the Hamelo Acoustics Lab / Visualizer technical monograph PDF."""

from __future__ import annotations

import json
import os
from pathlib import Path

from PIL import Image as PILImage
from reportlab.lib.colors import HexColor, black, white
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    ListFlowable,
    ListItem,
    PageBreak,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

HERE = Path(__file__).resolve().parent
FIGDIR = HERE / "acoustics"
CAPTIONS = json.loads((FIGDIR / "captions.json").read_text(encoding="utf-8"))
OUT_PDF = HERE.parent / "Hamelo_Acoustics_Lab_and_Visualizer.pdf"

NAVY = HexColor("#1f4e79")
TERR = HexColor("#b85c38")
RULE = HexColor("#c8c8c8")
MUTED = HexColor("#444444")

CAP_BY_STEM = {c["stem"]: c for c in CAPTIONS}


def styles():
    base = getSampleStyleSheet()
    s = {
        "title": ParagraphStyle(
            "TitleCustom",
            parent=base["Title"],
            fontName="Times-Bold",
            fontSize=18,
            leading=22,
            textColor=NAVY,
            alignment=TA_CENTER,
            spaceAfter=8,
        ),
        "subtitle": ParagraphStyle(
            "Subtitle",
            parent=base["Normal"],
            fontName="Times-Italic",
            fontSize=12,
            leading=16,
            alignment=TA_CENTER,
            textColor=MUTED,
            spaceAfter=6,
        ),
        "meta": ParagraphStyle(
            "Meta",
            parent=base["Normal"],
            fontName="Times-Roman",
            fontSize=10,
            leading=13,
            alignment=TA_CENTER,
            textColor=MUTED,
            spaceAfter=18,
        ),
        "h1": ParagraphStyle(
            "H1",
            parent=base["Heading1"],
            fontName="Times-Bold",
            fontSize=14,
            leading=18,
            textColor=NAVY,
            spaceBefore=16,
            spaceAfter=8,
        ),
        "h2": ParagraphStyle(
            "H2",
            parent=base["Heading2"],
            fontName="Times-Bold",
            fontSize=12,
            leading=15,
            textColor=black,
            spaceBefore=12,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "Body",
            parent=base["Normal"],
            fontName="Times-Roman",
            fontSize=10.5,
            leading=14.2,
            alignment=TA_JUSTIFY,
            spaceAfter=8,
        ),
        "cap": ParagraphStyle(
            "Cap",
            parent=base["Normal"],
            fontName="Times-Italic",
            fontSize=9,
            leading=12,
            alignment=TA_JUSTIFY,
            textColor=MUTED,
            spaceBefore=4,
            spaceAfter=12,
        ),
        "code": ParagraphStyle(
            "Code",
            parent=base["Code"],
            fontName="Courier",
            fontSize=8,
            leading=10.5,
            textColor=black,
            spaceAfter=8,
        ),
        "bullet": ParagraphStyle(
            "Bullet",
            parent=base["Normal"],
            fontName="Times-Roman",
            fontSize=10.5,
            leading=14,
            leftIndent=14,
            spaceAfter=3,
        ),
        "footer": ParagraphStyle(
            "Footer",
            parent=base["Normal"],
            fontName="Times-Roman",
            fontSize=8.5,
            textColor=MUTED,
            alignment=TA_CENTER,
        ),
    }
    return s


def fig(stem: str, max_w=6.5 * inch, max_h=4.6 * inch) -> Image:
    path = FIGDIR / f"{stem}.png"
    if not path.exists():
        raise FileNotFoundError(path)
    w, h = PILImage.open(path).size
    aspect = h / float(w)
    width = max_w
    height = width * aspect
    if height > max_h:
        height = max_h
        width = height / aspect
    return Image(str(path), width=width, height=height)


def xml_esc(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def figure_block(S, number: int, stem: str, max_h=4.6 * inch):
    meta = CAP_BY_STEM[stem]
    cap = (
        f"<b>Figure {number}.</b> {xml_esc(meta['title'])}. {xml_esc(meta['caption'])}"
    )
    return KeepTogether(
        [fig(stem, max_h=max_h), Paragraph(cap, S["cap"])]
    )


def header_footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(RULE)
    canvas.setLineWidth(0.4)
    canvas.line(0.85 * inch, 10.55 * inch, 7.65 * inch, 10.55 * inch)
    canvas.line(0.85 * inch, 0.65 * inch, 7.65 * inch, 0.65 * inch)
    canvas.setFont("Times-Italic", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(0.85 * inch, 10.65 * inch, "Hamelo Studio — Acoustics Lab and Acoustic Visualizer")
    canvas.drawRightString(7.65 * inch, 10.65 * inch, "Technical note (synthetic model)")
    canvas.drawCentredString(4.25 * inch, 0.42 * inch, f"{doc.page}")
    canvas.restoreState()


def bullets(S, items: list[str]):
    flow = []
    for item in items:
        flow.append(Paragraph(f"•  {item}", S["bullet"]))
    return flow


def build():
    S = styles()
    doc = SimpleDocTemplate(
        str(OUT_PDF),
        pagesize=letter,
        leftMargin=0.85 * inch,
        rightMargin=0.85 * inch,
        topMargin=0.95 * inch,
        bottomMargin=0.85 * inch,
        title="Concepts and Figures for the Hamelo Acoustics Lab and Acoustic Visualizer",
        author="Hamelo Studio",
    )
    n = {"i": 0}
    order: list[tuple[int, str]] = []

    def F(stem, max_h=4.6 * inch):
        n["i"] += 1
        order.append((n["i"], stem))
        return figure_block(S, n["i"], stem, max_h=max_h)

    story = []

    # ----- title -----
    story.append(Spacer(1, 1.1 * inch))
    story.append(Paragraph(
        "What You Need to Know to Build the Acoustics Lab and the Acoustic Visualizer",
        S["title"],
    ))
    story.append(Paragraph(
        "A briefing for a computer scientist who already knows machine learning,<br/>written from the TypeScript implementation in Hamelo Studio.",
        S["subtitle"],
    ))
    story.append(Paragraph(
        "Hamelo Studio · Virtual Choir · technical note · 21 December 2026",
        S["meta"],
    ))
    story.append(HRFlowable(width="100%", thickness=0.8, color=NAVY, spaceAfter=14))
    story.append(Paragraph(
        "<b>Scope and honesty.</b> Every plot in this document is computed from the "
        "same closed-form SATB additive model that the product uses, or from "
        "estimators run on that model’s PCM. There is no listener study, no "
        "Dagstuhl ChoirSet evaluation, and no trained network. If a later paper "
        "uses these figures, they must be labeled as a <i>synthetic generative "
        "system</i>, not as empirical choral acoustics.",
        S["body"],
    ))
    story.append(Paragraph(
        "<b>Abstract.</b> Hamelo’s Virtual Choir page exposes two instruments that "
        "share a singer state and a tuning map. The Acoustics Lab is a stationary "
        "four-voice drone: eight sine oscillators per part, live Web Audio, and "
        "closed-form beating and interval tables. The Acoustic Visualizer is a "
        "time-varying analyzer: it synthesizes (or decodes) a mix, estimates a "
        "single F0 with a pYIN-style YIN vote, paints a log-frequency STFT, and "
        "fits an order-24 LPC envelope on a 100 ms frame to propose F1–F3 and a "
        "singer’s-formant statistic. This note is the conceptual substrate of "
        "that code — signal models, estimators, identifiability, display "
        "geometry — and a figure set that could be dropped into a methods or "
        "systems paper.",
        S["body"],
    ))

    story.append(Paragraph("1.  Two instruments, one generative object", S["h1"]))
    story.append(Paragraph(
        "If you arrived here from machine learning, the first correction is "
        "architectural. These tabs are not a model in the SGD sense. They are a "
        "<i>simulator plus a battery of classical estimators</i>, with an HCI "
        "layer that makes the latents tangible. The latent is a small structured "
        "object:",
        S["body"],
    ))
    story.append(Preformatted(
        "SingerState = { part ∈ {S,A,T,B}, note, cents, delayMs, volume, muted }\n"
        "TuningId    = { equal, just, pythagorean }",
        S["code"],
    ))
    story.append(Paragraph(
        "The Acoustics Lab consumes that object as a <i>chord</i>: four simultaneous "
        "notes, no score time. The Acoustic Visualizer consumes the same object as "
        "<i>time-varying control</i> over a two-measure SATB excerpt (Star-Spangled "
        "Banner, beats 3–9 at 100 BPM), or ignores it when the user uploads a "
        "recording. Both paths then apply the same source–filter proxy: each "
        "singer is a truncated harmonic series with a 1/k tilt and a log-Gaussian "
        "bump near 2.8 kHz.",
        S["body"],
    ))
    story.append(F("fig01_system", max_h=3.6 * inch))
    story.append(Paragraph(
        "From an ML standpoint you should cache three readings at once: (i) a "
        "source–filter <i>prior</i> over choir mixtures, with explicit f₀, delay, "
        "gain, and a discrete tuning group; (ii) an unsupervised <i>observation "
        "model</i> (YIN, STFT, LPC) that would be the front-end of a later "
        "recognizer; (iii) a <i>controllable data generator</i> whose latents are "
        "known because you set them. Nothing is trained. The interesting computer "
        "science is identifiability and interaction, not capacity.",
        S["body"],
    ))
    story.append(F("fig04_ml_reading", max_h=3.4 * inch))

    story.append(Paragraph("2.  Digital audio, sampling, and the PCM contract", S["h1"]))
    story.append(Paragraph(
        "Everything audible is a real sequence x[n] at sampling rate fₛ. The lab "
        "drone is synthesized inside the browser’s AudioContext (typically 44.1 or "
        "48 kHz). The visualizer’s analysis path resamples to <b>22 050 Hz</b> — "
        "Nyquist 11 025 Hz, which is plenty for a 4 kHz envelope and a 3.5 kHz "
        "spectrogram. Uploads are mixed to mono, peak-normalized to 0.92, and "
        "truncated at 180 s. Those three choices are not aesthetic: they bound "
        "memory (STFT frames scale with n) and keep LPC/YIN in a speech-like band.",
        S["body"],
    ))
    story.append(Paragraph(
        "A periodic source with fundamental f₀ has energy at kf₀. If kf₀ exceeds "
        "fₛ/2 the discrete-time signal aliases. The singer model therefore "
        "zeros any partial above 8 kHz (and, in practice, K=8 keeps high soprano "
        "partials inside the plot). Windowing (Hann for FFT, Hamming for LPC) "
        "exists because a rectangular cut of a sinusoid is a sinc in frequency; "
        "without it the spectrogram is a picket fence of leakage.",
        S["body"],
    ))

    story.append(Paragraph("3.  The additive SATB generative model", S["h1"]))
    story.append(Paragraph(
        "A choir mix is modeled as linear superposition of four nearly-periodic "
        "sources. Singer i at time t contributes",
        S["body"],
    ))
    story.append(F("fig31_eq_additive", max_h=1.7 * inch))
    story.append(Paragraph(
        "with K=8. The amplitude law is the only ‘vocal tract’ in the synthesizer:",
        S["body"],
    ))
    story.append(Preformatted(
        "A(k, f0) = (1/k) * (0.5 + 0.85 * exp( -0.5 * ((ln(k f0) - ln(2800))/0.5)^2 ))",
        S["code"],
    ))
    story.append(Paragraph(
        "That is a glottal-like 1/k roll-off times a log-Gaussian ‘singer’s "
        "formant’ bump centered at 2.8 kHz (Sundberg’s clustering of F3–F5 in "
        "trained voices). It is a <i>proxy</i>, not an LPC-fitted vowel and not "
        "a waveguide. The same A(k,f₀) is used in the lab’s live oscillators and "
        "in the Banner PCM renderer. Phase φ_ik is a per-part constant in the "
        "Banner synth so the mix is not an accidental all-in-phase pulse; the lab "
        "drone lets Web Audio oscillators free-run.",
        S["body"],
    ))
    story.append(F("fig05_source_filter", max_h=3.2 * inch))
    story.append(Paragraph(
        "Gain is (volume/100)×constant; mute zeros f₀ and gain. Delay τᵢ is the "
        "entrance slider, shifted so the earliest singer is at τ=0 (DelayNode "
        "cannot go negative). Note envelopes in the Banner path are a 12 ms "
        "attack and a short release — enough to avoid clicks, not a dynamic score.",
        S["body"],
    ))
    story.append(F("fig02_lab_audio_graph", max_h=3.5 * inch))
    story.append(Paragraph(
        "Implementation split: <font name='Courier'>ChoirAcousticsSynth</font> is "
        "the live graph (OscillatorNode × 8 × 4, DelayNode, GainNode, "
        "setTargetAtTime smoothing). <font name='Courier'>synthesizeBanner</font> "
        "is an offline renderer of the demo score into a Float32 PCM buffer at "
        "22 050 Hz, using a 4096-point sine LUT. The lab hears the former; the "
        "visualizer analyzes the latter (or an upload).",
        S["body"],
    ))

    story.append(Paragraph("4.  Pitch, MIDI, cents, and three tuning groups", S["h1"]))
    story.append(Paragraph(
        "Equal temperament is the unique group homomorphism from 12-tone pitch "
        "classes to positive reals that sends an octave to ×2 and equalizes "
        "semitones: f = 440 · 2<super>(m−69)/12</super>, with m the MIDI number of "
        "A4 = 69. A cent is 1/100 of a 12-TET semitone, i.e. the multiplier "
        "2<super>c/1200</super>. Slider cents are exactly that multiplier on top of "
        "the chosen tuning.",
        S["body"],
    ))
    story.append(Paragraph(
        "Just (5-limit) and Pythagorean (3-limit) tunings are <i>not</i> applied "
        "as global stretch of 12-TET. The bass note is declared 1/1 and held at "
        "its 12-TET frequency; every other pitch class is looked up in a ratio "
        "table (5/4 for a major third, 81/64 for a Pythagorean third, etc.) and "
        "shifted by whole octaves. That is the historically honest construction "
        "and also the one that makes the C–E beating demonstration work: in just "
        "intonation, 2·E = 5·C exactly, because E/C = 5/4.",
        S["body"],
    ))
    story.append(F("fig07_tuning_cents", max_h=3.3 * inch))
    story.append(Paragraph(
        "The sounding-interval table is 1200 log<sub>2</sub>(f_hi/f_lo) on "
        "<i>fundamentals after</i> the tuning map and the cents sliders. It is "
        "not a music-theory interval name; it is a measurement of the current "
        "latent. A +12 ¢ soprano slider moves every pair that includes soprano "
        "and leaves the others alone.",
        S["body"],
    ))
    story.append(F("fig13_intervals", max_h=3.2 * inch))

    story.append(Paragraph("5.  Beating, roughness, and delay-as-phase", S["h1"]))
    story.append(Paragraph(
        "Two real sines at f and f+δ produce a cosine envelope at |δ|. In a "
        "choir the relevant pairs are not the fundamentals but nearby "
        "<i>partials</i>: |k fᵢ − m fⱼ|. The lab enumerates k,m ≤ 8, keeps "
        "0.2 &lt; |δ| ≤ 18 Hz, and shows the six slowest unique pairs. Eighteen "
        "hertz is a pedagogical cutoff (slow enough to hear as wobble, not as a "
        "tone); it is not a fitted Plomp–Levelt roughness curve and should not "
        "be cited as one.",
        S["body"],
    ))
    story.append(F("fig06_partial_lattice", max_h=3.4 * inch))
    story.append(Paragraph(
        "The canonical classroom fact: a 12-TET major third is 400 ¢, a just "
        "5:4 is ≈386.3 ¢. At C3≈130.8 Hz, 5·C3 and 2·E4 differ by about 5.2 Hz "
        "in equal temperament and by 0 Hz in 5-limit just. That is why the lab "
        "copy talks about ‘the fifth harmonic of C against the second of E’, "
        "and why the Just major preset is not a different chord — it is the "
        "same notes with a different homomorphism to frequency.",
        S["body"],
    ))
    story.append(F("fig08_beating_ce", max_h=4.2 * inch))
    story.append(F("fig09_beat_vs_cents", max_h=3.2 * inch))
    story.append(Paragraph(
        "Delay is orthogonal to detune. Shifting tenor by +80 ms does not change "
        "any f₀; it multiplies partial k by e<super>−j2π k f τ</super>. The spectrum "
        "of a long drone barely notices; the waveform interference plot does. "
        "Blend is therefore not only an F0 problem — a fact the late-tenor "
        "preset exists to make unavoidable.",
        S["body"],
    ))
    story.append(F("fig12_delay_phase", max_h=3.1 * inch))
    story.append(F("fig10_waveform_interference", max_h=3.1 * inch))
    story.append(F("fig11_chord_spectrum", max_h=3.3 * inch))

    story.append(Paragraph("6.  Acoustics Lab: what the code is doing", S["h1"]))
    story.append(Paragraph(
        "The lab is a 60 fps canvas loop plus a Web Audio graph. Every animation "
        "frame, <font name='Courier'>sampleMix</font> and "
        "<font name='Courier'>sampleSinger</font> evaluate the closed-form sum "
        "on a short window whose length is tied to the slowest beat (so you can "
        "see one or two wobbles). Independently, a 180 ms mix buffer is "
        "Hanning-windowed and FFT’d for the 0–3.5 kHz bar spectrum. Presets are "
        "just functions that write SingerState (in-tune C major, soprano +12 ¢, "
        "tenor +80 ms, just, Pythagorean, Banner landing chord).",
        S["body"],
    ))
    story.append(Paragraph(
        "Files: <font name='Courier'>choir-acoustics.ts</font> (math), "
        "<font name='Courier'>choir-acoustics-synth.ts</font> (Web Audio), "
        "<font name='Courier'>choir-acoustics-lab.tsx</font> (UI). There is no "
        "score, no STFT, no LPC. If you are implementing only the lab, you need "
        "Sections 2–5 and a Web Audio graph. You do not need YIN.",
        S["body"],
    ))

    story.append(Paragraph("7.  Time–frequency analysis: STFT and the spectrogram", S["h1"]))
    story.append(Paragraph(
        "A spectrogram is a sequence of windowed DFTs. With FFT size N=2048 at "
        "22 050 Hz the bin width is fₛ/N ≈ 10.8 Hz. Hop size is not fixed: "
        "<font name='Courier'>max(64, n/1800)</font> so a take, however long, "
        "produces on the order of 1800 columns — a memory bound, not a musical "
        "one. Each frame is Hann-windowed. Magnitude is 20 log₁₀(|X|+ε), floored "
        "at −64 dB, scaled, gamma-compressed (γ=1.7), and colored with a turbo-like "
        "map whose zero is near-black. Frequency is log-mapped from 80 Hz to "
        "3.5 kHz, because choir F0 and the first several formants live there and "
        "because a linear axis wastes half the pixels on 2–3.5 kHz.",
        S["body"],
    ))
    story.append(Paragraph(
        "The uncertainty principle is not optional: a 2048-point window is ≈93 ms. "
        "You cannot have 10.8 Hz bins and 5 ms time precision. The UI chooses "
        "frequency resolution and fakes temporal smoothness by overlapping hops "
        "and bilinear pan, not by a super-resolution network.",
        S["body"],
    ))
    story.append(F("fig14_pianoroll", max_h=3.2 * inch))
    story.append(F("fig15_banner_waveform", max_h=2.4 * inch))
    story.append(F("fig16_spectrogram", max_h=4.4 * inch))

    story.append(Paragraph("8.  Display geometry: a tape window, not a plot of the whole take", S["h1"]))
    story.append(Paragraph(
        "Naively redrawing an STFT around the playhead every 90 ms made the "
        "spectrogram jump. The implemented solution is cinematic: pre-rasterize "
        "the entire take into an offscreen strip (640 frequency rows × nFrames), "
        "then each animation frame blit a 2.2 s slice with "
        "<font name='Courier'>drawImage</font> smoothing. The playhead is pinned "
        "at 86% from the left, so while audio runs the image translates right "
        "→ left and new time enters from the right. Near t=0 and t=T the window "
        "clamps. Scrubbing the overview waveform is a pointer-to-time map on the "
        "full take; the three analysis plots always show the same window.",
        S["body"],
    ))
    story.append(F("fig17_display_window", max_h=2.2 * inch))
    story.append(F("fig03_visualizer_pipeline", max_h=4.0 * inch))
    story.append(F("fig29_complexity", max_h=2.6 * inch))

    story.append(Paragraph("9.  Periodicity: YIN, CMND, and a pYIN-style vote", S["h1"]))
    story.append(Paragraph(
        "Fundamental frequency is the reciprocal of a lag. YIN (de Cheveigné &amp; "
        "Kawahara) replaces raw autocorrelation with a difference function "
        "d(τ)=Σⱼ (xⱼ − xⱼ₊τ)² and its cumulative-mean normalized version "
        "CMND(τ)= τ d(τ) / Σ<sub>k=1</sub><super>τ</super> d(k), which is 1 at τ=0 "
        "and small at true periods. The first dip below a threshold, with "
        "parabolic interpolation, is the lag.",
        S["body"],
    ))
    story.append(Paragraph(
        "pYIN (Mauch &amp; Dixon) replaces the single threshold with a "
        "distribution over thresholds and a hidden Markov model over candidate "
        "F0s. Hamelo implements the <i>observation</i> half: twenty thresholds "
        "{0.01,…,0.20}, each proposing a lag, histogram-voted at quarter-sample "
        "bins, weighted by 1−CMND. There is <b>no HMM, no Viterbi, no language "
        "model</b>. Voicing is 1−CMND(τ*), gated at 0.12 for display. Frame "
        "length is 46 ms; hop is max(14 ms, T/350).",
        S["body"],
    ))
    story.append(F("fig18_yin_cmnd", max_h=4.2 * inch))
    story.append(Paragraph(
        "This estimator is monophonic. A SATB mix is not. The returned F0 is a "
        "dominant periodicity of the mixture — often an inner voice — and it "
        "jumps at note changes. The visualizer therefore overlays "
        "<font name='Courier'>modelF0At(t)</font>, the score’s sounding "
        "frequencies, in demo mode only. On an upload those traces are omitted "
        "because there is no score. Color of the pYIN dots is a MIDI-mapped hue, "
        "not voicing.",
        S["body"],
    ))
    story.append(F("fig19_pyin_vs_model", max_h=3.6 * inch))
    story.append(F("fig20_voicing", max_h=2.4 * inch))
    story.append(Paragraph(
        "Pitch notation is the inverse of 12-TET: MIDI = 69 + 12 log₂(f/440), "
        "nearest note name, residual cents. That residual is <i>not</i> ‘out of "
        "tune relative to the choir’; it is out of tune relative to A440 12-TET. "
        "Just-intonation E will show a systematically negative cent residual. "
        "If you put this in a paper, say so.",
        S["body"],
    ))

    story.append(Paragraph("10.  Linear prediction, formants, and the singer’s formant", S["h1"]))
    story.append(Paragraph(
        "The spectral envelope is the slow shape under the harmonic teeth. "
        "Smoothing |X| in log magnitude (the old visualizer) is not that shape "
        "in the speech-science sense. Linear predictive coding is. An order-p "
        "autoregression",
        S["body"],
    ))
    story.append(F("fig32_eq_lpc", max_h=1.9 * inch))
    story.append(Paragraph(
        "is the unique minimum-MSE p-pole fit to the frame. Levinson–Durbin "
        "solves the Yule–Walker system in O(p²) using the autocorrelation "
        "r_ℓ = Σ n xₙ xₙ₊ℓ, producing reflection coefficients and A(z) with "
        "a₀=1. The envelope |1/A(e<super>jω</super>)| is scipy’s "
        "<font name='Courier'>freqz([1], a)</font>. Hamelo uses p=24, a 100 ms "
        "Hamming frame, and pre-emphasis 1−0.97 z<super>−1</super> (the usual "
        "flattening of glottal tilt). nfft=4096 down to 4 kHz.",
        S["body"],
    ))
    story.append(F("fig21_lpc_pipeline", max_h=2.2 * inch))
    story.append(F("fig27_preemphasis", max_h=3.1 * inch))
    story.append(Paragraph(
        "Formants are not ‘the three biggest FFT peaks’. They are local maxima "
        "of the envelope, then assigned with box constraints: F1 ∈ [200, 1200], "
        "F2 ∈ [600, 2800], F3 ∈ [1400, 3800] Hz, with a 180 Hz gap, and a "
        "minimum peak distance of max(180, 0.65 f₀) so high F0 does not label "
        "every harmonic. The singer’s formant is operationalized as (i) energy "
        "ratio of the LPC envelope on 2.5–3.5 kHz versus 80–4000 Hz, and (ii) "
        "the tallest LPC peak inside that band. Harmonic rulers are k·F0 when "
        "voicing &gt; 0.12.",
        S["body"],
    ))
    story.append(F("fig22_fft_lpc", max_h=3.6 * inch))
    story.append(F("fig23_singer_formant", max_h=3.8 * inch))
    story.append(F("fig26_lpc_poles", max_h=4.0 * inch))
    story.append(Paragraph(
        "<b>Identifiability.</b> LPC sees a harmonic line spectrum, not a "
        "transfer function. When F0 is high, few partials sample the envelope "
        "and the predictor fits the comb. That is why the UI copy refuses to "
        "treat every peak as a tract resonance, and why a sustained /a/ or /o/ "
        "upload is the intended scientific input. On the SATB demo mix, ‘F1–F3’ "
        "are mixture-envelope peaks. A paper that reports them as vowel formants "
        "would be wrong.",
        S["body"],
    ))
    story.append(F("fig24_lpc_order", max_h=3.4 * inch))
    story.append(F("fig25_high_f0", max_h=3.1 * inch))

    story.append(Paragraph("11.  Acoustic Visualizer: control flow you actually coded", S["h1"]))
    story.append(Paragraph(
        "React state: local singer sliders and tuning (independent of the lab "
        "tab), an optional uploaded mix, playhead, and a deferred analysis blob "
        "{spec, yin, duration}. <font name='Courier'>useDeferredValue</font> "
        "keeps slider scrubbing from resynthesizing on every pointer event. Mix "
        "identity changes trigger: synthesize or decode → 20 ms timeout → STFT + "
        "pYIN → paint strip. A rAF loop reads the AudioContext clock, computes "
        "the view window, blits the strip, nearest-neighbor-looks-up F0, runs "
        "LPC, and at most every 80 ms writes F0/formant chips into React state.",
        S["body"],
    ))
    story.append(Paragraph(
        "Playback is an AudioBufferSourceNode started at an offset; halt snapshots "
        "the clock. Pointer capture on the overview canvas implements scrub. "
        "decodeAudioData accepts WAV/MP3/M4A and audio inside MP4/WebM/MOV. "
        "When an upload is present, model-F0 overlays disappear and the sliders "
        "are visually disabled — they cannot edit someone else’s take.",
        S["body"],
    ))
    story.append(F("fig28_upload_vs_demo", max_h=3.4 * inch))
    story.append(Paragraph(
        "Files: <font name='Courier'>choir-acoustics-dsp.ts</font> (Banner synth, "
        "YIN, STFT, LPC, decode, hops), "
        "<font name='Courier'>banner-excerpt.tsx</font> (player, canvases, rAF), "
        "<font name='Courier'>acoustic-visualizer.tsx</font> (sliders + excerpt). "
        "The page shell is <font name='Courier'>virtual-choir/page.tsx</font> "
        "with tabs acoustics | visualizer | mix.",
        S["body"],
    ))

    story.append(Paragraph("12.  If you replaced estimators with networks", S["h1"]))
    story.append(Paragraph(
        "You would not start from pixels. The two tabs already emit a feature "
        "vector that a small model could consume: F0, voicing, 12-TET residual "
        "cents, F1–F3, singer’s-formant ratio, the slow-beat list, SATB interval "
        "cents. The simulator can generate labeled mixtures with known cents and "
        "delays — a rare luxury — but that dataset is still the additive proxy, "
        "not Dagstuhl, not a room, not vibrato. A CREPE/F0-network would still "
        "be monophonic on a mix. A neural vocoder would replace A(k,f₀), not the "
        "HCI. The honest research claim for what exists today is: <i>an "
        "interactive, inspectable source–filter choir simulator with classical "
        "front-end estimators, suitable as a pedagogy and as a synthetic-data "
        "generator</i>.",
        S["body"],
    ))
    story.append(F("fig30_features", max_h=2.7 * inch))

    story.append(Paragraph("13.  Implementation map (for a reimplementation)", S["h1"]))
    story.append(Paragraph(
        "The table is the dependency order I would use to recode the two tabs. "
        "Lab columns are sufficient for Acoustics Lab. Visualizer needs the whole "
        "stack plus the display window.",
        S["body"],
    ))

    cell = ParagraphStyle("cell", parent=S["body"], fontSize=8.5, leading=11, spaceAfter=0)
    header_cell = ParagraphStyle("hcell", parent=cell, fontName="Times-Bold")
    rows_data = [
        ["Concept", "Lab", "Visualizer", "Where"],
        ["note↔Hz, cents", "yes", "yes", "utils.ts"],
        ["tuning maps, A(k,f0)", "yes", "yes", "choir-acoustics.ts"],
        ["beatPairs, intervalTable", "yes", "no", "choir-acoustics.ts"],
        ["sampleMix / mixBuffer", "yes", "no", "choir-acoustics.ts"],
        ["Web Audio drone graph", "yes", "no", "choir-acoustics-synth.ts"],
        ["DEMO_SCORE, Banner synth", "no", "yes", "score-data.ts, dsp.ts"],
        ["YIN CMND + 20-threshold vote", "no", "yes", "dsp.ts pyinFrame"],
        ["STFT strip, turbo, log-f", "no", "yes", "dsp.ts, banner-excerpt"],
        ["viewWindow 2.2 s / 0.86", "no", "yes", "banner-excerpt.tsx"],
        ["LPC p=24, freqz, F1–F3, SF", "no", "yes", "dsp.ts analyzeVocalResonance"],
        ["decodeAudioData + resample", "no", "yes", "dsp.ts decodeMediaToMix"],
        ["rAF player / scrub", "canvas", "yes", "lab.tsx / banner-excerpt"],
    ]
    table_rows = []
    for i, row in enumerate(rows_data):
        st = header_cell if i == 0 else cell
        table_rows.append([Paragraph(c, st) for c in row])
    tbl = Table(table_rows, colWidths=[2.3 * inch, 0.85 * inch, 1.15 * inch, 2.2 * inch])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), HexColor("#e8eef4")),
                ("TEXTCOLOR", (0, 0), (-1, 0), NAVY),
                ("GRID", (0, 0), (-1, -1), 0.3, RULE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, HexColor("#f7f7f7")]),
            ]
        )
    )
    story.append(tbl)
    story.append(Spacer(1, 10))

    story.append(Paragraph("Constants that are load-bearing", S["h2"]))
    story.append(Preformatted(
        "HARMONIC_COUNT = 8                 K partials per singer\n"
        "singer’s-formant bump = 2800 Hz    log-Gaussian, σ_log = 0.5   (synth)\n"
        "SINGER_FORMANT_LO/HI = 2500/3500   analysis band               (LPC)\n"
        "LPC_ORDER = 24, LPC_SEGMENT = 0.1 s, pre-emphasis = 0.97\n"
        "FFT spectrogram N = 2048, analysis f_s = 22050, fmax plot = 3500/4000 Hz\n"
        "DISPLAY_WINDOW_SEC = 2.2, PLAYHEAD_FRAC = 0.86, STRIP_H = 640\n"
        "YIN frame = 46 ms, fmin/fmax = 80/900 Hz, 20 thresholds × 0.01\n"
        "Banner: 100 BPM, score beats 3–9, peak normalize 0.92\n"
        "Upload: mono, 22050 Hz, max 180 s",
        S["code"],
    ))

    story.append(Paragraph("14.  Suggested paper use of these figures", S["h1"]))
    story.append(Paragraph(
        "If this system appears in a methods or systems paper, a clean subset is: "
        "system architecture (fig01); additive model and tuning maps (fig05, fig07); "
        "beating of 5·C versus 2·E as the pedagogical result of 12-TET (fig08); "
        "visualizer pipeline (fig03); spectrogram of the synthetic excerpt (fig16); "
        "pYIN versus score F0, to show the estimator is monophonic (fig19); "
        "LPC envelope with F1–F3 and the 2.5–3.5 kHz band (fig22); "
        "high-F0 identifiability (fig25). Captions must say synthetic. Do not put "
        "error bars on F1 from the SATB mix and call it vowel tracking.",
        S["body"],
    ))
    story.append(Paragraph(
        "Related work you would cite, not impersonate: Sundberg on the singer’s "
        "formant; Fant / Stevens on source–filter; de Cheveigné &amp; Kawahara "
        "YIN; Mauch &amp; Dixon pYIN; Makhoul on LPC; McAulay–Quatieri or "
        "Serra–Smith if you discuss additive analysis/synthesis; Helmholtz / "
        "Plomp–Levelt if you discuss roughness (Hamelo does not implement them).",
        S["body"],
    ))

    story.append(Paragraph("15.  Figure index (stems for a paper)", S["h1"]))
    story.append(Paragraph(
        "PNG and vector PDF of each stem live in "
        "<font name=\"Courier\">paper/figures/acoustics/</font>. "
        "Regenerate with <font name=\"Courier\">python generate_acoustics_figures.py "
        "&amp;&amp; python build_acoustics_pdf.py</font>. "
        "Numbering below matches the figures in this document.",
        S["body"],
    ))
    for i, stem in order:
        meta = CAP_BY_STEM[stem]
        story.append(
            Paragraph(
                f"<b>Fig. {i}.</b> {xml_esc(meta['title'])}  "
                f"[{xml_esc(meta['panel'])}]  "
                f"<font name=\"Courier\">{xml_esc(stem)}</font>",
                S["cap"],
            )
        )

    story.append(Paragraph("References (conceptual, not a literature review)", S["h1"]))
    refs = [
        "de Cheveigné, A. &amp; Kawahara, H. (2002). YIN, a fundamental frequency estimator for speech and music. JASA.",
        "Mauch, M. &amp; Dixon, S. (2014). pYIN: A probabilistic YIN for F0 estimation. ISMIR. (Hamelo uses threshold voting, not the HMM.)",
        "Makhoul, J. (1975). Linear prediction: A tutorial review. Proc. IEEE.",
        "Sundberg, J. (1974). Articulatory interpretation of the singing formant. JASA.",
        "Fant, G. (1960). Acoustic Theory of Speech Production.",
        "Helmholtz, H. On the Sensations of Tone — beating of nearby partials.",
        "Plomp, R. &amp; Levelt, W. (1965). Tonal consonance and critical bandwidth. (Not implemented.)",
        "McAulay, R. &amp; Quatieri, T. (1986). Speech analysis/synthesis based on a sinusoidal representation.",
    ]
    story.extend(bullets(S, refs))

    doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
    print(f"wrote {OUT_PDF}  ({n['i']} figures numbered in body)")


if __name__ == "__main__":
    build()
