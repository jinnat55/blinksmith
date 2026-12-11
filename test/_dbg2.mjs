import { loadClip } from './node_run.mjs';
import { stabilise } from '../js/core/vision.js';
for (const f of ['v000.webm','v002.webm','v018.webm']) { const t0=Date.now(); const c=loadClip(`/tmp/dev/${f}`); const s=stabilise(c); console.log(f, Math.max(...s.map(([a,b])=>Math.hypot(a,b))).toFixed(1), (Date.now()-t0)+'ms', JSON.stringify(s.filter((_,i)=>i%60==0))); }
