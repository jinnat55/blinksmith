// Browser-only: turning files, camera and microphone into the plain data the core reads.

export const MAX_SECONDS = 40;
const FPS = 30;
const AREA = 320 * 180;

const once = (el, ok, fail = 'error') => new Promise((resolve, reject) => {
  const done = fn => () => { el.removeEventListener(ok, good); el.removeEventListener(fail, bad); fn(); };
  const good = done(resolve), bad = done(() => reject(new Error('This browser cannot play that file.')));
  el.addEventListener(ok, good);
  el.addEventListener(fail, bad);
});

export function frameSize(vw, vh) {
  const k = Math.min(1, Math.sqrt(AREA / (vw * vh)));
  return [Math.max(32, Math.round(vw * k)), Math.max(32, Math.round(vh * k))];
}

export function grabber(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  return (video, crop) => {
    if (crop) ctx.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    else ctx.drawImage(video, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const rgb = new Uint8Array(w * h * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4) { rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2]; }
    return rgb;
  };
}

export async function openVideo(url) {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  const ready = once(video, 'loadeddata');
  video.src = url;
  video.load();
  await ready;
  if (!Number.isFinite(video.duration)) {
    // Recordings made in a browser often have no length until you seek past the end.
    const seeked = once(video, 'seeked');
    video.currentTime = 1e7;
    await seeked;
  }
  return video;
}

const RATE = 2; // play faster than real time while collecting frames

/** Collect frames while the video plays. Much faster than seeking to every frame. */
async function playThrough(video, grab, crop, duration, rate, progress) {
  const frames = [], t = [];
  await new Promise(resolve => {
    let done = false, watchdog = 0, holes = 0;
    const finish = () => { if (done) return; done = true; clearTimeout(watchdog); video.pause(); resolve(); };
    const arm = () => { clearTimeout(watchdog); watchdog = setTimeout(finish, 2500); };
    const onFrame = (_, meta) => {
      if (done) return;
      const at = meta.mediaTime;
      if (at > duration) return finish();
      // give up early on this speed if frames keep going missing
      if (t.length && at - t[t.length - 1] > 0.075 && ++holes > 6) return finish();
      if (!t.length || at - t[t.length - 1] > 0.025) {
        frames.push(grab(video, crop));
        t.push(at);
        if (t.length % 15 === 0) progress(at / duration);
      }
      arm();
      video.requestVideoFrameCallback(onFrame);
    };
    video.addEventListener('ended', finish, { once: true });
    video.requestVideoFrameCallback(onFrame);
    video.playbackRate = rate;
    arm();
    video.play().catch(finish);
  });
  return { frames, t };
}

// Frames can be dropped on a slow machine or a background tab; blinks must not be lost.
function covered({ t }, duration) {
  if (t.length < 2 || t[0] > 0.2 || duration - t[t.length - 1] > 0.25) return false;
  let holes = 0;
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] > 0.075) holes++;
  return holes <= t.length * 0.01;
}

/** Exact but slow: seek to every frame. */
async function seekThrough(video, grab, crop, duration, progress) {
  const frames = [], t = [];
  const count = Math.floor(duration * FPS);
  for (let i = 0; i < count; i++) {
    const at = (i + 0.5) / FPS;
    const seeked = once(video, 'seeked');
    video.currentTime = at;
    await seeked;
    frames.push(grab(video, crop));
    t.push(at);
    if (i % 15 === 0) progress(i / count);
  }
  return { frames, t };
}

/** @param crop optional {x,y,w,h} in source pixels, for zooming in on a small light */
export async function videoToClip(url, progress, crop = null) {
  const video = await openVideo(url);
  if (!video.videoWidth) return null;
  const [w, h] = frameSize(crop ? crop.w : video.videoWidth, crop ? crop.h : video.videoHeight);
  const grab = grabber(w, h);
  const duration = Math.min(video.duration, MAX_SECONDS);
  let got = null;
  if ('requestVideoFrameCallback' in video) {
    for (const rate of [RATE, 1]) {
      if (video.currentTime > 0) {
        const seeked = once(video, 'seeked');
        video.currentTime = 0;
        await seeked;
      }
      got = await playThrough(video, grab, crop, duration, rate, progress);
      if (covered(got, duration)) break;
      got = null;
    }
  }
  got ||= await seekThrough(video, grab, crop, duration, progress);
  const source = { w: video.videoWidth, h: video.videoHeight };
  const truncated = video.duration > MAX_SECONDS;
  video.removeAttribute('src');
  video.load();
  return { w, h, ...got, source, crop, truncated };
}

export async function fileToSound(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const n = Math.min(audio.length, Math.floor(audio.sampleRate * MAX_SECONDS));
    const mono = new Float32Array(n);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const data = audio.getChannelData(c);
      for (let i = 0; i < n; i++) mono[i] += data[i] / audio.numberOfChannels;
    }
    return { samples: mono, rate: audio.sampleRate };
  } catch {
    return null;
  } finally {
    ctx.close();
  }
}
