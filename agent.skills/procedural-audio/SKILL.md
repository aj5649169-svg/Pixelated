---
name: procedural-audio
description: Synthesize an original 48 kHz stereo soundtrack from the cue table — layered oscillators and seeded noise, envelopes, stereo pan, soft limiting, offline WAV export and seek-safe playback. Use when adding or changing any sound in pixel_duel.html.
---

# procedural-audio

## Purpose
Sound is mandatory, original, synchronized and deterministic. No assets, no imitation of an
existing track.

## Rules

1. **One pre-rendered master.** Synthesize exactly 1,080,000 samples per channel at 48 kHz
   into two `Float32Array`s, once, from the cue table. Play it through one `AudioBuffer`
   source. Never schedule hundreds of live nodes per frame.
2. **Deterministic noise.** A seeded PRNG per cue id, not `Math.random`. Same cue → same
   samples, always, so the WAV is reproducible.
3. **Synthesis recipes, not beeps.** Each category composes: noise burst through a one-pole
   lowpass (grit), bandpassed noise sweep (whoosh/scrape), detuned saw/triangle pairs
   (metal), sine plus fast decay (impact body), low sine sub (weight), and filtered noise
   bed (wind). Vary pitch, envelope length, filter cutoff and pan per instance from a seeded
   hash so no two hits are identical.
4. **Envelopes without clicks.** Attack ≥ 1 ms, exponential decay to true zero, and a short
   fade on any truncated sound. Clamp before writing.
5. **Mix and headroom.** Category gains: steps 0.18, cloth 0.10, metal 0.22, impacts 0.30,
   sub 0.26, wind bed 0.10. Pan follows world x. Then `tanh`-style soft clip at 0.92 and
   verify peak ≤ 0.99 (target ≈ 0.8) across the whole file.
6. **Seek-safe playback.** Keep one source node and a start offset; on seek, stop, recreate
   at the new offset. Never restart from 0 on seek, never overlap sources, never create a
   source on every frame. Mute changes gain only — export uses the full mix.
   Use presentation-frame times for cue onsets, including footsteps and hitstop. Layer
   a short stone transient and a low swept resonance on heavy floor impacts, and leave
   space for them by pulling down the ambient bed during the windup.
7. **Offline export.** `renderAudioWav()` returns a 16-bit PCM stereo WAV (44-byte header) of
   the same buffer, needing no audio device. The UI mute state must not affect it.
8. **Support the action.** Wind bed fades in at 0 s, dips before big swings, ends before 22.5 s
   with a real decay to silence, not an abrupt cut.

## Checklist
- Peak and RMS measured on the exported WAV, not estimated.
- Every cue in the manifest has non-silent audio within ±1 frame of its time.
- Pause/resume/seek produce exactly one active source.
