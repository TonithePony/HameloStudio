#!/usr/bin/env python3
"""Export Results figures from SYNTHETIC seed CSV (not a user study)."""

from __future__ import annotations

import csv
import re
from collections import Counter, defaultdict
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager
from matplotlib.patches import FancyBboxPatch, Rectangle, FancyArrowPatch

OUT = Path(__file__).resolve().parent
CSV_PATH = OUT / "synthetic_sessions.csv"
PITCH_COLOR = "#1f4e79"
RHYTHM_COLOR = "#b85c38"
GRID = "#d0d0d0"
PART_COLORS = {
    "SOPRANO": "#1f4e79",
    "ALTO": "#3d6b99",
    "TENOR": "#7a4a2b",
    "BASS": "#b85c38",
}


def load_rows() -> list[dict[str, str]]:
    if not CSV_PATH.exists():
        raise SystemExit(f"Missing {CSV_PATH}. Run: cd web && npm run db:export-csv")
    with CSV_PATH.open(newline="") as f:
        rows = list(csv.DictReader(f))
    return attach_week_index(rows)


def attach_week_index(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    """Accept both the authored dump (weekIndex) and a DB dump (createdAt)."""
    if not rows:
        return rows
    if any((row.get("weekIndex") or "").strip() != "" for row in rows):
        return rows

    by_email: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        by_email[row.get("email") or ""].append(row)

    out: list[dict[str, str]] = []
    for group in by_email.values():
        if all((r.get("daysAgo") or "").strip() != "" for r in group):
            group.sort(key=lambda r: -int(r["daysAgo"]))
        else:
            group.sort(key=lambda r: r.get("createdAt") or "")
        for i, row in enumerate(group):
            filled = dict(row)
            filled["weekIndex"] = str(i)
            out.append(filled)
    return out


def apply_style() -> None:
    times = font_manager.findfont("Times New Roman")
    font_manager.fontManager.addfont(times)
    plt.rcParams.update(
        {
            "font.family": "Times New Roman",
            "font.size": 10,
            "axes.labelsize": 11,
            "axes.titlesize": 11,
            "legend.fontsize": 9,
            "xtick.labelsize": 9,
            "ytick.labelsize": 9,
            "axes.linewidth": 0.8,
            "axes.edgecolor": "black",
            "axes.labelcolor": "black",
            "xtick.color": "black",
            "ytick.color": "black",
            "text.color": "black",
            "figure.facecolor": "white",
            "axes.facecolor": "white",
            "savefig.facecolor": "white",
            "savefig.edgecolor": "white",
            "savefig.dpi": 300,
            "pdf.fonttype": 42,
            "ps.fonttype": 42,
            "svg.fonttype": "none",
            "axes.spines.top": False,
            "axes.spines.right": False,
            "legend.frameon": False,
            "lines.linewidth": 1.6,
        }
    )


def save(fig: plt.Figure, stem: str) -> None:
    for ext in ("pdf", "png", "svg"):
        path = OUT / f"{stem}.{ext}"
        fig.savefig(path, bbox_inches="tight", pad_inches=0.04)
        print(f"wrote {path}")
    plt.close(fig)


def demo_series(rows: list[dict[str, str]]) -> tuple[list[int], list[float], list[float]]:
    demo = [r for r in rows if r["email"] == "demo@hamelostudio.local"]
    demo.sort(key=lambda r: int(r["weekIndex"]))
    weeks = [int(r["weekIndex"]) + 1 for r in demo]
    pitch = [float(r["pitchScore"]) * 100 for r in demo]
    rhythm = [float(r["rhythmScore"]) * 100 for r in demo]
    return weeks, pitch, rhythm


def fig1_progress(rows: list[dict[str, str]]) -> None:
    weeks, pitch, rhythm = demo_series(rows)
    fig, ax = plt.subplots(figsize=(3.5, 2.6))
    x = np.arange(len(weeks))
    ax.plot(x, pitch, "-o", color=PITCH_COLOR, markersize=5.5, label="Pitch accuracy")
    ax.plot(x, rhythm, "-s", color=RHYTHM_COLOR, markersize=5.5, label="Rhythm score")
    ax.set_xticks(x, [f"W{w}" for w in weeks])
    ax.set_xlim(-0.25, len(weeks) - 0.75)
    ax.set_ylim(50, 100)
    ax.set_ylabel("Score (%)")
    ax.set_xlabel("Synthetic week (demo singer)")
    ax.yaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend(loc="lower right")
    save(fig, "fig1_progress")


def fig1_deltas(rows: list[dict[str, str]]) -> None:
    _, pitch, rhythm = demo_series(rows)
    # Last three weeks match the original 0.72 / 0.78 / 0.85 illustration.
    p, r = pitch[-3:], rhythm[-3:]
    pitch_d = [p[1] - p[0], p[2] - p[1], p[2] - p[0]]
    rhythm_d = [r[1] - r[0], r[2] - r[1], r[2] - r[0]]
    fig, ax = plt.subplots(figsize=(3.5, 2.6))
    labels = ["W4 → W5", "W5 → W6", "W4 → W6"]
    x = np.arange(len(labels))
    w = 0.36
    b1 = ax.bar(x - w / 2, pitch_d, w, color=PITCH_COLOR, label="Pitch")
    b2 = ax.bar(x + w / 2, rhythm_d, w, color=RHYTHM_COLOR, label="Rhythm")
    ax.bar_label(b1, fmt="%.0f", padding=2, fontsize=8)
    ax.bar_label(b2, fmt="%.0f", padding=2, fontsize=8)
    ax.set_xticks(x, labels)
    ax.set_ylabel("Change (percentage points)")
    ax.set_xlabel("Demo singer, last three synthetic weeks")
    ax.set_ylim(0, 18)
    ax.set_yticks([0, 5, 10, 15])
    ax.yaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend()
    save(fig, "fig1_deltas")


def fig1_combined(rows: list[dict[str, str]]) -> None:
    weeks, pitch, rhythm = demo_series(rows)
    fig, axes = plt.subplots(1, 2, figsize=(7.16, 2.7))

    ax = axes[0]
    x = np.arange(len(weeks))
    ax.plot(x, pitch, "-o", color=PITCH_COLOR, markersize=5.5, label="Pitch accuracy")
    ax.plot(x, rhythm, "-s", color=RHYTHM_COLOR, markersize=5.5, label="Rhythm score")
    ax.set_xticks(x, [f"W{w}" for w in weeks])
    ax.set_ylim(50, 100)
    ax.set_ylabel("Score (%)")
    ax.set_xlabel("Synthetic week (demo singer)")
    ax.yaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend(loc="lower right")
    ax.text(-0.18, 1.08, "(a)", transform=ax.transAxes, fontsize=11, fontweight="bold")

    ax = axes[1]
    p, r = pitch[-3:], rhythm[-3:]
    labels = ["W4→W5", "W5→W6", "W4→W6"]
    x = np.arange(len(labels))
    w = 0.36
    ax.bar(x - w / 2, [p[1] - p[0], p[2] - p[1], p[2] - p[0]], w, color=PITCH_COLOR, label="Pitch")
    ax.bar(x + w / 2, [r[1] - r[0], r[2] - r[1], r[2] - r[0]], w, color=RHYTHM_COLOR, label="Rhythm")
    ax.set_xticks(x, labels)
    ax.set_ylabel("Change (pp)")
    ax.set_xlabel("Last three weeks")
    ax.set_ylim(0, 18)
    ax.set_yticks([0, 5, 10, 15])
    ax.yaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend()
    ax.text(-0.18, 1.08, "(b)", transform=ax.transAxes, fontsize=11, fontweight="bold")

    fig.tight_layout(w_pad=2.2)
    save(fig, "fig1_combined")


def fig2_inventory() -> None:
    fig, ax = plt.subplots(figsize=(3.5, 2.4))
    parts = ["Soprano", "Alto", "Tenor", "Bass"]
    counts = [6, 6, 6, 6]
    bars = ax.bar(parts, counts, color=["#1f4e79", "#3d6b99", "#7a4a2b", "#b85c38"], width=0.62)
    ax.bar_label(bars, fmt="%d", padding=2, fontsize=9)
    ax.set_ylabel("Notes in demo score")
    ax.set_xlabel("Voice part")
    ax.set_ylim(0, 8)
    ax.yaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.set_yticks([0, 2, 4, 6, 8])
    save(fig, "fig2_inventory")


# DEMO_SCORE in web/src/lib/score-data.ts. Frequencies match noteToFrequency (A4 = 440 Hz).
DEMO_PITCHES = {
    "Soprano": ["G4", "E4", "C4", "E4", "G4", "C5"],
    "Alto": ["G4", "E4", "C4", "E4", "E4", "E4"],
    "Tenor": ["G3", "E3", "C3", "C4", "D4", "C4"],
    "Bass": ["G3", "E3", "C3", "C4", "B3", "A3"],
}
DEMO_DURATIONS = [0.5, 0.5, 1, 1, 1, 2]


def pitch_to_hz(pitch: str) -> int:
    match = re.match(r"^([A-G])(#|b)?(\d)$", pitch)
    if not match:
        raise ValueError(pitch)
    letter, accidental, octave_s = match.groups()
    semitone = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[letter]
    if accidental == "#":
        semitone += 1
    elif accidental == "b":
        semitone -= 1
    midi = (int(octave_s) + 1) * 12 + semitone
    return int(round(440 * (2 ** ((midi - 69) / 12))))


def format_score_cell(pitch: str) -> str:
    return f"{pitch} {pitch_to_hz(pitch)}Hz"


def format_beats(duration: float) -> str:
    return str(int(duration)) if duration == int(duration) else str(duration)


def demo_score_rows() -> tuple[list[str], list[list[str]]]:
    labels = ["Soprano", "Alto", "Tenor", "Bass", "Duration (beats)"]
    cells = [[format_score_cell(p) for p in pitches] for pitches in DEMO_PITCHES.values()]
    cells.append([format_beats(d) for d in DEMO_DURATIONS])
    return labels, cells


def fig10_demo_score() -> None:
    labels, cells = demo_score_rows()
    fig, ax = plt.subplots(figsize=(7.16, 1.9))
    ax.axis("off")
    table = ax.table(
        cellText=cells,
        rowLabels=labels,
        colLabels=[str(i) for i in range(1, 7)],
        loc="center",
        cellLoc="center",
        rowLoc="center",
    )
    table.auto_set_font_size(False)
    table.set_fontsize(8)
    table.scale(1.0, 1.58)
    for (row, col), cell in table.get_celld().items():
        cell.set_edgecolor(GRID)
        cell.set_linewidth(0.5)
        cell.set_height(0.14)
        text = cell.get_text()
        text.set_fontfamily("Times New Roman")
        text.set_color("black")
        if row == 0:
            cell.set_facecolor("#f4f7fb")
            text.set_color(PITCH_COLOR)
            text.set_fontweight("bold")
        elif col == -1:
            cell.set_facecolor("#f4f7fb")
            text.set_ha("right")
            text.set_fontweight("bold")
            if row == 5:
                cell.set_facecolor("#fbf6f3")
                text.set_color(RHYTHM_COLOR)
        elif row == 5:
            cell.set_facecolor("#fbf6f3")
        else:
            cell.set_facecolor("white")
    save(fig, "fig10_demo_score")


def fig3_intonation() -> None:
    fig, ax = plt.subplots(figsize=(5.2, 2.15))
    ax.set_xlim(-100, 100)
    ax.set_ylim(-0.55, 1.15)
    ax.axhline(0, color="black", linewidth=0.9)
    ax.add_patch(Rectangle((-30, -0.18), 60, 0.36, facecolor="#c5d7ea", edgecolor=PITCH_COLOR, linewidth=0.8))
    ax.plot([-100, 100], [0, 0], color="black", linewidth=0.9)
    for tick, label in [
        (-100, "−100¢\n(semitone)"),
        (-50, "−50¢"),
        (-30, "−30¢"),
        (0, "0¢\ntarget"),
        (30, "+30¢"),
        (50, "+50¢"),
        (100, "+100¢\n(semitone)"),
    ]:
        ax.plot([tick, tick], [-0.08, 0.08], color="black", linewidth=0.8)
        ax.text(tick, -0.38, label, ha="center", va="top", fontsize=8)
    ax.text(0, 0.52, "Scored correct  (|cents| ≤ 30)", ha="center", va="bottom", fontsize=10, color=PITCH_COLOR)
    ax.annotate("", xy=(30, 0.22), xytext=(-30, 0.22), arrowprops=dict(arrowstyle="<->", color=PITCH_COLOR, lw=1.0))
    ax.text(0, 0.28, "60¢ band", ha="center", va="bottom", fontsize=8, color=PITCH_COLOR)
    ax.set_yticks([])
    for spine in ax.spines.values():
        spine.set_visible(False)
    ax.set_xlabel("Deviation from target pitch (cents)")
    ax.tick_params(axis="x", length=0, labelbottom=False)
    save(fig, "fig3_intonation_window")


def fig4_scope() -> None:
    fig, ax = plt.subplots(figsize=(7.16, 2.35))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6)
    ax.axis("off")
    left = FancyBboxPatch(
        (0.15, 0.35), 4.7, 5.3, boxstyle="round,pad=0.08,rounding_size=0.08", linewidth=0.8, edgecolor=PITCH_COLOR, facecolor="#f4f7fb"
    )
    right = FancyBboxPatch(
        (5.15, 0.35), 4.7, 5.3, boxstyle="round,pad=0.08,rounding_size=0.08", linewidth=0.8, edgecolor=RHYTHM_COLOR, facecolor="#fbf6f3"
    )
    ax.add_patch(left)
    ax.add_patch(right)
    ax.text(2.5, 5.15, "Computed (MIR)", ha="center", fontsize=11, fontweight="bold", color=PITCH_COLOR)
    ax.text(7.5, 5.15, "Not evaluated (LLM)", ha="center", fontsize=11, fontweight="bold", color=RHYTHM_COLOR)
    left_lines = [
        "Pitch accuracy  (|cents| ≤ 30)",
        "Avg. cents deviation; pitch stability",
        "Rhythm score; tempo stability",
        "Early / late onsets  (±50 ms)",
        "Dynamics: accent, crescendo, decrescendo",
    ]
    right_lines = [
        "Model: gpt-4o-mini",
        "temperature = 0.3 (JSON Plan) and 0.2 (prose)",
        "max_tokens = 400",
        "Input is JSON features instead of audio",
    ]
    for i, line in enumerate(left_lines):
        ax.text(0.4, 4.35 - 0.7 * i, "•  " + line, ha="left", va="center", fontsize=9)
    for i, line in enumerate(right_lines):
        ax.text(5.4, 4.35 - 0.85 * i, "•  " + line, ha="left", va="center", fontsize=9)
    save(fig, "fig4_evaluation_scope")


