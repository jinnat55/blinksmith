"""Build the labelled synthetic sample clips shipped in samples/."""
import pathlib, subprocess, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import simulate as sim

out = pathlib.Path(__file__).resolve().parent.parent / 'samples'
out.mkdir(exist_ok=True)
mild = dict(shake=1.2, noise=3.0, drift=0.04, room_flicker=0.01, repeats=2)

def lead(timing, groups, quiet):
    """Start inside the pause before a repeat so both repeats are complete."""
    _, cycle = sim.schedule(groups, sim.TIMING[timing], 1)
    return dict(start_at=cycle - quiet, tail=quiet)
VIDEOS = {
    'dell-laptop': ('dell', [(2, 'short', 'amber'), (3, 'short', 'white')], 11),
    'hp': ('hp', [(3, 'long', 'red'), (2, 'short', 'white')], 12),
    'rpi': ('rpi', [(4, 'long', 'green'), (4, 'short', 'green')], 13),
}
for name, (timing, groups, seed) in VIDEOS.items():
    webm = out / f'{name}.webm'
    sim.video(webm, groups, timing, seed, **mild, **lead(timing, groups, 2.5 if timing == 'dell' else 1.8))
    # Safari plays MP4 more reliably than VP8
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(webm), '-c:v', 'libx264', '-crf', '26',
                    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(webm.with_suffix('.mp4'))], check=True)
sim.sound(out / 'beeps.wav', [(3, 'short', None)], 'single', 14, repeats=3, freq=1900.0, noise=0.015, start_at=0.2)
