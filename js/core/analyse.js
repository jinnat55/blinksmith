// The two end-to-end paths: a video clip or a sound recording to a decoded code.

import { toPulses } from './signal.js';
import { decode } from './code.js';
import { envelope } from './audio.js';
import { stabilise, findLights, readPulses } from './vision.js';

const nothing = note => ({ status: 'none', note, groups: [], cycles: [], agree: 0, complete: 0 });

function spanOf(t, step) { return { start: t[0], end: t[t.length - 1] + step, step }; }

// Prefer a spot that yields a real code over one that merely flickers.
const rank = r => ({ ok: 5, once: 4, unsure: 3, short: 2, steady: 1, none: 0 }[r.status]);

/**
 * A large glowing light in a plain scene can fool the shake correction (the light is then the
 * only thing with edges). So when the steadied reading is not confirmed, also try the picture
 * as it is, and use that only if it is clearly better.
 * @param spot optional {x,y} chosen by the user, in clip pixels
 */
export function analyseClip(clip, spot = null, progress = () => {}) {
  const steadied = analyseWith(clip, spot, progress);
  if (steadied.status === 'ok') return steadied;
  const still = { ...clip, shifts: clip.frames.map(() => [0, 0]), lights: null };
  const asFilmed = analyseWith(still, spot, progress);
  const better = asFilmed.status === 'ok' || (asFilmed.status === 'once' && rank(steadied) < rank(asFilmed));
  if (!better) return steadied;
  clip.shifts = still.shifts;
  clip.lights = still.lights;
  return asFilmed;
}

function analyseWith(clip, spot, progress) {
  progress('Cancelling camera shake');
  const shifts = clip.shifts || (clip.shifts = stabilise(clip));
  progress('Looking for the blinking light');
  const lights = clip.lights || (clip.lights = findLights(clip, shifts));
  const candidates = spot ? [spot] : lights;
  if (!candidates.length) {
    return { kind: 'video', lights, spot: null, pulses: [], series: null, ...nothing('Nothing in this video switches on and off clearly. Move closer, keep the light in frame, and dim the room a little.') };
  }
  progress('Reading the blinks');
  let reads = candidates.slice(0, spot ? 1 : 3).map(c => ({ c, r: readPulses(clip, shifts, c) }));
  // Ignore places that only flicker faintly compared with the strongest blinking light.
  const strongest = Math.max(...reads.map(x => x.r.contrast));
  reads = reads.filter(x => x.r.contrast >= strongest * 0.55).map(({ c, r }) => {
    const weak = r.contrast < 30 || r.separation < 2.2;
    const code = weak ? nothing('The light at this spot is too faint against its surroundings to read safely.')
      : decode(r.pulses, spanOf(clip.t, r.step));
    return { kind: 'video', lights, spot: c, pulses: r.pulses, series: { t: clip.t, v: r.v, threshold: r.threshold }, contrast: r.contrast, ...code };
  });
  return reads.reduce((best, r) => (rank(r) > rank(best) ? r : best), reads[0]);
}

export function analyseSound(samples, rate, progress = () => {}) {
  progress('Finding the beep pitch');
  const e = envelope(samples, rate);
  const r = toPulses(e.t, e.v, { minPulse: 0.04, minGap: 0.025 });
  const base = { kind: 'audio', pulses: r.pulses, series: { t: Array.from(e.t), v: e.v, threshold: r.threshold }, freq: e.freq, contrast: r.contrast };
  if (r.contrast < 45 || r.separation < 2 || e.tonality < 3) {
    return { ...base, pulses: [], ...nothing('I could not hear a clear beep tone. Hold the microphone closer and reduce other noise.') };
  }
  return { ...base, ...decode(r.pulses, spanOf(e.t, 0.01)) };
}
