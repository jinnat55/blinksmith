import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPulses } from '../js/core/signal.js';
import { decode } from '../js/core/code.js';
import { FAMILIES, familyById, lookup } from '../js/data/codes.js';
import { schedule, groupsFor, timingFor } from '../js/pattern.js';

/** Turn a pattern into the brightness series a camera would see, at 30 fps. */
function series(groups, timing, { repeats = 3, lead = 2.5, speed = 1 } = {}) {
  const { pulses, total } = schedule(groups, timing);
  const t = [], v = [], all = [];
  for (let r = 0; r < repeats; r++) for (const p of pulses) all.push({ s: lead + r * total + p.s, e: lead + r * total + p.e, colour: p.colour });
  const end = lead + repeats * total;
  for (let i = 0; i < end * speed * 30; i++) {
    const real = i / 30 / speed;
    t.push(i / 30);
    v.push(all.some(p => real >= p.s && real < p.e) ? 220 : 30);
  }
  return { t, v, all, speed };
}
function read(groups, timing, options) {
  const { t, v, all, speed } = series(groups, timing, options);
  const found = toPulses(t, v);
  const pulses = found.pulses.map(p => ({ ...p, colour: all.reduce((best, q) => Math.abs(q.s * speed - p.s) < Math.abs(best.s * speed - p.s) ? q : best).colour }));
  return decode(pulses, { start: t[0], end: t[t.length - 1], step: 1 / 30 });
}
const counts = r => r.groups.map(g => g.count);

test('every code in every table survives schedule -> signal -> decode', () => {
  const failures = [];
  for (const family of FAMILIES) {
    for (const [code, entry] of Object.entries(family.codes)) {
      if (!entry) continue;
      const wanted = groupsFor(family, code);
      const result = read(wanted, timingFor(family));
      const found = result.groups.length && lookup(result.groups, family.blinks === false ? 'audio' : 'video', family.id).find(m => m.entry);
      const sameCounts = JSON.stringify(counts(result)) === JSON.stringify(wanted.filter(g => g.count).map(g => g.count));
      // identical groups with only one pause length cannot be told apart from one long run
      if (result.status === 'ok' && (!sameCounts || !found)) failures.push(`${family.id} ${code}: confidently ${counts(result)}`);
      if (result.status !== 'ok' && family.shape !== 'single') failures.push(`${family.id} ${code}: ${result.status} ${counts(result)}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('slow-motion footage gives the same counts', () => {
  const dell = familyById('dell-laptop');
  const normal = read(groupsFor(dell, '2,7'), timingFor(dell));
  const slow = read(groupsFor(dell, '2,7'), timingFor(dell), { speed: 4 });
  assert.deepEqual(counts(slow), counts(normal));
  assert.equal(slow.status, 'ok');
});

test('a single repeat is not reported as confirmed', () => {
  const dell = familyById('dell-laptop');
  assert.notEqual(read(groupsFor(dell, '3,2'), timingFor(dell), { repeats: 1 }).status, 'ok');
});

test('a steady light and an empty series are not turned into codes', () => {
  const flat = Array.from({ length: 300 }, () => 200), t = flat.map((_, i) => i / 30);
  assert.equal(toPulses(t, flat).pulses.length, 0);
  const result = decode([], { start: 0, end: 10, step: 1 / 30 });
  assert.notEqual(result.status, 'ok');
  assert.deepEqual(result.groups, []);
});

test('an even blink with no pause is flagged, not decoded as certain', () => {
  const t = [], v = [];
  for (let i = 0; i < 600; i++) { t.push(i / 30); v.push(i % 30 < 3 ? 220 : 30); }
  const r = decode(toPulses(t, v).pulses, { start: 0, end: t.at(-1), step: 1 / 30 });
  assert.notEqual(r.status, 'ok');
});

test('every table entry has text and a source on https', () => {
  for (const f of FAMILIES) {
    assert.ok(f.sources.every(([label, url]) => label && url.startsWith('https://')), f.id);
    for (const e of Object.values(f.codes)) if (e) assert.ok(e.meaning && e.step, f.id);
  }
});

test('an unknown pattern has no entry', () => {
  const unknown = [{ count: 9, length: 'short', colour: 'amber' }, { count: 9, length: 'short', colour: 'white' }];
  assert.equal(lookup(unknown).filter(m => m.entry).length, 0);
});

test('two single blinks separated by a long pause are not read as one group of two', () => {
  const dell = familyById('dell-laptop');
  const r = read(groupsFor(dell, '1,1'), timingFor(dell));
  assert.deepEqual(counts(r), [1, 1]);
});

test('very short beeps in one group stay one group', () => {
  const r = read([{ count: 3, length: 'short', colour: 'amber' }], { on: 0.1, gap: 0.4, group: 1.5, cycle: 3 });
  assert.deepEqual(counts(r), [3]);
});

test('beeps are never explained with a table for a device that cannot beep', () => {
  const three = [{ count: 3, length: 'short', colour: null }];
  assert.deepEqual(lookup(three, 'audio').filter(m => m.entry).map(m => m.family.id).sort(), ['ami', 'dell-beeps']);
  assert.ok(lookup(three, 'video').every(m => m.family.id !== 'ami'));
});
