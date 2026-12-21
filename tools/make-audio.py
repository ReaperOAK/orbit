"""Renders Orbit's sound effects and music loop to audio/*.mp3 (needs numpy and ffmpeg on PATH).

    python tools/make-audio.py
"""
import subprocess, wave, pathlib
import numpy as np

SR = 44100
OUT = pathlib.Path(__file__).resolve().parent.parent / "audio"
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(7)


def t_(d): return np.arange(int(SR * d)) / SR
def env(n, a=0.005, r=0.1, curve=2.0):
    e = np.ones(n); na = max(1, int(SR * a)); e[:na] = np.linspace(0, 1, na)
    nr = min(n, int(SR * r)); e[n - nr:] *= np.linspace(1, 0, nr) ** curve
    return e
def lowpass(x, cutoff):
    k = np.exp(-2 * np.pi * cutoff / SR); y = np.empty_like(x); s = 0.0
    for i, v in enumerate(x): s = (1 - k) * v + k * s; y[i] = s
    return y
def saw(f, t): return 2 * ((f * t) % 1.0) - 1
def echo(x, delay=0.28, fb=0.35, mix=0.3, taps=3):
    out = np.copy(x); d = int(SR * delay)
    for i in range(1, taps + 1):
        out[d * i:] += x[: len(x) - d * i] * (fb ** i) * mix / fb
    return out
def norm(x, peak=0.8): return x / (np.max(np.abs(x)) + 1e-9) * peak
def save(name, x, bitrate="96k"):
    x = np.clip(x, -1, 1); wav = OUT / (name + ".wav")
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-b:a", bitrate, str(OUT / (name + ".mp3"))], check=True)
    wav.unlink()

# --- sound effects
# flip: short soft tick with a quick downward chirp
t = t_(0.09); f = 620 * np.exp(-t * 14)
save("flip", norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.002, 0.07)) * 0.9, "64k")

# near miss: bright two-note chime
t = t_(0.35); n = len(t)
chime = sum(np.sin(2 * np.pi * f0 * t) * np.exp(-t * d) for f0, d in [(1319, 9), (1760, 11), (2637, 18)])
chime[int(SR * 0.07):] += 0.8 * sum(np.sin(2 * np.pi * f0 * t[: n - int(SR * 0.07)]) * np.exp(-t[: n - int(SR * 0.07)] * d) for f0, d in [(1760, 9), (2349, 12)])
save("near", norm(chime * env(n, 0.002, 0.15)), "64k")

# crash: noise burst through a falling low-pass plus a low thump
t = t_(0.6); n = len(t); noise = rng.standard_normal(n)
parts = [lowpass(noise, c) * (1 - i / 6) for i, c in enumerate([3000, 1800, 1000, 600, 350, 220])]
body = np.concatenate([p[i * n // 6:(i + 1) * n // 6] for i, p in enumerate(parts)])
thump = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 6)) / SR) * np.exp(-t * 5)
save("crash", norm((body * 0.8 + thump * 1.2) * env(n, 0.002, 0.3)), "64k")

# revive: rising arpeggio
notes = [392, 523, 659, 784, 1047]; seg = int(SR * 0.07); y = np.zeros(seg * len(notes) + int(SR * 0.4))
for i, f0 in enumerate(notes):
    tt = t_(0.4); tone = (np.sin(2 * np.pi * f0 * tt) + 0.3 * np.sin(4 * np.pi * f0 * tt)) * np.exp(-tt * 7)
    y[i * seg:i * seg + len(tt)] += tone
save("revive", norm(echo(y, 0.12, 0.4, 0.3, 2)), "64k")

# ui click
t = t_(0.05); save("click", norm(np.sin(2 * np.pi * 900 * t) * env(len(t), 0.001, 0.04)) * 0.8, "48k")

# --- music: 8 bars, 4/4 at 100 BPM, Am F C G twice; wraps seamlessly
BPM = 100; beat = 60 / BPM; bars = 8; total = bars * 4 * beat; N = int(SR * total); tail = int(SR * 2.5)
mix = np.zeros(N + tail)
chords = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (55, [55, 59, 62])] * 2
mid = lambda m: 440 * 2 ** ((m - 69) / 12)

def add(sig, at):
    s = int(SR * at); mix[s:s + len(sig)] += sig[: len(mix) - s]

for bar, (root, tri) in enumerate(chords):
    t0 = bar * 4 * beat; d = 4 * beat + 0.8; t = t_(d)
    pad = sum(saw(mid(m) * (1 + c), t) for m in tri for c in (-0.004, 0.004))
    pad = lowpass(pad, 900) * env(len(t), 0.9, 1.2, 1.0) * 0.07
    add(pad, t0)
    bass = np.sin(2 * np.pi * mid(root - 12) * t_(4 * beat)) * env(int(SR * 4 * beat), 0.02, 0.4) * 0.35
    add(bass, t0)
    for step in range(16):  # sparse pluck arpeggio, 16ths
        if step % 4 == 3 and step % 8 != 7: continue
        m = tri[[0, 1, 2, 1][step % 4]] + 12
        tt = t_(0.5); tone = (np.sin(2 * np.pi * mid(m) * tt) + 0.4 * np.sin(4 * np.pi * mid(m) * tt)) * np.exp(-tt * 9) * 0.07
        add(tone, t0 + step * beat / 4)
    for k in range(4):  # soft kick on the beat
        tt = t_(0.25); kick = np.sin(2 * np.pi * np.cumsum(110 * np.exp(-tt * 28) + 38) / SR) * np.exp(-tt * 12) * 0.28
        add(kick, t0 + k * beat)
    for k in range(8):  # hat on offbeats
        hat = lowpass(rng.standard_normal(int(SR * 0.05)), 9000); hat = (hat - lowpass(hat, 5000)) * np.exp(-t_(0.05) * 60) * 0.35
        add(hat, t0 + k * beat / 2 + beat / 4 * (k % 2 == 0) * 0)

mix = echo(mix, beat * 0.75, 0.4, 0.22, 3)
loop = mix[:N].copy(); loop[: len(mix) - N] += mix[N:]  # fold the ring-out tail onto the start
save("music", norm(loop, 0.7), "112k")
print("rendered:", sorted(p.name for p in OUT.iterdir()))
