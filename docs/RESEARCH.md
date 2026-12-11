# Why this, and what already exists

Searched on 2026-12-11 with web search and Product Hunt.

## The problem
When a computer will not start, the only message it can give is a blinking LED or a series
of beeps. Repair guides tell you to count them by eye, and some suggest filming in slow
motion so you can count afterwards. Miscounting by one blink gives a different diagnosis.

## Closest things found
| What | What it does | What is missing for this job |
|---|---|---|
| Web "flash code" and beep-code decoders (xswebdesign, TechLoved, tap-the-beeps sites) | You type or tap the count | You still have to count |
| BlinkCode (blinkcode.no) | Android camera reader | Built for older car (OBD1) codes, not computers |
| Morse camera and audio decoders | Read timed light or sound | Morse only; no device tables, no repeat check |
| ESPHome feature request #2209 | Asks for a blink-code decoder | An open request, not a product |
| Maker support pages | Authoritative tables | No reading from a recording |

I did not find a browser tool that reads computer diagnostic blinks or beeps from a camera
or microphone across several makers. That is a statement about these searches, not proof
that none exists.

## Ideas dropped
- A print-scale checker: a ruler already does it.
- A redaction red-team tool: a crowded space with a real chance of misuse.