def fig5_sections(rows: list[dict[str, str]]) -> None:
    by_part: dict[str, list[float]] = defaultdict(list)
    by_part_r: dict[str, list[float]] = defaultdict(list)
    for row in rows:
        by_part[row["voicePart"]].append(float(row["pitchScore"]) * 100)
        by_part_r[row["voicePart"]].append(float(row["rhythmScore"]) * 100)
    order = ["SOPRANO", "ALTO", "TENOR", "BASS"]
    labels = ["Soprano", "Alto", "Tenor", "Bass"]
    pitch = [sum(by_part[p]) / len(by_part[p]) for p in order]
    rhythm = [sum(by_part_r[p]) / len(by_part_r[p]) for p in order]
    fig, ax = plt.subplots(figsize=(3.5, 2.6))
    x = np.arange(len(labels))
    w = 0.36
    b1 = ax.bar(x - w / 2, pitch, w, color=PITCH_COLOR, label="Pitch")
    b2 = ax.bar(x + w / 2, rhythm, w, color=RHYTHM_COLOR, label="Rhythm")
    ax.bar_label(b1, fmt="%.0f", padding=2, fontsize=8)
    ax.bar_label(b2, fmt="%.0f", padding=2, fontsize=8)
    ax.set_xticks(x, labels)
    ax.set_ylabel("Mean score (%)")
    ax.set_xlabel("Section (synthetic sessions)")
    ax.set_ylim(0, 100)
    ax.yaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend()
    save(fig, "fig5_section_means")


