"""Dynamics analysis from RMS intensity — accent, crescendo, decrescendo."""

from __future__ import annotations

from typing import Any

import numpy as np

FRAME_SEC = 0.02
HOP_SEC = 0.01
SMOOTH_SEC = 0.12
SILENCE_RMS = 0.012
MIN_DB = -80.0

ACCENT_PROMINENCE_DB = 6.5
ACCENT_MAX_WIDTH_SEC = 0.25
ACCENT_DEBOUNCE_SEC = 0.16

SHAPE_MIN_DURATION_SEC = 0.7
SHAPE_MIN_DELTA_DB = 5.0
SHAPE_MIN_CORR = 0.62
SHAPE_MIN_SLOPE_DB_SEC = 2.4


def _to_db(rms: np.ndarray | float) -> np.ndarray | float:
    return 20.0 * np.log10(np.maximum(rms, 1e-8))


def _moving_average(values: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return values.copy()
    kernel = np.ones(radius * 2 + 1, dtype=np.float64)
    padded = np.pad(values, radius, mode="edge")
    summed = np.convolve(padded, kernel, mode="valid")
    return summed / kernel.size


def _pearson_vs_time(values: np.ndarray) -> float:
    n = values.size
    if n < 4:
        return 0.0
    xs = np.arange(n, dtype=np.float64)
    dx = xs - xs.mean()
    dy = values - values.mean()
    den = np.sqrt((dx * dx).sum() * (dy * dy).sum())
    if den < 1e-12:
        return 0.0
    return float((dx * dy).sum() / den)


def _slope_db_per_sec(values: np.ndarray, hop_sec: float) -> float:
    n = values.size
    if n < 2:
        return 0.0
    t = np.arange(n, dtype=np.float64) * hop_sec
    den = n * (t * t).sum() - t.sum() ** 2
    if abs(den) < 1e-12:
        return 0.0
    return float((n * (t * values).sum() - t.sum() * values.sum()) / den)


def _tertile_medians(values: np.ndarray) -> tuple[float, float, float]:
    third = max(2, values.size // 3)
    return (
        float(np.median(values[:third])),
        float(np.median(values[third : third * 2])),
        float(np.median(values[third * 2 :])),
    )


def _is_gradual_rise(values: np.ndarray) -> bool:
    a, b, c = _tertile_medians(values)
    return b - a >= 1 and c - b >= 1


def _is_gradual_fall(values: np.ndarray) -> bool:
    a, b, c = _tertile_medians(values)
    return a - b >= 1 and b - c >= 1


def _voiced_segments(voiced: np.ndarray) -> list[tuple[int, int]]:
    segments: list[tuple[int, int]] = []
    start = -1
    for i, on in enumerate(np.append(voiced, False)):
        if on and start < 0:
            start = i
        if not on and start >= 0:
            segments.append((start, i))
            start = -1
    return segments


def _describe(event: dict[str, Any]) -> str:
    span = f"{event['end_time'] - event['start_time']:.1f}"
    delta = f"{event['delta_db']:.0f}"
    if event["type"] == "accent":
        return (
            f"Accent at {event['start_time']:.1f}s — a {delta} dB attack spike. "
            "Keep the stress in the line rather than punching every syllable."
        )
    if event["type"] == "crescendo":
        return (
            f"Crescendo over {span}s (+{delta} dB). "
            "Let the sound grow with the phrase instead of leaping to the louder level."
        )
    return (
        f"Decrescendo over {span}s (−{delta} dB). "
        "Taper with steady breath so the pitch stays centered as the sound recedes."
    )


def _make_event(kind: str, start: float, end: float, delta_db: float) -> dict[str, Any]:
    severity = "high" if delta_db >= 12 else "medium" if delta_db >= 8 else "low"
    event = {
        "type": kind,
        "start_time": round(start, 3),
        "end_time": round(end, 3),
        "delta_db": round(delta_db, 1),
        "severity": severity,
        "description": "",
    }
    event["description"] = _describe(event)
    return event


def _merge_events(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    events = sorted(events, key=lambda e: (e["start_time"], e["end_time"]))
    merged: list[dict[str, Any]] = []
    for event in events:
        if merged and merged[-1]["type"] == event["type"] and event["start_time"] <= merged[-1]["end_time"] + 0.1:
            last = merged[-1]
            last["end_time"] = max(last["end_time"], event["end_time"])
            last["delta_db"] = max(last["delta_db"], event["delta_db"])
            rank = {"low": 0, "medium": 1, "high": 2}
            if rank[event["severity"]] > rank[last["severity"]]:
                last["severity"] = event["severity"]
            last["description"] = _describe(last)
        else:
            merged.append(dict(event))
    return merged


def _detect_accents(
    rms: np.ndarray,
    db_smooth: np.ndarray,
    voiced: np.ndarray,
    hop_sec: float,
) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    context = max(4, round(0.45 / hop_sec))
    exclude = max(2, round(0.06 / hop_sec))
    min_index = round(0.08 / hop_sec)
    max_index = rms.size - round(0.08 / hop_sec)

    for i in range(min_index, max_index):
        if not voiced[i]:
            continue
        if rms[i] <= rms[i - 1] or rms[i] < rms[i + 1]:
            continue

        around = []
        lo = max(0, i - context)
        hi = min(db_smooth.size, i + context)
        for j in range(lo, hi):
            if abs(j - i) <= exclude or not voiced[j]:
                continue
            around.append(db_smooth[j])
        if len(around) < 6:
            continue

        prominence = float(_to_db(rms[i]) - np.median(around))
        if prominence < ACCENT_PROMINENCE_DB:
            continue

        left = i
        peak_db = float(_to_db(rms[i]))
        while left > 0 and float(_to_db(rms[left])) > peak_db - 3:
            left -= 1
        right = i
        while right < rms.size - 1 and float(_to_db(rms[right])) > peak_db - 3:
            right += 1
        width = (right - left) * hop_sec
        if width > ACCENT_MAX_WIDTH_SEC:
            continue

        decay_index = min(rms.size - 1, i + round(0.2 / hop_sec))
        decay_db = peak_db - float(_to_db(max(rms[decay_index], SILENCE_RMS)))
        if decay_db < 4:
            continue

        start_time = left * hop_sec
        if events and start_time - events[-1]["start_time"] < ACCENT_DEBOUNCE_SEC:
            if prominence > events[-1]["delta_db"]:
                events[-1] = _make_event("accent", start_time, right * hop_sec, prominence)
            continue
        events.append(_make_event("accent", start_time, right * hop_sec, prominence))

    return events


def _detect_shapes(
    db_smooth: np.ndarray,
    voiced: np.ndarray,
    hop_sec: float,
    min_duration_sec: float,
) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    min_len = max(8, round(min_duration_sec / hop_sec))
    window_lens = [min_len, round(1.2 / hop_sec), round(2.0 / hop_sec)]
    hop = max(4, round(0.12 / hop_sec))

    for start, end in _voiced_segments(voiced):
        length = end - start
        if length < min_len:
            continue
        for win in window_lens:
            if win > length:
                continue
            for i in range(start, end - win + 1, hop):
                sl = db_smooth[i : i + win]
                corr = _pearson_vs_time(sl)
                delta = float(sl[-1] - sl[0])
                slope = _slope_db_per_sec(sl, hop_sec)
                start_time = i * hop_sec
                end_time = (i + win) * hop_sec
                if (
                    delta >= SHAPE_MIN_DELTA_DB
                    and corr >= SHAPE_MIN_CORR
                    and slope >= SHAPE_MIN_SLOPE_DB_SEC
                    and _is_gradual_rise(sl)
                ):
                    events.append(_make_event("crescendo", start_time, end_time, delta))
                elif (
                    delta <= -SHAPE_MIN_DELTA_DB
                    and corr <= -SHAPE_MIN_CORR
                    and slope <= -SHAPE_MIN_SLOPE_DB_SEC
                    and _is_gradual_fall(sl)
                ):
                    events.append(_make_event("decrescendo", start_time, end_time, abs(delta)))
    return events


def analyze_dynamics(y: np.ndarray, sr: int, tempo: int = 120) -> dict[str, Any]:
    empty = {
        "events": [],
        "mean_db": MIN_DB,
        "peak_db": MIN_DB,
        "dynamic_range_db": 0.0,
        "expression_score": 0.0,
        "envelope": [],
    }
    if y.size == 0 or sr <= 0:
        return empty

    frame_size = max(1, int(sr * FRAME_SEC))
    hop_size = max(1, int(sr * HOP_SEC))
    hop_sec = hop_size / sr

    if y.size <= frame_size:
        return empty

    frames = []
    times = []
    for i in range(0, y.size - frame_size, hop_size):
        sl = y[i : i + frame_size]
        frames.append(float(np.sqrt(np.mean(sl * sl))))
        times.append(i / sr)
    rms = np.array(frames, dtype=np.float64)
    if rms.size < 8:
        return empty

    radius = max(1, round(SMOOTH_SEC / hop_sec / 2))
    rms_smooth = _moving_average(rms, radius)
    voiced = rms_smooth > SILENCE_RMS
    db_smooth = np.where(voiced, _to_db(rms_smooth), MIN_DB)

    voiced_db = db_smooth[voiced]
    if voiced_db.size < 8:
        return empty

    peak_db = float(np.max(voiced_db))
    min_db = float(np.min(voiced_db))
    mean_db = float(np.mean(voiced_db))
    dynamic_range_db = peak_db - min_db
    expression_score = float(max(0.0, min(1.0, (dynamic_range_db - 2.0) / 16.0)))

    min_shape = max(SHAPE_MIN_DURATION_SEC, 60.0 / max(tempo, 40))
    accents = _detect_accents(rms, db_smooth, voiced, hop_sec)
    shapes = []
    for event in _detect_shapes(db_smooth, voiced, hop_sec, min_shape):
        overlaps = any(
            event["start_time"] < accent["end_time"] + 0.12 and event["end_time"] > accent["start_time"] - 0.12
            for accent in accents
        )
        if not overlaps:
            shapes.append(event)
    events = [
        e
        for e in _merge_events(accents + shapes)
        if e["type"] == "accent" or (e["end_time"] - e["start_time"]) >= min_shape * 0.85
    ][:12]

    step = max(1, int(np.ceil(len(times) / 80)))
    envelope = [
        {
            "time": round(times[i], 3),
            "rms": round(float(rms_smooth[i]), 3),
            "db": round(float(db_smooth[i]), 1),
            "voiced": bool(voiced[i]),
        }
        for i in range(0, len(times), step)
    ]

    return {
        "events": events,
        "mean_db": round(mean_db, 1),
        "peak_db": round(peak_db, 1),
        "dynamic_range_db": round(dynamic_range_db, 1),
        "expression_score": round(expression_score, 3),
        "envelope": envelope,
    }
