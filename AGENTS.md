# AGENTS.md — Pixel Duel

This repository contains one deliverable: **`pixel_duel.html`**, a self-contained 22.5-second
cinematic pixel-art duel with procedural audio, plus a dev-only Playwright/FFmpeg export
helper and CI. Read this file fully before any change.

## Hard contract (do not weaken)

- `pixel_duel.html` is the only runtime artifact. CSS and vanilla JS are embedded.
  No CDN, no external font, no image/audio asset, no framework, no network request at runtime.
- 320×180 internal framebuffer, nearest-neighbour only, 120 FPS, exactly 2,700 frames
  (0–2699), exactly 22.500 s. Delivery time is `frameIndex / 120`. The pose timeline samples at
  `sourceFrame / 30` after applying the edit map. The five-second review cut plays at 30 FPS.
- Aurora-lit basalt arena, small stick fighters with matching proportions, readable warm and cool
  silhouettes, and an oversized greatsword. Bloodless. The review cut uses monochrome scenery.
- Deterministic rendering: every draw derives from the frame index, the seeded RNG and the
  event tables. No `Math.random`, `Date.now` or `requestAnimationFrame` inside rendering.
- Audio is original Web Audio synthesis, 48 kHz stereo, pre-rendered once into an
  `AudioBuffer`, seek-safe (never restart from zero on seek, never overlap sources).
- Export API on `window`: `setExportMode`, `renderFrame`, `getFrameCount`, `getDuration`,
  `getFPS`, `getFrameRGBA`, `renderAudioWav`, `getCueManifest`.

## Layout

```
pixel_duel.html          primary deliverable (self-contained)
agent.skills/            project skills (SKILL.md each) + README provenance
tools/render.mjs         Playwright → raw RGBA → FFmpeg → MP4 exporter (dev only)
tools/static-server.mjs  loopback static server fallback for file:// restrictions
tests/*.mjs              contract, timeline, audio and browser tests
.github/workflows/ci.yml parallel validation + manual full export
```

## Project skills

Registry directory: **`agent.skills/`** (this is the canonical copy). `.agents/skills/` holds
pointer files only; never duplicate instructions there.

Mandatory, and to be applied to real work — not just cited:

| Skill | Apply when |
|---|---|
| `pixel-art-rendering` | rasterizer, palette, silhouettes, scaling |
| `combat-choreography` | poses, IK, weapons, hitstop, staging |
| `deterministic-timeline` | frame sampling, events, persistence, seek |
| `procedural-audio` | synthesis recipes, mastering, WAV export |
| `browser-qa` | Playwright checks, hashes, filmstrips |
| `video-export-ci` | raw-frame streaming, FFmpeg, ffprobe gates |

Read the `SKILL.md` before editing the area it covers and state which skills you used.

## Build / test commands

```sh
npm ci
npx playwright install --with-deps chromium
npm test                     # static contract + timeline + audio (no browser)
npm run test:browser         # Playwright desktop + mobile emulation
npm run render -- --preview  # short diagnostic MP4 with trimmed audio
npm run render               # full 1920×1080 MP4 with 48 kHz audio
```

## Engineering rules

- Root cause over symptom. Read the failing code, get the real log, fix the mechanism.
- Never weaken, skip or delete a check to get green. Never invent test or benchmark results.
- No claim of physical-device Android verification without a device run.
- Do not touch CI to dodge a failure. Do not dispatch Debug/Release APK workflows.
- CI polling: one `sleep 30` per check, never a loop.
- Branch safety: work only on the authorized chat branch; never push to `main`, never
  force-push, merge, tag or release.
- Keep the file readable: one concern per section, no dead code, no unused globals.
