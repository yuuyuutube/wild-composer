/**
 * H20 stability run on the BUILT app (npm run build first): the demo work plus a
 * groove, looping for 180 s while the tempo changes, chips are tapped quickly,
 * the play position jumps, the hear mode and the harmony version switch.
 * Writes ../evaluation/02-chord-palette/e2e/stress-report.json.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const SECONDS = Number(process.env.SECONDS ?? 180);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const file = join(dist, p === '/' ? 'index.html' : p);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5193, r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext()).newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('http://localhost:5193/');
await page.waitForFunction(() => window.__palette?.ready === true);
await page.getByRole('button', { name: '試玩一段' }).click();
await page.waitForTimeout(300);
const r = await page.evaluate(async (SECONDS) => {
  const p = window.__palette, e = window.__engine;
  p.addVersion(); await p.recolourAll(); p.acceptCandidate(); p.stop(); p.switchVersion(0);
  p.setGroove({ on: true, preset: 'velvet' });
  p.setTempo(140, true);
  await p.ensureAudio();
  await p.togglePlay();
  const t0 = performance.now();
  let restarts = 0, maxV = 0, maxLag = 0, lastT = performance.now(), maxErrMs = 0, samples = 0, dupes = 0, events = 0;
  let last = { pos: p.position(), ctx: e.ctx.currentTime, bpm: p.project.tempoBpm, gen: -1 };
  let gen = 0;
  const act = (fn) => { fn(); gen++; events++; };
  let k = 0;
  while (performance.now() - t0 < SECONDS * 1000) {
    await new Promise((res) => setTimeout(res, 100));
    k++;
    const now = performance.now();
    maxLag = Math.max(maxLag, now - lastT - 100); lastT = now;
    const s = e.session;
    if (s) {
      maxV = Math.max(maxV, s.voices.length);
      const keys = s.voices.map((x) => x.key);
      dupes = Math.max(dupes, keys.length - new Set(keys).size);
    }
    // drift: in a steady stretch, the position must follow the audio clock exactly
    const pos = p.position(), ctx = e.ctx.currentTime, bpm = p.project.tempoBpm;
    if (last.gen === gen && last.bpm === bpm && p.playing) {
      const len = p.project.lengthTicks;
      const exp = (last.pos + ((ctx - last.ctx) * bpm * 960) / 60) % len;
      let d = Math.abs(pos - exp); d = Math.min(d, len - d);
      maxErrMs = Math.max(maxErrMs, (d / 960) * (60 / bpm) * 1000);
      samples++;
    }
    last = { pos, ctx, bpm, gen };
    if (k % 100 === 0) act(() => p.setTempo(p.project.tempoBpm === 140 ? 72 : 140, true));
    if (k % 70 === 0) act(() => { for (let i = 0; i < 5; i++) void p.listenChip(['dawn', 'rain', 'photo', 'question', 'float'][i]); });
    if (k % 130 === 0) act(() => p.seek(Math.floor(Math.random() * p.project.lengthTicks)));
    if (k % 170 === 0) act(() => p.setHear(['melody', 'harmony', 'mix'][(k / 170) % 3]));
    if (k % 230 === 0) act(() => p.switchVersion(p.versions.active === 0 ? 1 : 0));
    if (!p.playing) { restarts++; gen++; await p.togglePlay(); }
  }
  const stillPlaying = p.playing;
  p.stop();
  await new Promise((res) => setTimeout(res, 400));
  return { seconds: SECONDS, events, unexpectedStops: restarts, driftSamples: samples, maxDriftMs: +maxErrMs.toFixed(2), maxVoices: maxV, duplicateScheduled: dupes, maxTimerLagMs: Math.round(maxLag), stillPlaying, sessionAfterStop: !!e.session };
}, SECONDS);
r.consoleErrors = errors;
r.browser = await browser.version();
await browser.close();
server.close();
const out = resolve(root, '../evaluation/02-chord-palette/e2e');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'stress-report.json'), JSON.stringify({ when: new Date().toISOString(), ...r }, null, 2));
console.log(JSON.stringify(r, null, 2));
process.exit(r.consoleErrors.length || r.unexpectedStops || r.maxDriftMs > 15 || r.duplicateScheduled || !r.stillPlaying || r.sessionAfterStop ? 1 : 0);