def fig6_patterns(rows: list[dict[str, str]]) -> None:
    counts: Counter[str] = Counter()
    for row in rows:
        types = [t for t in row.get("patternTypes", "").split("|") if t]
        counts.update(types)
    labels = [
        "flat_ascending",
        "sharp_sustained",
        "general_flat",
        "general_sharp",
        "early",
        "late",
        "tempo_drift",
    ]
    pretty = {
        "flat_ascending": "Flat ascent",
        "sharp_sustained": "Sharp sustain",
        "general_flat": "General flat",
        "general_sharp": "General sharp",
        "early": "Early onset",
        "late": "Late onset",
        "tempo_drift": "Tempo drift",
    }
    values = [counts.get(k, 0) for k in labels]
    fig, ax = plt.subplots(figsize=(5.2, 2.6))
    y = np.arange(len(labels))
    ax.barh(y, values, color=PITCH_COLOR, height=0.64)
    ax.set_yticks(y, [pretty[k] for k in labels])
    ax.set_xlabel("Count of synthetic session flags")
    ax.set_xlim(0, max(values + [1]) + 2)
    ax.xaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    save(fig, "fig6_pattern_counts")


def fig7_ensemble(rows: list[dict[str, str]]) -> None:
    by_week_p: dict[int, list[float]] = defaultdict(list)
    by_week_r: dict[int, list[float]] = defaultdict(list)
    for row in rows:
        w = int(row["weekIndex"])
        by_week_p[w].append(float(row["pitchScore"]) * 100)
        by_week_r[w].append(float(row["rhythmScore"]) * 100)
    weeks = sorted(by_week_p)
    pitch = [sum(by_week_p[w]) / len(by_week_p[w]) for w in weeks]
    rhythm = [sum(by_week_r[w]) / len(by_week_r[w]) for w in weeks]
    fig, ax = plt.subplots(figsize=(3.5, 2.6))
    x = np.arange(len(weeks))
    ax.plot(x, pitch, "-o", color=PITCH_COLOR, markersize=5.5, label="Mean pitch")
    ax.plot(x, rhythm, "-s", color=RHYTHM_COLOR, markersize=5.5, label="Mean rhythm")
    ax.set_xticks(x, [f"W{w + 1}" for w in weeks])
    ax.set_ylim(50, 100)
    ax.set_ylabel("Choir mean score (%)")
    ax.set_xlabel("Synthetic week (all members)")
    ax.yaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend(loc="lower right")
    save(fig, "fig7_ensemble_weekly")


