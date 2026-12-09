// Audio gate: exact WAV format, real signal, headroom, cue coverage, silent tail.
import { openFilm, ok, finish } from './helpers.mjs';

let fails = 0;
const { browser, page, errors } = await openFilm({ viewport: { width: 960, height: 540 } });

console.log('audio: offline WAV export');
const b64 = await page.evaluate(async () => {
  const wav = await window.renderAudioWav();
  let s = '', chunk = 0x8000;
  for (let i = 0; i < wav.length; i += chunk) s += String.fromCharCode.apply(null, wav.subarray(i, i + chunk));
  return btoa(s);
});
const buf = Buffer.from(b64, 'base64');

if (!ok(buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WAVE', 'RIFF/WAVE header')) fails++;
const channels = buf.readUInt16LE(22);
const rate = buf.readUInt32LE(24);
const bits = buf.readUInt16LE(34);
const dataBytes = buf.readUInt32LE(40);
if (!ok(channels === 2, `stereo (${channels})`)) fails++;
if (!ok(rate === 48000, `48 kHz (${rate})`)) fails++;
if (!ok(bits === 16, `16-bit PCM (${bits})`)) fails++;
if (!ok(dataBytes === 48000 * 22.5 * 2 * 2, `exactly 1,080,000 frames/channel (${dataBytes / 4})`)) fails++;
if (!ok(buf.length === 44 + dataBytes, 'no trailing garbage')) fails++;

// Measure the real PCM, not an estimate.
let peak = 0, sum = 0, clipped = 0;
const n = dataBytes / 4;
const wins = [];
for (let i = 0; i < n; i++) {
  const l = buf.readInt16LE(44 + i * 4) / 32768;
  const r = buf.readInt16LE(46 + i * 4) / 32768;
  const m = Math.max(Math.abs(l), Math.abs(r));
  if (m > peak) peak = m;
  if (Math.abs(l) >= 0.999 || Math.abs(r) >= 0.999) clipped++;
  sum += (l * l + r * r) / 2;
  if (i % 2400 === 0) wins.push({ t: i / 48000, m: 0 });
}
let wi = 0;
for (let i = 0; i < n; i += 240) {
  const t = i / 48000;
  while (wi + 1 < wins.length && wins[wi + 1].t <= t) wi++;
  const l = buf.readInt16LE(44 + i * 4) / 32768;
  const r = buf.readInt16LE(46 + i * 4) / 32768;
  const m = Math.max(Math.abs(l), Math.abs(r));
  if (m > wins[wi].m) wins[wi].m = m;
}
const rms = Math.sqrt(sum / n);
console.log(`  info peak ${peak.toFixed(3)} rms ${rms.toFixed(4)} clipped samples ${clipped}`);
if (!ok(peak > 0.35 && peak <= 0.99, `peak in range (${peak.toFixed(3)})`)) fails++;
if (!ok(clipped === 0, 'no hard clipping')) fails++;
if (!ok(rms > 0.01, `real signal, rms ${rms.toFixed(4)}`)) fails++;

// Cue coverage: the loudest moment in the windows around a major cue is not silence.
const BUCKET = 2400; // 50 ms
const winPeak = [];
for (let w = 0; w * BUCKET < n; w++) {
  let m = 0;
  for (let i = w * BUCKET; i < (w + 1) * BUCKET && i < n; i++) {
    const l = Math.abs(buf.readInt16LE(44 + i * 4)) / 32768;
    const r = Math.abs(buf.readInt16LE(46 + i * 4)) / 32768;
    if (l > m) m = l;
    if (r > m) m = r;
  }
  winPeak.push(m);
}
const manifest = await page.evaluate(() => window.getCueManifest());
const key = manifest.cues.filter(c => ['clash', 'impact', 'ultClash', 'transform', 'meteorFall', 'chime', 'shock', 'slashGiant'].includes(c.type)).slice(0, 12);
let covered = 0;
const missing = [];
for (const c of key) {
  const w = Math.round(c.time / 0.05);
  let m = 0;
  for (let k = Math.max(0, w - 1); k <= w + 1; k++) m = Math.max(m, winPeak[k] || 0);
  if (m > 0.02) covered++; else missing.push(c.type + '@' + c.time.toFixed(2) + '=' + m.toFixed(3));
}
if (!ok(covered >= key.length - 1, `${covered}/${key.length} major cues have audible energy within 100 ms` + (missing[0] ? ' — silent: ' + missing[0] : ''))) fails++;

// Tail must decay to near silence before 22.5 s, and the bed must start early.
const tail = [];
for (let i = n - 4800; i < n; i++) {
  tail.push(Math.abs(buf.readInt16LE(44 + i * 4) / 32768));
}
const tailPeak = Math.max(...tail);
if (!ok(tailPeak < 0.12, `tail decays before 22.5 s (peak ${tailPeak.toFixed(3)})`)) fails++;
const early = winPeak.slice(0, 60).reduce((a, b) => Math.max(a, b), 0);
if (!ok(early > 0.02, `wind bed fades in from the start (peak ${early.toFixed(3)})`)) fails++;

// L/R are not identical (stereo placement is real)
let diff = 0;
for (let i = 0; i < n; i += 97) diff += Math.abs(buf.readInt16LE(44 + i * 4) - buf.readInt16LE(46 + i * 4));
if (!ok(diff / (n / 97) > 8, 'stereo field differs between channels')) fails++;

// Playback stays single-sourced across pause/seek/resume with sound on.
await page.click('#btnStart');
await page.waitForTimeout(300);
await page.evaluate(() => { const s = document.getElementById('seek'); s.value = '1200'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
await page.waitForTimeout(300);
const st = await page.evaluate(() => window.getPlaybackState());
if (!ok(st.sources <= 1 && st.usingAudio === true, 'seek keeps exactly one audio source')) fails++;
await page.click('#btnPlay');
await page.click('#btnPlay');
await page.waitForTimeout(200);
const st2 = await page.evaluate(() => window.getPlaybackState());
if (!ok(st2.sources <= 1, 'pause/resume does not stack sources')) fails++;

await browser.close();
if (errors.length) { console.log('  FAIL page errors: ' + errors.join(' | ')); fails++; }
console.log(fails ? `\naudio: ${fails} failure(s)` : '\naudio: all checks passed');
process.exit(fails ? 1 : 0);
