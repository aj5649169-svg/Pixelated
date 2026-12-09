---
name: deterministic-timeline
description: Build a frame-indexed, seeded, fully reproducible 22.5-second film with an event table and persistent destruction. Use when adding time-based state, randomness, damage, particles or export behaviour in pixel_duel.html.
---

# deterministic-timeline

## Purpose
Frame `N` must render identically every time, in any order, in the same browser. This is what
makes export and visual regression possible.

## Rules

1. **Single truth: the frame index.** The pose clock samples the authored cues at
   `frame / 30`. A piecewise-linear edit maps delivery frames to authored pose frames
   and pins the major contact frames in both directions. Video and audio timestamps use
   `frame / 120`. The five-second review cut uses 30 FPS delivery. No `Date.now`, no accumulated
   deltas, no `Math.random` in render code. Live playback may pick a frame from the audio
   clock; export always uses the index directly.
2. **Seeded RNG.** `mulberry32` / xorshift seeded from `hash(id, salt)` of the event or
   feature. Per-frame decoration uses a hash of `(frame, layer)` so it is stable but can
   shimmer on purpose. Never keep a global RNG stream that depends on call order.
3. **Event table is data.** One array of `{id, t, type, x, y, params, cue}` — sorted by time,
   ids unique. Visuals and audio both read it. Contact, crater, meteor, transformation and
   cue times never live in two places.
4. **Persistent state is a query.** A crater exists when `t >= event.t`. Do not mutate a
   scene object during playback; derive the world at time `t` from events with `t <= now`.
   This makes seeking and out-of-order rendering free and exact.
5. **Analytic particles.** Position = `f(eventSeed, age)` with bounded count and lifetime.
   No particle integrator with per-frame accumulation.
6. **Slow motion remaps sampling, not duration.** Local time warp stretches the sampled
   interval; the global 22.5 s and the frame count never change. Hitstop is a 2–4 frame hold
   applied to the choreography clock. Map each event onto an integer presentation frame
   once. Evaluate contact through the renderer’s sampler and schedule the audio and
   short-lived sparks on presentation time so the hold cannot desynchronize the hit.
7. **Verification.** Render index `i`, then `i+37`, then `i` again and compare framebuffer
   hashes; render a shuffled order and compare. Any mismatch is a determinism bug, not a
   test flake.

## Checklist
- `getCueManifest()` reproduces the event table with unique ids inside 0–22.5 s.
- Craters, debris and broken pillars are still present at frame 2699.
- No render path touches wall-clock time or an unseeded RNG.
