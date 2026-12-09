---
name: pixel-art-rendering
description: Draw a genuine chunky low-resolution pixel-art scene — fixed 320x180 framebuffer, integer rasterization, restricted gray palette, readable silhouettes, nearest-neighbour output. Use when adding or changing any drawing, colour, sprite, effect or scaling code in pixel_duel.html.
---

# pixel-art-rendering

## Purpose
Every visible pixel comes from `pixel_duel.html`. This skill keeps the image a real
low-resolution raster, never antialiased vector art shrunk down.

## Rules

1. **One framebuffer.** `W=320`, `H=180`, one `Uint32Array` view over the canvas
   `ImageData`. All drawing writes packed pixels. Never draw with Canvas2D paths, `arc`,
   `fillText`, gradients, shadows or `globalAlpha` for scene art — those produce
   antialiased edges. `imageSmoothingEnabled=false` only affects `drawImage`, not path
   antialiasing, so it is not a fix.
2. **Integer raster primitives only.** Bresenham lines with thickness by parallel offsets;
   scanline polygon fill on rounded integer vertices; midpoint discs; dithered rects.
   Every write clips against the framebuffer bounds.
3. **Palette discipline.** A fixed 10–14 entry palette: 9 neutral steps from near-black
   `#0a0b0d` to bone `#f6f6f2`, plus blue and red accent ramps (3 steps each) used only on
   the scarves/belts and their energy. No smooth gradients — ramp in discrete steps, or
   dither with 2×2 / 4×4 Bayer patterns.
4. **Silhouette first.** At 320×180 a fighter is ~50 px tall: back limbs dark gray, torso
   and front limbs bone, head a blank blocky shape with a 1 px notch. Verify readability by
   looking at frames, not by trusting coordinates.
5. **Chunk honesty.** World-to-screen uses one camera transform with integer rounding and
   integer-ish zoom steps; never resample a pre-drawn sprite. Detail must be drawn in
   screen pixels, so close-ups gain real detail rather than blur.
6. **Atmosphere by dithering.** Moon haze, dust and fog are 2–3 tone dithered blocks with
   bounded alpha, not radial gradients.
7. **Contrast budget.** Background stays under ~25 % luminance; fighters stay above ~70 %
   except during fades, so the fight reads at any zoom.

## Checklist before you claim visual work is done
- No pixel has a colour outside the palette.
- Scarf colours are distinct in every frame and never merge into the body.
- Nearest-neighbour upscale confirmed (single `drawImage` with smoothing off).
- Frames happen to be inspected — code review alone is not evidence of image quality.
