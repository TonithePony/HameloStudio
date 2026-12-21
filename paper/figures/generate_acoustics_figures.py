#!/usr/bin/env python3
"""Research figures for the Hamelo Acoustics Lab and Acoustic Visualizer.

All plots are computed from the same closed-form SATB additive model implemented
in the TypeScript product (ported in hamelo_acoustics_dsp.py). They are not
measurements of human singers.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parent.parent / ".matplotlib-cache"))

import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle
from matplotlib.colors import LinearSegmentedColormap

from hamelo_acoustics_dsp import (
    ANALYSIS_SR,
    C_MAJOR_CHORD,
    DEMO_SCORE,
    DISPLAY_WINDOW_SEC,
    HARMONIC_COUNT,
    LPC_ORDER,
    PLAYHEAD_FRAC,
    SINGER_FORMANT_HI,
    SINGER_FORMANT_LO,
    VOICE_PARTS,
    analyze_vocal_resonance,
    beat_pairs,
    default_singers,
    harmonic_amplitude,
    hamming,
    interval_table,
    lpc,
    lpc_envelope,
    mix_buffer,
    model_f0_at,
    note_to_frequency,
    preemphasize,
    pyin_hop_sec,
    pyin_window,
    resolve_singers,
    sample_mix,
    sounding_frequency,
    spectrogram,
    spectrogram_hop,
    spectrum,
    synthesize_banner,
    tuned_frequency,
    view_window,
    yin_cmnd,
)

OUT = Path(__file__).resolve().parent / "acoustics"
CAPTIONS_JSON = OUT / "captions.json"

NAVY = "#1f4e79"
TERR = "#b85c38"
TEAL = "#2a6f6f"
GOLD = "#b08900"
SLATE = "#4a4a4a"
PART_COLORS = {
    "SOPRANO": "#8b3a62",
    "ALTO": "#3d5a80",
    "TENOR": "#7a4a2b",
    "BASS": "#2f6f4e",
}
TUNING_COLORS = {"equal": NAVY, "just": TEAL, "pythagorean": TERR}

TURBO_STOPS = [
    (0.00, "#000000"),
    (0.10, "#1c0c5a"),
    (0.28, "#1c82d7"),
    (0.45, "#20bc9a"),
    (0.62, "#c8c81c"),
    (0.80, "#e86a16"),
    (1.00, "#7a0800"),
]
TURBO = LinearSegmentedColormap.from_list("hamelo_turbo", TURBO_STOPS)

FIGURES: list[dict] = []


def apply_style() -> None:
    try:
        times = font_manager.findfont("Times New Roman")
        font_manager.fontManager.addfont(times)
        family = "Times New Roman"
    except Exception:
        family = "DejaVu Serif"
    plt.rcParams.update(
        {
            "font.family": family,
            "font.size": 10,
            "axes.labelsize": 11,
            "axes.titlesize": 11,
            "legend.fontsize": 8.5,
            "xtick.labelsize": 9,
            "ytick.labelsize": 9,
            "axes.linewidth": 0.8,
            "axes.edgecolor": "black",
            "figure.facecolor": "white",
            "axes.facecolor": "white",
            "savefig.facecolor": "white",
            "savefig.dpi": 220,
            "pdf.fonttype": 42,
            "axes.spines.top": False,
            "axes.spines.right": False,
            "legend.frameon": False,
            "lines.linewidth": 1.5,
        }
    )


def record(stem: str, title: str, caption: str, panel: str) -> None:
    FIGURES.append({"stem": stem, "title": title, "caption": caption, "panel": panel})


def save(fig: plt.Figure, stem: str) -> Path:
    OUT.mkdir(parents=True, exist_ok=True)
    png = OUT / f"{stem}.png"
    pdf = OUT / f"{stem}.pdf"
    fig.savefig(png, bbox_inches="tight", pad_inches=0.06)
    fig.savefig(pdf, bbox_inches="tight", pad_inches=0.06)
    plt.close(fig)
    print(f"wrote {png.name}")
    return png


def box(ax, x, y, w, h, text, fc="#f4f4f4", ec=NAVY, fontsize=8):
    ax.add_patch(
        FancyBboxPatch(
            (x, y),
            w,
            h,
            boxstyle="round,pad=0.012,rounding_size=0.04",
            facecolor=fc,
            edgecolor=ec,
            linewidth=1.1,
        )
    )
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fontsize, color="black")


def arrow(ax, x1, y1, x2, y2):
    ax.add_patch(
        FancyArrowPatch(
            (x1, y1),
            (x2, y2),
            arrowstyle="-|>",
            mutation_scale=10,
            linewidth=1.0,
            color=SLATE,
        )
    )


def db(mag, floor=-70):
    return 20 * np.log10(np.maximum(mag, 10 ** (floor / 20)))


# ---------------------------------------------------------------------------
# Architecture
# ---------------------------------------------------------------------------

def fig_system():
    fig, ax = plt.subplots(figsize=(8.2, 4.4))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6)
    ax.axis("off")
    ax.set_title("Hamelo Virtual Choir: two analysis instruments, one generative model")
    box(ax, 0.3, 4.6, 9.4, 1.1, "SingerState  {part, note, cents, delayMs, volume, muted}\nTuningId  in  {12-TET, 5-limit just, Pythagorean 3-limit}", fc="#eef3f8")
    box(ax, 0.3, 2.5, 4.5, 1.8, "Acoustics Lab\nsteady SATB chord drone\nWeb Audio oscillators\nbeat table · interval table\nwaveform interference", fc="#f7efe8", ec=TERR)
    box(ax, 5.2, 2.5, 4.5, 1.8, "Acoustic Visualizer\ntime-varying Banner excerpt\nor uploaded recording\npYIN · STFT · LPC formants\nscrolling 2.2 s window", fc="#eef6f1", ec=TEAL)
    box(ax, 0.3, 0.35, 9.4, 1.7, "Shared DSP  (TypeScript, mirrored here)\nresolveSingers -> f0   A(k,f0) singer's-formant bump   x(t)=sum_i sum_k A_ik sin(2 pi k f_i (t-tau_i))\nLevinson-Durbin LPC  ·  YIN CMND + threshold votes  ·  radix-2 FFT / STFT", fc="#f4f4f4")
    arrow(ax, 5, 4.6, 2.5, 4.3)
    arrow(ax, 5, 4.6, 7.5, 4.3)
    arrow(ax, 2.5, 2.5, 2.5, 2.05)
    arrow(ax, 7.5, 2.5, 7.5, 2.05)
    save(fig, "fig01_system")
    record(
        "fig01_system",
        "System architecture of the two tabs",
        "Both tabs consume the same singer state and tuning map. The Acoustics Lab "
        "renders a stationary SATB chord through live Web Audio oscillators and "
        "reports beating and interval width. The Acoustic Visualizer renders a "
        "time-varying score excerpt (or an uploaded take), then runs pYIN, a "
        "log-frequency STFT, and an LPC vocal-resonance analyzer on a scrolling "
        "2.2 s window. Nothing in either path is a trained network.",
        "architecture",
    )


def fig_lab_audio_graph():
    fig, ax = plt.subplots(figsize=(8.2, 4.6))
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 7)
    ax.axis("off")
    ax.set_title("Acoustics Lab: Web Audio graph (ChoirAcousticsSynth)")
    ax.text(0.4, 6.5, "per voice part, k = 1…8", fontsize=9, color=SLATE)
    for i, k in enumerate([1, 2, 3, "…", 8]):
        box(ax, 0.3 + i * 1.35, 4.9, 1.2, 0.9, f"osc k={k}\nsine", fontsize=7.5)
        box(ax, 0.3 + i * 1.35, 3.5, 1.2, 0.85, f"gain\nA(k,f0)·g", fontsize=7.5, fc="#eef3f8")
        arrow(ax, 0.9 + i * 1.35, 4.9, 0.9 + i * 1.35, 4.35)
    box(ax, 3.3, 2.05, 2.4, 0.9, "DelayNode\nτᵢ (ms slider)", fc="#f7efe8", ec=TERR)
    box(ax, 6.2, 2.05, 2.2, 0.9, "partGain", fc="#eef3f8")
    box(ax, 9.0, 2.05, 2.4, 0.9, "master 0.55\n→ speakers", fc="#eef6f1", ec=TEAL)
    arrow(ax, 3.6, 3.5, 4.5, 2.95)
    arrow(ax, 5.7, 2.5, 6.2, 2.5)
    arrow(ax, 8.4, 2.5, 9.0, 2.5)
    box(ax, 0.3, 0.3, 11.4, 1.3, "update() on every slider:  f_k <- k·f0  with 10 ms setTargetAtTime\nA_k <- harmonicAmplitude(k,f0)·gain  with 20 ms smoothing.  Play is a drone, not a score.", fontsize=8.5)
    save(fig, "fig02_lab_audio_graph")
    record(
        "fig02_lab_audio_graph",
        "Web Audio graph for the Acoustics Lab drone",
        "Each SATB part is eight simultaneous sine oscillators whose frequencies "
        "are exact integer harmonics of the sounding f₀. Per-harmonic gains encode "
        "the 1/k spectral tilt plus a log-Gaussian bump at 2.8 kHz. A DelayNode "
        "implements entrance asynchrony; parameter changes are smoothed so the "
        "drone can be retuned live.",
        "lab",
    )


def fig_visualizer_pipeline():
    fig, ax = plt.subplots(figsize=(8.4, 5.2))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 8)
    ax.axis("off")
    ax.set_title("Acoustic Visualizer: analysis pipeline")
    box(ax, 0.25, 6.6, 4.5, 1.1, "Demo: synthesizeBanner(score, sliders)\nStar-Spangled Banner mm.1–2, 100 BPM", fc="#f7efe8", ec=TERR)
    box(ax, 5.25, 6.6, 4.5, 1.1, "Upload: decodeAudioData\nmono mix, resample 22.05 kHz, cap 180 s", fc="#eef3f8")
    box(ax, 2.5, 5.05, 5.0, 0.9, "x[n]  peak-normalized mix  (−1.3 dBFS)", fc="#f4f4f4")
    box(ax, 0.25, 3.35, 2.9, 1.2, "STFT\nN=2048 Hann\nhop ≈ n/1800", fc="#eef6f1", ec=TEAL)
    box(ax, 3.55, 3.35, 2.9, 1.2, "pYIN-style\nYIN CMND\n20 thresholds", fc="#eef3f8")
    box(ax, 6.85, 3.35, 2.9, 1.2, "LPC order 24\n100 ms Hamming\npre-emphasis 0.97", fc="#f7efe8", ec=TERR)
    box(ax, 0.25, 1.7, 2.9, 1.1, "log-f spectrogram\n80 Hz–3.5 kHz\nturbo, −64 dB floor", fontsize=8)
    box(ax, 3.55, 1.7, 2.9, 1.1, "F0(t) + voicing\nnote + cents\nSATB overlay if demo", fontsize=8)
    box(ax, 6.85, 1.7, 2.9, 1.1, "F1 F2 F3\nsinger’s formant\n2.5–3.5 kHz", fontsize=8)
    box(ax, 1.5, 0.25, 7.0, 1.05, "rAF display: 2.2 s window, playhead at 86% from the left, bilinear pan of a precomputed strip", fontsize=8.5, fc="#eef3f8")
    arrow(ax, 2.5, 6.6, 4.2, 5.95)
    arrow(ax, 7.5, 6.6, 5.8, 5.95)
    arrow(ax, 5, 5.05, 1.7, 4.55)
    arrow(ax, 5, 5.05, 5, 4.55)
    arrow(ax, 5, 5.05, 8.3, 4.55)
    arrow(ax, 1.7, 3.35, 1.7, 2.8)
    arrow(ax, 5.0, 3.35, 5.0, 2.8)
    arrow(ax, 8.3, 3.35, 8.3, 2.8)
    arrow(ax, 5, 1.7, 5, 1.3)
    save(fig, "fig03_visualizer_pipeline")
    record(
        "fig03_visualizer_pipeline",
        "Acoustic Visualizer analysis pipeline",
        "A mix is either synthesized from the demo score under the current sliders "
        "or decoded from a user file. Offline, the take is converted to a "
        "high-overlap STFT and a pYIN-style F0 track. Online, a 100 ms frame at "
        "the playhead is LPC-analyzed. The UI never recomputes the STFT on every "
        "animation frame; it pans a pre-rasterized strip.",
        "visualizer",
    )


def fig_ml_reading():
    fig, ax = plt.subplots(figsize=(8.2, 4.3))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 5.2)
    ax.axis("off")
    ax.set_title("How an ML researcher should read this system")
    rows = [
        (0.3, 3.6, "Generative prior", "Source-filter SATB mixture with\nexplicit f0, tau, gain, tuning group"),
        (3.5, 3.6, "Observation model", "YIN / STFT / LPC are unsupervised\nestimators, not learned layers"),
        (6.7, 3.6, "Simulator", "Controllable synthetic choir data\nwith known latents (notes, cents)"),
        (0.3, 1.15, "Identifiability", "High F0 undersamples the envelope;\nLPC peaks ≠ vocal-tract poles"),
        (3.5, 1.15, "Features, if you train", "F0, cents, F1–F3, SF ratio,\nbeat vector, interval cents"),
        (6.7, 1.15, "Not claimed", "No listener study, no Dagstuhl\nChoirSet numbers, no neural vocoder"),
    ]
    for x, y, title, body in rows:
        box(ax, x, y, 3.0, 1.55, f"{title}\n{body}", fontsize=8, fc="#f7f7f7")
    save(fig, "fig04_ml_reading")
    record(
        "fig04_ml_reading",
        "Machine-learning reading of a non-learned system",
        "The implementation is a generative process plus classical estimators. "
        "It can supply labeled synthetic mixtures and a feature front-end, but "
        "it does not estimate a posterior over singers, and it is not a substitute "
        "for a perceptual or corpus evaluation.",
        "architecture",
    )


# ---------------------------------------------------------------------------
# Lab: synthesis, tuning, beating
# ---------------------------------------------------------------------------

def fig_source_filter():
    fig, ax = plt.subplots(figsize=(7.6, 3.6))
    f = np.linspace(80, 4000, 800)
    f0 = note_to_frequency("C3")
    ks = np.arange(1, 16)
    fk = ks * f0
    ak = np.array([harmonic_amplitude(int(k), f0) for k in ks])
    cont = np.array([harmonic_amplitude(max(1, int(round(ff / f0))), f0) * (ff / f0 > 0.5) for ff in f])
    # continuous envelope of the bump × 1/k
    env = (0.5 + 0.85 * np.exp(-0.5 * ((np.log(f) - np.log(2800)) / 0.5) ** 2)) / np.maximum(f / f0, 1)
    ax.plot(f, env, color=NAVY, lw=1.8, label="continuous envelope A(f)")
    ax.vlines(fk[:HARMONIC_COUNT], 0, ak[:HARMONIC_COUNT], color=TERR, lw=2.2, label="k = 1…8 (used)")
    ax.plot(fk[:HARMONIC_COUNT], ak[:HARMONIC_COUNT], "o", color=TERR, ms=5)
    ax.axvspan(2500, 3500, color=GOLD, alpha=0.15, label="singer’s formant band")
    ax.set_xlim(0, 4000)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel("Relative amplitude")
    ax.set_title(r"Source–filter proxy: $A(k,f_0)=(1/k)\,(0.5+0.85\,\mathcal{N}_{\log}(kf_0;2800))$")
    ax.legend(loc="upper right")
    save(fig, "fig05_source_filter")
    record(
        "fig05_source_filter",
        "Additive source with a singer’s-formant bump",
        "Each singer is a harmonic series truncated at K=8. Amplitude combines "
        "a 1/k glottal-like tilt with a log-Gaussian resonance centered at 2.8 kHz "
        "(Sundberg’s singer’s formant region). This is a proxy, not an LPC-fitted "
        "vowel. The lab and the demo mix share this envelope.",
        "lab",
    )


def fig_harmonic_grid():
    fig, ax = plt.subplots(figsize=(7.8, 4.0))
    singers = resolve_singers(default_singers(), "equal")
    for s in singers:
        ks = np.arange(1, HARMONIC_COUNT + 1)
        ax.scatter(
            ks * s.f0,
            np.full_like(ks, s.f0, dtype=float),
            s=28,
            color=PART_COLORS[s.part],
            label=f"{s.part.title()}  {s.note}  {s.f0:.1f} Hz",
            zorder=3,
        )
        ax.hlines(s.f0, 0, HARMONIC_COUNT * s.f0, color=PART_COLORS[s.part], lw=0.6, alpha=0.35)
    # highlight 5C vs 2E
    c3 = next(s for s in singers if s.part == "BASS")
    e4 = next(s for s in singers if s.part == "TENOR")
    ax.annotate(
        "5·C3 vs 2·E4\n(just 5:4 would coincide)",
        xy=(5 * c3.f0, c3.f0),
        xytext=(2100, 220),
        fontsize=8,
        arrowprops=dict(arrowstyle="-|>", color=SLATE, lw=0.9),
        color=SLATE,
    )
    ax.set_xlabel(r"Partial frequency $k\cdot f_0$ (Hz)")
    ax.set_ylabel(r"Singer $f_0$ (Hz)")
    ax.set_title("C major SATB partial lattice (12-TET, A4=440)")
    ax.legend(loc="upper left", fontsize=8)
    ax.set_xlim(0, 2800)
    save(fig, "fig06_partial_lattice")
    record(
        "fig06_partial_lattice",
        "Partial lattice of the default C major chord",
        "Horizontal position is the frequency of each of the eight partials. "
        "Near-vertical alignments are candidate beating pairs: whenever "
        "|k f_i − m f_j| is a few hertz, the mix amplitude modulates at that "
        "difference frequency. In 12-TET the fifth partial of C3 and the second "
        "partial of E4 miss by about 5 Hz; in 5-limit just they coincide.",
        "lab",
    )


def fig_tuning_cents():
    fig, ax = plt.subplots(figsize=(7.6, 3.8))
    pcs = np.arange(12)
    names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    just = [
        1200 * np.log2(tuned_frequency(f"{n}4", "just", "C4") / note_to_frequency("C4"))
        for n in names
    ]
    pyth = [
        1200 * np.log2(tuned_frequency(f"{n}4", "pythagorean", "C4") / note_to_frequency("C4"))
        for n in names
    ]
    tet = pcs * 100
    ax.plot(pcs, tet, "o-", color=NAVY, label="12-TET (n·100 ¢)")
    ax.plot(pcs, just, "s-", color=TEAL, label="5-limit just")
    ax.plot(pcs, pyth, "^-", color=TERR, label="Pythagorean 3-limit")
    ax.axhline(400, color=SLATE, ls=":", lw=0.8)
    ax.axhline(386.31, color=TEAL, ls="--", lw=0.8, alpha=0.7)
    ax.text(4.2, 455, "12-TET M3 = 400 ¢", fontsize=8, color=NAVY)
    ax.text(4.2, 330, "just 5:4 ≈ 386.3 ¢", fontsize=8, color=TEAL)
    ax.set_xticks(pcs)
    ax.set_xticklabels(names)
    ax.set_ylabel("Interval from C (cents)")
    ax.set_xlabel("Pitch class (tonic = C)")
    ax.set_title("Tuning as a map from pitch class to log-frequency")
    ax.legend(loc="upper left")
    save(fig, "fig07_tuning_cents")
    record(
        "fig07_tuning_cents",
        "12-TET, 5-limit just, and Pythagorean intervals from C",
        "Equal temperament is the homomorphism n ↦ 2^{n/12}. Five-limit just "
        "places each pitch class at a small-integer ratio to the tonic, whose "
        "12-TET frequency is held fixed. Pythagorean tuning uses stacked 3/2 "
        "fifths. The lab keeps the bass note as 1/1. Slider cents then multiply "
        "by 2^{c/1200}.",
        "lab",
    )


def fig_beating_ce():
    fig, axes = plt.subplots(2, 1, figsize=(7.6, 5.2), sharex=False)
    sr = 44100
    t = np.arange(int(0.35 * sr)) / sr
    for ax, tuning, title in (
        (axes[0], "equal", "12-TET: 5·C3 and 2·E4 beat"),
        (axes[1], "just", "5-limit just: the same partials coincide"),
    ):
        singers = default_singers()
        # isolate bass C3 and tenor E4
        for s in singers:
            s.muted = s.part not in ("BASS", "TENOR")
        resolved = resolve_singers(singers, tuning)
        c3 = next(s for s in resolved if s.part == "BASS")
        e4 = next(s for s in resolved if s.part == "TENOR")
        p5 = np.sin(2 * np.pi * 5 * c3.f0 * t)
        p2 = np.sin(2 * np.pi * 2 * e4.f0 * t)
        mix = p5 + p2
        ax.plot(t[: int(0.25 * sr)] * 1000, mix[: int(0.25 * sr)], color=NAVY, lw=0.8)
        beat = abs(5 * c3.f0 - 2 * e4.f0)
        ax.set_ylabel("Amplitude")
        ax.set_title(f"{title}  (|5f_C − 2f_E| = {beat:.2f} Hz)")
    axes[1].set_xlabel("Time (ms)")
    fig.tight_layout()
    save(fig, "fig08_beating_ce")
    record(
        "fig08_beating_ce",
        "Beating of 5·C3 against 2·E4 in 12-TET versus just intonation",
        "Two unit-amplitude sines at nearby frequencies produce a cosine envelope "
        "at |f_a − f_b|. In 12-TET a major third is 400 ¢ rather than 386.3 ¢, so "
        "the fifth harmonic of C and the second harmonic of E differ by about "
        "5.2 Hz at this voicing. Switching the lab to 5-limit just sets the tenor "
        "to (5/4)·f_C and the beat vanishes. This is the pedagogical point of the "
        "Beating panel.",
        "lab",
    )


def fig_beat_vs_cents():
    fig, ax = plt.subplots(figsize=(7.4, 3.7))
    cents = np.linspace(-40, 40, 81)
    beats = []
    for c in cents:
        singers = default_singers()
        for s in singers:
            if s.part == "SOPRANO":
                s.cents = float(c)
        resolved = resolve_singers(singers, "equal")
        pairs = beat_pairs(resolved, max_hz=30)
        # slowest pair involving soprano, else slowest
        sop = [p for p in pairs if "SOPRANO" in (p["a"], p["b"])]
        beats.append((sop or pairs)[0]["beatHz"] if (sop or pairs) else np.nan)
    ax.plot(cents, beats, color=NAVY)
    ax.axvline(0, color=SLATE, lw=0.7, ls=":")
    ax.axvline(12, color=TERR, lw=0.8, ls="--")
    ax.text(13, max(beats) * 0.9, "preset\nSoprano +12 ¢", fontsize=8, color=TERR)
    ax.set_xlabel("Soprano deviation (cents)")
    ax.set_ylabel("Slowest soprano-involved beat (Hz)")
    ax.set_title("Beating as a function of a single-singer detune")
    save(fig, "fig09_beat_vs_cents")
    record(
        "fig09_beat_vs_cents",
        "Slowest soprano-involved beat versus soprano cents",
        "The lab enumerates |k f_i − m f_j| over k,m ≤ 8 and keeps pairs below "
        "18 Hz. Detuning one singer moves a family of those differences. The "
        "curve is piecewise because the identity of the slowest pair changes. "
        "This is a roughness proxy, not a psychoacoustic model (no Plomp–Levelt "
        "curves are fitted).",
        "lab",
    )


def fig_waveform_interference():
    fig, ax = plt.subplots(figsize=(7.8, 3.6))
    resolved = resolve_singers(default_singers(), "equal")
    t0, win = 0.0, 0.04
    t = np.linspace(t0, t0 + win, 1200)
    mix = sample_mix(t, resolved)
    for part in ("SOPRANO", "ALTO"):
        one = [s for s in resolved if s.part == part]
        ax.plot(t * 1000, sample_mix(t, one), color=PART_COLORS[part], lw=1.0, alpha=0.85, label=part.title())
    ax.plot(t * 1000, mix, color="black", lw=1.4, label="Mix")
    ax.set_xlabel("Time (ms)")
    ax.set_ylabel("Pressure (arb.)")
    ax.set_title("Waveform interference: superposition, not a nonlinear mix")
    ax.legend(ncol=3, loc="upper right")
    save(fig, "fig10_waveform_interference")
    record(
        "fig10_waveform_interference",
        "Time-domain superposition in the Acoustics Lab",
        "The white mix trace is the sum of the SATB additive sources. Colored "
        "overlays are individual parts. A late entrance (delay slider) is a time "
        "shift τ_i and therefore a phase e^{−j 2π k f_i τ_i} on every partial; "
        "frequencies can match while the interference pattern still changes.",
        "lab",
    )


def fig_chord_spectrum():
    fig, ax = plt.subplots(figsize=(7.8, 3.8))
    for tuning, ls in (("equal", "-"), ("just", "--"), ("pythagorean", ":")):
        buf = mix_buffer(resolve_singers(default_singers(), tuning), 44100, 0.25)
        hz, mag = spectrum(buf, 44100, 3500)
        ax.plot(hz, mag / mag.max(), ls, color=TUNING_COLORS[tuning], lw=1.2, label=tuning)
    ax.set_xlim(0, 3500)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel("Normalized magnitude")
    ax.set_title("Hanning-windowed FFT of a 250 ms chord buffer (0–3.5 kHz)")
    ax.legend(title="Tuning")
    save(fig, "fig11_chord_spectrum")
    record(
        "fig11_chord_spectrum",
        "Chord magnitude spectrum under three tunings",
        "The lab plots |FFT| of a 180 ms Hanning-windowed mix. Peaks sit on the "
        "partial lattice. Just intonation stacks some partials (notably the "
        "major-third coincidence), so those bins are taller and beating sidebands "
        "disappear. Pythagorean thirds are wide, which splits the same region.",
        "lab",
    )


def fig_delay_phase():
    fig, ax = plt.subplots(figsize=(7.6, 3.6))
    t = np.linspace(0, 0.05, 2000)
    singers0 = default_singers()
    singers1 = default_singers()
    for s in singers1:
        if s.part == "TENOR":
            s.delay_ms = 80
    ax.plot(t * 1000, sample_mix(t, resolve_singers(singers0, "equal")), color=NAVY, lw=1.1, label="synchronous")
    ax.plot(t * 1000, sample_mix(t, resolve_singers(singers1, "equal")), color=TERR, lw=1.1, label="tenor +80 ms")
    ax.set_xlabel("Time (ms)")
    ax.set_ylabel("Pressure (arb.)")
    ax.set_title(r"Entrance delay changes the interference pattern at identical $f_0$")
    ax.legend()
    save(fig, "fig12_delay_phase")
    record(
        "fig12_delay_phase",
        "Asynchronous entrance at matched frequencies",
        "The late-tenor preset does not detune anyone. It delays one summand. "
        "In the spectrogram of a drone this is almost invisible; in the waveform "
        "panel it is obvious. Choir blend is therefore not only an F0 problem.",
        "lab",
    )


def fig_intervals():
    fig, ax = plt.subplots(figsize=(7.8, 3.6))
    series = {}
    labels = None
    for tuning in ("equal", "just", "pythagorean"):
        rows = interval_table(resolve_singers(default_singers(), tuning))
        series[tuning] = [r["cents"] for r in rows]
        labels = [f"{r['a'][0]}–{r['b'][0]}" for r in rows]
    x = np.arange(len(labels))
    width = 0.25
    for i, tuning in enumerate(("equal", "just", "pythagorean")):
        ax.bar(x + (i - 1) * width, series[tuning], width, color=TUNING_COLORS[tuning], label=tuning)
    ax.set_xticks(x)
    ax.set_xticklabels(labels, fontsize=8)
    ax.set_ylabel("Interval (cents)")
    ax.set_title("Sounding SATB intervals after tuning (slider cents = 0)")
    ax.legend()
    save(fig, "fig13_intervals")
    record(
        "fig13_intervals",
        "Sounding interval table for the default C major voicing",
        "Cents are 1200 log2(f_hi/f_lo) on sounding fundamentals, after the "
        "tuning map. The UI lists every pair. A 12 ¢ soprano slider would shift "
        "every pair that includes soprano by 12 ¢ without changing the others.",
        "lab",
    )


# ---------------------------------------------------------------------------
# Visualizer: score, STFT, pYIN, display
# ---------------------------------------------------------------------------

def fig_pianoroll():
    fig, ax = plt.subplots(figsize=(8.0, 3.8))
    beat = 0.6
    ymap = {p: i for i, p in enumerate(VOICE_PARTS)}
    for part, pitch, start, dur in DEMO_SCORE:
        f = note_to_frequency(pitch)
        ax.barh(
            ymap[part],
            dur * beat,
            left=(start - 3) * beat,
            height=0.62,
            color=PART_COLORS[part],
            edgecolor="white",
            linewidth=0.4,
        )
        ax.text((start - 3) * beat + 0.04, ymap[part], pitch, va="center", ha="left", fontsize=7, color="white")
    ax.set_yticks(list(ymap.values()))
    ax.set_yticklabels([p.title() for p in VOICE_PARTS])
    ax.set_xlabel("Time in mix (s), excerpt starts at score beat 3")
    ax.set_title("Demo score: Star-Spangled Banner mm. 1–2 at 100 BPM")
    ax.set_xlim(0, 3.7)
    save(fig, "fig14_pianoroll")
    record(
        "fig14_pianoroll",
        "Piano-roll of the synthesized Banner excerpt",
        "The visualizer’s demo mix is not a recording. It is this SATB score, "
        "beats 3–9, rendered with the same additive singer model as the lab. "
        "Slider cents, delay, and mute rebuild the PCM and re-run analysis. "
        "Ground-truth F0 traces in the pYIN panel come from this score, not from "
        "the estimator.",
        "visualizer",
    )


def fig_banner_wave():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    fig, ax = plt.subplots(figsize=(8.0, 2.8))
    t = np.arange(len(samples)) / sr
    ax.plot(t, samples, color=NAVY, lw=0.4)
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Amplitude")
    ax.set_title(f"Synthesized SATB mix  ({dur:.2f} s, {sr} Hz)")
    ax.set_xlim(0, dur)
    save(fig, "fig15_banner_waveform")
    record(
        "fig15_banner_waveform",
        "Time-domain Banner mix at default sliders",
        "Note envelopes are 12 ms attack and a short release. Parts have fixed "
        "phase offsets so the mix is not an accidental all-in-phase pulse. Peak "
        "normalization is 0.92. This waveform is what the visualizer plays and "
        "what pYIN/STFT/LPC see in demo mode.",
        "visualizer",
    )


def fig_spectrogram():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    hop = spectrogram_hop(len(samples))
    times, hz, frames = spectrogram(samples, sr, fft_size=2048, hop=hop)
    fmin, fmax = 80, 3500
    mask = (hz >= fmin) & (hz <= fmax)
    mag = frames[mask]
    ref = mag.max()
    img = 20 * np.log10(mag / ref + 1e-12)
    img = np.clip((img + 64) / 58, 0, 1) ** 1.7
    fig, ax = plt.subplots(figsize=(8.0, 5.2))
    mesh = ax.pcolormesh(
        times,
        hz[mask],
        img,
        shading="auto",
        cmap=TURBO,
        vmin=0,
        vmax=1,
    )
    ax.set_yscale("log")
    ax.set_ylim(fmin, fmax)
    ax.set_ylabel("Frequency (Hz)")
    ax.set_xlabel("Time (s)")
    ax.set_title("STFT spectrogram of the demo mix (N=2048, log-f, −64 dB floor)")
    fig.colorbar(mesh, ax=ax, fraction=0.03, pad=0.02, label="compressed magnitude")
    save(fig, "fig16_spectrogram")
    record(
        "fig16_spectrogram",
        "Source spectrogram of the synthesized excerpt",
        "FFT size 2048 at 22.05 kHz gives 10.8 Hz bins. Hop scales as "
        "max(64, n/1800) so a long upload stays near 1800 frames. Frequency is "
        "log-mapped 80 Hz–3.5 kHz. Magnitude is converted to dB, floored at "
        "−64 dB, gamma-compressed (γ=1.7), and colored with a turbo-like map "
        "whose zero is near black — matching the UI.",
        "visualizer",
    )


def fig_display_window():
    dur = 3.68
    fig, ax = plt.subplots(figsize=(8.0, 2.6))
    ax.add_patch(Rectangle((0, 0.35), dur, 0.3, facecolor="#dde4ee", edgecolor=NAVY))
    for t in np.linspace(0.4, dur - 0.15, 6):
        start, end, play, span = view_window(t, dur)
        ax.plot([start, end], [0.5, 0.5], color=TEAL, lw=6, solid_capstyle="butt", alpha=0.35)
        ax.plot(play, 0.5, "v", color=TERR, ms=7)
    ax.axvline(dur * 0, color="none")
    ax.set_xlim(-0.05, dur + 0.15)
    ax.set_ylim(0, 1)
    ax.set_yticks([])
    ax.set_xlabel("Take time (s)")
    ax.set_title(f"Scrolling window: {DISPLAY_WINDOW_SEC} s wide, playhead at {PLAYHEAD_FRAC:.0%} from the left")
    ax.text(0.05, 0.12, "window start", fontsize=8, color=TEAL)
    ax.text(dur - 0.9, 0.12, "playhead (▼)", fontsize=8, color=TERR)
    for spine in ax.spines.values():
        spine.set_visible(False)
    ax.tick_params(length=0)
    ax.spines["bottom"].set_visible(True)
    save(fig, "fig17_display_window")
    record(
        "fig17_display_window",
        "Tape-window geometry used by the three scrolling plots",
        "All visualizer plots share a 2.2 s view. The playhead is pinned near "
        "the right edge (fraction 0.86) so new time enters from the right and "
        "the image translates left, the cinematic convention for a spectrogram "
        "that is ‘live’. Near t=0 and t=T the window clamps so it never shows "
        "empty time.",
        "visualizer",
    )


def fig_yin_cmnd():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    # a voiced frame near 0.4 s
    center = int(0.4 * sr)
    frame_n = int(sr * 0.046)
    frame = samples[center : center + frame_n]
    lags, cmnd, d, tau_min, tau_max = yin_cmnd(frame, sr)
    fig, axes = plt.subplots(2, 1, figsize=(7.6, 5.0), sharex=False)
    axes[0].plot(lags[1:tau_max], d[1:tau_max], color=NAVY, lw=1.0)
    axes[0].set_ylabel(r"$d(\tau)$")
    axes[0].set_title("YIN difference function on a 46 ms mix frame")
    axes[1].plot(lags[tau_min:tau_max], cmnd[tau_min:tau_max], color=TERR, lw=1.2)
    for t in (0.1, 0.2):
        axes[1].axhline(t, color=SLATE, ls=":", lw=0.7)
    f0, v = __import__("hamelo_acoustics_dsp", fromlist=["pyin_frame"]).pyin_frame(frame, sr)
    tau_hat = sr / f0 if f0 else np.nan
    axes[1].axvline(tau_hat, color=TEAL, lw=1.1, label=f"vote F0={f0:.1f} Hz, v={v:.2f}")
    axes[1].set_xlabel("Lag τ (samples)")
    axes[1].set_ylabel("CMND")
    axes[1].legend(loc="upper right")
    axes[1].set_title("Cumulative-mean-normalized difference; 20 thresholds in {0.01…0.20}")
    fig.tight_layout()
    save(fig, "fig18_yin_cmnd")
    record(
        "fig18_yin_cmnd",
        "YIN difference function and CMND on a mix frame",
        "d(τ)=Σ_j (x_j − x_{j+τ})², then CMND(τ)=τ d(τ) / Σ_{k=1}^τ d(k). "
        "pYIN-style voting (Mauch & Dixon, without their HMM) takes the first "
        "dip below each of 20 thresholds, parabolic-interpolates the lag, and "
        "histogram-votes. Voicing is 1−CMND(τ*). On a SATB mix this estimates "
        "a dominant periodicity, not four F0s. The UI therefore overlays score "
        "F0 traces in demo mode.",
        "visualizer",
    )


def fig_pyin_vs_model():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    hop = pyin_hop_sec(dur)
    times, f0s, voic = pyin_window(samples, sr, hop_sec=hop)
    singers = default_singers()
    fig, ax = plt.subplots(figsize=(8.0, 4.2))
    voiced = voic > 0.12
    ax.scatter(times[voiced], f0s[voiced], c=f0s[voiced], cmap="coolwarm", s=10, zorder=3, label="pYIN on mix")
    ax.scatter(times[~voiced], f0s[~voiced], s=6, facecolors="none", edgecolors="#bbbbbb", label="low voicing")
    for part in VOICE_PARTS:
        tf, ff = [], []
        for t in times[::2]:
            parts = dict(model_f0_at(t, singers, "equal"))
            if part in parts:
                tf.append(t)
                ff.append(parts[part])
        ax.plot(tf, ff, color=PART_COLORS[part], lw=1.4, label=part.title())
    ax.set_yscale("log")
    ax.set_ylim(80, 700)
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Frequency (Hz)")
    ax.set_title("pYIN on the mix versus SATB model F0 (demo only)")
    ax.legend(ncol=3, loc="upper right", fontsize=8)
    save(fig, "fig19_pyin_vs_model")
    record(
        "fig19_pyin_vs_model",
        "Single-F0 estimator versus known SATB trajectories",
        "pYIN sees a polyphonic mixture and returns one lag. It often locks to "
        "the strongest or most periodic partial family (frequently alto/tenor in "
        "this voicing) and jumps at note changes. Colored lines are not estimates: "
        "they are soundingFrequency(score note, tuning, cents). On an upload those "
        "lines are omitted because there is no score.",
        "visualizer",
    )


def fig_voicing():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    times, f0s, voic = pyin_window(samples, sr, hop_sec=pyin_hop_sec(dur))
    fig, ax = plt.subplots(figsize=(7.8, 2.8))
    ax.plot(times, voic, color=NAVY, lw=1.2)
    ax.axhline(0.12, color=TERR, ls="--", lw=0.9, label="display threshold 0.12")
    ax.set_ylim(0, 1)
    ax.set_xlabel("Time (s)")
    ax.set_ylabel("Voicing")
    ax.set_title("pYIN voicing on the demo mix")
    ax.legend(loc="lower right")
    save(fig, "fig20_voicing")
    record(
        "fig20_voicing",
        "Voicing track used to gate F0, harmonics, and note labels",
        "Voicing is 1−CMND at the voted lag, clipped to [0,1]. The UI treats "
        "voicing ≤ 0.12 as unpitched: F0 chips show an em dash and harmonic "
        "rulers are suppressed. This is a periodicity score, not a probabilistic "
        "speech VAD.",
        "visualizer",
    )


# ---------------------------------------------------------------------------
# LPC / resonance
# ---------------------------------------------------------------------------

def fig_lpc_pipeline():
    fig, ax = plt.subplots(figsize=(8.4, 2.8))
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 3)
    ax.axis("off")
    ax.set_title("LPC vocal-resonance chain (100 ms frame at the playhead)")
    labels = [
        "x[n]\n100 ms",
        "Hamming",
        "pre-emph\n1-0.97 z^-1",
        "r[ℓ]\nℓ≤24",
        "Levinson–\nDurbin a_k",
        "|1/A(e^jw)|",
        "peaks →\nF1 F2 F3",
    ]
    for i, lab in enumerate(labels):
        box(ax, 0.2 + i * 1.67, 0.85, 1.5, 1.4, lab, fontsize=8, fc="#eef3f8" if i % 2 == 0 else "#f7efe8")
        if i < len(labels) - 1:
            arrow(ax, 0.2 + i * 1.67 + 1.5, 1.55, 0.2 + (i + 1) * 1.67, 1.55)
    save(fig, "fig21_lpc_pipeline")
    record(
        "fig21_lpc_pipeline",
        "Linear predictive coding pipeline in the visualizer",
        "A 100 ms frame is Hamming-windowed and pre-emphasized (α=0.97) to "
        "flatten the glottal tilt. Autocorrelation lags 0…24 feed Levinson–Durbin, "
        "yielding an all-pole polynomial A(z)=1+Σ a_k z^{−k}. The spectral envelope "
        "is |1/A(e^{jω})|, matching scipy.signal.freqz([1], a). Formants are local "
        "maxima assigned to F1∈[200,1200], F2∈[600,2800], F3∈[1400,3800] Hz with "
        "180 Hz separation.",
        "visualizer",
    )


def fig_fft_lpc():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    times, f0s, voic = pyin_window(samples, sr, hop_sec=0.03)
    t = 0.45
    i = int(np.argmin(np.abs(times - t)))
    res = analyze_vocal_resonance(samples, sr, t, float(f0s[i]), float(voic[i]))
    fig, ax = plt.subplots(figsize=(8.0, 4.2))
    spec_db = db(res["spec_mag"])
    lpc_db = db(res["lpc_mag"])
    spec_db -= spec_db.max()
    lpc_db -= lpc_db.max()
    ax.plot(res["spec_hz"], spec_db, color="#6b5ca5", lw=0.9, alpha=0.85, label="FFT |X(f)|")
    ax.plot(res["lpc_hz"], lpc_db, color="black", lw=1.8, label="LPC envelope p=24")
    ax.axvspan(SINGER_FORMANT_LO, SINGER_FORMANT_HI, color=GOLD, alpha=0.12, label="2.5–3.5 kHz")
    for h in res["harmonics"][:12]:
        ax.axvline(h, color="#cccccc", lw=0.6, ls="--")
    colors = {"F1": "#2f6f4e", "F2": "#3d5a80", "F3": "#8b3a62"}
    for lab, hz in res["formants"]:
        ax.axvline(hz, color=colors[lab], lw=1.2)
        ax.text(hz + 20, -3, f"{lab}\n{hz:.0f} Hz", color=colors[lab], fontsize=8)
    ax.set_xlim(0, 4000)
    ax.set_ylim(-55, 3)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel("Level (dB, peak-normalized)")
    ax.set_title(
        f"Playhead t={t:.2f} s   F0={res['f0']:.1f} Hz ({res['note']} {res['cents']:+.0f} ¢)   SF={100*res['singer_formant_ratio']:.1f}%"
    )
    ax.legend(loc="lower left")
    save(fig, "fig22_fft_lpc")
    record(
        "fig22_fft_lpc",
        "FFT spectrum and LPC envelope at one playhead",
        "Violet: periodogram of the Hamming frame. Black: all-pole envelope. "
        "Dashed verticals: k·F0. Colored lines: assigned F1–F3. Gold band: "
        "singer’s-formant analysis region. On a four-voice mix these ‘formants’ "
        "are resonances of the mixture envelope, not a single vocal tract. The "
        "UI states that caveat; a sustained-vowel upload is the intended input "
        "for F1–F3.",
        "visualizer",
    )


def fig_singer_formant():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    times = np.linspace(0.15, dur - 0.15, 40)
    ratios = []
    sf_hz = []
    for t in times:
        res = analyze_vocal_resonance(samples, sr, float(t), 200.0, 1.0)
        ratios.append(res["singer_formant_ratio"])
        sf_hz.append(res["singer_formant_hz"] if res["singer_formant_hz"] else np.nan)
    fig, axes = plt.subplots(2, 1, figsize=(7.8, 4.6), sharex=True)
    axes[0].plot(times, np.array(ratios) * 100, color=NAVY)
    axes[0].set_ylabel("SF band / 80–4000 Hz (%)")
    axes[0].set_title("Singer’s-formant energy ratio on the LPC envelope")
    axes[1].plot(times, sf_hz, "o", color=TERR, ms=4)
    axes[1].axhspan(2500, 3500, color=GOLD, alpha=0.15)
    axes[1].set_ylabel("Peak in band (Hz)")
    axes[1].set_xlabel("Time (s)")
    axes[1].set_ylim(2300, 3700)
    fig.tight_layout()
    save(fig, "fig23_singer_formant")
    record(
        "fig23_singer_formant",
        "Singer’s-formant band statistics over the excerpt",
        "Ratio is Σ |E(f)|² on 2.5–3.5 kHz divided by Σ |E(f)|² on 80–4000 Hz, "
        "using the LPC envelope E. The peak is the tallest LPC local maximum "
        "inside the band. Because the additive model plants a bump at 2.8 kHz, "
        "the demo mix shows energy here by construction. On a real upload the "
        "same statistic is an estimate of clustered F3–F5 energy (Sundberg), "
        "not proof of ‘ring’.",
        "visualizer",
    )


def fig_lpc_order():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    t = 0.5
    raw = __import__("hamelo_acoustics_dsp", fromlist=["extract_segment"]).extract_segment(samples, sr, t, 0.1)
    raw = raw * hamming(len(raw))
    emp = preemphasize(raw)
    fig, ax = plt.subplots(figsize=(7.8, 4.0))
    for order, color in ((8, "#a0a0a0"), (16, TEAL), (24, "black"), (40, TERR)):
        a = lpc(emp, order)
        hz, mag = lpc_envelope(a, sr, 4000, 2048)
        ax.plot(hz, db(mag) - db(mag).max(), color=color, lw=1.3, label=f"p={order}")
    ax.set_xlim(0, 4000)
    ax.set_ylim(-40, 3)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel("Envelope (dB)")
    ax.set_title("LPC order as a bias–variance control on the spectral envelope")
    ax.legend()
    save(fig, "fig24_lpc_order")
    record(
        "fig24_lpc_order",
        "Effect of LPC order on the same 100 ms frame",
        "Rule of thumb in speech: p ≈ fs/1000 + 2 to +4, so p=24 at 22.05 kHz "
        "is the product default (and the librosa snippet’s order). Low p underfits "
        "formants; high p follows harmonics and invents peaks — the high-F0 "
        "failure mode. Order is not learned; it is a hyperparameter.",
        "visualizer",
    )


def fig_high_f0_caveat():
    sr = ANALYSIS_SR
    t = np.arange(int(0.1 * sr)) / sr
    fig, axes = plt.subplots(1, 2, figsize=(8.2, 3.6), sharey=True)
    for ax, f0, title in ((axes[0], 130.0, "Low F0 (bass-ish 130 Hz)"), (axes[1], 700.0, "High F0 (soprano 700 Hz)")):
        x = np.zeros_like(t)
        for k in range(1, 20):
            x += harmonic_amplitude(k, f0) * np.sin(2 * np.pi * k * f0 * t)
        x *= hamming(len(x))
        a = lpc(preemphasize(x), 24)
        hz, mag = lpc_envelope(a, sr, 4000, 2048)
        spec = np.abs(np.fft.rfft(x, 4096))
        sh = np.fft.rfftfreq(4096, 1 / sr)
        ax.plot(sh[(sh > 0) & (sh < 4000)], db(spec[(sh > 0) & (sh < 4000)]) - db(spec).max(), color="#6b5ca5", lw=0.8, alpha=0.8)
        ax.plot(hz, db(mag) - db(mag).max(), color="black", lw=1.6)
        ax.set_xlim(0, 4000)
        ax.set_title(title)
        ax.set_xlabel("Hz")
    axes[0].set_ylabel("dB")
    fig.suptitle("LPC can track harmonics when F0 is high (undersampled envelope)", y=1.02, fontsize=11)
    fig.tight_layout()
    save(fig, "fig25_high_f0")
    record(
        "fig25_high_f0",
        "High-F0 identifiability problem for LPC formants",
        "An all-pole envelope is identified from samples of a harmonic line "
        "spectrum. When F0 is large, few partials fall in the formant region and "
        "Levinson–Durbin fits the teeth of the comb. The visualizer therefore "
        "refuses to treat every LPC peak as a vocal-tract resonance and asks for "
        "a stable vowel. This is a statement about information, not a bug in the "
        "Levinson recursion.",
        "visualizer",
    )


def fig_poles():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    res = analyze_vocal_resonance(samples, sr, 0.45, 200.0, 1.0)
    roots = np.roots(res["coeffs"])
    fig, ax = plt.subplots(figsize=(4.6, 4.6))
    th = np.linspace(0, 2 * np.pi, 400)
    ax.plot(np.cos(th), np.sin(th), color="#cccccc", lw=1)
    ax.scatter(roots.real, roots.imag, s=22, color=NAVY, zorder=3)
    # formant frequencies from pole angle
    for r in roots:
        if np.abs(r) < 0.75:
            continue
        ang = np.angle(r)
        if ang <= 0:
            continue
        hz = ang * sr / (2 * np.pi)
        if 180 < hz < 3900:
            ax.annotate(f"{hz:.0f}", (r.real, r.imag), fontsize=7, color=TERR)
    ax.set_aspect("equal")
    ax.set_xlim(-1.15, 1.15)
    ax.set_ylim(-1.15, 1.15)
    ax.set_xlabel("Re")
    ax.set_ylabel("Im")
    ax.set_title("LPC poles of A(z) on the z-plane (p=24)")
    ax.axhline(0, color="#e0e0e0", lw=0.6)
    ax.axvline(0, color="#e0e0e0", lw=0.6)
    save(fig, "fig26_lpc_poles")
    record(
        "fig26_lpc_poles",
        "Pole plot of the order-24 predictor",
        "A stable all-pole filter has poles inside the unit circle. Angle arg(p) "
        "maps to frequency (fs/2π) arg(p); radius is bandwidth. The visualizer "
        "does not currently display this plot — it peak-picks |1/A|. The figure "
        "is the linear-algebra view of the same object.",
        "visualizer",
    )


def fig_preemphasis():
    samples, sr, dur = synthesize_banner(default_singers(), "equal")
    raw = __import__("hamelo_acoustics_dsp", fromlist=["extract_segment"]).extract_segment(samples, sr, 0.45, 0.1)
    raw_w = raw * hamming(len(raw))
    emp = preemphasize(raw_w)
    fig, ax = plt.subplots(figsize=(7.6, 3.6))
    for sig, lab, col in ((raw_w, "Hamming only", "#888888"), (emp, r"after $1-0.97z^{-1}$", NAVY)):
        n = 4096
        mag = np.abs(np.fft.rfft(sig, n))
        hz = np.fft.rfftfreq(n, 1 / sr)
        ax.plot(hz, db(mag) - db(mag).max(), color=col, lw=1.2, label=lab)
    ax.set_xlim(0, 4000)
    ax.set_xlabel("Hz")
    ax.set_ylabel("dB")
    ax.set_title("Pre-emphasis flattens the spectral tilt before LPC")
    ax.legend()
    save(fig, "fig27_preemphasis")
    record(
        "fig27_preemphasis",
        "Pre-emphasis on the analysis frame",
        "The first-difference filter 1−0.97 z^{−1} is a standard speech front-end "
        "step. It reduces the dynamic range LPC must spend on the glottal −6 dB/oct "
        "tilt so poles can model the tract. The product applies it only to the LPC "
        "path, not to the spectrogram display.",
        "visualizer",
    )


def fig_upload_control():
    fig, ax = plt.subplots(figsize=(8.0, 4.4))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6)
    ax.axis("off")
    ax.set_title("Demo mix versus upload: what is identified")
    box(ax, 0.4, 3.3, 4.3, 2.3, "Demo mix\n\nknown score, known sliders\nmodel F0 overlay ON\nsynthesizeBanner rebuilds PCM\nwhen cents / delay / mute change", fc="#f7efe8", ec=TERR, fontsize=8.5)
    box(ax, 5.3, 3.3, 4.3, 2.3, "Upload\n\nunknown source\nmodel F0 overlay OFF\nsliders dimmed (they do not\nedit the file)\nfirst 180 s, mono 22.05 kHz", fc="#eef3f8", fontsize=8.5)
    box(ax, 2.0, 0.4, 6.0, 2.2, "Shared estimators on whatever PCM is loaded\npYIN  ·  STFT strip  ·  LPC F1–F3 + singer’s formant\nScrubbing is a playhead on the take, not a musical score position", fc="#eef6f1", ec=TEAL, fontsize=8.5)
    arrow(ax, 2.5, 3.3, 4.2, 2.6)
    arrow(ax, 7.5, 3.3, 5.8, 2.6)
    save(fig, "fig28_upload_vs_demo")
    record(
        "fig28_upload_vs_demo",
        "Identified versus unidentified sources",
        "The visualizer is honest about supervision. Score overlays exist only "
        "when the PCM was generated from that score. An uploaded WAV/MP3/video "
        "is treated as an unidentified mixture: the same estimators run, but no "
        "SATB ground truth is drawn, and singer sliders are disabled.",
        "visualizer",
    )


def fig_complexity():
    fig, ax = plt.subplots(figsize=(8.0, 3.2))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4)
    ax.axis("off")
    ax.set_title("When work runs: once per take versus once per animation frame")
    box(ax, 0.3, 1.5, 4.4, 2.1, "Once per mix change\n\nsynthesizeBanner or decode\nSTFT (hop ~ n/1800)\npYIN (hop ~ T/350)\npaint spectrogram strip", fc="#f7efe8", ec=TERR, fontsize=8.5)
    box(ax, 5.3, 1.5, 4.4, 2.1, "Once per animation frame\n\nviewWindow(playhead)\nblit strip (bilinear pan)\nLPC 100 ms @ playhead\nF0 nearest-neighbour lookup", fc="#eef6f1", ec=TEAL, fontsize=8.5)
    ax.text(5, 0.45, "Hop heuristics cap ≈ 1800 STFT frames and ≈ 350 F0 frames, including 180 s uploads.", ha="center", fontsize=8, color=SLATE)
    save(fig, "fig29_complexity")
    record(
        "fig29_complexity",
        "Computational schedule of the visualizer",
        "The STFT and pYIN tracks are not recomputed on every frame. They run "
        "once after the mix identity changes, deferred 20 ms so decode can yield "
        "the UI thread. LPC is cheap enough to run at the playhead inside "
        "requestAnimationFrame. Hop sizes grow with duration so a long upload "
        "cannot allocate an unbounded spectrogram. Synthesis uses a sine LUT "
        "and note-wise loops rather than a naive per-sample sin() over SATB×K.",
        "architecture",
    )


def fig_feature_vector():
    fig, ax = plt.subplots(figsize=(8.2, 3.4))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4)
    ax.axis("off")
    ax.set_title("Feature vector the two tabs already compute (unsupervised)")
    items = [
        (0.2, "f0, voicing"),
        (1.85, "note, cents"),
        (3.5, "F1, F2, F3"),
        (5.15, "SF ratio"),
        (6.6, "beat vector"),
        (8.2, "interval ¢"),
    ]
    for x, lab in items:
        box(ax, x, 1.5, 1.55, 1.3, lab, fontsize=8.5, fc="#eef3f8")
    box(ax, 1.5, 0.25, 7.0, 0.9, "Downstream (not implemented): clustering takes, tracking a singer over rehearsal weeks, or training a small head", fontsize=8, fc="#f7efe8", ec=TERR)
    save(fig, "fig30_features")
    record(
        "fig30_features",
        "Unsupervised features already sitting in the UI",
        "If Hamelo later trains anything, these are the obvious inputs: "
        "periodicity, 12-TET residual, three formant frequencies, singer’s-formant "
        "energy, the slow-beat list, and SATB interval cents. They are computed "
        "now for display. No weights are fit.",
        "architecture",
    )


def fig_eq_additive():
    fig, ax = plt.subplots(figsize=(8.0, 2.2))
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.text(
        0.5,
        0.55,
        r"$x_i(t)=\sum_{k=1}^{K} A_{ik}\sin(2\pi k f_i (t-\tau_i)+\phi_{ik}),\quad x(t)=\sum_i x_i(t)$",
        ha="center",
        va="center",
        fontsize=13,
    )
    ax.text(0.5, 0.15, "Acoustics Lab and Banner synth (K = 8)", ha="center", fontsize=9, color=SLATE)
    save(fig, "fig31_eq_additive")
    record(
        "fig31_eq_additive",
        "Additive SATB mixture",
        "The only source of sound in both tabs’ demo path. A_ik is the singer’s-formant "
        "proxy; f_i comes from the tuning map times 2^{cents/1200}; τ_i is the delay slider.",
        "lab",
    )


def fig_eq_lpc():
    fig, ax = plt.subplots(figsize=(8.0, 2.4))
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.text(
        0.5,
        0.62,
        r"$\hat{x}_n = -\sum_{k=1}^{p} a_k x_{n-k},\quad A(z)=\sum_{k=0}^{p} a_k z^{-k},\quad E(\omega)=|1/A(e^{j\omega})|$",
        ha="center",
        va="center",
        fontsize=12,
    )
    ax.text(
        0.5,
        0.18,
        r"Levinson–Durbin on $r_\ell=\sum_n x_n x_{n+\ell},\quad p=24$",
        ha="center",
        fontsize=11,
    )
    save(fig, "fig32_eq_lpc")
    record(
        "fig32_eq_lpc",
        "All-pole LPC envelope",
        "Linear prediction is the unique minimum-MSE autoregressive fit of order p. "
        "It is not a neural envelope decoder. Peaks of E(ω) are candidate formants.",
        "visualizer",
    )


def build_all():
    apply_style()
    fig_system()
    fig_lab_audio_graph()
    fig_visualizer_pipeline()
    fig_ml_reading()
    fig_source_filter()
    fig_harmonic_grid()
    fig_tuning_cents()
    fig_beating_ce()
    fig_beat_vs_cents()
    fig_waveform_interference()
    fig_chord_spectrum()
    fig_delay_phase()
    fig_intervals()
    fig_pianoroll()
    fig_banner_wave()
    fig_spectrogram()
    fig_display_window()
    fig_yin_cmnd()
    fig_pyin_vs_model()
    fig_voicing()
    fig_lpc_pipeline()
    fig_fft_lpc()
    fig_singer_formant()
    fig_lpc_order()
    fig_high_f0_caveat()
    fig_poles()
    fig_preemphasis()
    fig_upload_control()
    fig_complexity()
    fig_feature_vector()
    fig_eq_additive()
    fig_eq_lpc()
    CAPTIONS_JSON.write_text(json.dumps(FIGURES, indent=2), encoding="utf-8")
    print(f"captions -> {CAPTIONS_JSON}  ({len(FIGURES)} figures)")


if __name__ == "__main__":
    build_all()
