// Finding the blinking light in video frames and reading its brightness and colour.
// A "clip" is { w, h, frames: Uint8Array(w*h*3)[], t: number[] } (RGB frames).

import { toPulses } from './signal.js';

const CELL = 4;

function grey(frame, w, h, sw, sh) {
  const out = new Float32Array(sw * sh);
  const fx = w / sw, fy = h / sh;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let sum = 0, n = 0;
      for (let j = Math.floor(y * fy); j < (y + 1) * fy; j++) {
        for (let i = Math.floor(x * fx); i < (x + 1) * fx; i++) {
          const o = (j * w + i) * 3;
          sum += frame[o] + frame[o + 1] * 2 + frame[o + 2];
          n++;
        }
      }
      out[y * sw + x] = sum / (4 * n);
    }
  }
  return out;
}

function blur(g, w, h) {
  const out = new Float32Array(g.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0, n = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) {
        for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { sum += g[j * w + i]; n++; }
      }
      out[y * w + x] = sum / n;
    }
  }
  return out;
}

// Edge strength ignores changes in overall brightness. Strong spots are capped so a
// light switching on does not look like camera movement.
function edges(g, w, h) {
  const out = new Float32Array(w * h);
  let mean = 0;
  for (let i = 0; i < g.length; i++) mean += g[i];
  mean = mean / g.length || 1;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      out[i] = Math.min(0.5, (Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + w] - g[i - w])) / mean);
    }
  }
  return out;
}

function shiftCost(a, b, w, h, dx, dy, m) {
  let sum = 0, n = 0;
  for (let y = Math.max(m, -dy); y < Math.min(h - m, h - dy); y++) {
    for (let x = Math.max(m, -dx); x < Math.min(w - m, w - dx); x++) {
      sum += Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx]); n++;
    }
  }
  return sum / (n || 1) + 2e-5 * (dx * dx + dy * dy);
}

function bestShift(a, b, w, h, starts, radius, m) {
  let best = Infinity, bx = 0, by = 0;
  const tried = new Set();
  for (const [cx, cy] of starts) {
    for (let dy = cy - radius; dy <= cy + radius; dy++) {
      for (let dx = cx - radius; dx <= cx + radius; dx++) {
        const key = dx * 1000 + dy;
        if (tried.has(key)) continue;
        tried.add(key);
        const cost = shiftCost(a, b, w, h, dx, dy, m);
        if (cost < best) { best = cost; bx = dx; by = dy; }
      }
    }
  }
  return [bx, by];
}

/** Hand-held shake: pixel offset of every frame relative to the first. */
export function stabilise(clip) {
  const { w, h, frames } = clip;
  const sw = Math.round(w / 2), sh = Math.round(h / 2);
  const hw = Math.round(sw / 2), hh = Math.round(sh / 2);
  const make = f => {
    const g = blur(grey(f, w, h, sw, sh), sw, sh);
    const half = new Float32Array(hw * hh);
    for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
      half[y * hw + x] = g[Math.min(sh - 1, 2 * y) * sw + Math.min(sw - 1, 2 * x)];
    }
    return { fine: edges(g, sw, sh), coarse: edges(half, hw, hh) };
  };
  const ref = make(frames[0]);
  let prev = [0, 0];
  return frames.map((f, k) => {
    if (!k) return [0, 0];
    const cur = make(f);
    const near = [Math.round(prev[0] / 2), Math.round(prev[1] / 2)];
    const c = bestShift(ref.coarse, cur.coarse, hw, hh, [[0, 0], near], 4, 4);
    prev = bestShift(ref.fine, cur.fine, sw, sh, [[c[0] * 2, c[1] * 2]], 1, 6);
    return [Math.round((prev[0] * w) / sw), Math.round((prev[1] * h) / sh)];
  });
}

function percentile(sorted, q) { return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]; }

