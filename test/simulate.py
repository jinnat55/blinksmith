"""Synthetic recordings with known answers, used for tests and for the built-in samples.

Every clip is generated from a seed: a laptop-like scene, one blinking LED with bloom,
optional hand shake, auto-exposure drift, room-light flicker, sensor noise, a steady
distractor LED and a random starting point inside the code.
"""
import json, math, subprocess, sys, wave
from pathlib import Path
import numpy as np
import cv2

W, H = 640, 360
COL = {  # BGR
    'amber': (0, 165, 255), 'white': (245, 245, 240), 'red': (30, 30, 255), 'green': (60, 235, 40), 'blue': (255, 110, 20),
}
TIMING = {
    # on-time, gap inside a group, pause between groups, pause between repeats (seconds)
    'dell': dict(on=0.35, gap=0.35, group=1.5, cycle=3.0),
    'hp': dict(long=1.0, on=0.3, gap=0.3, group=1.0, cycle=2.0),
    'rpi': dict(long=0.7, on=0.22, gap=0.22, group=0.22, cycle=2.0),
    'single': dict(on=0.3, gap=0.3, group=1.5, cycle=3.0),
}

def schedule(groups, tm, repeats):
    """groups = [(count, 'long'|'short', colour)] -> list of (start, end, colour) and total length."""
    t, out = 0.0, []
    for r in range(repeats):
        for gi, (count, length, colour) in enumerate(groups):
            on = tm.get('long', tm['on']) if length == 'long' else tm['on']
            for k in range(count):
                out.append((t, t + on, colour))
                t += on
                if k < count - 1:
                    t += tm['gap']
            if gi < len(groups) - 1:
                t += tm['group']
        t += tm['cycle']
    return out, t

def scene(rng, bright):
    img = np.zeros((H, W, 3), np.float32)
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    base = np.array([34, 30, 28], np.float32) * bright
    img[:] = base + yy[..., None] * np.array([14, 12, 10], np.float32) * bright
    # laptop deck, keys and a lighter edge give the stabiliser something to hold
    cv2.rectangle(img, (60, 40), (580, 235), (62 * bright, 58 * bright, 56 * bright), -1)
    for row in range(4):
        for col in range(12):
            x, y = 80 + col * 40, 55 + row * 40
            shade = (28 + rng.integers(0, 8)) * bright
            cv2.rectangle(img, (x, y), (x + 32, y + 30), (shade, shade, shade), -1)
    cv2.rectangle(img, (60, 250), (580, 300), (96 * bright, 92 * bright, 90 * bright), -1)
    return img

def add_led(img, x, y, colour, level, radius, glow):
    if level <= 0:
        return
    r = int(radius + glow * 3) + 2
    x0, y0 = max(0, int(x) - r), max(0, int(y) - r)
    x1, y1 = min(W, int(x) + r), min(H, int(y) + r)
    gy, gx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    d = np.sqrt((gx - x) ** 2 + (gy - y) ** 2)
    core = np.clip(radius + 0.5 - d, 0, 1)
    halo = np.exp(-(d / glow) ** 2) * 0.75
    c = np.array(COL[colour], np.float32)
    # the core is over-driven so it clips towards white, as real cameras do
    img[y0:y1, x0:x1] += level * (core[..., None] * (c * 1.25 + 25) + halo[..., None] * c)

