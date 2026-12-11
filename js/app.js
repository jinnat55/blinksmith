import { analyseClip, analyseSound } from './core/analyse.js';
import { FAMILIES, lookup } from './data/codes.js';
import { videoToClip, fileToSound, grabber, frameSize, MAX_SECONDS } from './media.js';
import { LED_CSS, TIMING, schedule } from './pattern.js';

const $ = id => document.getElementById(id);
const SAMPLES = [
  { label: 'Dell laptop, amber + white', colour: 'amber', file: 'dell-laptop', video: true },
  { label: 'HP notebook, red + white', colour: 'red', file: 'hp', video: true },
  { label: 'Raspberry Pi, long + short', colour: 'green', file: 'rpi', video: true },
  { label: 'Beeping PC (sound only)', colour: 'blue', file: 'beeps', video: false },
];

let state = null;   // { result, url, clip, isVideo, name }
let replayTimer = 0;
let job = 0;        // newer work cancels older results

// ---------------------------------------------------------------- setup
for (const f of FAMILIES) {
  $('device').add(new Option(f.name, f.id));
  const li = document.createElement('li');
  const title = document.createElement('b');
  title.textContent = f.name;
  li.append(title, f.how, document.createElement('br'));
  const a = Object.assign(document.createElement('a'), { href: f.sources[0][1], target: '_blank', rel: 'noopener', textContent: `${Object.values(f.codes).filter(Boolean).length} codes, maker’s page` });
  li.append(a);
  $('family-list').append(li);
}

const canVp8 = !!document.createElement('video').canPlayType('video/webm; codecs="vp8"');
for (const s of SAMPLES) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip' });
  b.style.setProperty('--c', LED_CSS[s.colour]);
  b.append(document.createElement('i'), s.label);
  b.dataset.sample = s.file;
  b.addEventListener('click', async () => {
    const path = `samples/${s.file}.${s.video ? (canVp8 ? 'webm' : 'mp4') : 'wav'}`;
    job++;
    clearTimeout(replayTimer);
    $('result').hidden = true;
    showProgress('Loading the sample', 0.01);
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error('Could not load the sample.');
      await readBlob(await res.blob(), s.label, s.video);
    } catch (e) { fail(e); }
  });
  $('samples').append(b);
}

// ---------------------------------------------------------------- reading
function showProgress(text, fraction) {
  $('progress').hidden = false;
  $('progress-text').textContent = text;
  if (fraction !== undefined) $('progress-bar').style.width = `${Math.round(fraction * 100)}%`;
}
const nextPaint = () => new Promise(r => setTimeout(r, 30));

function fail(error) {
  $('progress').hidden = false;
  $('progress-text').textContent = error.message || 'Something went wrong. Try another recording.';
  $('progress-bar').style.width = '0';
}

async function readBlob(blob, name, isVideo = !blob.type.startsWith('audio')) {
  const mine = ++job;
  $('result').hidden = true;
  clearTimeout(replayTimer);
  if (state?.url) URL.revokeObjectURL(state.url);
  const url = URL.createObjectURL(blob);
  state = { url, name, isVideo, clip: null, result: null };
  showProgress('Opening your recording', 0.02);
  $('progress').scrollIntoView({ block: 'nearest' });

  let result = null, videoError = null;
  if (isVideo) {
    try {
      const clip = await videoToClip(url, f => showProgress('Reading the frames', f * 0.8));
      if (mine !== job) return;
      if (clip) {
        showProgress('Finding the blinking light', 0.85);
        await nextPaint();
        result = analyseClip(clip);
        state.clip = clip;
      } else state.isVideo = false;
    } catch (e) { videoError = e; }
  }
  // Beeping devices: listen to the sound if there is no readable light.
  if (!result || !['ok', 'once'].includes(result.status)) {
    showProgress('Listening to the sound', 0.92);
    await nextPaint();
    const sound = await fileToSound(blob);
    if (mine !== job) return;
    if (sound) {
      const heard = analyseSound(sound.samples, sound.rate);
      if (!result || ['ok', 'once'].includes(heard.status)) result = heard;
    }
  }
  if (!result) {
    return fail(videoError || new Error('I could not open this file. Try MP4, WebM, WAV or MP3. iPhone “High Efficiency” video may need “Most Compatible” in Camera settings.'));
  }
  state.result = result;
  $('progress').hidden = true;
  render();
  if (state.clip?.truncated) $('note').textContent += ` Only the first ${MAX_SECONDS} seconds were read.`;
}