def _round_box(
    ax: plt.Axes,
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    body: str,
    edge: str,
    face: str,
) -> None:
    ax.add_patch(
        FancyBboxPatch(
            (x, y),
            w,
            h,
            boxstyle="round,pad=0.05,rounding_size=0.06",
            linewidth=0.8,
            edgecolor=edge,
            facecolor=face,
        )
    )
    ax.text(
        x + w / 2,
        y + h - 0.22,
        title,
        ha="center",
        va="top",
        fontsize=9,
        fontweight="bold",
        color=edge,
    )
    ax.text(
        x + w / 2,
        y + h - 0.58,
        body,
        ha="center",
        va="top",
        fontsize=7.5,
        linespacing=1.35,
        color="black",
    )


def fig8_pipeline() -> None:
    fig, ax = plt.subplots(figsize=(7.16, 2.45))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4.15)
    ax.axis("off")
    boxes = [
        (
            0.12,
            "Input (code)",
            "Compact FEATURES JSON\n8 gold examples (style)\n≤5 retrieved docs\nLast 3 sessions",
            PITCH_COLOR,
            "#f4f7fb",
        ),
        (
            2.58,
            "JSON plan (LLM)",
            "gpt-4o-mini  ·  T = 0.3\nfocus / why / exercise\nCopy ¢, %, counts\nfrom FEATURES",
            RHYTHM_COLOR,
            "#fbf6f3",
        ),
        (
            5.04,
            "Prose rewrite (LLM)",
            "gpt-4o-mini  ·  T = 0.2\nKeep Focus / Why /\nExercise structure\nKeep every number",
            RHYTHM_COLOR,
            "#fbf6f3",
        ),
        (
            7.50,
            "Grounding (code)",
            "If ¢ / % / count\nmissing from prose,\nappend numbers block\nAudio is never sent",
            PITCH_COLOR,
            "#f4f7fb",
        ),
    ]
    y, w, h = 0.72, 2.30, 2.95
    for x, title, body, edge, face in boxes:
        _round_box(ax, x, y, w, h, title, body, edge, face)
    for i in range(len(boxes) - 1):
        x0 = boxes[i][0] + w + 0.02
        x1 = boxes[i + 1][0] - 0.02
        ax.add_patch(
            FancyArrowPatch(
                (x0, y + h / 2),
                (x1, y + h / 2),
                arrowstyle="-|>",
                mutation_scale=9,
                linewidth=0.9,
                color="black",
                shrinkA=0,
                shrinkB=0,
            )
        )
    ax.plot(0.28, 0.32, "s", color="#f4f7fb", markeredgecolor=PITCH_COLOR, markersize=7)
    ax.text(0.48, 0.32, "Code", va="center", fontsize=8, color=PITCH_COLOR)
    ax.plot(1.55, 0.32, "s", color="#fbf6f3", markeredgecolor=RHYTHM_COLOR, markersize=7)
    ax.text(1.75, 0.32, "LLM call", va="center", fontsize=8, color=RHYTHM_COLOR)
    save(fig, "fig8_llm_pipeline")


