import { FAMILIES, familyById } from './data/codes.js';
import { LED_CSS, groupsFor, timingFor, schedule } from './pattern.js';

const $ = id => document.getElementById(id);
let timer = 0, audio = null;

for (const f of FAMILIES) $('family').add(new Option(f.name, f.id));

function fillCodes() {
  const family = familyById($('family').value);
  $('code').replaceChildren(...Object.entries(family.codes).filter(([, v]) => v).map(([code]) => new Option(code, code)));
  describe();
}
function describe() {
  const family = familyById($('family').value);
  $('meaning').textContent = `Means: ${family.codes[$('code').value].meaning}`;
}

function stop() {
  clearTimeout(timer);
  $('lamp').classList.remove('on');
  audio?.close();
  audio = null;
  $('start').textContent = 'Start';
}

function beep(seconds) {
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.value = 1900;
  gain.gain.setValueAtTime(0, audio.currentTime);
  gain.gain.linearRampToValueAtTime(0.35, audio.currentTime + 0.008);
  gain.gain.setValueAtTime(0.35, audio.currentTime + seconds - 0.008);
  gain.gain.linearRampToValueAtTime(0, audio.currentTime + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start(); osc.stop(audio.currentTime + seconds);
}

function start() {
  stop();
  const family = familyById($('family').value);
  const { pulses, total } = schedule(groupsFor(family, $('code').value), timingFor(family));
  if ($('sound').checked) audio = new AudioContext();
  $('start').textContent = 'Stop';
  // schedule against a clock so timer drift does not accumulate
  const origin = performance.now() + 300;
  let k = 0, cycle = 0;
  const next = () => {
    const p = pulses[k];
    const onAt = origin + (cycle * total + p.s) * 1000;
    timer = setTimeout(() => {
      $('lamp').style.setProperty('--led', LED_CSS[p.colour]);
      $('lamp').classList.add('on');
      if (audio) beep(p.e - p.s);
      timer = setTimeout(() => {
        $('lamp').classList.remove('on');
        if (++k === pulses.length) { k = 0; cycle++; }
        next();
      }, Math.max(0, origin + (cycle * total + p.e) * 1000 - performance.now()));
    }, Math.max(0, onAt - performance.now()));
  };
  next();
}

$('family').addEventListener('change', () => { stop(); fillCodes(); });
$('code').addEventListener('change', () => { stop(); describe(); });
$('start').addEventListener('click', () => ($('start').textContent === 'Stop' ? stop() : start()));
$('full').addEventListener('click', () => $('stagebox').requestFullscreen?.());
fillCodes();