// ---------------------------------------------------------------- drawing the answer
const BADGE = { ok: 'Confirmed by repeats', once: 'Seen once', unsure: 'Not sure', short: 'Recording too short', steady: 'No countable pattern', none: 'Nothing read' };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function describe(groups, kind) {
  const noun = kind === 'audio' ? 'beep' : 'blink';
  const mixed = new Set(groups.map(g => g.length)).size > 1;
  return groups.map(g => {
    const words = [g.count, mixed || g.length === 'long' ? g.length : '', kind === 'audio' ? '' : g.colour || '', g.count === 1 ? noun : `${noun}s`];
    return words.filter(Boolean).join(' ');
  }).join(', then ');
}

function render() {
  const { result, url } = state;
  const audio = result.kind === 'audio';
  $('result').hidden = false;
  $('badge').textContent = BADGE[result.status];
  $('badge').className = `badge ${result.status}`;
  $('note').textContent = result.note;
  $('code').replaceChildren(...result.groups.map(g => {
    const box = el('div', 'group');
    box.style.setProperty('--c', audio ? LED_CSS.blue : LED_CSS[g.colour] || LED_CSS.amber);
    box.append(el('b', '', String(g.count)), el('small', '', [g.length === 'long' ? 'long' : 'short', audio ? 'beeps' : g.colour || ''].join(' ').trim()));
    return box;
  }));
  $('spoken').textContent = result.groups.length ? describe(result.groups, result.kind) : '';
  document.querySelector('.replay').hidden = !result.groups.length;
  replay();
  meanings();

  const player = $('player');
  $('stage').hidden = !state.isVideo;
  $('zoom-hint').hidden = !state.isVideo;
  if (state.isVideo) {
    player.src = url;
    player.onloadeddata = () => { if (result.pulses.length) player.currentTime = result.pulses[0].s + 0.03; };
    player.ontimeupdate = () => highlight(player.currentTime);
    new ResizeObserver(placeMarker).observe(player);
    placeMarker();
  } else {
    player.removeAttribute('src');
    $('marker').hidden = true;
  }
  pulseList();
  drawTimeline();
  $('result').scrollIntoView({ block: 'start' });
}