def fig9_gold_rag() -> None:
    # Counts from coach-gold-examples.ts and tagged docs in coach-knowledge.ts.
    labels = [
        "Flat ascent",
        "Sharp sustain",
        "General flat",
        "General sharp",
        "Early onset",
        "Late onset",
        "Tempo drift",
        "Dynamics",
        "In-tune / phrase",
    ]
    gold = [2, 3, 0, 0, 1, 1, 0, 0, 1]
    rag = [1, 1, 1, 1, 1, 1, 1, 1, 0]
    fig, ax = plt.subplots(figsize=(5.4, 3.15))
    y = np.arange(len(labels))
    h = 0.36
    b1 = ax.barh(y + h / 2, gold, h, color=RHYTHM_COLOR, label="Gold few-shots")
    b2 = ax.barh(y - h / 2, rag, h, color=PITCH_COLOR, label="RAG tip documents")
    ax.bar_label(b1, fmt="%d", padding=2, fontsize=8)
    ax.bar_label(b2, fmt="%d", padding=2, fontsize=8)
    ax.set_yticks(y, labels)
    ax.set_xlabel("Count in source (not a quality score)")
    ax.set_xlim(0, 5)
    ax.set_xticks([0, 1, 2, 3, 4])
    ax.xaxis.grid(True, color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.legend(loc="lower right")
    ax.invert_yaxis()
    save(fig, "fig9_gold_rag_coverage")


def write_captions(n_sessions: int, n_members: int) -> None:
    labels, cells = demo_score_rows()
    score_rows = "\n".join(
        f"{lab} & " + " & ".join(row) + r" \\" for lab, row in zip(labels[:4], cells[:4])
    )
    score_duration = f"{labels[4]} & " + " & ".join(cells[4]) + r" \\"
    text = rf"""% SYNTHETIC seed data — not a user study.

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig1_progress.pdf}}
\caption{{Synthetic pitch and rhythm scores for the demonstration singer over six authored weekly sessions of \emph{{The Star-Spangled Banner}} (mm.~1--2). Not recorded audio. Relative pitch change from week~4 (0.72) to week~6 (0.85) is $(0.85-0.72)/0.72=18.1\%$.}}
\label{{fig:progress}}
\end{{figure}}

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig1_deltas.pdf}}
\caption{{Session-to-session change (percentage points) for the demonstration singer over the last three synthetic weeks (0.72, 0.78, 0.85).}}
\label{{fig:deltas}}
\end{{figure}}

\begin{{figure*}}[t]
\centering
\includegraphics[width=\textwidth]{{figures/fig1_combined.pdf}}
\caption{{(a)~Synthetic demo-singer scores over six weeks. (b)~Deltas for the last three weeks.}}
\label{{fig:combined}}
\end{{figure*}}

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig2_inventory.pdf}}
\caption{{Note counts per SATB part in the implemented demonstration score ($n=24$ notes; tempo $=100$~BPM).}}
\label{{fig:inventory}}
\end{{figure}}

\begin{{table*}}[t]
\centering
\caption{{Demonstration score for \emph{{The Star-Spangled Banner}} (mm.~1--2), as implemented in the practice module ($n=24$ notes; tempo $=100$~BPM). Equal-temperament frequencies with $A_4=440$~Hz, rounded to the nearest hertz. Columns are successive notes; the last row is duration in beats.}}
\label{{tab:demo-score}}
\begin{{tabular}}{{lcccccc}}
\hline
 & 1 & 2 & 3 & 4 & 5 & 6 \\
\hline
{score_rows}
\hline
{score_duration}
\hline
\end{{tabular}}
\end{{table*}}

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig3_intonation_window.pdf}}
\caption{{Intonation decision window used by the pitch module. A frame is counted correct if it lies within $\pm 30$~cents of the aligned target.}}
\label{{fig:intonation}}
\end{{figure}}

\begin{{figure*}}[t]
\centering
\includegraphics[width=0.92\textwidth]{{figures/fig4_evaluation_scope.pdf}}
\caption{{Scope of reported metrics. MIR quantities are computed; LLM coaching is not scored.}}
\label{{fig:scope}}
\end{{figure*}}

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig5_section_means.pdf}}
\caption{{Mean synthetic pitch and rhythm scores by SATB section ($n={n_members}$ members, ${n_sessions}$ sessions). Authored seed data, not a choir trial.}}
\label{{fig:sections}}
\end{{figure}}

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig6_pattern_counts.pdf}}
\caption{{Frequency of authored pattern flags in the synthetic seed (same description strings the dashboard aggregates as ``common errors'').}}
\label{{fig:patterns}}
\end{{figure}}

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig7_ensemble_weekly.pdf}}
\caption{{Choir-mean synthetic pitch and rhythm by week, averaging all members at each rehearsal.}}
\label{{fig:ensemble}}
\end{{figure}}

\begin{{figure*}}[t]
\centering
\includegraphics[width=0.92\textwidth]{{figures/fig8_llm_pipeline.pdf}}
\caption{{Coaching pipeline. Feature JSON, gold examples, retrieved notes, and recent sessions are assembled in code. \texttt{{gpt-4o-mini}} writes a JSON plan (temperature $0.3$) and then a prose rewrite (temperature $0.2$). A grounding pass re-inserts cents, percentages, and counts if the rewrite dropped them. Audio is not sent to the model. This figure describes architecture, not coach quality.}}
\label{{fig:llm-pipeline}}
\end{{figure*}}

\begin{{figure}}[t]
\centering
\includegraphics[width=\columnwidth]{{figures/fig9_gold_rag_coverage.pdf}}
\caption{{Coverage of authored few-shots ($n=8$ stand-in gold examples) versus rehearsal-tip documents tagged in the knowledge base ($n=8$ tips). Five additional score excerpts (lyrics and SATB intervals) are retrieved by piece title and voice part and are not shown. Zeros mark gaps in the prompt, not retrieval or generation accuracy.}}
\label{{fig:gold-rag}}
\end{{figure}}
"""
    path = OUT / "captions.tex"
    path.write_text(text)
    print(f"wrote {path}")


if __name__ == "__main__":
    rows = load_rows()
    apply_style()
    fig1_progress(rows)
    fig1_deltas(rows)
    fig1_combined(rows)
    fig2_inventory()
    fig10_demo_score()
    fig3_intonation()
    fig4_scope()
    fig5_sections(rows)
    fig6_patterns(rows)
    fig7_ensemble(rows)
    fig8_pipeline()
    fig9_gold_rag()
    emails = {r["email"] for r in rows}
    write_captions(n_sessions=len(rows), n_members=len(emails))
    print(f"synthetic n_sessions={len(rows)} n_members={len(emails)}")
