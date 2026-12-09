import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const file = pathToFileURL(path.resolve('pixel_duel.html')).href;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(file);
await page.waitForFunction('window.PixelDuel && window.PixelDuel.ready');

const data = await page.evaluate(() => {
  const st = [], hashes = [];
  for (let i = 0; i < window.getFrameCount(); i++){
    renderFrame(i);
    hashes.push(getFrameHash());
    st.push(getFrameState(i));
  }
  return { st, hashes, cues: getCueManifest() };
});

const JOINT = ['head', 'hand', 'handB', 'footF', 'footB', 'kneeF', 'kneeB', 'hilt', 'tip', 'hip'];
const rows = [];
for (let i = 1; i < data.st.length; i++){
  const a = data.st[i - 1], b = data.st[i];
  for (const who of ['blue', 'red']){
    let worst = { j: null, d: 0 };
    for (const j of JOINT){
      const d = Math.hypot(b[who][j].x - a[who][j].x, b[who][j].y - a[who][j].y);
      if (d > worst.d) worst = { j, d };
    }
    rows.push({ f: i, t: +(i / data.cues.fps).toFixed(3), who, joint: worst.j, d: +worst.d.toFixed(2),
      hip: b[who].hip, mode: b[who].mode, len: b[who].len });
  }
}
const byVel = [...rows].sort((x, y) => y.d - x.d).slice(0, 25);
console.log('== biggest per-frame joint moves (world units per delivery frame) ==');
for (const r of byVel) console.log(`${r.t}s f${r.f} ${r.who} ${r.joint} ${r.d} mode=${r.mode} len=${r.len} hip=(${r.hip.x},${r.hip.y})`);

// grounded = hip near normal stand height (~ -22 world) and feet on/above floor
console.log('\n== feet below floor (world y > 0 means through the ground plane) ==');
const below = [];
for (const s of data.st){
  for (const who of ['blue', 'red']){
    for (const j of ['footF', 'footB']){
      if (s[who][j].y > 0.6) below.push({ f: s.frame, t: +s.time.toFixed(2), who, j, y: s[who][j].y, hip: s[who].hip.y });
    }
  }
}
console.log('count', below.length, below.slice(0, 12));

// planted-foot slip: both feet on floor, hip normal, foot x moves
console.log('\n== planted-foot slip (both feet grounded, hip<=-14, foot x delta > 1.2 u/frame) ==');
const slip = [];
for (let i = 1; i < data.st.length; i++){
  const a = data.st[i - 1], b = data.st[i];
  for (const who of ['blue', 'red']){
    const grounded = b[who].hip.y <= -14 && b[who].footF.y > -2.5 && b[who].footB.y > -2.5;
    if (!grounded) continue;
    for (const j of ['footF', 'footB']){
      const dx = Math.abs(b[who][j].x - a[who][j].x);
      const dy = Math.abs(b[who][j].y - a[who][j].y);
      if (dx > 1.2 && dy < 1.2) slip.push({ f: i, t: +(i / data.cues.fps).toFixed(2), who, j, dx: +dx.toFixed(2) });
    }
  }
}
console.log('count', slip.length, slip.slice(0, 15));

// jet: hip speed per second
console.log('\n== hip speed spikes (> 260 u/s) ==');
const jet = [];
for (let i = 1; i < data.st.length; i++){
  const a = data.st[i - 1], b = data.st[i];
  for (const who of ['blue', 'red']){
    const v = Math.abs(b[who].hip.x - a[who].hip.x) * data.cues.fps;
    if (v > 260) jet.push({ t: +(i / data.cues.fps).toFixed(2), who, v: Math.round(v), from: Math.round(a[who].hip.x), to: Math.round(b[who].hip.x) });
  }
}
console.log('count', jet.length, jet.slice(0, 20));

// airborne frames: hip far above stand height
console.log('\n== airtime spans ==');
const air = [];
let open = null;
for (const s of data.st){
  const up = s.blue.hip.y < -34 || s.red.hip.y < -34;
  if (up && !open) open = { t: +s.time.toFixed(2) };
  if (!up && open){ open.end = +s.time.toFixed(2); air.push(open); open = null; }
}
if (open) { open.end = data.cues.duration; air.push(open); }
console.log(air);

console.log('\n== clashes ==');
for (const c of data.cues.clashes) console.log(`${c.time}s ${c.type} gap=${c.bladeGap} at (${c.x},${c.y})`);

console.log('\n== identical consecutive frames (freeze detection) ==');
const frozen = [];
for (let i = 1; i < data.hashes.length; i++) if (data.hashes[i] === data.hashes[i - 1]) frozen.push(+(i / data.cues.fps).toFixed(2));
console.log('count', frozen.length, frozen.slice(0, 40));

await browser.close();
