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
npm run render        # 75 s MP4 with audio
```

**What CI proves.** Six jobs on `ubuntu-24.04`: the file is self-contained and parses, the
browser controls and viewports behave, all 2,250 frames render identically in any order, the
mix has no clipping and every cue is audible, the 6-second diagnostic MP4 encodes, and the full
75-second MP4 passes the ffprobe gate (resolution, frame count, duration, audio format).

**What was not verified.** The film was reviewed from stills and a contact sheet, not watched
in real time. The sound was measured, not listened to. No physical Android phone was used.
