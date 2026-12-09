# freebuff.md

**What is built.** `pixel_duel.html` is a 75-second pixel-art sword duel in one
self-contained file: 320×180, 30 FPS, 2,250 frames, 48 kHz stereo sound made in code,
no network, no assets. A dev-only Playwright/FFmpeg exporter turns the same frames into a
1920×1080 MP4. `artifacts/` holds the rendered film, the WAV and a contact sheet.

**How to run the tests.**

```sh
npm ci
npx playwright install --with-deps chromium
npm test              # static contract
npm run test:browser  # controls, viewports, determinism
npm run test:timeline # all 2,250 frames, joints, clashes, craters, contact frames
npm run test:audio    # WAV format, level, cue coverage
node tools/audit.mjs  # motion audit: joint pops, feet vs floor, freeze frames (needs Chromium)
npm run render        # 75 s MP4 with audio
```

**What CI proves.** Six jobs on `ubuntu-24.04`: the file is self-contained and parses, the
browser controls and viewports behave, all 2,250 frames render identically in any order, the
mix has no clipping and every cue is audible, the 6-second diagnostic MP4 encodes, and the full
75-second MP4 passes the ffprobe gate (resolution, frame count, duration, audio format).

**Audit round 2 — defects found by measurement, and what changed.**

`tools/audit.mjs` reads every frame's joint state and reports per-frame joint moves, feet
below the floor plane, planted-foot slip and frozen frames. Against the previous build it found:

- *Feet through the floor.* 85 frames had a foot up to 8.7 units below the ground plane,
  from low hip poses and ground-level flips. Fixed: the leg IK now clamps the foot to the
  floor plane (`buildSkeleton`), and the two flips that ran at ground height (17 s, 45.5 s)
  now carry real airtime. Result: 85 → 5 frames, and the remaining 5 are one airborne flip.
- *One-frame mirror pops.* A facing change flipped the whole body, including a 34-unit sword,
  in a single frame: 109 units of tip travel at 14.6 s, 91 at 14.1 s, 86 at 39.7 s. Fixed:
  a facing change is now a short turn — the body squashes edge-on over the last 0.12 s of the
  segment and comes out mirrored (`nodeState`/`buildSkeleton`). Worst tip move is now 61 units,
  and that frame is the turn itself, not a jump.
- *Unclear weapon contact at the clash beats.* Measured blade-to-blade gap at the recorded
  contact times is 15–34 units, so on several beats the swords come close but do not visibly
  cross. Candidate fixes (a shared contact point solved onto both blades, and re-staging the
  lunges) were measured and rejected: they made the blades splay outward or point into the
  floor. This is the main known weakness of the film and is not changed in this round.

**What was not verified.** The film was reviewed from stills and contact sheets, not watched
in real time. The sound was measured, not listened to. No physical Android phone was used;
mobile checks are Chromium viewport emulation only. Rendering throughput was measured only on
the CI/dev VM (2,250 frames in 140 s, 16 fps), not on a phone under CPU throttling.
