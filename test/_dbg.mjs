import { loadClip } from '../test/node_run.mjs';
import { stabilise, findLights, readPulses } from '../js/core/vision.js';
import { readFileSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const c = loadClip(`/tmp/dev/${f}`);
  const s = stabilise(c);
  const l = findLights(c, s);
  console.log(f, 'maxshift', Math.max(...s.map(([a,b])=>Math.hypot(a,b))).toFixed(0), c.frames.length);
  for (const x of l) { const r = readPulses(c, s, x); console.log('  ', x.x.toFixed(0), x.y.toFixed(0), 'score', x.score.toFixed(0), 'contrast', r.contrast.toFixed(0), 'sep', r.separation.toFixed(1), 'pulses', r.pulses.length, r.pulses.slice(0,8).map(p=>(p.e-p.s).toFixed(2)+(p.colour||'?')[0]).join(' ')); }
}
