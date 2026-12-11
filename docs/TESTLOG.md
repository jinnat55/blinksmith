# Test log

Everything here uses synthetic recordings with known answers (`test/simulate.py`). No
real broken machine has been filmed yet. "Wrong" means a confident answer that was
incorrect, which is the failure that matters most; "abstained" means it declined to answer.

## Round 1: first end-to-end run (tuning set)
| | correct | wrong | abstained |
|---|---|---|---|
| Video (24) | 8 | **13** | 3 |
| Audio (18) | 17 | 0 | 1 |

Two causes in the video reader:
1. The shake correction drifted 18 to 30 px on the repeating key grid, although the real
   shake was under 8 px. Rewritten with a coarse search around both zero and the last
   position.
2. A steady distractor light was sometimes chosen as "the blinking one". Lights with much
   weaker switching than the strongest are now ignored.

## Round 2: same tuning set
Video 23 correct, 0 wrong, 1 abstained. Audio 17 correct, 0 wrong, 1 abstained.

## Round 3: first held-out set (new seeds, 1.25x harsher noise, shake and drift)
| | correct | wrong | abstained |
|---|---|---|---|
| Video (60) | 59 | 0 | 1 |
| Audio (45) | 41 | **2** | 2 |

Both wrong answers read two single beeps separated by a long pause ("1, 1") as one group
of two. Fixed. Because that set informed a change, it no longer counts as unseen.

## Round 4: trying to break it
- Trimming the samples at many start points and lengths showed half codes reported as
  "seen once" (for example `2` instead of `2,3`). With only one complete repeat, the
  cut-off pieces must now match it, otherwise it asks for a longer recording.
- The live microphone test produced a clipped beep that split `3 beeps` into three
  single beeps. One odd pulse or pause can no longer create a new length class.
- When no two repeats agree, it now shows no code at all.

## Round 5: second held-out set (unseen, run after the changes above)
| | correct | wrong | abstained |
|---|---|---|---|
| Video (60) | 60 | 0 | 0 |
| Audio (45) | 45 | 0 | 0 |

## Round 6: filming the practice page
A screen recording of `practice.html` (three codes) was fed back into the reader. Two read
correctly. The third was refused as too short: with one large glowing light in a plain
scene, the shake correction followed the light and drifted by about 90 px. No wrong code
was shown. When the steadied reading is not confirmed, the reader now also tries the
picture as filmed. All three then read correctly, and the round 5 set still scores 60/60
and 45/45 (a regression run, since the set had already been seen).

## Browser checks (headless Chromium)
Sample buttons, file upload, live camera and microphone (fed by a fake capture device),
tap-to-zoom, a too-short recording, and a file that is not media, at 1280 px and 390 px
width.

## Not yet tested
Real phone footage of real hardware, iPhone HEVC files, Safari and Firefox.