function replay() {
  clearTimeout(replayTimer);
  const lens = $('replay-lens');
  lens.classList.remove('on');
  const { result } = state;
  if (!result.groups.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const long = result.groups.some(g => g.length === 'long');
  const timing = result.groups.length === 1 ? TIMING.single : long ? TIMING.longshort : TIMING.pair;
  const { pulses, total } = schedule(result.groups, timing);
  const steps = [];
  pulses.forEach((p, i) => {
    steps.push([true, p.e - p.s, p.colour]);
    steps.push([false, (pulses[i + 1]?.s ?? total) - p.e]);
  });
  let k = 0;
  const tick = () => {
    const [on, seconds, colour] = steps[k++ % steps.length];
    if (on) lens.style.setProperty('--led', result.kind === 'audio' ? LED_CSS.blue : LED_CSS[colour]);
    lens.classList.toggle('on', on);
    replayTimer = setTimeout(tick, seconds * 1000);
  };
  tick();
}

function meanings() {
  const box = $('meanings');
  box.replaceChildren();
  const { result } = state;
  if (!result.groups.length || !['ok', 'once', 'unsure'].includes(result.status) || result.orderUnknown) return;
  const chosen = $('device').value;
  const matches = lookup(result.groups, result.kind, chosen);
  let known = matches.filter(m => m.entry);
  // colours rule machines out when another machine fits them
  if (known.some(m => !m.colourMismatch)) known = known.filter(m => !m.colourMismatch);
  // one card per meaning, naming every machine that shares it
  known = [...known.reduce((map, m) => map.set(`${m.code}|${m.entry.meaning}`, [...(map.get(`${m.code}|${m.entry.meaning}`) || []), m]), new Map()).values()]
    .map(same => ({ ...same[0], names: same.map(m => m.family.name), sources: [...new Map(same.flatMap(m => m.family.sources).map(x => [x[1], x])).values()] }));
  if (!known.length) {
    box.append(el('p', 'lead', chosen
      ? 'That device’s table has no entry for this pattern. Check the device choice above, or record again.'
      : 'None of the included tables lists this pattern. Search your device’s manual for the counts shown above.'));
    return;
  }
  if (!chosen && known.length > 1) {
    box.append(el('p', 'lead', 'The same pattern means different things on different machines. Pick yours above to narrow it down.'));
  }
  const provisional = result.status !== 'ok';
  known.forEach((m, i) => {
    const card = el('article', `panel meaning${i === 0 ? ' first' : ''}`);
    card.append(el('p', 'who', `${m.names.join(' / ')} · code ${m.code}`), el('h3', '', `${provisional ? 'Possibly: ' : ''}${m.entry.meaning}`), el('p', '', `Next step: ${m.entry.step}`));
    if (m.colourMismatch) card.append(el('p', 'warn', 'The colours I saw are not the ones this device normally uses.'));
    const src = el('p', 'src', 'Maker’s page: ');
    m.sources.forEach(([label, href], n) => {
      if (n) src.append(' · ');
      src.append(Object.assign(el('a', '', label), { href, target: '_blank', rel: 'noopener' }));
    });
    card.append(src);
    box.append(card);
  });
}

function pulseList() {
  const { result } = state;
  const list = $('pulse-list');
  list.replaceChildren();
  let n = 0;
  result.pulses.forEach((p, i) => {
    const next = result.pulses[i + 1];
    const gap = next ? next.s - p.e : 0;
    n++;
    const b = el('button', 'pulse', String(n));
    b.type = 'button';
    b.style.setProperty('--c', result.kind === 'audio' ? LED_CSS.blue : LED_CSS[p.colour] || LED_CSS.amber);
    b.setAttribute('aria-label', `${result.kind === 'audio' ? 'Beep' : 'Blink'} ${n} at ${p.s.toFixed(1)} seconds, ${(p.e - p.s).toFixed(2)} seconds long`);
    b.title = `${p.s.toFixed(2)} s · ${(p.e - p.s).toFixed(2)} s long${p.colour ? ` · ${p.colour}` : ''}`;
    b.addEventListener('click', () => jump(p.s));
    list.append(b);
    // restart numbering after a pause, the way a person counts
    const gaps = result.pulses.slice(1).map((q, j) => q.s - result.pulses[j].e);
    if (gap > Math.min(...gaps) * 1.8) { b.classList.add('gap'); n = 0; }
  });
}

function jump(t) {
  if (!state.isVideo) {
    const audio = new Audio(state.url);
    audio.currentTime = Math.max(0, t - 0.15);
    audio.play().catch(() => {});
    setTimeout(() => audio.pause(), 900);
    return;
  }
  const player = $('player');
  player.pause();
  player.currentTime = t + 0.03;
  highlight(t + 0.03);
}

function highlight(now) {
  if (!state?.result) return;
  const buttons = $('pulse-list').children;
  state.result.pulses.forEach((p, i) => buttons[i]?.classList.toggle('now', now >= p.s - 0.02 && now <= p.e + 0.02));
  drawTimeline(now);
}

function drawTimeline(cursor) {
  const canvas = $('timeline');
  const { result } = state;
  const width = canvas.clientWidth || 800, height = 150, dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr; canvas.height = height * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  if (!result.series) return;
  const { t, v, threshold } = result.series;
  const end = t[t.length - 1] || 1;
  const x = s => 12 + (s / end) * (width - 24);
  let lo = Infinity, hi = -Infinity;
  for (const value of v) { lo = Math.min(lo, value); hi = Math.max(hi, value); }
  const y = value => height - 24 - ((value - lo) / (hi - lo || 1)) * (height - 44);
  for (const p of result.pulses) {
    g.fillStyle = result.kind === 'audio' ? LED_CSS.blue : LED_CSS[p.colour] || LED_CSS.amber;
    g.globalAlpha = 0.28;
    g.fillRect(x(p.s), 14, Math.max(2, x(p.e) - x(p.s)), height - 36);
    g.globalAlpha = 1;
    g.fillRect(x(p.s), height - 18, Math.max(2, x(p.e) - x(p.s)), 6);
  }
  g.strokeStyle = '#33444c'; g.setLineDash([4, 5]);
  g.beginPath(); g.moveTo(12, y(threshold)); g.lineTo(width - 12, y(threshold)); g.stroke();
  g.setLineDash([]);
  g.strokeStyle = '#dfeae7'; g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i < v.length; i++) (i ? g.lineTo : g.moveTo).call(g, x(t[i]), y(v[i]));
  g.stroke();
  g.fillStyle = '#a5b4b6'; g.font = '12px "Plex Mono", monospace';
  g.fillText('0 s', 12, 12);
  g.fillText(`${end.toFixed(0)} s`, width - 40, 12);
  if (cursor !== undefined) { g.fillStyle = '#7be0a3'; g.fillRect(x(cursor), 8, 2, height - 20); }
}

