---
name: browser-qa
description: Verify the real HTML in real headless Chromium with Playwright — desktop and mobile viewports, controls, console and network assertions, deterministic pixel hashes and filmstrip evidence. Use before claiming the animation works in a browser.
---

# browser-qa

## Purpose
Assertions about the file only count when they come from a browser run. Vision is checked on
images, not on code.

## Rules

1. **Open the real file.** Prefer `file://`; fall back to the loopback static server
   (`tools/static-server.mjs`) when the engine blocks local scripts. Fail the run on any
   request to a remote origin — the film must be self-contained.
2. **Wait explicitly.** `page.waitForFunction` on `window.PixelDuel` readiness and on the
   export API. No fixed `sleep` to "let it settle".
3. **Assert behaviour.** Play → time advances; Pause → frozen frame index; Replay → back to
   0; Seek → exact target frame, no audio restart from zero; Mute → gain 0 while the film
   continues; Volume → gain changes; Hide controls → UI tree hidden; `setExportMode(true)` →
   no control visible in a screenshot.
4. **Sizes.** Desktop 1280×800, mobile landscape 844×390 and portrait 390×844. Assert the
   canvas keeps 16:9, letterboxes in portrait without stretching, and never overflows.
5. **Errors are failures.** Collect `pageerror`, `console.error` and failed requests; a clean
   run is part of the gate.
6. **Determinism in-browser.** Hash `getFrameRGBA()` for index `i`, after `i+91`, and again
   for `i`; compare. Also compare against hashes produced in an earlier run.
7. **Evidence.** Inspect every frame of the five-second quality cut, then review a
   storyboard and contact windows from the full export. Record playback and audio
   listening limits. Keep the preview MP4 and a paired original and revised comparison.
8. **No false device claims.** Emulated mobile viewports are not a physical Android test;
   write that limitation down.

## Playwright notes
- `newPage({viewport})`, `page.goto('file://' + abs)`, `page.evaluate` for the export API.
- Screenshot with `page.locator('#view').screenshot()` — canvas element only for frames.
- Bounded per-test timeout; close the context; exit non-zero on failure.
