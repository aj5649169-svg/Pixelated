// Deterministic timeline: every frame renders, joints stay finite, damage persists,
// contacts line up, dodges clear, weapons transform. Writes contact-sheet PNGs.
import { openFilm, ok, finish } from './helpers.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './helpers.mjs';

let fails = 0;
const dir = join(root, 'artifacts', 'frames');
mkdirSync(dir, { recursive: true });

const { browser, page, errors, remote } = await openFilm({ viewport: { width: 960, height: 540 } });
await page.evaluate(() => window.setExportMode(true));

console.log('timeline: full render 0..2699');
const all = await page.evaluate(() => {
  const bad = [];
  for (let i = 0; i < window.getFrameCount(); i++) {
    try { window.renderFrame(i); }
    catch (e) { bad.push(i + ': ' + e.message); if (bad.length > 6) break; }
    if (i % 250 === 0) { /* keep the loop simple and synchronous */ }
  }
  return bad;
});
if (!ok(all.length === 0, 'all 2700 frames render without error' + (all.length ? ' — ' + all[0] : ''))) fails++;

const hashes = await page.evaluate(() => {
  const out = [];
  for (const i of [0, 30, 300, 840, 1800, 2699]) { window.renderFrame(i); out.push(window.getFrameHash()); }
  return out;
});
const repeat = await page.evaluate(() => {
  const out = [];
  for (const i of [2699, 1800, 840, 300, 30, 0]) { window.renderFrame(i); out.push(window.getFrameHash()); }
  return out.reverse();
});
if (!ok(JSON.stringify(hashes) === JSON.stringify(repeat), 'shuffled order reproduces identical frame hashes')) fails++;

// Joint sanity across the whole film
const joints = await page.evaluate(() => {
  const bad = [];
  const overlap = [];
  const jumps = [];
  const grip = [];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let previous;
  for (let f = 0; f < 2700; f++) {
    const s = window.getFrameState(f);
    for (const who of ['blue', 'red']) {
      const w = s[who];
      for (const k of ['hip', 'head', 'hand', 'handB', 'hilt', 'tip', 'footF', 'footB', 'kneeF', 'kneeB']) {
        const p = w[k];
        if (!isFinite(p.x) || !isFinite(p.y)) bad.push(`${f} ${who}.${k} not finite`);
        else if (Math.abs(p.x) > 420 || p.y > 90 || p.y < -260) bad.push(`${f} ${who}.${k} out of world bounds (${p.x},${p.y})`);
      }
      if (!isFinite(w.len) || w.len <= 0) bad.push(`${f} ${who} bad blade length`);
      if (w.two === 1 && Math.abs(distance(w.hand, w.handB) - 4.4 * w.scale) > 0.20) grip.push(f);
      // A very fast swing may move the tip more than half a normal blade in a
      // frame. An entire blade length is a discontinuity at this film's timing.
      if (previous && distance(w.tip, previous[who].tip) > 28) jumps.push([f, who]);
    }
    if (distance(s.blue.hip, s.red.hip) < 10 || distance(s.blue.head, s.red.head) < 12)
      overlap.push(f);
    previous = s;
  }
  return { bad: bad.slice(0, 5), overlap, jumps, grip };
});
if (!ok(joints.bad.length === 0, 'joints finite and inside world bounds' + (joints.bad.length ? ' — ' + joints.bad[0] : ''))) fails++;
if (!ok(joints.overlap.length === 0, 'fighter cores stay separated ' + joints.overlap.slice(0, 5).join(','))) fails++;
if (!ok(joints.jumps.length === 0, 'no large one-frame blade tip jumps ' + joints.jumps.slice(0, 5).join(','))) fails++;
if (!ok(joints.grip.length === 0, 'both hands keep their grip spacing ' + joints.grip.slice(0, 5).join(','))) fails++;

// Weapon transformation and dodge clearance
const blueGiant = await page.evaluate(() => window.getFrameState(Math.round(31.7 * 30)).blue.len);
if (!ok(blueGiant > 60, `blue greatsword grows past 60 units (${blueGiant.toFixed(1)})`)) fails++;
const blueFinal = await page.evaluate(() => window.getFrameState(2650).blue.len);
if (!ok(blueFinal <= 40, 'blue blade returns to normal size by the end')) fails++;
const redEnergy = await page.evaluate(() => window.getFrameState(Math.round(71.8 * 30)).red);
if (!ok(redEnergy.mode === 'energy' && redEnergy.len > 40, 'red fuses a long energy blade')) fails++;

