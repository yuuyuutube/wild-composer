/**
 * Stress run against the dev server (npm run dev must be running on :5180):
 * 240 notes on two voices, 180 BPM loop for 120 s, then 30 undo/redo pairs and
 * 5 export→import cycles. Writes evaluation/e2e/stress-report.json.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext()).newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('http://localhost:5180/');
await page.waitForFunction(() => window.__studio?.ready === true);
await page.mouse.click(5, 5);
const r = await page.evaluate(async () => {
  const s = window.__studio, e = window.__engine;
  await s.newWork();
  s.addVoice('glass');
  const notes = [];
  for (let i = 0; i < 240; i++) notes.push({ id: 'z' + i, trackId: i % 2 ? 'lead' : s.project.tracks[1].id, startTick: (i * 64) % 15000, durationTicks: 90 + (i % 7) * 40, pitch: 55 + ((i * 7) % 24) + (i % 3 ? 0 : 0.5), velocity: 0.4 + (i % 5) * 0.1 });
  s.commit({ ...s.project, notes, tempoBpm: 180 }, 'stress');
  await s.ensureAudio();
  await s.togglePlay();
  const t0 = performance.now();
  const ctx0 = e.ctx.currentTime;
  let maxV = 0, lastPos = 0, wraps = 0, maxLag = 0, lastT = performance.now();
  while (performance.now() - t0 < 120000) {
    await new Promise((res) => setTimeout(res, 100));
    const now = performance.now();
    maxLag = Math.max(maxLag, now - lastT - 100); lastT = now;
    maxV = Math.max(maxV, e.session?.voices.length ?? 0);
    const p = s.playheadTick();
    if (p < lastPos - 1000) wraps++;
    lastPos = p;
  }
  const audioSec = e.ctx.currentTime - ctx0;
  const stillPlaying = s.playing;
  s.stop();
  await new Promise((res) => setTimeout(res, 300));
  for (let i = 0; i < 30; i++) { s.undo(); s.redo(); }
  const io = [];
  for (let i = 0; i < 5; i++) { const f = s.exportWildFile(); const x = s.readImport(await f.blob.text()); io.push(x.ok && x.project.notes.length === 240); }
  return { wallSeconds: 120, audioSeconds: +audioSec.toFixed(2), expectedLoopWraps: Math.floor((audioSec - 0.05) / (15360 / 960 * 60 / 180)), loopWraps: wraps, maxVoicesSeen: maxV, maxTimerLagMs: Math.round(maxLag), stillPlaying, voicesAfterStop: e.session?.voices.length ?? 0, exportImportOk: io, notes: s.project.notes.length };
});
r.consoleErrors = errors;
await browser.close();
mkdirSync('evaluation/e2e', { recursive: true });
writeFileSync('evaluation/e2e/stress-report.json', JSON.stringify({ when: new Date().toISOString(), ...r }, null, 2));
console.log(JSON.stringify(r, null, 2));