function placeMarker() {
  const { result, clip } = state || {};
  const marker = $('marker'), player = $('player');
  if (!result?.spot || !clip || !player.clientWidth) { marker.hidden = true; return; }
  const crop = clip.crop || { x: 0, y: 0, w: clip.source.w, h: clip.source.h };
  const sx = crop.x + (result.spot.x / clip.w) * crop.w, sy = crop.y + (result.spot.y / clip.h) * crop.h;
  marker.hidden = false;
  marker.style.left = `${(sx / clip.source.w) * player.clientWidth}px`;
  marker.style.top = `${(sy / clip.source.h) * player.clientHeight}px`;
}

// Tap the picture: crop around that point at full resolution and read again.
async function zoomAt(fx, fy) {
  const { clip, url } = state;
  if (!clip) return;
  const mine = ++job;
  const { w: vw, h: vh } = clip.source;
  const size = Math.round(Math.max(vw, vh) * 0.3);
  const cw = Math.min(size, vw), ch = Math.min(size, vh);
  const crop = { x: Math.min(vw - cw, Math.max(0, Math.round(fx * vw - cw / 2))), y: Math.min(vh - ch, Math.max(0, Math.round(fy * vh - ch / 2))), w: cw, h: ch };
  showProgress('Zooming in on that spot', 0.02);
  $('player').pause();
  try {
    const zoomed = await videoToClip(url, f => showProgress('Reading the zoomed frames', f * 0.9), crop);
    if (mine !== job) return;
    await nextPaint();
    // aim at the tap, then settle on the blinking light nearest to it
    const tap = { x: ((fx * vw - crop.x) / crop.w) * zoomed.w, y: ((fy * vh - crop.y) / crop.h) * zoomed.h };
    const { stabilise, findLights } = await import('./core/vision.js');
    zoomed.shifts = stabilise(zoomed);
    const near = findLights(zoomed, zoomed.shifts).filter(l => Math.hypot(l.x - tap.x, l.y - tap.y) < zoomed.w * 0.2)
      .sort((a, b) => Math.hypot(a.x - tap.x, a.y - tap.y) - Math.hypot(b.x - tap.x, b.y - tap.y))[0];
    state.clip = zoomed;
    state.result = analyseClip(zoomed, near || tap);
    $('progress').hidden = true;
    render();
  } catch (e) { fail(e); }
}

$('player').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  // leave the bottom strip to the browser's own video controls
  if (e.clientY > r.bottom - 48) return;
  e.preventDefault();
  zoomAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
});

$('timeline').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  const t = state?.result?.series?.t;
  if (t) jump(Math.max(0, ((e.clientX - r.left - 12) / (r.width - 24)) * t[t.length - 1]));
});
window.addEventListener('resize', () => { if (state?.result) { drawTimeline(); placeMarker(); } });
$('device').addEventListener('change', () => { if (state?.result) meanings(); });

// ---------------------------------------------------------------- report
function report() {
  const { result, name } = state;
  const lines = ['Blinksmith report', `Recording: ${name}`, `Read: ${result.groups.length ? describe(result.groups, result.kind) : 'nothing'}`, `Confidence: ${BADGE[result.status]}. ${result.note}`];
  for (const m of lookup(result.groups, result.kind, $('device').value).filter(m => m.entry)) {
    if (['ok', 'once', 'unsure'].includes(result.status) && !result.orderUnknown) lines.push(`- ${m.family.name} ${m.code}: ${m.entry.meaning} (${m.family.sources[0][1]})`);
  }
  lines.push(`Pulse times (s): ${result.pulses.map(p => `${p.s.toFixed(2)}-${p.e.toFixed(2)}`).join(', ')}`);
  return lines.join('\n');
}
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(report()); $('copied').textContent = 'Copied.'; }
  catch { $('copied').textContent = 'Copying is blocked in this browser.'; }
  setTimeout(() => { $('copied').textContent = ''; }, 3000);
});
$('again').addEventListener('click', () => {
  job++;
  clearTimeout(replayTimer);
  $('result').hidden = true;
  $('reader').scrollIntoView({ block: 'center' });
});