const dodge = await page.evaluate(() => {
  const impact = window.getCueManifest().cues.find(c => c.blade && c.frame > 960 && c.frame < 1050);
  const s = window.getFrameState(impact.frame + 9);
  const crater = s.craters.find(c => c.t === impact.time);
  return { redX: s.red.hip.x, craterX: crater.x, bladeY: window.getFrameState(impact.frame).blue.tip.y };
});
if (!ok(Math.abs(dodge.redX - dodge.craterX) > 14 && Math.abs(dodge.bladeY) < 0.2,
  `red clears the greatsword crater (red ${dodge.redX.toFixed(1)}, crater ${dodge.craterX.toFixed(1)})`)) fails++;

const manifest = await page.evaluate(() => window.getCueManifest());
const ids = new Set(manifest.cues.map(c => c.id));
if (!ok(ids.size === manifest.cues.length, 'cue ids unique')) fails++;
if (!ok(manifest.cues.every(c => c.time >= 0 && c.time < manifest.duration && c.time === c.frame / manifest.fps), 'every cue uses its 120 FPS presentation timestamp')) fails++;
// The sparking point must lie inside both rasterized blade silhouettes. These
// vertices come from the same skeleton and outline function used by drawFrame.
const contacts = await page.evaluate(() => {
  const manifest = window.getCueManifest();
  function inside(p, polygon) {
    const sides = polygon.map((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      return (b.x-a.x)*(p.y-a.y) - (b.y-a.y)*(p.x-a.x);
    });
    return sides.every(v => v >= -0.05) || sides.every(v => v <= 0.05);
  }
  const misses = [];
  let maxGap = 0;
  for (const c of manifest.clashes.filter(c => c.type !== 'ultSlash')) {
    maxGap = Math.max(maxGap, c.bladeGap);
    if (c.bladeGap > c.allowance || c.frame !== Math.round(c.time * manifest.fps))
      misses.push([c.frame, 'centerline gap', c.bladeGap, c.allowance]);
    const initial = window.getFrameState(c.frame);
    for (let frame = c.frame; frame < c.frame + 6; frame++) {
      const state = window.getFrameState(frame);
      if (state.charTime !== initial.charTime) break;
      window.renderFrame(frame);
      if (!inside(c, state.blue.blade) || !inside(c, state.red.blade))
        misses.push([frame, 'spark outside the rendered blade outlines']);
    }
  }
  const floorMisses = manifest.cues.filter(c => c.blade).filter(c => {
    const blade = window.getFrameState(c.frame)[c.blade];
    return Math.abs(blade.tip.y) > 0.2 || Math.abs(blade.tip.x - c.x) > 0.2;
  });
  return { misses, maxGap, floorMisses };
});
if (!ok(contacts.misses.length === 0,
  `sparks lie inside both blades at the exported clash frames (worst centerline gap ${contacts.maxGap.toFixed(3)}) ${contacts.misses[0] ?? ''}`)) fails++;
if (!ok(contacts.floorMisses.length === 0, 'blade impacts touch the floor on the cue frame')) fails++;
const split = manifest.clashes.find(c => c.type === 'ultSlash');
if (!ok(!!split && Math.abs(split.x - 51.04) < 0.1 && Math.abs(split.y + 30.00) < 0.1 && split.bladeGap < 0.6,
  `Red’s blade goes through the meteor (${split?.bladeGap.toFixed(3)} unit gap)`)) fails++;
const between = await page.evaluate(() => {
  const out = [];
  for (const c of window.getCueManifest().clashes) {
    if (c.type === 'ultSlash') continue;
    const s = window.getFrameState(c.frame);
    const lo = Math.min(s.blue.hip.x, s.red.hip.x) - 12;
    const hi = Math.max(s.blue.hip.x, s.red.hip.x) + 12;
    if (c.x < lo || c.x > hi) out.push(`${c.time}s contact x=${c.x} outside ${lo.toFixed(0)}..${hi.toFixed(0)}`);
  }
  return out;
});
if (!ok(between.length === 0, 'every blade clash happens between the two fighters' + (between[0] ? ' — ' + between[0] : ''))) fails++;
if (!ok(manifest.clashes.length >= 10, `clash set is populated (${manifest.clashes.length})`)) fails++;

