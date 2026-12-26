#!/usr/bin/env python3
"""
Generates every sound effect of the game from scratch (noise bursts and sine partials), so there is no
third-party material and nothing to license: the files are original works of this project, released
under CC0 1.0. Run: python3 tools/makeSfx.py  (needs numpy). Output: assets/sfx/*.wav, 44.1 kHz, 16-bit, mono.
"""
import wave
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "assets" / "sfx"
TARGET_RMS = 0.11  # every sound is matched to this loudness over its active part
PEAK_MAX = 0.80  # and never goes above this peak (about -2 dBFS), so nothing clips
rng = np.random.default_rng(20261220)


def t_of(ms):
    return np.arange(int(SR * ms / 1000)) / SR


def env(n, attack_ms, decay_ms):
    a = max(1, int(SR * attack_ms / 1000))
    e = np.minimum(1.0, np.arange(n) / a)
    return e * np.exp(-np.arange(n) / (SR * decay_ms / 1000))


def band(x, lo, hi):
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    spec[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(spec, len(x))


def noise(ms, lo, hi, attack=2, decay=40):
    n = int(SR * ms / 1000)
    return band(rng.standard_normal(n), lo, hi) * env(n, attack, decay)


def tone(ms, freq, decay=80, attack=3, partials=((1, 1.0),), glide=None):
    t = t_of(ms)
    f = freq if glide is None else np.linspace(freq, glide, len(t))
    phase = 2 * np.pi * np.cumsum(f if np.ndim(f) else np.full(len(t), f)) / SR
    y = sum(a * np.sin(p * phase) for p, a in partials)
    return y * env(len(t), attack, decay)


def place(x, at_ms, total):
    out = np.zeros(int(SR * total / 1000))
    i = int(SR * at_ms / 1000)
    j = min(len(out), i + len(x))
    out[i:j] += x[: j - i]
    return out


def mix(total_ms, *parts):
    out = np.zeros(int(SR * total_ms / 1000))
    for at, x, gain in parts:
        out += gain * place(x, at, total_ms)
    return out


# Measured from the reference recording: card sounds are very short, soft taps (about 20 ms, centred near
# 1.4 kHz, nothing above 2.5 kHz), and the only musical sounds are a horn-like voice with strong odd
# harmonics (1, 3, 5) playing short rising notes (G4 to C5, D4 G4 C5) and one long E5.
HORN = ((1, 1.0), (3, 0.55), (5, 0.22), (2, 0.1))


def horn(ms, freq, decay=120, attack=7, glide=None):
    return tone(ms, freq, decay=decay, attack=attack, partials=HORN, glide=glide)


def tap(ms=40, lo=450, hi=2600, decay=6, body=0.0):
    out = noise(ms, lo, hi, attack=1, decay=decay)
    if body:
        out = out + body * tone(ms, 170, decay=decay * 1.6, attack=1)
    return out


G4, C5, D4, E5, G5 = 392.0, 523.25, 293.66, 659.25, 783.99

SOUNDS = {
    # a card slides off the deck: a soft swish ending in a tap
    "draw": mix(110, (0, noise(80, 500, 2800, attack=22, decay=38), 0.55), (62, tap(40, decay=6, body=0.4), 1.0)),
    # a card lands: one soft tap
    "place": mix(70, (0, tap(60, decay=7, body=0.6), 1.0)),
    # a card turns over: two light taps
    "flip": mix(80, (0, tap(36, decay=5), 0.8), (34, tap(36, decay=5), 0.6)),
    # the discard card is taken: swish then tap
    "take": mix(120, (0, noise(70, 500, 2800, attack=18, decay=30), 0.5), (70, tap(45, decay=7, body=0.5), 1.0)),
    # two cards trade places: two taps
    "exchange": mix(130, (0, tap(50, decay=6, body=0.4), 0.9), (62, tap(50, decay=6, body=0.4), 0.9)),
    # a command resolves: one short horn note
    "command": mix(220, (0, horn(210, C5, decay=70), 1.0)),
    # a match worked: the rising G4 to C5
    "success": mix(300, (0, horn(150, G4, decay=60), 0.9), (110, horn(190, C5, decay=85), 1.0)),
    # a match failed: C5 falling to a low G3
    "error": mix(300, (0, horn(140, C5, decay=60, glide=480), 0.9), (120, horn(180, 196.0, decay=80, glide=170), 1.0)),
    # someone calls GOG: the rising D4 G4 C5 of the reference (about 600 ms)
    "call": mix(620, (0, horn(190, D4, decay=70), 0.8), (110, horn(200, G4, decay=75), 0.9), (230, horn(380, C5, decay=150), 1.0), (230, tap(30, decay=4), 0.3)),
    # a round ends: the long E5 (octave above fading in)
    "round": mix(1000, (0, horn(900, E5, decay=260, attack=10), 1.0), (420, tone(500, E5 * 2, decay=150, attack=60), 0.3)),
    # you win the game: C5 E5 G5, then the long E5 above
    "win": mix(800, (0, horn(150, C5, decay=60), 0.8), (130, horn(150, E5, decay=60), 0.9), (260, horn(520, G5, decay=200), 1.0)),
    # you lose the game: G4 falling to D4
    "lose": mix(700, (0, horn(180, G4, decay=80, glide=370), 0.9), (170, horn(520, D4, decay=190, glide=270), 1.0)),
}

# Loudness targets: the horn notes match each other; taps are soft like the reference (peak limited).
TAPS = {"draw", "place", "flip", "take", "exchange"}


def finish(x, target=TARGET_RMS):
    x = x - np.mean(x)
    n = len(x)
    fade = min(int(SR * 0.008), n // 4)
    x[-fade:] *= np.linspace(1, 0, fade)  # no click at the end
    active = np.abs(x) > 0.02 * np.max(np.abs(x))
    rms = np.sqrt(np.mean(x[active] ** 2))
    x = x * (target / rms)
    peak = np.max(np.abs(x))
    if peak > PEAK_MAX:  # a very spiky sound: bring the peak down, keep the loudness match as close as possible
        x = x * (PEAK_MAX / peak)
    return x


def write(name, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, x in SOUNDS.items():
        write(name, finish(x, 0.06 if name in TAPS else TARGET_RMS))
        print(name, f"{len(x) / SR * 1000:.0f} ms")
