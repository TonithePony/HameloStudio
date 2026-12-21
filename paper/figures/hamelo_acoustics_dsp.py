"""Faithful Python port of Hamelo Acoustics Lab + Visualizer DSP.

Mirrors web/src/lib/choir-acoustics.ts, choir-acoustics-dsp.ts, and score-data.ts.
Used only to generate paper figures; the product runtime is TypeScript / Web Audio.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Literal, Sequence

import numpy as np

VoicePart = Literal["SOPRANO", "ALTO", "TENOR", "BASS"]
TuningId = Literal["equal", "just", "pythagorean"]
VOICE_PARTS: tuple[VoicePart, ...] = ("SOPRANO", "ALTO", "TENOR", "BASS")
HARMONIC_COUNT = 8
BANNER_TEMPO = 100
BANNER_START_BEAT = 3
BANNER_END_BEAT = 9
LPC_ORDER = 24
LPC_SEGMENT_SEC = 0.1
SINGER_FORMANT_LO = 2500.0
SINGER_FORMANT_HI = 3500.0
DISPLAY_WINDOW_SEC = 2.2
PLAYHEAD_FRAC = 0.86
ANALYSIS_SR = 22050

JUST_RATIO = {
    0: 1,
    1: 16 / 15,
    2: 9 / 8,
    3: 6 / 5,
    4: 5 / 4,
    5: 4 / 3,
    6: 45 / 32,
    7: 3 / 2,
    8: 8 / 5,
    9: 5 / 3,
    10: 9 / 5,
    11: 15 / 8,
}
PYTH_RATIO = {
    0: 1,
    1: 256 / 243,
    2: 9 / 8,
    3: 32 / 27,
    4: 81 / 64,
    5: 4 / 3,
    6: 729 / 512,
    7: 3 / 2,
    8: 128 / 81,
    9: 27 / 16,
    10: 16 / 9,
    11: 243 / 128,
}

C_MAJOR_CHORD: dict[VoicePart, str] = {
    "SOPRANO": "C5",
    "ALTO": "G4",
    "TENOR": "E4",
    "BASS": "C3",
}
DEMO_LANDING_CHORD: dict[VoicePart, str] = {
    "SOPRANO": "C5",
    "ALTO": "E4",
    "TENOR": "C4",
    "BASS": "A3",
}

DEMO_SCORE = [
    ("SOPRANO", "G4", 3, 0.5),
    ("SOPRANO", "E4", 3.5, 0.5),
    ("SOPRANO", "C4", 4, 1),
    ("SOPRANO", "E4", 5, 1),
    ("SOPRANO", "G4", 6, 1),
    ("SOPRANO", "C5", 7, 2),
    ("ALTO", "G4", 3, 0.5),
    ("ALTO", "E4", 3.5, 0.5),
    ("ALTO", "C4", 4, 1),
    ("ALTO", "E4", 5, 1),
    ("ALTO", "E4", 6, 1),
    ("ALTO", "E4", 7, 2),
    ("TENOR", "G3", 3, 0.5),
    ("TENOR", "E3", 3.5, 0.5),
    ("TENOR", "C3", 4, 1),
    ("TENOR", "C4", 5, 1),
    ("TENOR", "D4", 6, 1),
    ("TENOR", "C4", 7, 2),
    ("BASS", "G3", 3, 0.5),
    ("BASS", "E3", 3.5, 0.5),
    ("BASS", "C3", 4, 1),
    ("BASS", "C4", 5, 1),
    ("BASS", "B3", 6, 1),
    ("BASS", "A3", 7, 2),
]

PART_PHASE = {"SOPRANO": 0.15, "ALTO": 0.8, "TENOR": 1.55, "BASS": 2.2}

_SEMITONES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
_NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def note_to_frequency(note: str) -> float:
    letter, rest = note[0], note[1:]
    accidental = ""
    if rest[:1] in ("#", "b"):
        accidental, rest = rest[0], rest[1:]
    octave = int(rest)
    semitone = _SEMITONES[letter]
    if accidental == "#":
        semitone += 1
    elif accidental == "b":
        semitone -= 1
    midi = (octave + 1) * 12 + semitone
    return 440.0 * 2 ** ((midi - 69) / 12)


def frequency_to_note(freq: float) -> tuple[str, float]:
    if freq <= 0:
        return "—", 0.0
    midi = 69 + 12 * np.log2(freq / 440.0)
    rounded = int(np.round(midi))
    cents = (midi - rounded) * 100
    octave = rounded // 12 - 1
    name = _NOTE_NAMES[rounded % 12]
    return f"{name}{octave}", float(cents)


def midi_from_note(note: str) -> float:
    return 69 + 12 * np.log2(note_to_frequency(note) / 440.0)


def tuned_frequency(note: str, tuning: TuningId, tonic_note: str) -> float:
    if tuning == "equal":
        return note_to_frequency(note)
    tonic_f = note_to_frequency(tonic_note)
    delta = int(round(midi_from_note(note) - midi_from_note(tonic_note)))
    octaves, pc = divmod(delta, 12)
    if pc < 0:
        pc += 12
        octaves -= 1
    table = JUST_RATIO if tuning == "just" else PYTH_RATIO
    return tonic_f * (2**octaves) * table[pc]


def sounding_frequency(note: str, tuning: TuningId, tonic_note: str, cents: float) -> float:
    return tuned_frequency(note, tuning, tonic_note) * 2 ** (cents / 1200)


def harmonic_amplitude(k: int, f0: float) -> float:
    f = k * f0
    if f < 20 or f > 8000:
        return 0.0
    rolloff = 1.0 / k
    formant = np.exp(-0.5 * ((np.log(f) - np.log(2800.0)) / 0.5) ** 2)
    return float(rolloff * (0.5 + 0.85 * formant))


@dataclass
class SingerState:
    part: VoicePart
    note: str
    cents: float = 0.0
    delay_ms: float = 0.0
    volume: float = 80.0
    muted: bool = False


@dataclass
class ResolvedSinger:
    part: VoicePart
    note: str
    f0: float
    delay_sec: float
    gain: float


def default_singers(chord: dict[VoicePart, str] | None = None) -> list[SingerState]:
    chord = chord or C_MAJOR_CHORD
    return [SingerState(part=p, note=chord[p]) for p in VOICE_PARTS]


def resolve_singers(
    singers: Sequence[SingerState],
    tuning: TuningId,
    tonic_part: VoicePart = "BASS",
) -> list[ResolvedSinger]:
    tonic = next((s.note for s in singers if s.part == tonic_part), "C3")
    min_delay = min((s.delay_ms for s in singers), default=0.0)
    out: list[ResolvedSinger] = []
    for s in singers:
        out.append(
            ResolvedSinger(
                part=s.part,
                note=s.note,
                f0=0.0 if s.muted else sounding_frequency(s.note, tuning, tonic, s.cents),
                delay_sec=(s.delay_ms - min_delay) / 1000.0,
                gain=0.0 if s.muted else (s.volume / 100.0) * 0.22,
            )
        )
    return out


def sample_mix(t: np.ndarray | float, resolved: Sequence[ResolvedSinger]) -> np.ndarray:
    t = np.atleast_1d(np.asarray(t, dtype=np.float64))
    x = np.zeros_like(t, dtype=np.float64)
    for singer in resolved:
        if singer.gain <= 0 or singer.f0 <= 0:
            continue
        tau = t - singer.delay_sec
        active = tau >= 0
        for k in range(1, HARMONIC_COUNT + 1):
            amp = harmonic_amplitude(k, singer.f0)
            if amp <= 0:
                continue
            x[active] += singer.gain * amp * np.sin(2 * np.pi * k * singer.f0 * tau[active])
    return x


def mix_buffer(resolved: Sequence[ResolvedSinger], sample_rate: int, duration_sec: float) -> np.ndarray:
    n = max(1, int(sample_rate * duration_sec))
    t = np.arange(n) / sample_rate
    return sample_mix(t, resolved).astype(np.float32)


def beat_pairs(resolved: Sequence[ResolvedSinger], max_hz: float = 18.0):
    active = [s for s in resolved if s.f0 > 0 and s.gain > 0]
    pairs = []
    for i, a in enumerate(active):
        for b in active[i + 1 :]:
            for ka in range(1, HARMONIC_COUNT + 1):
                for kb in range(1, HARMONIC_COUNT + 1):
                    fa, fb = a.f0 * ka, b.f0 * kb
                    beat = abs(fa - fb)
                    if 0.2 < beat <= max_hz:
                        pairs.append(
                            {
                                "a": a.part,
                                "b": b.part,
                                "harmonicA": ka,
                                "harmonicB": kb,
                                "freqA": fa,
                                "freqB": fb,
                                "beatHz": beat,
                            }
                        )
    pairs.sort(key=lambda p: p["beatHz"])
    unique, seen = [], set()
    for p in pairs:
        key = (p["a"], p["b"], p["harmonicA"], p["harmonicB"])
        if key in seen:
            continue
        seen.add(key)
        unique.append(p)
        if len(unique) >= 6:
            break
    return unique


def interval_table(resolved: Sequence[ResolvedSinger]):
    active = [s for s in resolved if s.f0 > 0]
    rows = []
    for i, a in enumerate(active):
        for b in active[i + 1 :]:
            lo, hi = (a, b) if a.f0 <= b.f0 else (b, a)
            rows.append(
                {
                    "a": lo.part,
                    "b": hi.part,
                    "cents": 1200 * np.log2(hi.f0 / lo.f0),
                    "lo": lo.f0,
                    "hi": hi.f0,
                }
            )
    return rows


def hamming(n: int) -> np.ndarray:
    if n <= 1:
        return np.ones(n)
    return 0.54 - 0.46 * np.cos(2 * np.pi * np.arange(n) / (n - 1))


def hann(n: int) -> np.ndarray:
    if n <= 1:
        return np.ones(n)
    return 0.5 * (1 - np.cos(2 * np.pi * np.arange(n) / (n - 1)))


def spectrum(samples: np.ndarray, sample_rate: float, max_hz: float = 4000.0):
    n = 1 << int(np.ceil(np.log2(max(2, len(samples)))))
    real = np.zeros(n)
    copy = min(len(samples), n)
    real[:copy] = samples[:copy] * hann(copy)
    spec = np.fft.rfft(real)
    mag = np.abs(spec) / (copy / 2)
    hz = np.fft.rfftfreq(n, 1 / sample_rate)
    mask = (hz > 0) & (hz <= max_hz)
    return hz[mask], mag[mask]


def note_envelope(into: np.ndarray, dur: float) -> np.ndarray:
    attack = 0.012
    release = min(0.05, dur * 0.25)
    env = np.ones_like(into)
    env[into < 0] = 0
    env[into > dur] = 0
    a = (into >= 0) & (into < attack)
    env[a] = into[a] / attack
    r = (into > dur - release) & (into <= dur)
    env[r] = np.maximum(0, (dur - into[r]) / release)
    return env


def synthesize_banner(
    singers: Sequence[SingerState],
    tuning: TuningId,
    sample_rate: int = ANALYSIS_SR,
) -> tuple[np.ndarray, int, float]:
    beat = 60.0 / BANNER_TEMPO
    min_delay = min(s.delay_ms for s in singers) / 1000.0
    max_delay = max((s.delay_ms / 1000.0 - min_delay) for s in singers)
    duration = (BANNER_END_BEAT - BANNER_START_BEAT) * beat + max_delay + 0.08
    n = max(1, int(duration * sample_rate))
    samples = np.zeros(n, dtype=np.float64)
    notes_by_part = {p: [row for row in DEMO_SCORE if row[0] == p] for p in VOICE_PARTS}
    tonic = "C3"
    two_pi = 2 * np.pi

    for singer in singers:
        if singer.muted or singer.volume <= 0:
            continue
        delay = singer.delay_ms / 1000.0 - min_delay
        gain = (singer.volume / 100.0) * 0.16
        phi_cycles = PART_PHASE[singer.part] / two_pi
        for _part, pitch, start_beat, dur_beats in notes_by_part[singer.part]:
            mix_start = (start_beat - BANNER_START_BEAT) * beat + delay
            note_dur = dur_beats * beat
            i0 = max(0, int(mix_start * sample_rate))
            i1 = min(n, int((mix_start + note_dur) * sample_rate))
            if i1 <= i0:
                continue
            f0 = sounding_frequency(pitch, tuning, tonic, singer.cents)
            t = np.arange(i0, i1) / sample_rate
            env = note_envelope(t - mix_start, note_dur)
            x = np.zeros(i1 - i0)
            tau = t - delay
            for k in range(1, HARMONIC_COUNT + 1):
                amp = harmonic_amplitude(k, f0)
                if amp <= 0:
                    continue
                x += amp * np.sin(two_pi * (k * f0 * tau + phi_cycles))
            samples[i0:i1] += gain * env * x

    peak = np.max(np.abs(samples))
    samples *= 0.92 / max(peak, 1e-6)
    return samples.astype(np.float32), sample_rate, duration


def model_f0_at(t: float, singers: Sequence[SingerState], tuning: TuningId):
    beat = 60.0 / BANNER_TEMPO
    min_delay = min(s.delay_ms for s in singers) / 1000.0
    out = []
    for singer in singers:
        if singer.muted or singer.volume <= 0:
            continue
        delay = singer.delay_ms / 1000.0 - min_delay
        tau = t - delay
        if tau < 0:
            continue
        t_abs = tau + BANNER_START_BEAT * beat
        for _part, pitch, start_beat, dur_beats in DEMO_SCORE:
            if _part != singer.part:
                continue
            start = start_beat * beat
            end = start + dur_beats * beat
            if start <= t_abs < end:
                out.append((singer.part, sounding_frequency(pitch, tuning, "C3", singer.cents)))
                break
    return out


def pyin_frame(frame: np.ndarray, sample_rate: float, fmin: float = 80.0, fmax: float = 900.0):
    n = len(frame)
    tau_min = max(2, int(sample_rate / fmax))
    tau_max = min(int(sample_rate / fmin), n // 2 - 2)
    if tau_max <= tau_min + 2:
        return 0.0, 0.0
    d = np.zeros(tau_max + 1)
    for tau in range(1, tau_max + 1):
        diff = frame[: n - tau] - frame[tau:]
        d[tau] = np.dot(diff, diff)
    cmnd = np.ones(tau_max + 1)
    run = 0.0
    for tau in range(1, tau_max + 1):
        run += d[tau]
        cmnd[tau] = (d[tau] * tau) / (run or 1.0)
    votes: dict[int, float] = {}
    for t in range(1, 21):
        thresh = t * 0.01
        tau_hat = -1
        for tau in range(tau_min, tau_max):
            if cmnd[tau] < thresh and cmnd[tau] <= cmnd[tau + 1]:
                tau_hat = tau
                break
        if tau_hat < 0:
            continue
        s0 = cmnd[max(tau_min, tau_hat - 1)]
        s1 = cmnd[tau_hat]
        s2 = cmnd[min(tau_max, tau_hat + 1)]
        denom = 2 * s1 - s0 - s2
        adj = 0.0 if abs(denom) < 1e-12 else (s0 - s2) / (2 * denom)
        tau_par = tau_hat + adj
        bin_ = int(round(tau_par * 4))
        votes[bin_] = votes.get(bin_, 0.0) + (1 - s1)
    if not votes:
        tau_min_c = int(np.argmin(cmnd[tau_min : tau_max + 1]) + tau_min)
        return sample_rate / tau_min_c, float(np.clip(1 - cmnd[tau_min_c], 0, 1))
    best_bin = max(votes, key=votes.get)
    tau = best_bin / 4.0
    tau_i = int(np.clip(round(tau), tau_min, tau_max))
    return sample_rate / tau, float(np.clip(1 - cmnd[tau_i], 0, 1))


def yin_cmnd(frame: np.ndarray, sample_rate: float, fmin: float = 80.0, fmax: float = 900.0):
    n = len(frame)
    tau_min = max(2, int(sample_rate / fmax))
    tau_max = min(int(sample_rate / fmin), n // 2 - 2)
    d = np.zeros(tau_max + 1)
    for tau in range(1, tau_max + 1):
        diff = frame[: n - tau] - frame[tau:]
        d[tau] = np.dot(diff, diff)
    cmnd = np.ones(tau_max + 1)
    run = 0.0
    for tau in range(1, tau_max + 1):
        run += d[tau]
        cmnd[tau] = (d[tau] * tau) / (run or 1.0)
    lags = np.arange(tau_max + 1)
    hz = np.zeros_like(cmnd)
    hz[1:] = sample_rate / lags[1:]
    return lags, cmnd, d, tau_min, tau_max


def pyin_window(samples: np.ndarray, sample_rate: float, hop_sec: float = 0.014):
    hop = max(1, int(sample_rate * hop_sec))
    frame = max(512, int(sample_rate * 0.046))
    times, f0s, voicings = [], [], []
    for i in range(0, len(samples) - frame, hop):
        f0, v = pyin_frame(samples[i : i + frame], sample_rate)
        times.append(i / sample_rate)
        f0s.append(f0)
        voicings.append(v)
    return np.array(times), np.array(f0s), np.array(voicings)


def spectrogram(
    samples: np.ndarray,
    sample_rate: float,
    fft_size: int = 2048,
    hop: int | None = None,
):
    hop = hop or max(16, fft_size // 32)
    win = hann(fft_size)
    frames = []
    times = []
    last = max(0, len(samples) - fft_size)
    for i in range(0, last + 1, hop):
        chunk = np.zeros(fft_size)
        take = min(fft_size, len(samples) - i)
        chunk[:take] = samples[i : i + take] * win[:take]
        mag = np.abs(np.fft.rfft(chunk))
        frames.append(mag)
        times.append(i / sample_rate)
    frames = np.stack(frames, axis=1)
    hz = np.fft.rfftfreq(fft_size, 1 / sample_rate)
    return np.array(times), hz, frames


def spectrogram_hop(sample_count: int) -> int:
    return max(64, sample_count // 1800)


def pyin_hop_sec(duration_sec: float) -> float:
    return max(0.014, duration_sec / 350.0)


def extract_segment(samples: np.ndarray, sample_rate: float, center_sec: float, duration_sec: float):
    n = max(32, int(duration_sec * sample_rate))
    center = int(center_sec * sample_rate)
    start = center - n // 2
    out = np.zeros(n, dtype=np.float64)
    for i in range(n):
        src = start + i
        if 0 <= src < len(samples):
            out[i] = samples[src]
    return out


def preemphasize(x: np.ndarray, coef: float = 0.97) -> np.ndarray:
    out = np.empty_like(x)
    out[0] = x[0]
    out[1:] = x[1:] - coef * x[:-1]
    return out


def autocorr(x: np.ndarray, max_lag: int) -> np.ndarray:
    r = np.zeros(max_lag + 1)
    for lag in range(max_lag + 1):
        r[lag] = np.dot(x[: len(x) - lag], x[lag:])
    return r


def lpc(x: np.ndarray, order: int = LPC_ORDER) -> np.ndarray:
    a = np.zeros(order + 1)
    a[0] = 1.0
    r = autocorr(x, order)
    if r[0] < 1e-12:
        return a
    err = r[0]
    prev = np.zeros(order + 1)
    for m in range(1, order + 1):
        acc = r[m] + np.dot(a[1:m], r[m - 1 : 0 : -1]) if m > 1 else r[m]
        k = -acc / err
        prev[: m + 1] = a[: m + 1]
        a[m] = k
        for j in range(1, m):
            a[j] = prev[j] + k * prev[m - j]
        err *= 1 - k * k
        if err < 1e-18 or not np.isfinite(err):
            break
    return a


def lpc_envelope(a: np.ndarray, sample_rate: float, fmax: float = 4000.0, nfft: int = 4096):
    nyquist = sample_rate / 2
    hz = np.linspace(0, nyquist, nfft)
    omega = np.where(nyquist > 0, (hz / nyquist) * np.pi, 0.0)
    p = np.arange(len(a))[:, None]
    re = a @ np.cos(omega * p)
    im = -(a @ np.sin(omega * p))
    mag = 1.0 / np.maximum(np.hypot(re, im), 1e-12)
    mask = (hz > 0) & (hz <= fmax)
    return hz[mask], mag[mask]


def local_peaks(hz: np.ndarray, mag: np.ndarray, min_hz: float, max_hz: float, min_dist: float):
    peaks = []
    for i in range(2, len(mag) - 2):
        if hz[i] < min_hz or hz[i] > max_hz:
            continue
        y = mag[i]
        if y <= mag[i - 1] or y <= mag[i + 1] or y <= mag[i - 2] or y <= mag[i + 2]:
            continue
        if peaks and hz[i] - peaks[-1][0] < min_dist:
            if y > peaks[-1][1]:
                peaks[-1] = (hz[i], y)
            continue
        peaks.append((hz[i], y))
    return peaks


def assign_formants(peaks: list[tuple[float, float]]):
    f1 = next((p for p in peaks if 200 <= p[0] <= 1200), None)
    after_f1 = [p for p in peaks if f1 and p[0] > f1[0] + 180] if f1 else peaks
    f2 = next((p for p in after_f1 if 600 <= p[0] <= 2800), None)
    after_f2 = [p for p in after_f1 if f2 and p[0] > f2[0] + 180] if f2 else after_f1
    f3 = next((p for p in after_f2 if 1400 <= p[0] <= 3800), None)
    out = []
    if f1:
        out.append(("F1", f1[0]))
    if f2:
        out.append(("F2", f2[0]))
    if f3:
        out.append(("F3", f3[0]))
    return out


def analyze_vocal_resonance(samples: np.ndarray, sample_rate: float, center_sec: float, f0: float, voicing: float):
    raw = extract_segment(samples, sample_rate, center_sec, LPC_SEGMENT_SEC)
    raw *= hamming(len(raw))
    emphasized = preemphasize(raw)
    coeffs = lpc(emphasized, LPC_ORDER)
    lpc_hz, lpc_mag = lpc_envelope(coeffs, sample_rate, 4000, 4096)
    n = 1 << int(np.ceil(np.log2(max(len(raw), 2048))))
    padded = np.zeros(n)
    padded[: len(raw)] = raw
    spec = np.abs(np.fft.rfft(padded))
    spec_hz = np.fft.rfftfreq(n, 1 / sample_rate)
    mask = (spec_hz > 0) & (spec_hz <= 4000)
    min_dist = max(180, f0 * 0.65) if f0 > 80 else 180
    peaks = local_peaks(lpc_hz, lpc_mag, 180, 3900, min_dist)
    formants = assign_formants(peaks)
    sf = [p for p in peaks if SINGER_FORMANT_LO <= p[0] <= SINGER_FORMANT_HI]
    singer_peak = max(sf, key=lambda p: p[1])[0] if sf else None
    harmonics = [k * f0 for k in range(1, 64) if 70 <= f0 and voicing > 0.12 and k * f0 <= 4000]
    note, cents = frequency_to_note(f0 if f0 > 0 and voicing > 0.12 else 0)
    band = (lpc_hz >= SINGER_FORMANT_LO) & (lpc_hz <= SINGER_FORMANT_HI)
    tot = (lpc_hz >= 80) & (lpc_hz <= 4000)
    ratio = float(np.sum(lpc_mag[band] ** 2) / max(np.sum(lpc_mag[tot] ** 2), 1e-18))
    return {
        "f0": f0,
        "voicing": voicing,
        "note": note,
        "cents": cents,
        "spec_hz": spec_hz[mask],
        "spec_mag": spec[mask],
        "lpc_hz": lpc_hz,
        "lpc_mag": lpc_mag,
        "formants": formants,
        "singer_formant_hz": singer_peak,
        "singer_formant_ratio": ratio,
        "harmonics": harmonics,
        "coeffs": coeffs,
        "peaks": peaks,
    }


def view_window(playhead: float, duration: float):
    width = min(DISPLAY_WINDOW_SEC, max(0.5, duration))
    start = playhead - width * PLAYHEAD_FRAC
    end = start + width
    if start < 0:
        start = 0.0
        end = min(width, duration)
    if end > duration:
        end = duration
        start = max(0.0, duration - width)
    return start, end, playhead, max(1e-6, end - start)
