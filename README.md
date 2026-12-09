# Pixel Duel — 120 FPS pixel-art sword duel

`pixel_duel.html` is one self-contained file: the film, the sound and the UI. All artwork and
all audio are generated in code. It works offline, with no network, no CDN and no assets.

- 320 × 180 internal framebuffer, chunky pixels, nearest-neighbour upscale
- Exactly 22.500 s at 120 FPS = 2,700 delivered frames
- The main cut has small silhouettes, an oversized greatsword and an aurora above a broken causeway and basalt arena.
  Solo opening shots establish the fighters before the first exchange. The edit spends
  more time on the greatsword hit, meteor split and silver-blue final clash.
  The five-second review cut keeps its original framing and 30 FPS playback.
- 48 kHz stereo soundtrack, synthesized deterministically when the page loads
- Blue: heavy greatsword, giant blade and meteor power. Red: fast katana, dual blades and
  an energy sword. Both defend and recover; the fight ends with both still standing.

## Play it

**Desktop:** open `pixel_duel.html` in Chrome, Edge or Firefox. Press **▶ PLAY** (sound
starts only after that tap, because browsers block autoplay). Append `#quality-gate` to the
file URL to play the five-second combat cut with sound.

**Android:** copy the file to the phone and open it in Chrome. If the file viewer shows the
source instead of running it, serve the folder over loopback and open the link:

```sh
# any static server works; this one is included and needs no install
node tools/static-server.mjs       # prints http://127.0.0.1:8080/pixel_duel.html
```

If Chrome refuses `file://` scripts, use that server and open the printed URL.

**Controls:** Play/Pause, Replay, seek bar, mute, volume, hide controls, fullscreen.
Keyboard: `Space` play/pause, `R` replay, `←/→` one frame (`Shift` one second), `M` mute,
`F` fullscreen, `H` hide controls.

## Export a video (Windows, macOS, Linux)

Prerequisites: Node 20+, and enough disk for a ~50–200 MB MP4.

```sh
npm ci
npx playwright install chromium
npm run render                          # 1920x1080 MP4 with 48 kHz audio -> pixel_duel.mp4
npm run render -- --quality-gate --out artifacts/quality-gate.mp4  # 5 s combat cut
npm run render -- --out out/film.mp4    # custom path
```

The exporter renders each frame through the page's own deterministic API, streams raw RGBA
into FFmpeg (`scale=1920:1080:flags=neighbor`, H.264 CRF 17, AAC 192 kbps, `+faststart`) and
then asserts the result with ffprobe: 1920×1080, 120/1 fps, 2,700 decoded frames, 22.5 s,
48 kHz stereo audio that ends with the video.

FFmpeg and ffprobe come from the pinned dev dependencies; set `FFMPEG_PATH` / `FFPROBE_PATH`
to use your own builds. Windows paths with spaces are safe (argument arrays, no shell).

## Tests

```sh
npm test              # static contract: self-containment, syntax, API, timing, skills
npm run test:browser  # real Chromium: controls, seek, mute, viewports, export mode, hashes
npm run test:timeline # every frame, determinism, joints, contacts, craters, contact sheets
npm run test:audio    # WAV format, peak/RMS/clipping, cue coverage, silent tail
```

On Linux CI the browser needs `npx playwright install --with-deps chromium`. If you cannot
install system packages, see the note in `AGENTS.md` about running the browser from locally
extracted libraries.

## Export API (documented for tests and tools)

```js
window.setExportMode(true);        // stop playback, hide all UI, no audio
window.renderFrame(1200);          // render integer frame 0..2699 (throws RangeError outside)
window.getFrameRGBA();             // Uint8ClampedArray, 320*180*4 bytes, top-left first
window.getFrameCount();            // 2700
window.getDuration();              // 22.5
window.getFPS();                   // 120
await window.renderAudioWav();     // Uint8Array: 16-bit PCM stereo WAV, 48 kHz, 22.5 s
window.getCueManifest();           // {duration, fps, frames, cues[], clashes[]}
```

Extra helpers used by the tests: `getFrameHash()`, `getFrameState(frame)` (joints, blade,
craters), `getAudioStats()`, `getPlaybackState()`.

Every frame is a pure function of its index: rendering the same index twice, or after seeking
elsewhere, gives byte-identical pixels. No `Math.random`, no wall-clock time, no
`requestAnimationFrame` inside rendering. Seek never restarts the sound from zero and never
stacks audio sources.

## Limits

- Tested in headless Chromium on Linux (desktop, 1280×800, plus emulated 844×390 and
  390×844 viewports). **Not tested on physical Android hardware.**
- Audio is a synthesized soundtrack; there are no recorded assets by design.
- GitHub Actions publishes the five-second cut, full film, and a side-by-side comparison.
  The checked-in `artifacts/pixel_duel.mp4` is the original export used in the comparison.