/** Places that switch between a dark level and a bright level, best first. */
export function findLights(clip, shifts) {
  const { w, h, frames } = clip;
  const gw = Math.floor(w / CELL), gh = Math.floor(h / CELL), n = frames.length;
  const cells = new Float32Array(gw * gh * n);
  const exposure = new Float32Array(n);
  const tmp = new Float32Array(gw * gh);
  for (let k = 0; k < n; k++) {
    const f = frames[k], [dx, dy] = shifts[k];
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        let a = 0, b = 0;
        for (let j = 0; j < CELL; j++) {
          const y = Math.min(h - 1, Math.max(0, cy * CELL + j + dy));
          for (let i = 0; i < CELL; i++) {
            const x = Math.min(w - 1, Math.max(0, cx * CELL + i + dx));
            const o = (y * w + x) * 3;
            const m = Math.max(f[o], f[o + 1], f[o + 2]);
            if (m > a) { b = a; a = m; } else if (m > b) b = m;
          }
        }
        const v = (a + b) / 2;
        cells[(cy * gw + cx) * n + k] = v;
        tmp[cy * gw + cx] = v;
      }
    }
    exposure[k] = [...tmp].sort((p, q) => p - q)[tmp.length >> 1];
  }

  const found = [];
  const series = new Float32Array(n);
  for (let c = 0; c < gw * gh; c++) {
    let min = Infinity, max = -Infinity;
    for (let k = 0; k < n; k++) {
      const v = cells[c * n + k] - exposure[k];
      series[k] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (max - min < 28) continue;
    const sorted = Float32Array.from(series).sort();
    const lo = percentile(sorted, 0.04), hi = percentile(sorted, 0.97), range = hi - lo;
    if (range < 28) continue;
    let extreme = 0, flips = 0, on = false;
    for (let k = 0; k < n; k++) {
      const v = series[k];
      if (v < lo + range * 0.3 || v > hi - range * 0.3) extreme++;
      if (!on && v > lo + range * 0.6) { on = true; flips++; }
      else if (on && v < lo + range * 0.4) { on = false; flips++; }
    }
    const bimodal = extreme / n;
    if (flips < 3 || bimodal < 0.7) continue;
    const score = range * bimodal ** 4 * Math.min(1, flips / 6);
    found.push({ cx: c % gw, cy: Math.floor(c / gw), score });
  }
  found.sort((a, b) => b.score - a.score);

  const lights = [];
  for (const f of found) {
    const x = f.cx * CELL + CELL / 2, y = f.cy * CELL + CELL / 2;
    if (lights.some(l => Math.hypot(l.x - x, l.y - y) < Math.max(16, w * 0.07))) continue;
    lights.push({ x, y, score: f.score });
    if (lights.length === 5) break;
  }
  // Centre each light on its lit-minus-dark blob.
  return lights.map(l => refine(clip, shifts, l));
}

function windowPixels(clip, x, y, r) {
  const px = [];
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const X = Math.round(x) + i, Y = Math.round(y) + j;
    if (X >= 0 && Y >= 0 && X < clip.w && Y < clip.h && i * i + j * j <= r * r) px.push([X, Y]);
  }
  return px;
}

function refine(clip, shifts, light) {
  const px = windowPixels(clip, light.x, light.y, 8);
  const lo = new Float32Array(px.length).fill(255), hi = new Float32Array(px.length);
  const stride = Math.max(1, Math.floor(clip.frames.length / 240));
  for (let k = 0; k < clip.frames.length; k += stride) {
    const f = clip.frames[k], [dx, dy] = shifts[k];
    px.forEach(([x, y], i) => {
      const X = Math.min(clip.w - 1, Math.max(0, x + dx)), Y = Math.min(clip.h - 1, Math.max(0, y + dy));
      const o = (Y * clip.w + X) * 3;
      const m = Math.max(f[o], f[o + 1], f[o + 2]);
      if (m < lo[i]) lo[i] = m;
      if (m > hi[i]) hi[i] = m;
    });
  }
  let top = 0;
  for (let i = 0; i < px.length; i++) top = Math.max(top, hi[i] - lo[i]);
  let sx = 0, sy = 0, sw = 0;
  px.forEach(([x, y], i) => {
    const d = hi[i] - lo[i];
    if (d > top * 0.5) { sx += x * d; sy += y * d; sw += d; }
  });
  return sw ? { x: sx / sw, y: sy / sw, score: light.score } : light;
}

