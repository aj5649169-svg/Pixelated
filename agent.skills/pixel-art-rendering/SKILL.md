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
3. **Palette.** Use stepped teal aurora bands and layered dark stone for the main cut. Reserve contrasting
   silhouettes and brighter warm/cool accents for the fighters and their blade arcs. The
   monochrome review cut retains its original palette.
4. **Silhouette first.** Test the same poses at 160×90, 240×135 and 320×180 scaled to
   equal display size. This film uses 320×180 to retain the hands, blade bevel and heel
   silhouettes at the wider camera framing. Keep the center predominantly dark and use
   architectural contrast at the sides. Give the blade room to traverse the attack arc.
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