def video(path, groups, timing, seed, fps=30, repeats=3, shake=0.0, noise=3.0, drift=0.0,
          room_flicker=0.0, radius=5.0, glow=11.0, dim=1.0, distractor=True, crf=32, led=None, start_at=None, tail=0.3):
    rng = np.random.default_rng(seed)
    pulses, total = schedule(groups, TIMING[timing], repeats + 1)
    cycle = total / (repeats + 1)
    begin = float(rng.uniform(0, cycle)) if start_at is None else start_at
    length = repeats * cycle + tail
    lx, ly = led or (float(rng.uniform(110, 530)), float(rng.uniform(262, 290)))
    base = scene(rng, 1.0 + float(rng.uniform(-0.15, 0.25)))
    pad = 24
    base = cv2.copyMakeBorder(base, pad, pad, pad, pad, cv2.BORDER_REFLECT)
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}',
                           '-r', str(fps), '-i', '-', '-c:v', 'libvpx', '-crf', str(crf), '-b:v', '1500k',
                           '-deadline', 'realtime', '-cpu-used', '6', '-pix_fmt', 'yuv420p', str(path)], stdin=subprocess.PIPE)
    phase = rng.uniform(0, 6.28, 4)
    other = (float(rng.uniform(100, 540)), float(rng.uniform(60, 220)))
    for i in range(int(length * fps)):
        t = i / fps
        dx = shake * (math.sin(2.1 * t + phase[0]) + 0.5 * math.sin(5.3 * t + phase[1]))
        dy = shake * (math.sin(1.7 * t + phase[2]) + 0.5 * math.sin(4.4 * t + phase[3]))
        m = np.float32([[1, 0, dx - pad], [0, 1, dy - pad]])
        img = cv2.warpAffine(base, m, (W, H), flags=cv2.INTER_LINEAR)
        # integrate the LED over the exposure so edges fall between frames naturally
        exposure = 0.6 / fps
        level, colour = 0.0, None
        for s, e, c in pulses:
            overlap = max(0.0, min(t + begin + exposure, e) - max(t + begin, s))
            if overlap > 0:
                level += overlap / exposure
                colour = c
        if colour:
            add_led(img, lx + dx, ly + dy, colour, min(1.0, level) * dim, radius, glow)
        if distractor:
            add_led(img, other[0] + dx, other[1] + dy, 'blue', 0.7, 3, 5)
        gain = 1.0 + drift * math.sin(0.9 * t + phase[1]) + room_flicker * math.sin(2 * math.pi * 7.3 * t)
        img *= gain
        img += rng.normal(0, noise, (H // 2, W // 2, 3)).astype(np.float32).repeat(2, 0).repeat(2, 1)
        out = np.clip(img, 0, 255).astype(np.uint8)
        cv2.putText(out, 'SYNTHETIC RECORDING', (232, 345), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (125, 125, 125), 1, cv2.LINE_AA)
        ff.stdin.write(out.tobytes())
    ff.stdin.close()
    if ff.wait():
        raise RuntimeError('ffmpeg failed')

def sound(path, groups, timing, seed, repeats=3, freq=1000.0, noise=0.02, hum=0.0, level=0.5, reverb=0.0, rate=22050, start_at=None):
    rng = np.random.default_rng(seed)
    pulses, total = schedule(groups, TIMING[timing], repeats + 1)
    cycle = total / (repeats + 1)
    begin = float(rng.uniform(0, cycle)) if start_at is None else start_at
    n = int((repeats * cycle + 0.3) * rate)
    t = np.arange(n) / rate + begin
    gate = np.zeros(n)
    for s, e, _ in pulses:
        gate += np.clip((t - s) / 0.004, 0, 1) * np.clip((e - t) / 0.004, 0, 1)
    y = level * np.clip(gate, 0, 1) * (np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * 2 * freq * t))
    if reverb:
        tail = np.exp(-np.arange(int(0.12 * rate)) / (0.03 * rate)) * rng.normal(0, 1, int(0.12 * rate))
        tail /= np.sqrt((tail ** 2).sum())
        nfft = 1 << int(np.ceil(np.log2(n + len(tail))))
        wet = np.fft.irfft(np.fft.rfft(y, nfft) * np.fft.rfft(tail, nfft), nfft)[:n]
        y = y + reverb * wet
    y += noise * rng.normal(0, 1, n) + hum * np.sin(2 * np.pi * 120 * t) + hum * 0.5 * np.sin(2 * np.pi * 2350 * t)
    pcm = (np.clip(y, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(rate); f.writeframes(pcm.tobytes())

# ---------------------------------------------------------------- random test cases
def random_groups(rng, kind):
    if kind == 'dell':
        return [(int(rng.integers(1, 5)), 'short', 'amber'), (int(rng.integers(1, 8)), 'short', 'white')]
    if kind == 'hp':
        return [(int(rng.integers(2, 6)), 'long', 'red'), (int(rng.integers(2, 7)), 'short', 'white')]
    if kind == 'rpi':
        a, b = int(rng.integers(0, 5)), int(rng.integers(1, 10))
        return ([(a, 'long', 'green')] if a else []) + [(b if a else max(b, 3), 'short', 'green')]
    return [(int(rng.integers(1, 9)), 'short', ['green', 'amber', 'white', 'red', 'blue'][int(rng.integers(0, 5))])]

def build(split, out, count_video, count_audio):
    """split 'dev' is used while tuning; 'held' uses other seeds and harsher ranges."""
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    base = {'dev': 1000, 'held': 90000, 'held2': 700000}[split]
    cases = []
    kinds = ['dell', 'hp', 'rpi', 'single']
    hard = 1.0 if split == 'dev' else 1.25
    for i in range(count_video):
        rng = np.random.default_rng(base + i)
        kind = kinds[i % 4]
        groups = random_groups(rng, kind)
        p = dict(fps=int(rng.choice([24, 30, 30, 30])), shake=float(rng.choice([0, 1.5, 3, 5])) * hard,
                 noise=float(rng.uniform(2, 7)) * hard, drift=float(rng.uniform(0, 0.1)) * hard,
                 room_flicker=float(rng.choice([0, 0, 0.03, 0.06])), radius=float(rng.uniform(3, 7)),
                 glow=float(rng.uniform(7, 16)), dim=float(rng.uniform(0.6, 1.0)), crf=int(rng.integers(24, 44)))
        name = f'v{i:03d}.webm'
        video(out / name, groups, kind, base + i, **p)
        cases.append(dict(file=name, kind='video', family=kind, truth=[[c, l, col] for c, l, col in groups], params=p))
    for i in range(count_audio):
        rng = np.random.default_rng(base + 5000 + i)
        kind = ['single', 'hp', 'dell'][i % 3]
        groups = random_groups(rng, kind)
        p = dict(freq=float(rng.uniform(600, 4200)), noise=float(rng.uniform(0.005, 0.08)) * hard,
                 hum=float(rng.choice([0, 0.02, 0.08])), level=float(rng.uniform(0.15, 0.7)), reverb=float(rng.choice([0, 0.2, 0.45])))
        name = f'a{i:03d}.wav'
        sound(out / name, groups, kind, base + 5000 + i, **p)
        cases.append(dict(file=name, kind='audio', family=kind, truth=[[c, l, None] for c, l, _ in groups], params=p))
    (out / 'cases.json').write_text(json.dumps(cases, indent=1))

if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))
