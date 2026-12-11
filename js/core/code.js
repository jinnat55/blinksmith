// Turning pulses into a code: groups, long/short, colours and repeats.
// Everything is relative to the recording itself, so slow-motion video works too.

const median = a => {
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

// 1-D clustering of positive durations: split where the sorted values jump by `ratio`.
export function levels(values, ratio = 1.4, slack = 0) {
  const s = [...values].sort((a, b) => a - b);
  const out = [];
  for (const v of s) {
    const cur = out[out.length - 1];
    if (cur && (v <= cur[cur.length - 1] * ratio || v - cur[cur.length - 1] <= slack)) cur.push(v);
    else out.push([v]);
  }
  return out.map(c => ({ min: c[0], max: c[c.length - 1], mid: median(c), n: c.length }));
}

const FIRST_COLOURS = ['amber', 'red'];
const sigOf = groups => groups.map(g => `${g.count}${g.length === 'long' ? 'L' : 'S'}`).join('-');

function groupPulses(pulses, boundaries) {
  const groups = [];
  pulses.forEach((p, i) => {
    const g = groups[groups.length - 1];
    if (!g || boundaries[i - 1] || g.length !== p.length || (p.colour && g.colour && p.colour !== g.colour)) {
      groups.push({ count: 1, length: p.length, colour: p.colour || null, pulses: [p] });
    } else {
      g.count++; g.pulses.push(p);
    }
  });
  return groups;
}

// True when `a` should come before `b` inside one code (long before short, amber/red before white).
function leads(a, b) {
  const g = a[0], h = b[0];
  if (g.length !== h.length) return g.length === 'long' ? 1 : -1;
  if (g.colour !== h.colour) {
    if (FIRST_COLOURS.includes(g.colour)) return 1;
    if (FIRST_COLOURS.includes(h.colour)) return -1;
  }
  return 0;
}

/**
 * @param {{s:number,e:number,colour?:string}[]} input pulses in time order
 * @param {{start:number,end:number,step?:number}} span recording limits
 * @returns {{status:'ok'|'once'|'unsure'|'short'|'steady'|'none', groups:object[],
 *            cycles:object[], agree:number, complete:number, note:string, orderUnknown:boolean}}
 */
export function decode(input, span) {
  const empty = (status, note) => ({ status, note, groups: [], cycles: [], agree: 0, complete: 0, orderUnknown: false });
  if (input.length < 2) return empty('none', 'No repeating blinks or beeps were found.');
  const step = span.step || 0.033;
  const pulses = input.map(p => ({ ...p, dur: p.e - p.s }));
  const cutFirst = pulses[0].s <= span.start + Math.max(step * 1.5, 0.06);
  const cutLast = pulses[pulses.length - 1].e >= span.end - Math.max(step * 1.5, 0.12);

  // Long vs short, judged only on pulses we saw from start to finish.
  const whole = pulses.filter((_, i) => !(cutFirst && i === 0) && !(cutLast && i === pulses.length - 1));
  const durLevels = levels((whole.length ? whole : pulses).map(p => p.dur), 1.5, step * 1.6);
  let split = Infinity;
  if (durLevels.length >= 2) {
    // widest relative jump between neighbouring levels
    let best = 0;
    for (let i = 1; i < durLevels.length; i++) {
      const r = durLevels[i].min / durLevels[i - 1].max;
      if (r > best) { best = r; split = Math.sqrt(durLevels[i].min * durLevels[i - 1].max); }
    }
    const shortMid = median(whole.map(p => p.dur).filter(d => d < split));
    const longMid = median(whole.map(p => p.dur).filter(d => d >= split));
    // one odd pulse among many (a glitch, a clipped beep) does not make a second length
    const lonely = whole.length >= 6 && Math.min(whole.filter(p => p.dur < split).length, whole.filter(p => p.dur >= split).length) < 2;
    if (longMid / shortMid < 1.9 || lonely) split = Infinity;
  }
  for (const p of pulses) p.length = p.dur >= split ? 'long' : 'short';

  const gaps = pulses.slice(1).map((p, i) => p.s - pulses[i].e);
  const gapLevels = levels(gaps, 1.38, step * 1.6);
  // Likewise a single unusually short pause must not split every group apart.
  while (gaps.length >= 6 && gapLevels.length >= 3 && gaps.filter(g => g <= gapLevels[0].max).length < 2) gapLevels.shift();
  if (gapLevels.length < 2) {
    // One short blink after a long dark spell, over and over, may be the code "1".
    if (pulses.length >= 3 && gapLevels[0].mid > 5 * median(pulses.map(p => p.dur))) {
      const colour = pulses.find(p => p.colour)?.colour || null;
      return {
        ...empty('unsure', 'A single blink repeating at long intervals. This could be the code “1”, or just a ' +
          'heartbeat light that means the device is alive. Check which light the manual refers to.'),
        groups: [{ count: 1, length: 'short', colour }],
      };
    }
    return empty('steady', 'The blinks are evenly spaced with no pause, so there is no countable code here yet. ' +
      'Either record longer so that a pause shows up, or this is a steady “busy” blink rather than an error code.');
  }
  const top = gapLevels[gapLevels.length - 1];
  const below = gapLevels[gapLevels.length - 2];
  const cycleThr = Math.sqrt(top.min * below.max);
  // With only two pause lengths the shorter one is normally the gap between blinks. But if it is far
  // longer than a blink, and not much shorter than the other pause, it separates two numbers ("1, 1").
  const shortDur = median(pulses.filter(p => p.length === 'short').map(p => p.dur));
  const allSingles = gapLevels.length === 2 && below.mid > 2.8 * shortDur && top.mid < 3 * below.mid;
  const groupThr = allSingles ? below.min / 2
    : gapLevels.length >= 3 ? Math.sqrt(gapLevels[1].min * gapLevels[0].max) : cycleThr;

  // Split into repeats at the longest pause.
  const segs = [];
  let from = 0;
  for (let i = 0; i <= gaps.length; i++) {
    if (i === gaps.length || gaps[i] > cycleThr) {
      segs.push({ a: from, b: i });
      from = i + 1;
    }
  }
  let cycles = segs.map(({ a, b }) => {
    const ps = pulses.slice(a, b + 1);
    const groups = groupPulses(ps, gaps.slice(a, b).map(g => g > groupThr));
    const before = a === 0 ? pulses[0].s - span.start : gaps[a - 1];
    const after = b === pulses.length - 1 ? span.end - pulses[b].e : gaps[b];
    const whole = before > cycleThr && after > cycleThr;
    return { groups, whole, s: ps[0].s, e: ps[ps.length - 1].e };
  });

  // Two equal pauses (or a missing long pause) make A, B, A, B: join each pair back into one code.
  let orderUnknown = false;
  if (cycles.length >= 4 && cycles.every(c => c.groups.length === 1)) {
    const sigs = cycles.map(c => sigOf(c.groups) + (c.groups[0].colour || ''));
    const inner = sigs.slice(1, -1).length >= 2 ? sigs.map((x, i) => [x, i]).slice(1, -1) : sigs.map((x, i) => [x, i]);
    const even = new Set(inner.filter(([, i]) => i % 2 === 0).map(([x]) => x));
    const odd = new Set(inner.filter(([, i]) => i % 2 === 1).map(([x]) => x));
    if (even.size === 1 && odd.size === 1 && [...even][0] !== [...odd][0]) {
      const ref = i => cycles.find((c, j) => j % 2 === i && c.whole) || cycles[i];
      const order = leads(ref(0).groups, ref(1).groups);
      const offset = order === -1 ? 1 : 0;
      orderUnknown = order === 0;
      const joined = [];
      for (let i = offset; i + 1 < cycles.length; i += 2) {
        const x = cycles[i], y = cycles[i + 1];
        joined.push({ groups: [...x.groups, ...y.groups], whole: x.whole && y.whole, s: x.s, e: y.e });
      }
      if (joined.length) cycles = joined;
    }
  }

  // Majority vote over the repeats we saw completely.
  const votes = new Map();
  for (const c of cycles) {
    c.sig = sigOf(c.groups);
    if (c.whole) votes.set(c.sig, [...(votes.get(c.sig) || []), c]);
  }
  const complete = cycles.filter(c => c.whole).length;
  const ranked = [...votes.values()].sort((a, b) => b.length - a.length);
  if (!ranked.length) {
    return { ...empty('short', 'I never saw one full repeat with a pause on both sides. Record two or three repeats.'), cycles };
  }
  const winner = ranked[0];
  const agree = winner.length;
  // Colour per group position: most common colour across the agreeing repeats.
  const groups = winner[0].groups.map((g, i) => {
    const seen = {};
    for (const c of winner) { const k = c.groups[i].colour; if (k) seen[k] = (seen[k] || 0) + 1; }
    const colour = Object.keys(seen).sort((a, b) => seen[b] - seen[a])[0] || null;
    return { count: g.count, length: g.length, colour };
  });

  // With a single complete repeat, every cut-off piece must look like part of that same code.
  // If one does not, the "repeat" may be only half of a longer code.
  if (agree === 1 && complete === 1) {
    const w = winner[0].groups;
    const fits = (part, from) => part.every((g, i) => {
      const ref = w[from + i];
      const edge = i === 0 || i === part.length - 1;
      return ref && g.colour === ref.colour && g.length === ref.length && (edge ? g.count <= ref.count : g.count === ref.count);
    });
    const partOfCode = c => w.some((_, from) => fits(c.groups, from));
    if (cycles.some(c => !c.whole && !partOfCode(c))) {
      return { ...empty('short', 'I only caught about one repeat, and what is around it does not match. Record two or three full repeats.'), cycles };
    }
  }

  let status = 'ok', note = `${agree} of ${complete} complete repeats read the same.`;
  if (agree === 1 && complete > 1) {
    return { ...empty('unsure', 'No two repeats read the same, so I will not guess. Record two or three full repeats, holding steady.'), cycles, complete };
  }
  if (ranked[1] && ranked[1].length === agree) {
    status = 'unsure';
    note = 'Different repeats gave different counts, so I will not guess. Hold the camera steadier and record again.';
  } else if (agree / complete < 0.6) {
    status = 'unsure';
    note = `Only ${agree} of ${complete} repeats agree. Treat this as a hint and record again.`;
  } else if (complete === 1) {
    status = 'once';
    note = 'Only one complete repeat was seen. Record a second one to confirm it.';
  }
  if (orderUnknown) {
    status = 'unsure';
    note = 'Both pauses sounded the same length, so I cannot tell which number comes first.';
  }
  return { status, note, groups, cycles, agree, complete, orderUnknown };
}
