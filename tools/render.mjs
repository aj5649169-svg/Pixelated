// Deterministic exporter: Chromium renders frames, FFmpeg muxes them with the WAV.
// Streaming raw RGBA only — no per-frame PNG screenshots, no giant intermediates.
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
let FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';
try { FFMPEG = process.env.FFMPEG_PATH || require('@ffmpeg-installer/ffmpeg').path; } catch { /* fall back to PATH */ }
try { FFPROBE = process.env.FFPROBE_PATH || require('@ffprobe-installer/ffprobe').path; } catch { /* fall back to PATH */ }

const FULL_FPS = 120, REVIEW_FPS = 30, W = 320, H = 180, FRAMES = 2700, SR = 48000;

function parseArgs(argv) {
  const a = { out: 'pixel_duel.mp4', preview: false, qualityGate: false, start: 0, count: FRAMES, scale: '1920:1080', keepWav: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--preview') a.preview = true;
    else if (k === '--quality-gate') a.qualityGate = true;
    else if (k === '--out') a.out = argv[++i];
    else if (k === '--frames') { const [s, e] = String(argv[++i]).split('-').map(Number); a.start = s; a.count = e - s + 1; }
    else if (k === '--count') a.count = Number(argv[++i]);
    else if (k === '--scale') a.scale = argv[++i];
    else if (k === '--keep-wav') a.keepWav = true;
  }
  if (a.qualityGate) { a.start = 0; a.count = 5 * REVIEW_FPS; }
  if (a.preview && a.count === FRAMES) { a.start = 0; a.count = 6 * FULL_FPS; }
  return a;
}
const args = parseArgs(process.argv.slice(2));
const outPath = resolve(root, args.out);
mkdirSync(dirname(outPath), { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'pixelduel-'));
const wavPath = join(work, 'soundtrack.wav');

function log(msg) { process.stderr.write(msg + '\n'); }

