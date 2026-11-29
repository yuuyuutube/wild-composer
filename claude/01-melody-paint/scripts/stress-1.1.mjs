/**
 * Phase 1.1 stress (dev server on :5180): 30 rerolls, 20 groove switches while
 * playing, 4 stacked voices, 20 undo/redo pairs, 5 export→import cycles, then a
 * 60 s loop with groove + metronome. Writes evaluation/phase-1.1/e2e/stress-report.json.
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
  const wait = (ms) => new Promise((res) => setTimeout(res, ms));
  await s.newWork();
  await s.ensureAudio();
  const t0 = performance.now();
  // 30 rerolls
  await s.rollDice();
  let maxPreview = 0;
  for (let i = 0; i < 30; i++) { await s.reroll(); maxPreview = Math.max(maxPreview, e.oneShots.filter((v) => v.end > e.ctx.currentTime).length - s.candidate.built.notes.length); }
  s.acceptCandidate();
  const rerollMs = Math.round(performance.now() - t0);
  // stack: lead + background + decoration + answer
  s.selectAll();
  await s.rollDice('answer'); s.acceptCandidate();
  s.selectAll();
  await s.rollDice('ornament'); s.acceptCandidate();
  await s.rollDice('inspire'); s.setCandidateOverlap('layer'); s.acceptCandidate();
  // groove on, play, 20 switches
  s.setGroove({ on: true, preset: 'velvet' });
  s.setMetronome({ on: true, sound: 'wood', volume: 0.4 });
  await s.togglePlay();
  const ids = ['funk', 'jazz', 'arcade', 'minimal', 'ritual', 'broken', 'lazy', 'dream', 'bossa', 'cinematic'];
  for (let i = 0; i < 20; i++) { s.setGroove({ preset: ids[i % ids.length] }); await wait(40); }
  const segs = e.session.grooves.length;
  // 60 s loop
  const t1 = e.ctx.currentTime; let maxV = 0, maxDrums = 0, wraps = 0, last = 0;
  while (e.ctx.currentTime - t1 < 60) { await wait(200); maxV = Math.max(maxV, e.session?.voices.length ?? 0); maxDrums = Math.max(maxDrums, e.session?.drumState.live.length ?? 0); const p = s.playheadTick(); if (p < last - 1000) wraps++; last = p; }
  const stillPlaying = s.playing;
  const loopSec = 15360 / 960 * 60 / s.project.tempoBpm;
  s.stop();
  await wait(300);
  // 20 undo/redo
  const top = JSON.stringify(s.project.notes);
  for (let i = 0; i < 20; i++) s.undo();
  for (let i = 0; i < 20; i++) s.redo();
  const undoOk = JSON.stringify(s.project.notes) === top;
  // 5 export/import
  const io = [];
  for (let i = 0; i < 5; i++) { const f = s.exportWildFile(); const x = s.readImport(await f.blob.text()); io.push(x.ok && x.project.notes.length === s.project.notes.length); }
  s.setMetronome({ on: false });
  return { rerolls: 30, rerollMs, extraPreviewVoices: maxPreview, voices: s.project.tracks.length, notes: s.project.notes.length, grooveSwitches: 20, grooveSegmentsAfter: segs, loopSeconds: 60, loopWraps: wraps, expectedWraps: Math.floor(60 / loopSec), maxMelodyVoices: maxV, maxDrumNodesTracked: maxDrums, stillPlaying, voicesAfterStop: e.session?.voices.length ?? 0, undoRedo20: undoOk, exportImport5: io, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
});
r.consoleErrors = errors;
await browser.close();
mkdirSync('evaluation/phase-1.1/e2e', { recursive: true });
writeFileSync('evaluation/phase-1.1/e2e/stress-report.json', JSON.stringify({ when: new Date().toISOString(), ...r }, null, 2));
console.log(JSON.stringify(r, null, 2));
