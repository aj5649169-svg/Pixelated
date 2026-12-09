// Static contract checks: self-containment, syntax, API surface, timing constants.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'pixel_duel.html');
const html = readFileSync(htmlPath, 'utf8');

let failures = 0;
function check(name, ok, detail) {
  if (ok) console.log(`  ok   ${name}`);
  else { console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); failures++; }
}

console.log('contract: pixel_duel.html');

// 1. exactly one self-contained file, no external runtime resources
check('has <canvas id="view"> 320x180', /<canvas id="view" width="320" height="180">/.test(html));
check('no remote URLs', !/https?:\/\//i.test(html), 'external URL found in runtime file');
const markupOnly = html.replace(/<script>[\s\S]*?<\/script>/g, '');
check('no resource references in markup',
  !/<(?:img|script|link|iframe|source|video|audio|embed|object)\b[^>]*\s(?:src|href)\s*=/i.test(markupOnly));
check('no <link> tags in markup', !/<link\b/i.test(markupOnly));
check('no import of modules', !/\bimport\s+.*from\s+['"]/.test(html));
check('no framework CDN markers', !/react|vue|angular|jquery|p5\.js/i.test(html));
check('no external fonts', !/@font-face|fonts\.googleapis/i.test(html));

// 2. inline script parses
const m = html.match(/<script>([\s\S]*?)<\/script>/);
check('inline script present', !!m);
if (m) {
  const js = m[1];
  const tmp = join(root, 'artifacts', 'inline.check.js');
  writeFileSync(tmp, js);
  try {
    execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
    check('inline script parses (node --check)', true);
  } catch (e) {
    check('inline script parses (node --check)', false, String(e.stderr || e.message).slice(0, 600));
  }
}

// 3. timing constants
check('FRAMES = 2700', /\bFRAMES\s*=\s*2700\b/.test(html));
check('duration derives from frames and delivery rate', /\bDURATION\s*=\s*FRAMES\s*\/\s*FPS\b/.test(html));
check('FPS = 120 with a separate 30 FPS pose clock', /\bFPS\s*=\s*120\b/.test(html) && /\bPOSE_FPS\s*=\s*30\b/.test(html));
check('sample rate 48000', /\bSR\s*=\s*48000\b/.test(html));
check('internal framebuffer 320x180', /\bW\s*=\s*320\b/.test(html) && /\bH\s*=\s*180\b/.test(html));

// 4. export API
for (const fn of ['setExportMode', 'renderFrame', 'getFrameCount', 'getDuration', 'getFPS',
                  'getFrameRGBA', 'renderAudioWav', 'getCueManifest']) {
  check(`API ${fn}`, new RegExp(`window\\.${fn}\\s*=`).test(html));
}

// 5. determinism guards in render code
check('no Math.random', !/Math\.random\s*\(/.test(html));
check('no Date.now in render path', !/Date\.now\s*\(/.test(html));
check('nearest-neighbour CSS', /image-rendering:pixelated/.test(html));
check('no canvas vector paths (arc/fillText/gradient)', !/\.arc\s*\(|fillText|createLinearGradient|createRadialGradient/.test(html));

// 6. skills and repo files
for (const f of ['AGENTS.md', 'README.md', 'agent.skills/README.md',
                 'agent.skills/pixel-art-rendering/SKILL.md',
                 'agent.skills/combat-choreography/SKILL.md',
                 'agent.skills/deterministic-timeline/SKILL.md',
                 'agent.skills/procedural-audio/SKILL.md',
                 'agent.skills/browser-qa/SKILL.md',
                 'agent.skills/video-export-ci/SKILL.md',
                 'tools/render.mjs', '.github/workflows/ci.yml']) {
  check(`file ${f}`, existsSync(join(root, f)));
}
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
check('pinned playwright version', /^\d+\.\d+\.\d+$/.test(pkg.devDependencies?.playwright || ''));
check('lockfile exists', existsSync(join(root, 'package-lock.json')));

console.log(failures ? `\ncontract: ${failures} failure(s)` : '\ncontract: all checks passed');
process.exit(failures ? 1 : 0);
