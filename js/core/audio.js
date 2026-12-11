// Beeps: find the beeper's pitch, then follow how loud that pitch is over time.

function goertzel(x, from, len, rate, freq, window) {
  const c = 2 * Math.cos((2 * Math.PI * freq) / rate);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < len; i++) {
    const s = x[from + i] * window[i] + c * s1 - s2;
    s2 = s1; s1 = s;
  }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)) / (len / 4);
}

const hann = n => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));

/** @returns {{t:Float64Array, v:Float64Array, freq:number, tonality:number}} v is 0..255 */
export function envelope(samples, rate) {
  const len = Math.round(rate * 0.03), hop = Math.round(rate * 0.01);
  const frames = Math.max(0, Math.floor((samples.length - len) / hop) + 1);
  const window = hann(len);

  // Pitch: for each candidate, how much does it stand out in the moments it is strongest?
  const stride = Math.max(1, Math.floor(frames / 350));
  const freqs = [];
  for (let f = 400; f <= Math.min(5200, rate / 2 - 100); f += 25) freqs.push(f);
  const table = freqs.map(f => {
    const row = [];
    for (let k = 0; k < frames; k += stride) row.push(goertzel(samples, k * hop, len, rate, f, window));
    return row;
  });
  const high = table.map(row => { const s = [...row].sort((a, b) => a - b); return s[Math.floor(s.length * 0.92)] || 0; });
  const low = table.map(row => { const s = [...row].sort((a, b) => a - b); return s[Math.floor(s.length * 0.2)] || 0; });
  // A beeper switches on and off, so prefer pitches that vary a lot over constant hum.
  let best = 0;
  for (let i = 1; i < freqs.length; i++) if (high[i] - low[i] > high[best] - low[best]) best = i;
  let freq = freqs[best];
  const refine = f => {
    let e = 0;
    for (let k = 0; k < frames; k += stride * 2) e = Math.max(e, goertzel(samples, k * hop, len, rate, f, window));
    return e;
  };
  let top = refine(freq);
  for (let d = -20; d <= 20; d += 5) { const e = refine(freqs[best] + d); if (e > top) { top = e; freq = freqs[best] + d; } }

  const t = new Float64Array(frames), mag = new Float64Array(frames);
  for (let k = 0; k < frames; k++) {
    t[k] = (k * hop + len / 2) / rate;
    mag[k] = goertzel(samples, k * hop, len, rate, freq, window);
  }
  const sorted = [...mag].sort((a, b) => a - b);
  const peak = sorted[Math.floor(frames * 0.995)] || 1e-9;
  const v = Float64Array.from(mag, m => Math.min(255, (m / peak) * 220));
  const others = high.filter((_, i) => Math.abs(freqs[i] - freq) > 200).sort((a, b) => a - b);
  const tonality = high[best] / (others[Math.floor(others.length / 2)] || 1e-9);
  return { t, v, freq, tonality };
}
