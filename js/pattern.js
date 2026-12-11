// Blink timing used by the practice page and the on-screen replay (seconds).
export const TIMING = {
  pair: { on: 0.35, gap: 0.35, group: 1.5, cycle: 3.0 },
  longshort: { long: 1.0, on: 0.3, gap: 0.3, group: 1.0, cycle: 2.0 },
  rpi: { long: 0.7, on: 0.22, gap: 0.22, group: 0.22, cycle: 2.0 },
  single: { on: 0.3, gap: 0.3, group: 1.5, cycle: 3.0 },
};

export const LED_CSS = { amber: '#ffb52e', white: '#eef6ff', red: '#ff4d3d', green: '#4be06a', blue: '#4aa8ff' };

/** groups = [{count, length, colour}] -> { pulses: [{s,e,colour}], total } for one repeat */
export function schedule(groups, timing) {
  const pulses = [];
  let at = 0;
  groups.forEach((g, gi) => {
    const on = g.length === 'long' && timing.long ? timing.long : timing.on;
    for (let k = 0; k < g.count; k++) {
      pulses.push({ s: at, e: at + on, colour: g.colour || 'amber' });
      at += on + (k < g.count - 1 ? timing.gap : 0);
    }
    if (gi < groups.length - 1) at += timing.group;
  });
  return { pulses, total: at + timing.cycle };
}

export function groupsFor(family, code) {
  const [a, b] = code.split(/[.,]/).map(Number);
  const g = (count, length, colour) => ({ count, length, colour });
  const colour = family.colours[0] || 'amber';
  if (family.shape === 'single') return [g(a, 'short', colour)];
  if (family.shape === 'longshort') return [g(a, 'long', 'red'), g(b, 'short', 'white')];
  if (family.shape === 'rpi') return a ? [g(a, 'long', colour), g(b, 'short', colour)] : [g(b, 'short', colour)];
  return [g(a, 'short', colour), g(b, 'short', family.colours[1] || colour)];
}

export function timingFor(family) { return TIMING[family.shape]; }
