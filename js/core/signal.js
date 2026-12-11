// Turning a brightness (or loudness) series into on/off pulses.

export function quantile(values, q) {
  const s = Float64Array.from(values).sort();
  if (!s.length) return 0;
  const i = (s.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

// Otsu's method: the threshold that best separates two levels.
export function otsu(values, bins = 128) {
  let min = Infinity, max = -Infinity;
  for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
  if (!(max > min)) return min;
  const hist = new Float64Array(bins);
  const k = (bins - 1) / (max - min);
  for (const v of values) hist[Math.round((v - min) * k)]++;
  let total = values.length, sum = 0;
  for (let i = 0; i < bins; i++) sum += i * hist[i];
  let wB = 0, sumB = 0, best = -1, first = 0, last = 0;
  for (let i = 0; i < bins; i++) {
    wB += hist[i]; sumB += i * hist[i];
    const wF = total - wB;
    if (!wB || !wF) continue;
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best * (1 + 1e-9)) { best = between; first = last = i; }
    else if (between >= best * (1 - 1e-9)) last = i;
  }
  return min + (first + last) / 2 / k;
}

function stats(values) {
  const n = values.length || 1;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  return { mean, sd };
}

/**
 * @param {ArrayLike<number>} t  sample times in seconds, ascending
 * @param {ArrayLike<number>} v  signal value at each time
 * @returns {{pulses: {s:number,e:number,i0:number,i1:number}[], threshold:number,
 *            contrast:number, separation:number, step:number}}
 */
export function toPulses(t, v, { minPulse = 0.045, minGap = 0.045 } = {}) {
  const n = v.length;
  const vals = Array.from(v);
  let thr = otsu(vals);
  const lowSide = vals.filter(x => x <= thr), highSide = vals.filter(x => x > thr);
  const lo = quantile(lowSide, 0.5), hi = quantile(highSide, 0.5);
  const contrast = hi - lo;
  const a = stats(lowSide), b = stats(highSide);
  const separation = highSide.length ? (b.mean - a.mean) / (a.sd + b.sd + 1e-6) : 0;
  const flat = !(contrast >= 2); // nothing switched: one level, or noise on one level
  if (flat) return { pulses: [], threshold: thr, contrast: 0, separation: 0, step: n > 1 ? (t[n - 1] - t[0]) / (n - 1) : 0 };
  thr = lo + contrast * 0.5;
  const up = thr + contrast * 0.1, down = thr - contrast * 0.1;
  const step = n > 1 ? (t[n - 1] - t[0]) / (n - 1) : 0;

  const raw = [];
  let on = false, start = 0;
  for (let i = 0; i < n; i++) {
    if (!on && v[i] > up) { on = true; start = i; }
    else if (on && v[i] < down) { on = false; raw.push([start, i - 1]); }
  }
  if (on) raw.push([start, n - 1]);

  // Place each edge between the two samples that straddle the threshold.
  const edge = (i, j) => {
    if (i < 0 || j >= n) return i < 0 ? t[0] : t[n - 1] + step;
    const f = Math.min(1, Math.max(0, (thr - v[i]) / (v[j] - v[i] || 1)));
    return t[i] + f * (t[j] - t[i]);
  };
  let pulses = raw.map(([i0, i1]) => ({ s: edge(i0 - 1, i0), e: edge(i1, i1 + 1), i0, i1 }));

  const merged = [];
  for (const p of pulses) {
    const prev = merged[merged.length - 1];
    if (prev && p.s - prev.e < minGap) { prev.e = p.e; prev.i1 = p.i1; }
    else merged.push({ ...p });
  }
  pulses = merged.filter(p => p.e - p.s >= minPulse);
  return { pulses, threshold: thr, contrast, separation, step };
}