const persist = await page.evaluate(() => {
  const s = window.getFrameState(2699);
  return s.craters.length;
});
if (!ok(persist >= 4, `craters persist to the last frame (${persist})`)) fails++;

// Contact sheets: every 30 poses (quarter-second at delivery rate) plus key beats
console.log('timeline: writing contact frames');
const shots = [];
for (let frame = 0; frame < manifest.frames; frame += 30) shots.push(frame);
for (const f of [419, 422, 994, 995, 997, 1661, 1824, 1940, 2542, 2543]) shots.push(f);
let shotCount = 0;
for (const f of shots) {
  const dataUrl = await page.evaluate((i) => { window.renderFrame(i); return document.getElementById('view').toDataURL('image/png'); }, f);
  const b64 = dataUrl.split(',')[1];
  writeFileSync(join(dir, `f${String(f).padStart(4, '0')}.png`), Buffer.from(b64, 'base64'));
  shotCount++;
}
if (!ok(shotCount === shots.length, `wrote ${shotCount} contact frames`)) fails++;

const meta = await page.evaluate(() => ({ count: window.getFrameCount(), dur: window.getDuration() }));
const audio = await page.evaluate(() => window.getAudioStats());
console.log(`  info audio peak ${audio.peak.toFixed(3)} rms ${audio.rms.toFixed(4)} audible ${(audio.audibleRatio * 100).toFixed(1)}%`);

// The independent QA cut is particularly sensitive to a grazing dodge. Check the
// blade against Red's joint chains with their rendered thickness across the strike.
await page.goto(page.url() + '#quality-gate');
await page.reload();
await page.waitForFunction(() => window.PixelDuel?.ready);
const gate = await page.evaluate(() => {
  function pointSegment(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const u = Math.max(0, Math.min(1, ((p.x-a.x)*dx + (p.y-a.y)*dy) / (dx*dx + dy*dy || 1)));
    return Math.hypot(p.x - a.x - u*dx, p.y - a.y - u*dy);
  }
  function inside(p, polygon) {
    const edges = polygon.map((a,i) => {
      const b = polygon[(i+1)%polygon.length];
      return (b.x-a.x)*(p.y-a.y) - (b.y-a.y)*(p.x-a.x);
    });
    return edges.every(v => v >= 0) || edges.every(v => v <= 0);
  }
  const segments = [
    ['head', 'head', 5.9], ['top', 'hip', 4.9],
    ['hipF', 'kneeF', 2.4], ['kneeF', 'footF', 2.0], ['hipB', 'kneeB', 2.25], ['kneeB', 'footB', 1.75],
    ['shF', 'elbowF', 1.9], ['elbowF', 'hand', 1.55], ['shB', 'elbowB', 1.75], ['elbowB', 'handB', 1.45]
  ];
  let gap = Infinity;
  for (let i = 74; i <= 103; i++) {
    const { blue, red } = window.getFrameState(i);
    for (const [a, b, radius] of segments) {
      // The sub-unit sampling interval keeps the clearance measurement finer than
      // one screen pixel at the widest camera framing.
      const n = Math.max(1, Math.ceil(Math.hypot(red[b].x-red[a].x, red[b].y-red[a].y)*4));
      for (let k = 0; k <= n; k++) {
        const u = k/n;
        const point = { x: red[a].x*(1-u)+red[b].x*u, y: red[a].y*(1-u)+red[b].y*u };
        const distance = inside(point, blue.blade) ? 0 :
          Math.min(...blue.blade.map((p,j) => pointSegment(point, p, blue.blade[(j+1)%blue.blade.length])));
        gap = Math.min(gap, distance - radius);
      }
    }
  }
  return { frames: window.getFrameCount(), gap };
});
if (!ok(gate.frames === 150 && gate.gap > 0.5, `quality cut cleanly clears Red's silhouette (${gate.gap.toFixed(2)} units at closest point)`)) fails++;

await browser.close();
if (errors.length) { console.log('  FAIL page errors: ' + errors.join(' | ')); fails++; }
if (remote.length) { console.log('  FAIL remote requests: ' + remote.join(' | ')); fails++; }
console.log(fails ? `\ntimeline: ${fails} failure(s)` : '\ntimeline: all checks passed');
process.exit(fails ? 1 : 0);
