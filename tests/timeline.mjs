// Deterministic timeline: every frame renders, joints stay finite, damage persists,
// contacts line up, dodges clear, weapons transform. Writes contact-sheet PNGs.
import { openFilm, ok, finish } from './helpers.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './helpers.mjs';

const failures = 0;
let fails = 0;
const dir = join(root, 'artifacts', 'frames');
mkdirSync(dir, { recursive: true });

const { browser, page, errors, remote } = await openFilm({ viewport: { width: 960, height: 540 } });
await page.evaluate(() => window.setExportMode(true));

console.log('timeline: full render 0..2249');
const all = await page.evaluate(() => {
  const bad = [];
  for (let i = 0; i < window.getFrameCount(); i++) {
    try { window.renderFrame(i); }
    catch (e) { bad.push(i + ': ' + e.message); if (bad.length > 6) break; }
    if (i % 250 === 0) { /* keep the loop simple and synchronous */ }
  }
  return bad;
});
if (!ok(all.length === 0, 'all 2250 frames render without error' + (all.length ? ' — ' + all[0] : ''))) fails++;

const hashes = await page.evaluate(() => {
  const out = [];
  for (const i of [0, 30, 300, 840, 1800, 2249]) { window.renderFrame(i); out.push(window.getFrameHash()); }
  return out;
});
const repeat = await page.evaluate(() => {
  const out = [];
  for (const i of [2249, 1800, 840, 300, 30, 0]) { window.renderFrame(i); out.push(window.getFrameHash()); }
  return out.reverse();
});
if (!ok(JSON.stringify(hashes) === JSON.stringify(repeat), 'shuffled order reproduces identical frame hashes')) fails++;

// Joint sanity across the whole film
const joints = await page.evaluate(() => {
  const bad = [];
  for (let f = 0; f < 2250; f += 7) {
    const s = window.getFrameState(f);
    for (const who of ['blue', 'red']) {
      const w = s[who];
      for (const k of ['hip', 'head', 'hand', 'handB', 'hilt', 'tip', 'footF', 'footB', 'kneeF', 'kneeB']) {
        const p = w[k];
        if (!isFinite(p.x) || !isFinite(p.y)) bad.push(`${f} ${who}.${k} not finite`);
        else if (Math.abs(p.x) > 420 || p.y > 90 || p.y < -260) bad.push(`${f} ${who}.${k} out of world bounds (${p.x},${p.y})`);
      }
      if (!isFinite(w.len) || w.len <= 0) bad.push(`${f} ${who} bad blade length`);
    }
  }
  return bad.slice(0, 5);
});
if (!ok(joints.length === 0, 'joints finite and inside world bounds' + (joints.length ? ' — ' + joints[0] : ''))) fails++;

// Weapon transformation and dodge clearance
const blueGiant = await page.evaluate(() => window.getFrameState(Math.round(23.5 * 30)).blue.len);
if (!ok(blueGiant > 60, `blue greatsword grows past 60 units (${blueGiant.toFixed(1)})`)) fails++;
const blueFinal = await page.evaluate(() => window.getFrameState(2200).blue.len);
if (!ok(blueFinal <= 40, 'blue blade returns to normal size by the end')) fails++;
const redEnergy = await page.evaluate(() => window.getFrameState(Math.round(56.6 * 30)).red);
if (!ok(redEnergy.mode === 'energy' && redEnergy.len > 40, 'red fuses a long energy blade')) fails++;

const dodge = await page.evaluate(() => {
  const s = window.getFrameState(Math.round(28.5 * 30));
  return { redX: s.red.hip.x, crater: s.craters.map(c => c.x) };
});
if (!ok(dodge.crater.length > 0 && Math.abs(dodge.redX - dodge.crater[0]) > 14,
  `red clears the giant-sword crater (red ${dodge.redX.toFixed(1)}, crater ${dodge.crater[0]})`)) fails++;

const manifest = await page.evaluate(() => window.getCueManifest());
const ids = new Set(manifest.cues.map(c => c.id));
if (!ok(ids.size === manifest.cues.length, 'cue ids unique')) fails++;
if (!ok(manifest.cues.every(c => c.time >= 0 && c.time <= 75), 'every cue inside 0..75 s')) fails++;
// Blade contact is validated where it matters: the crossing point must sit between the
// fighters (not on a body that dodged) and close to both blades. The meteor split is a
// strike on an object, not a blade clash, so it is checked separately.
const bladeClashes = manifest.clashes.filter(c => c.type !== 'ultSlash');
const badGap = bladeClashes.filter(c => c.bladeGap > 40);
if (!ok(badGap.length === 0, `blade clashes land within 40 units of both blades (worst ${Math.max(...bladeClashes.map(c => c.bladeGap)).toFixed(1)})`)) fails++;
const split = manifest.clashes.find(c => c.type === 'ultSlash');
if (!ok(!!split && Math.abs(split.x - 44) < 6 && Math.abs(split.y + 60) < 14,
  `meteor split registers at the meteor, not on a body (${split ? split.x + ',' + split.y : 'missing'})`)) fails++;
const between = await page.evaluate(() => {
  const out = [];
  for (const c of window.getCueManifest().clashes) {
    if (c.type === 'ultSlash') continue;
    const s = window.getFrameState(Math.round(c.time * 30));
    const lo = Math.min(s.blue.hip.x, s.red.hip.x) - 12;
    const hi = Math.max(s.blue.hip.x, s.red.hip.x) + 12;
    if (c.x < lo || c.x > hi) out.push(`${c.time}s contact x=${c.x} outside ${lo.toFixed(0)}..${hi.toFixed(0)}`);
  }
  return out;
});
if (!ok(between.length === 0, 'every blade clash happens between the two fighters' + (between[0] ? ' — ' + between[0] : ''))) fails++;
if (!ok(manifest.clashes.length >= 10, `clash set is populated (${manifest.clashes.length})`)) fails++;

const persist = await page.evaluate(() => {
  const s = window.getFrameState(2249);
  return s.craters.length;
});
if (!ok(persist >= 4, `craters persist to the last frame (${persist})`)) fails++;

// Contact sheets: every second plus key beats
console.log('timeline: writing contact frames');
const shots = [];
for (let s = 0; s < 75; s++) shots.push(s * 30);
for (const f of [271, 285, 841, 846, 995, 1000, 1500, 1504, 2010, 2016]) shots.push(f);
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

await browser.close();
if (errors.length) { console.log('  FAIL page errors: ' + errors.join(' | ')); fails++; }
if (remote.length) { console.log('  FAIL remote requests: ' + remote.join(' | ')); fails++; }
console.log(fails ? `\ntimeline: ${fails} failure(s)` : '\ntimeline: all checks passed');
process.exit(fails ? 1 : 0);