// ---------------------------------------------------------------- file input
const accept = file => { if (file) readBlob(file, file.name).catch(fail); };
$('file').addEventListener('change', e => { accept(e.target.files[0]); e.target.value = ''; });
const drop = $('drop');
for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, e => { e.preventDefault(); drop.classList.add('over'); });
for (const type of ['dragleave', 'drop']) drop.addEventListener(type, e => { e.preventDefault(); drop.classList.remove('over'); });
drop.addEventListener('drop', e => accept(e.dataTransfer.files[0]));
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('label.btn')) e.target.querySelector('input').click(); });
document.querySelector('label.btn').tabIndex = 0;

// ---------------------------------------------------------------- live camera / microphone
let live = null;

async function startCapture(kind) {
  stopLive();
  try {
    const stream = await navigator.mediaDevices.getUserMedia(kind === 'camera'
      ? { video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }
      : { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    live = { kind, stream, chunks: [], started: performance.now(), frames: [], t: [], timer: 0 };
  } catch {
    return fail(new Error(`The ${kind === 'camera' ? 'camera' : 'microphone'} is not available. Allow access, or choose a file instead.`));
  }
  $('progress').hidden = true;
  $('capture').hidden = false;
  $('capture-title').textContent = kind === 'camera' ? 'Watching the light' : 'Listening';
  $('capture-tip').textContent = kind === 'camera'
    ? 'Fill a good part of the picture with the light, hold still, and wait for at least two repeats.'
    : 'Hold the microphone near the speaker and wait for at least two repeats.';
  const video = $('live');
  video.hidden = kind !== 'camera';
  const session = live;
  if (kind === 'camera') {
    video.srcObject = session.stream;
    await video.play();
    let grab = null;
    const onFrame = () => {
      if (live !== session) return;
      if (!grab) { const [w, h] = frameSize(video.videoWidth, video.videoHeight); session.size = { w, h }; grab = grabber(w, h); }
      const now = (performance.now() - session.started) / 1000;
      if (!session.t.length || now - session.t[session.t.length - 1] > 0.025) { session.frames.push(grab(video)); session.t.push(now); }
      session.raf = requestAnimationFrame(onFrame);
    };
    onFrame();
  } else {
    session.recorder = new MediaRecorder(session.stream);
    session.recorder.ondataavailable = e => session.chunks.push(e.data);
    session.recorder.start();
  }
  session.timer = setInterval(() => {
    const s = (performance.now() - session.started) / 1000;
    $('capture-time').textContent = `${s.toFixed(1)} s`;
    $('meter').style.width = `${Math.min(100, (s / MAX_SECONDS) * 100)}%`;
    if (s >= MAX_SECONDS) finishCapture();
  }, 100);
  $('capture').scrollIntoView({ block: 'nearest' });
}

function stopLive() {
  if (!live) return;
  clearInterval(live.timer);
  cancelAnimationFrame(live.raf);
  live.stream.getTracks().forEach(tr => tr.stop());
  live = null;
  $('capture').hidden = true;
}

async function finishCapture() {
  const session = live;
  if (!session) return;
  if (session.kind === 'mic') {
    session.recorder.onstop = () => readBlob(new Blob(session.chunks, { type: session.recorder.mimeType }), 'microphone recording', false).catch(fail);
    session.recorder.stop();
    stopLive();
    return;
  }
  stopLive();
  if (session.frames.length < 30) return fail(new Error('That was too short. Record for at least five seconds.'));
  ++job;
  showProgress('Finding the blinking light', 0.7);
  await nextPaint();
  const clip = { ...session.size, frames: session.frames, t: session.t, source: session.size };
  if (state?.url) URL.revokeObjectURL(state.url);
  state = { url: '', name: 'camera recording', isVideo: false, clip, result: analyseClip(clip) };
  $('progress').hidden = true;
  render();
}

$('use-camera').addEventListener('click', () => startCapture('camera'));
$('use-mic').addEventListener('click', () => startCapture('mic'));
$('capture-done').addEventListener('click', finishCapture);
$('capture-cancel').addEventListener('click', stopLive);