async function main() {
  const t0 = Date.now();
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--mute-audio']
  });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('request', r => {
    const u = r.url();
    if (!/^(file:|data:|blob:)/.test(u)) throw new Error('unexpected runtime network request: ' + u);
  });

  const film = pathToFileURL(join(root, 'pixel_duel.html'));
  if (args.qualityGate) film.hash = 'quality-gate';
  await page.goto(film.href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.PixelDuel && window.PixelDuel.ready === true, { timeout: 30000 });
  const meta = await page.evaluate(() => ({
    frames: window.getFrameCount(), duration: window.getDuration(), fps: window.getFPS()
  }));
  const FPS = args.qualityGate ? REVIEW_FPS : FULL_FPS;
  const sourceFrames = args.qualityGate ? 5 * REVIEW_FPS : FRAMES;
  if (meta.frames !== sourceFrames || meta.duration !== sourceFrames / FPS || meta.fps !== FPS) {
    throw new Error('API metadata mismatch: ' + JSON.stringify(meta));
  }
  await page.evaluate(() => window.setExportMode(true));

  log('rendering audio…');
  const wavB64 = await page.evaluate(async () => {
    const wav = await window.renderAudioWav();
    let s = '', chunk = 0x8000;
    for (let i = 0; i < wav.length; i += chunk) s += String.fromCharCode.apply(null, wav.subarray(i, i + chunk));
    return btoa(s);
  });
  let wavBuf = Buffer.from(wavB64, 'base64');
  if (wavBuf.length !== 44 + SR * meta.duration * 4) throw new Error('WAV byte length wrong: ' + wavBuf.length);

  // Trim audio to the exported interval (PCM16 stereo).
  if (args.start !== 0 || args.count !== sourceFrames) {
    const s0 = args.start * (SR / FPS), n = args.count * (SR / FPS);
    const body = wavBuf.subarray(44 + s0 * 4, 44 + (s0 + n) * 4);
    const head = Buffer.from(wavBuf.subarray(0, 44));
    head.writeUInt32LE(36 + body.length, 4);
    head.writeUInt32LE(body.length, 40);
    wavBuf = Buffer.concat([head, body]);
  }
  writeFileSync(wavPath, wavBuf);

  const duration = args.count / FPS;
  const ffArgs = [
    '-y', '-hide_banner', '-loglevel', 'warning',
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${W}x${H}`, '-framerate', String(FPS),
    '-i', 'pipe:0', '-i', wavPath,
    '-vf', `scale=${args.scale}:flags=neighbor`,
    // No -frames:v here: it ends the whole output as soon as the video hits its limit and
    // truncates the audio. The video ends by stdin EOF, and -t bounds both streams exactly.
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-ar', String(SR),
    '-movflags', '+faststart', '-t', duration.toFixed(6),
    outPath
  ];
  const ff = spawn(FFMPEG, ffArgs, { stdio: ['pipe', 'inherit', 'pipe'] });
  let ffErr = '';
  ff.stderr.on('data', d => { ffErr += d.toString(); });
  const exited = new Promise((res, rej) => {
    ff.on('close', code => code === 0 ? res() : rej(new Error('ffmpeg exited ' + code + '\n' + ffErr.slice(-2000))));
    ff.on('error', rej);
  });

  const tRender = Date.now();
  for (let i = 0; i < args.count; i++) {
    const frame = args.start + i;
    const b64 = await page.evaluate((idx) => {
      window.renderFrame(idx);
      const d = window.getFrameRGBA();
      let s = '', chunk = 0x8000;
      for (let k = 0; k < d.length; k += chunk) s += String.fromCharCode.apply(null, d.subarray(k, k + chunk));
      return btoa(s);
    }, frame);
    const buf = Buffer.from(b64, 'base64');
    if (buf.length !== W * H * 4) throw new Error(`frame ${frame} byte length ${buf.length}`);
    if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
    if (i % 150 === 0) {
      const rate = (i + 1) / ((Date.now() - tRender) / 1000);
      log(`frame ${frame}/${args.start + args.count - 1}  ${rate.toFixed(1)} fps`);
    }
  }
  ff.stdin.end();
  await exited;
  const renderMs = Date.now() - tRender;

  await browser.close();
  if (pageErrors.length) throw new Error('page errors: ' + pageErrors.join(' | '));
  if (ffErr.trim()) log('ffmpeg notes: ' + ffErr.trim().slice(-800));

  // ffprobe gate
  const probeOut = execFileSync(FFPROBE, [
    '-v', 'error', '-count_frames',
    '-show_entries', 'stream=codec_type,width,height,r_frame_rate,nb_read_frames,sample_rate,channels,duration',
    '-show_entries', 'format=duration', '-of', 'json', outPath
  ], { encoding: 'utf8' });
  const probe = JSON.parse(probeOut);
  const v = probe.streams.find(s => s.codec_type === 'video');
  const aud = probe.streams.find(s => s.codec_type === 'audio');
  const problems = [];
  if (!v) problems.push('no video stream');
  else {
    if (v.width !== 1920 || v.height !== 1080) problems.push(`resolution ${v.width}x${v.height}`);
    if (v.r_frame_rate !== `${FPS}/1`) problems.push(`fps ${v.r_frame_rate}`);
    if (Number(v.nb_read_frames) !== args.count) problems.push(`decoded frames ${v.nb_read_frames} != ${args.count}`);
    if (Math.abs(Number(v.duration) - duration) > 1 / FPS + 0.02) problems.push(`video duration ${v.duration}`);
  }
  if (!aud) problems.push('no audio stream');
  else {
    if (Number(aud.sample_rate) !== SR) problems.push(`audio rate ${aud.sample_rate}`);
    if (Number(aud.channels) !== 2) problems.push(`audio channels ${aud.channels}`);
    if (Math.abs(Number(aud.duration) - duration) > 0.15) problems.push(`audio duration ${aud.duration}`);
  }
  const size = readFileSync(outPath).length;
  if (size < 20000) problems.push('output suspiciously small');
  if (problems.length) throw new Error('ffprobe gate failed: ' + problems.join('; '));

  if (!args.keepWav && args.count === FRAMES) { /* temp dir is discarded */ }
  const secs = ((Date.now() - t0) / 1000);
  log(`\nOK ${outPath}`);
  log(`  ${args.count} frames in ${(renderMs / 1000).toFixed(1)} s (${(args.count / (renderMs / 1000)).toFixed(1)} fps render+encode)`);
  log(`  ${v.width}x${v.height} ${v.r_frame_rate} ${v.nb_read_frames} frames, audio ${aud.sample_rate} Hz ${aud.channels}ch`);
  log(`  ${(size / 1048576).toFixed(2)} MiB, total wall ${secs.toFixed(1)} s`);
  if (args.keepWav) {
    writeFileSync(join(root, 'artifacts', 'soundtrack.wav'), readFileSync(wavPath));
    log('  wrote artifacts/soundtrack.wav');
  }
  if (!existsSync(outPath)) process.exit(2);
}

main().catch(err => {
  log('EXPORT FAILED: ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});
