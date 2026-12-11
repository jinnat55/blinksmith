// Runs the same analysis code as the browser on a folder of recordings (frames decoded by ffmpeg).
// Usage: node test/node_run.mjs <dir>
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { analyseClip, analyseSound } from '../js/core/analyse.js';

export function loadClip(path, w = 320, h = 180) {
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', path]);
  const [a, b] = String(probe.stdout).trim().split('/').map(Number);
  const fps = a / (b || 1);
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 }).stdout;
  const size = w * h * 3, frames = [], t = [];
  for (let k = 0; (k + 1) * size <= raw.length; k++) { frames.push(raw.subarray(k * size, (k + 1) * size)); t.push(k / fps); }
  return { w, h, frames, t };
}

export function loadWav(path) {
  const b = readFileSync(path);
  const rate = b.readUInt32LE(24);
  const samples = new Float32Array((b.length - 44) / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = b.readInt16LE(44 + i * 2) / 32768;
  return { samples, rate };
}

export const same = (truth, r) => r.groups.length === truth.length &&
  truth.every(([count], i) => r.groups[i].count === count);

export function evaluate(dir, verbose = false) {
  const cases = JSON.parse(readFileSync(`${dir}/cases.json`));
  const tally = {};
  for (const c of cases) {
    const r = c.kind === 'video' ? analyseClip(loadClip(`${dir}/${c.file}`)) : (({ samples, rate }) => analyseSound(samples, rate))(loadWav(`${dir}/${c.file}`));
    const answered = r.status === 'ok' || r.status === 'once';
    const correct = same(c.truth, r);
    const colourOk = c.kind === 'audio' || (correct && c.truth.every(([, , col], i) => r.groups[i].colour === col));
    const x = (tally[c.kind] ||= { total: 0, correct: 0, wrong: 0, abstained: 0, colour: 0 });
    x.total++;
    if (answered && correct) { x.correct++; if (colourOk) x.colour++; }
    else if (answered) x.wrong++;
    else x.abstained++;
    if (verbose && !(answered && correct && colourOk)) {
      console.log(c.file, c.family, JSON.stringify(c.truth), '->', r.status, JSON.stringify(r.groups.map(g => [g.count, g.length, g.colour])), r.note.slice(0, 60));
    }
  }
  return tally;
}

if (process.argv[1]?.endsWith('node_run.mjs')) console.log(evaluate(process.argv[2], true));
