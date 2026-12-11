# Blinksmith

**Your hardware is blinking at you. Film it.**

A computer that will not start can still talk: amber and white blinks, long and short
flashes, rows of beeps. Blinksmith reads them from a video or sound recording, checks that
the repeats agree, and shows what the maker says the code means. Everything runs in the
browser; the recording never leaves your device.

## Try it
- Open the site and press one of the sample buttons.
- Or open `practice.html` on one screen and film it with another device.
- Or run it locally: `python3 -m http.server 8000`, then open http://localhost:8000.
  No build step and no dependencies.

## What it does
- Video or live camera: cancels hand shake, finds the light that switches, reads each
  blink's length and colour.
- Audio or live microphone: finds the beep tone and times the beeps.
- Groups blinks into a code and votes across repeats. When it is not sure, it says so.
- Looks the code up for Dell laptops and XPS desktops, HP notebooks and business
  desktops, Raspberry Pi, and older AMIBIOS8 PCs, with a link to each source.
- Numbered timeline so you can check every blink yourself, tap-to-zoom for small lights,
  and a copyable report for a repair shop.

## How well it reads
All measurements so far use **synthetic recordings** with known answers
(`test/simulate.py`: bloom, hand shake, exposure drift, room flicker, noise, a steady
distractor light). They are not footage of real broken machines. Numbers and the history of
what failed are in [docs/TESTLOG.md](docs/TESTLOG.md).

## Limits
- Only the tables listed above; models differ, so confirm with your manual.
- Recordings longer than 40 seconds are cut off.
- A light that is very small in the frame may need a closer shot or tap-to-zoom.
- Rapid flicker, fast colour-cycling lights and spoken POST messages are not handled.
- Some iPhone "High Efficiency" videos cannot be opened by every browser.

## Tests
```
npm test                                   # signal -> code -> table, all codes
python3 test/simulate.py held /tmp/set 60 45   # needs numpy, opencv, ffmpeg
node test/node_run.mjs /tmp/set
```

## Screens
![Result](docs/screens/2-result.png)
![Check every blink](docs/screens/3-evidence.png)

## Credits
- Code tables summarise pages by Dell, HP, Raspberry Pi and AMI (links in
  `js/data/codes.js`). Raspberry Pi summaries are adapted from its documentation,
  CC BY-SA 4.0. Not affiliated with any of these companies.
- Fonts: Space Grotesk and IBM Plex Mono, SIL Open Font License (`fonts/`).
- Test tooling: NumPy, OpenCV, FFmpeg. The site itself uses no libraries.

## Who built it
A solo entry by jinnat55, built with an AI coding assistant (Claude), which wrote the code
under his direction.

MIT licence.