/** Brightness over time at one spot: brightest pixels there minus the surroundings. */
export function readSpot(clip, shifts, spot, radius = 6) {
  const { w, h, frames } = clip;
  const inner = windowPixels(clip, spot.x, spot.y, radius);
  const ring = windowPixels(clip, spot.x, spot.y, radius * 3)
    .filter(([x, y]) => Math.hypot(x - spot.x, y - spot.y) > radius * 2);
  const v = new Float64Array(frames.length);
  const at = (f, x, y, dx, dy) => {
    const X = Math.min(w - 1, Math.max(0, x + dx)), Y = Math.min(h - 1, Math.max(0, y + dy));
    const o = (Y * w + X) * 3;
    return Math.max(f[o], f[o + 1], f[o + 2]);
  };
  for (let k = 0; k < frames.length; k++) {
    const f = frames[k], [dx, dy] = shifts[k];
    const lit = inner.map(([x, y]) => at(f, x, y, dx, dy)).sort((a, b) => b - a);
    const n = Math.min(10, lit.length);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += lit[i];
    const around = ring.map(([x, y]) => at(f, x, y, dx, dy)).sort((a, b) => a - b);
    v[k] = sum / n - 0.6 * (around[around.length >> 1] || 0);
  }
  return v;
}

export function colourName(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max <= 0) return null;
  const sat = (max - min) / max;
  let hue = 0;
  if (max !== min) {
    if (max === r) hue = ((g - b) / (max - min)) * 60;
    else if (max === g) hue = ((b - r) / (max - min)) * 60 + 120;
    else hue = ((r - g) / (max - min)) * 60 + 240;
    if (hue < 0) hue += 360;
  }
  if (sat < 0.28 || (hue > 170 && hue < 260 && sat < 0.45)) return 'white';
  if (hue < 16 || hue >= 320) return 'red';
  if (hue < 66) return 'amber';
  if (hue < 175) return 'green';
  return 'blue';
}

/** Colour of one pulse: what the light added, preferring pixels that did not clip. */
export function pulseColour(clip, shifts, spot, pulse, offFrame, radius = 9) {
  const { w, h } = clip;
  const px = windowPixels(clip, spot.x, spot.y, radius);
  const read = (k, x, y) => {
    const [dx, dy] = shifts[k];
    const X = Math.min(w - 1, Math.max(0, x + dx)), Y = Math.min(h - 1, Math.max(0, y + dy));
    const o = (Y * w + X) * 3, f = clip.frames[k];
    return [f[o], f[o + 1], f[o + 2]];
  };
  const sum = [0, 0, 0], all = [0, 0, 0];
  let weight = 0;
  const len = pulse.i1 - pulse.i0 + 1;
  const first = pulse.i0 + (len > 3 ? 1 : 0), last = pulse.i1 - (len > 3 ? 1 : 0);
  for (let k = first; k <= last; k++) {
    for (const [x, y] of px) {
      const on = read(k, x, y), off = read(offFrame, x, y);
      const d = [0, 1, 2].map(c => Math.max(0, on[c] - off[c]));
      const s = d[0] + d[1] + d[2];
      if (s < 45) continue;
      d.forEach((v, c) => { all[c] += v; });
      const clipped = Math.max(...on) >= 250;
      if (!clipped) { d.forEach((v, c) => { sum[c] += v; }); weight += s; }
    }
  }
  const use = weight > 400 ? sum : all;
  return colourName(...use);
}

/** Full read of one spot: pulses with colours. */
export function readPulses(clip, shifts, spot) {
  const v = readSpot(clip, shifts, spot);
  const result = toPulses(clip.t, v);
  let off = 0;
  for (let k = 1; k < v.length; k++) if (v[k] < v[off]) off = k;
  for (const p of result.pulses) {
    // nearest dark frame just before the pulse, so slow lighting changes cancel out
    let ref = off;
    for (let k = p.i0 - 1; k >= Math.max(0, p.i0 - 8); k--) if (v[k] < result.threshold - result.contrast * 0.3) { ref = k; break; }
    p.colour = pulseColour(clip, shifts, spot, p, ref);
  }
  return { ...result, v };
}
