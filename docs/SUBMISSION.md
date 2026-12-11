# Devpost submission text

**Project name:** Blinksmith

**Elevator pitch:** A dead computer blinks or beeps its error code. Film it, and Blinksmith
counts it for you and shows what the maker says it means.

## Inspiration
When a computer will not start, a blinking light or a row of beeps is often the only message
you get. Repair guides ask you to count it by eye, sometimes after filming it in slow motion.
Miscount by one and you chase the wrong part: on a Dell laptop, 2 amber and 3 white means no
memory was detected, while 2 and 1 means the processor.

## What it does
- Takes a video, a sound clip, or the live camera or microphone.
- Cancels hand shake, finds the light that switches, and reads each blink's length and colour.
- Groups blinks into a code and compares the repeats. If it cannot be sure, it gives no code
  and says what to record instead.
- Explains the code from Dell, HP, Raspberry Pi and AMIBIOS8 tables, with links to sources.
- Lets you check every counted blink on a numbered timeline, tap the picture to zoom in on a
  small light, and copy a report for a repair shop.
- Runs entirely in the browser. Nothing is uploaded.

## How we built it
Plain HTML, CSS and JavaScript modules with no libraries and no server. Video: frame capture,
edge-based stabilisation, a search for two-level (switching) spots, then pulse timing and
colour. Audio: Goertzel tone detection and an envelope. Both feed one decoder that compares
pauses relatively, so slow-motion footage works. A simulator makes recordings with known
answers (bloom, shake, exposure drift, noise, a distractor light).

## What we built and tested (demo and iteration)
- First run: the video reader gave 13 wrong answers out of 24. The shake correction was
  drifting and a steady light was being chosen. Both fixed.
- First unseen set: two sound clips read "1, 1" as "2". Fixed.
- Trying to break it: short clips produced half codes, and one clipped beep split "3" into
  three "1"s. Fixed.
- Final unseen set, run after those changes: 60 of 60 videos and 45 of 45 sound clips
  correct. These are synthetic recordings, not footage of real broken machines.
- Camera, microphone, zoom, bad files and phone-width layout were checked in headless Chromium.

## Challenges
Telling a code from a heartbeat light, and a short pause between numbers from a short pause
between blinks. Where the signal does not settle it, the app says it is unsure.

## What we learned
Trying to break the reader found more than the accuracy score did: both short-clip failures
were invisible on full-length test recordings.

## What's next
Test with real phone footage of real hardware, add more makers' tables, and check Safari and
iPhone video formats.

## Built with
javascript, html5, css3, web-audio-api, getusermedia, canvas (testing: python, numpy,
opencv, ffmpeg, playwright)

## Try it out
- https://jinnat55.github.io/blinksmith/
- https://github.com/jinnat55/blinksmith

## Team and contribution
Solo entry. The entrant chose the goal and directed the work; the research, code, tests and
demo video were produced with an AI coding assistant (Claude). The voiceover is a synthetic
voice (Kokoro TTS).

## Credits
Code tables summarise pages by Dell, HP, Raspberry Pi (CC BY-SA 4.0) and AMI. Fonts: Space
Grotesk and IBM Plex Mono (SIL OFL). Not affiliated with any hardware maker.
