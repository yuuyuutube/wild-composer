/**
 * §14 item 30 on the BUILT app (npm run build first): a 12-bar recipe work with
 * drums loops for 180 s while alchemy variants are A/B'd, worlds are previewed,
 * recipe previews start and stop, the position jumps and play / stop are pressed.
 * Measures drift against the audio clock, live voices, duplicate scheduling,
 * timer lag and JS heap. Writes ../evaluation/02-chord-palette/phase-2.1/e2e/stress-report.json.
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
await new Promise((r) => server.listen(5198, r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
const page = await (await browser.newContext()).newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('http://localhost:5198/');
await page.waitForFunction(() => window.__palette?.ready === true);
const r = await page.evaluate(async (SECONDS) => {
  const p = window.__palette, e = window.__engine;
  await p.newWork();
  await p.bp.useRecipe('P24'); // 12 bars, swing
  p.setGroove({ on: true, preset: 'jazz' });
  p.stop();
  await p.ensureAudio();
  await p.togglePlay();
  const heap0 = performance.memory?.usedJSHeapSize ?? 0;
  const t0 = performance.now();
  let restarts = 0, maxV = 0, maxLag = 0, lastT = performance.now(), maxErrMs = 0, samples = 0, dupes = 0, events = 0, previews = 0;
  let last = { pos: p.position(), ctx: e.ctx.currentTime, gen: -1 };
  let gen = 0;
  // actions may wait on purpose (a 1.5 s listen); timer lag is measured between ordinary ticks only
  const act = async (fn) => { await fn(); gen++; events++; lastT = performance.now(); };
  const tools = ['density', 'foreign', 'gravity', 'smooth', 'wild'];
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
    const shown = p.shown;
    const pos = p.position(), ctx = e.ctx.currentTime, bpm = shown.tempoBpm;
    if (last.gen === gen && p.playing) {
      const len = (p.loop?.end ?? shown.lengthTicks) - (p.loop?.start ?? 0);
      const exp = (last.pos - (p.loop?.start ?? 0) + ((ctx - last.ctx) * bpm * 960) / 60) % len + (p.loop?.start ?? 0);
      let d = Math.abs(pos - exp); d = Math.min(d, len - d);
      maxErrMs = Math.max(maxErrMs, (d / 960) * (60 / bpm) * 1000);
      samples++;
    }
    last = { pos, ctx, gen };
    if (k % 40 === 0) await act(async () => { p.bp.openTool(tools[(k / 40) % tools.length], 'all'); await p.bp.pickVariant(0); });
    if (k % 55 === 0) await act(async () => { if (p.bp.alchemy) await p.bp.pickVariant((k / 55) % 2 ? -1 : 1); });
    if (k % 90 === 0) await act(async () => { await p.ex.previewWorld(['bar', 'velvet', 'odd', null][(k / 90) % 4]); });
    if (k % 120 === 0) await act(async () => { await p.bp.play(['P01', 'P15', 'P35'][(k / 120) % 3]); previews++; await new Promise((res) => setTimeout(res, 1500)); await p.bp.play(['P01', 'P15', 'P35'][(k / 120) % 3]); await p.togglePlay(); });
    if (k % 75 === 0) await act(async () => { p.seek(Math.floor(Math.random() * p.project.lengthTicks)); });
    if (k % 300 === 0) await act(async () => { p.stop(); await new Promise((res) => setTimeout(res, 300)); await p.togglePlay(); });
    if (!p.playing) { restarts++; gen++; await p.togglePlay(); lastT = performance.now(); }
  }
  const stillPlaying = p.playing;
  p.cancelCandidate(); p.bp.closeTool();
  p.stop();
  await new Promise((res) => setTimeout(res, 400));
  const heap1 = performance.memory?.usedJSHeapSize ?? 0;
  return { seconds: SECONDS, events, previews, restartsAfterOwnStops: restarts, driftSamples: samples, maxDriftMs: +maxErrMs.toFixed(2), maxVoices: maxV, duplicateScheduled: dupes, maxTimerLagMs: Math.round(maxLag), stillPlaying, sessionAfterStop: !!e.session, heapMB: { start: +(heap0 / 1e6).toFixed(1), end: +(heap1 / 1e6).toFixed(1) } };
}, SECONDS);
r.consoleErrors = errors;
r.browser = await browser.version();
r.machine = `${process.platform} ${process.arch}, Node ${process.version}, headless Chrome (Playwright)`;
await browser.close();
server.close();
const out = resolve(root, '../evaluation/02-chord-palette/phase-2.1/e2e');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'stress-report.json'), JSON.stringify({ when: new Date().toISOString(), ...r }, null, 2));
console.log(JSON.stringify(r, null, 2));
process.exit(r.consoleErrors.length || r.maxDriftMs > 15 || r.duplicateScheduled || !r.stillPlaying || r.sessionAfterStop ? 1 : 0);
