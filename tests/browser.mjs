// Real browser behaviour: controls, viewports, export mode, no errors, no network.
import { openFilm, ok, finish } from './helpers.mjs';

const failures = [];
const { browser, page, errors, remote } = await openFilm({ viewport: { width: 1280, height: 800 } });
let fails = 0;

console.log('browser: desktop 1280x800');
const meta = await page.evaluate(() => ({
  frames: window.getFrameCount(), duration: window.getDuration(), fps: window.getFPS()
}));
if (!ok(meta.frames === 2700 && meta.duration === 22.5 && meta.fps === 120, 'API metadata 2700 / 22.5 / 120')) fails++;

// Play advances, pause holds
await page.click('#btnStart');
await page.waitForTimeout(700);
const a = await page.evaluate(() => window.getPlaybackState());
if (!ok(a.playing === true && a.frame > 3, `play advances (frame ${a.frame})`)) fails++;
if (!ok(a.usingAudio === true && a.sources === 1, 'exactly one audio source while playing')) fails++;

await page.click('#btnPlay');
await page.waitForTimeout(250);
const b = await page.evaluate(() => window.getPlaybackState());
await page.waitForTimeout(350);
const c = await page.evaluate(() => window.getPlaybackState());
if (!ok(!b.playing && b.frame === c.frame, 'pause freezes the frame')) fails++;
if (!ok(b.sources === 0, 'pause releases the audio source')) fails++;

// Seek to an exact frame, muted and unmuted
await page.evaluate(() => { const s = document.getElementById('seek'); s.value = '900'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
const d = await page.evaluate(() => window.getPlaybackState());
if (!ok(Math.abs(d.frame - 900) <= 1, `seek lands on frame 900 (got ${d.frame})`)) fails++;

await page.click('#btnMute');
const e = await page.evaluate(() => window.getPlaybackState());
if (!ok(e.muted === true, 'mute toggles state')) fails++;
await page.click('#btnMute');
const f = await page.evaluate(() => window.getPlaybackState());
if (!ok(f.muted === false, 'unmute toggles state')) fails++;

await page.evaluate(() => { const v = document.getElementById('vol'); v.value = '30'; v.dispatchEvent(new Event('input', { bubbles: true })); });
const g = await page.evaluate(() => window.getPlaybackState());
if (!ok(Math.abs(g.vol - 0.30) < 0.001, 'volume slider updates gain target')) fails++;

// Replay returns to 0 and keeps one source
await page.click('#btnReplay');
await page.waitForTimeout(400);
const h = await page.evaluate(() => window.getPlaybackState());
if (!ok(h.playing && h.frame / meta.fps < 2/3 && h.sources === 1, 'replay restarts near frame 0 with one source')) fails++;
await page.click('#btnPlay');

// Determinism in the live browser
const hashes = await page.evaluate(() => {
  window.renderFrame(100); const h1 = window.getFrameHash();
  window.renderFrame(191); window.renderFrame(100); const h2 = window.getFrameHash();
  window.renderFrame(2237); const h3 = window.getFrameHash();
  window.renderFrame(100); const h4 = window.getFrameHash();
  return [h1, h2, h3, h4];
});
if (!ok(hashes[0] === hashes[1] && hashes[0] === hashes[3], 'frame 100 repeats byte-identically after out-of-order seeks')) fails++;
if (!ok(hashes[2] !== hashes[0], 'different frames differ')) fails++;

// Export mode hides every UI element
await page.evaluate(() => window.setExportMode(true));
const hidden = await page.evaluate(() => ({
  ui: getComputedStyle(document.getElementById('ui')).display,
  start: getComputedStyle(document.getElementById('start')).display
}));
if (!ok(hidden.ui === 'none' && hidden.start === 'none', 'export mode hides all controls')) fails++;
await page.screenshot({ path: 'artifacts/export-mode.png' });
await page.evaluate(() => window.setExportMode(false));

// Layout: 16:9 letterbox, no overflow, desktop + mobile landscape + portrait
for (const vp of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
  await page.setViewportSize(vp);
  await page.waitForTimeout(120);
  const box = await page.evaluate(() => {
    const s = document.getElementById('stage').getBoundingClientRect();
    const c = document.getElementById('view').getBoundingClientRect();
    return { sw: s.width, sh: s.height, cw: c.width, ch: c.height, iw: innerWidth, ih: innerHeight };
  });
  const ratio = box.cw / box.ch;
  if (!ok(Math.abs(ratio - 16 / 9) < 0.02, `${vp.width}x${vp.height}: canvas keeps 16:9 (${ratio.toFixed(3)})`)) fails++;
  if (!ok(box.sw <= box.iw + 0.5 && box.sh <= box.ih + 0.5, `${vp.width}x${vp.height}: no overflow`)) fails++;
}

await page.evaluate(() => window.setExportMode(true));
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: 'artifacts/viewport-portrait.png' });

await browser.close();
if (errors.length) { console.log('  FAIL page errors: ' + errors.join(' | ')); fails++; }
if (remote.length) { console.log('  FAIL remote requests: ' + remote.join(' | ')); fails++; }
console.log(fails ? `\nbrowser: ${fails} failure(s)` : '\nbrowser: all checks passed');
process.exit(fails ? 1 : 0);
