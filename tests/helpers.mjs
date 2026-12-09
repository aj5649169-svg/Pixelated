import { chromium } from 'playwright';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const htmlPath = join(root, 'pixel_duel.html');

export async function openFilm(opts = {}) {
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage',
           '--autoplay-policy=no-user-gesture-required', '--mute-audio']
  });
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 800 },
    deviceScaleFactor: 1
  });
  const page = await context.newPage();
  const errors = [], remote = [];
  page.on('pageerror', e => errors.push(String(e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('request', r => {
    const u = r.url();
    if (!/^(file:|data:|blob:)/.test(u)) remote.push(u);
  });
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.PixelDuel && window.PixelDuel.ready === true, { timeout: 30000 });
  return { browser, context, page, errors, remote };
}

export function ok(cond, msg) {
  if (cond) { console.log('  ok   ' + msg); return true; }
  console.log('  FAIL ' + msg);
  return false;
}

export async function finish(browser, errors, remote, failures) {
  await browser.close();
  if (errors.length) { console.log('  FAIL page errors: ' + errors.slice(0, 4).join(' | ')); failures++; }
  if (remote.length) { console.log('  FAIL remote requests: ' + remote.slice(0, 4).join(' | ')); failures++; }
  console.log(failures ? `\n${failures} failure(s)` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}
