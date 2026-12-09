---
name: video-export-ci
description: Stream raw frame bytes from the deterministic canvas API into FFmpeg with nearest-neighbour upscale and muxed WAV, verify with ffprobe, and run it reproducibly in CI. Use when adding or changing export tooling or CI media jobs.
---

# video-export-ci

## Purpose
Produce a real 1920×1080 / 120 fps / 22.500 s MP4 with 48 kHz audio, from the same code that
plays in the browser, without screenshot spam.

## Rules

1. **Raw frames, not PNGs.** `renderFrame(i)` → `getFrameRGBA()` → write the 230,400-byte
   RGBA buffer to FFmpeg stdin, awaiting `drain` when `write()` returns false. Never 2,700
   PNG screenshots.
2. **Audio once.** `renderAudioWav()` → write `soundtrack.wav`; mux it in the same command.
   Preview runs trim the audio with `-ss`/`-t` or are labelled silent diagnostic.
3. **Exact FFmpeg arguments.** `-f rawvideo -pixel_format rgba -video_size 320x180
   -framerate 120 -i pipe:0 -i soundtrack.wav -vf scale=1920:1080:flags=neighbor
   -c:v libx264 -preset fast -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000
   -movflags +faststart -t 22.5`. Pass an argument array (no shell quoting) so Windows paths
   with spaces work. End raw input at the target frame count. Use the duration limit for
   both streams so the encoder can finish writing the audio.
4. **ffprobe gate.** Assert 1920×1080, `120/1`, 2,700 decoded frames (`-count_frames`), video
   duration 22.5 s ± 1 frame, audio stream present, 48 kHz, non-silent audio, audio/video end
   aligned within container tolerance. A failed assertion is a failed export.
5. **Robust runner.** Progress to stderr with frame count and rate, bounded global timeout,
   SIGINT cleanup, explicit exit codes, child stderr surfaced on failure.
6. **CI discipline.** Pinned Playwright and lockfile, cached browsers, a five-second combat MP4 on
   pushes, plus the full MP4 and matched visual comparison. Archive the named artifacts
   separately so the user can download only the cut they want.
   Do not commit raw frames, node_modules or large media.
7. **Measure, do not invent.** Report the measured frames/second of the local sample and the
   full export. Never claim CI passed a job you did not see pass.
