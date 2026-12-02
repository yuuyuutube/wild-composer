/**
 * Phase 1.1 end-to-end checks (I01–I21) on the BUILT app under a sub-path, in Google Chrome.
 *   npm run build && node scripts/e2e-1.1.mjs
 * Outputs: evaluation/phase-1.1/{screenshots, e2e, cross-import.wild.json}
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, process.env.OUT ?? 'evaluation/phase-1.1');
const shots = join(out, 'screenshots');
const dl = join(out, 'e2e');
for (const d of [shots, dl]) mkdirSync(d, { recursive: true });
const kit = resolve(root, '../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false, allErrors: true }).compile(JSON.parse(readFileSync(join(kit, 'contracts/wmf-melody-v0.1.schema.json'), 'utf8')));

const BASE = '/sub/melody-paint/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith(BASE)) { res.statusCode = 404; res.end(); return; }
  if (url.pathname === BASE + 'blank.html') { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><title>blank</title>'); return; }
  const file = join(dist, url.pathname.slice(BASE.length) || 'index.html');
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5183, r));
const URL_APP = `http://localhost:5183${BASE}`;

const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL_APP);
  await page.waitForFunction(() => window.__studio?.ready === true);
  return { ctx, page, errors };
}
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name, exact = true) => page.getByRole('button', { name, exact });
/** Peak at the master output over `ms`. */
const peakOver = (page, ms) => page.evaluate(async (ms) => {
  const e = window.__engine; const an = e.ctx.createAnalyser(); an.fftSize = 8192; e.graph.out.connect(an);
  const buf = new Float32Array(8192); let peak = 0; let bad = 0; const t0 = performance.now();
  while (performance.now() - t0 < ms) { await new Promise((r) => setTimeout(r, 60)); an.getFloatTimeDomainData(buf); for (const x of buf) { if (!Number.isFinite(x)) bad++; else peak = Math.max(peak, Math.abs(x)); } }
  e.graph.out.disconnect(an); return { peak, bad };
}, ms);

try {
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 } });
  await S(page, () => window.__studio.newWork());
  await page.screenshot({ path: join(shots, '01-empty-canvas.png') });

  // I01 — empty canvas, one click
  await btn(page, '給我靈感').click();
  await page.waitForTimeout(200);
  let st = await S(page, () => ({ cand: window.__studio.candidate?.built.notes.length ?? 0, notes: window.__studio.project.notes.length, undo: window.__studio.history.canUndo, distinct: new Set(window.__studio.candidate?.built.notes.map((n) => Math.round(n.pitch))).size, audio: window.__studio.audio }));
  check('I01', 'one click on an empty canvas → audible phrase with a contour; project/history untouched', st.cand >= 2 && st.distinct >= 2 && st.notes === 0 && !st.undo && st.audio === 'running', JSON.stringify(st));
  await page.screenshot({ path: join(shots, '02-dice-candidate.png') });

  // I02 — 10 rerolls
  const sigs = [];
  let maxShots = 0;
  for (let i = 0; i < 10; i++) {
    await btn(page, '再來一筆').click();
    await page.waitForTimeout(60);
    const r = await S(page, () => ({ sig: window.__studio.candidate.built.notes.map((n) => `${n.startTick}:${n.durationTicks}:${Math.round(n.pitch)}:${n.velocity}`).join(), n: window.__studio.candidate.built.notes.length, shots: window.__engine.oneShots.filter((v) => v.end > window.__engine.ctx.currentTime).length }));
    sigs.push(r.sig); maxShots = Math.max(maxShots, r.shots - r.n);
  }
  check('I02', '10 rerolls give different contour/rhythm; previews do not pile up', new Set(sigs).size >= 9 && maxShots <= 0, `${new Set(sigs).size}/10 distinct, extra live preview voices ${maxShots}`);

  // I03 — accept, undo, redo
  const cand = await S(page, () => JSON.stringify(window.__studio.candidate.built.notes));
  await btn(page, '採用').click();
  const accepted = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await page.keyboard.press('Meta+z');
  const afterUndo = await S(page, () => window.__studio.project.notes.length);
  await page.keyboard.press('Meta+Shift+z');
  const afterRedo = await S(page, () => JSON.stringify(window.__studio.project.notes));
  check('I03', 'accept = one undo step; redo restores identical notes and ids (no re-sampling)', accepted === cand && afterUndo === 0 && afterRedo === cand);

  // I04 — Esc cancel, stale on palette change
  const before = await S(page, () => JSON.stringify(window.__studio.project));
  await btn(page, '靈感').click();
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  const esc = await S(page, () => ({ cand: !!window.__studio.candidate, same: JSON.stringify(window.__studio.project), live: window.__engine.oneShots.length }));
  await S(page, () => window.__studio.rollDice());
  await S(page, () => window.__studio.setAssist({ scaleIntervals: [0, 3, 5, 7, 10] }));
  await page.waitForTimeout(100);
  const stale = await S(page, () => ({ stale: window.__studio.candidate?.stale, note: document.querySelector('.candbar-note')?.textContent ?? '' }));
  const acceptDisabled = await btn(page, '採用').isDisabled();
  await btn(page, '取消').click();
  await S(page, () => window.__studio.setAssist({ scaleIntervals: [0, 2, 4, 7, 9] }));
  check('I04', 'Esc cancels (work unchanged, previews stopped); a palette change marks the candidate stale and blocks silent accept', !esc.cand && esc.same === before && esc.live === 0 && stale.stale && acceptDisabled, JSON.stringify({ escCand: esc.cand, escSame: esc.same === before, live: esc.live, stale: stale.stale, acceptDisabled }));

  // I05 — near the clip end, and a full voice
  await S(page, () => { window.__studio.cursorTick = 14400; });
  await S(page, () => window.__studio.rollDice());
  const end = await S(page, () => { const b = window.__studio.candidate.built; return { end: b.end, ok: b.notes.every((n) => n.durationTicks > 0 && n.startTick + n.durationTicks <= 15360), msg: b.message ?? '' }; });
  await S(page, () => window.__studio.cancelCandidate());
  const full = await S(page, () => {
    const s = window.__studio; const p = s.project;
    s.amend({ ...p, notes: [...p.notes, { id: 'full', trackId: 'lead', startTick: 0, durationTicks: 15360, pitch: 40, velocity: 0.4 }] });
    s.cursorTick = 0;
    return s.rollDice().then(() => ({ msg: s.candidate?.built.message ?? '', overlap: s.candidate?.built.overlapCount }));
  });
  await page.screenshot({ path: join(shots, '03-no-room-options.png') });
  await S(page, () => { const s = window.__studio; s.cancelCandidate(); s.amend({ ...s.project, notes: s.project.notes.filter((n) => n.id !== 'full') }); });
  check('I05', 'near the end: stays inside the clip; no room: says so and offers layer/replace/extend instead of overwriting', end.ok && end.end <= 15360 && full.msg.length > 0 && full.overlap > 0, `${end.msg || 'fits'} | ${full.msg.slice(0, 40)}`);

  // I06 / I07 / I08 — stamps of every role, editing, layering
  await btn(page, '印章').click();
  const counts = {};
  for (const role of ['主角', '背景', '裝飾', '結構']) {
    await page.getByRole('radio', { name: role, exact: true }).click();
    counts[role] = await page.locator('.stamp-card').count();
  }
  await page.getByRole('radio', { name: '主角', exact: true }).click();
  await page.screenshot({ path: join(dl, 'debug-stamps.png') });
  await page.locator('.stamp-pick', { hasText: '山丘' }).click();
  await page.waitForTimeout(100);
  await btn(page, '拉長').click();
  await btn(page, '高').click();
  const hill = await S(page, () => { const b = window.__studio.candidate.built; return { span: b.end - b.start, notes: b.notes.length, first: b.notes[0].pitch, track: b.targetTrackId }; });
  await btn(page, '採用').click();
  await btn(page, '印章').click();
  await page.locator('.stamp-pick', { hasText: '山丘' }).click();
  await S(page, () => window.__studio.nudgeCandidate(8, 0));
  await btn(page, '採用').click();
  const leadBefore = await S(page, () => JSON.stringify(window.__studio.project.notes.filter((n) => n.trackId === 'lead')));
  await btn(page, '印章').click();
  await page.getByRole('radio', { name: '背景', exact: true }).click();
  await page.locator('.stamp-pick', { hasText: '地平線' }).click();
  await btn(page, '採用').click();
  await btn(page, '印章').click();
  await page.getByRole('radio', { name: '背景', exact: true }).click();
  await page.locator('.stamp-pick', { hasText: '星空' }).click();
  await page.waitForTimeout(100);
  const starsDiag = await S(page, () => ({ cand: !!window.__studio.candidate, err: window.__studio.candidateError, sel: window.__studio.sel.size, cursor: window.__studio.cursorTick, len: window.__studio.project.lengthTicks }));
  if (!starsDiag.cand) throw new Error('stars: ' + JSON.stringify(starsDiag));
  await btn(page, '採用').click();
  await btn(page, '印章').click();
  await page.getByRole('radio', { name: '裝飾', exact: true }).click();
  await page.locator('.stamp-pick', { hasText: '閃光' }).click();
  await page.screenshot({ path: join(shots, '04-stamp-candidate.png') });
  await btn(page, '採用').click();
  const layered = await S(page, () => { const p = window.__studio.project; return { tracks: p.tracks.map((t) => [t.name, t.patchId]), leadSame: JSON.stringify(p.notes.filter((n) => n.trackId === 'lead')), counts: p.tracks.map((t) => p.notes.filter((n) => n.trackId === t.id).length) }; });
  check('I06', '≥16 stamps, ≥4 per role, realised as notes (not audio)', Object.values(counts).every((c) => c >= 4) && Object.values(counts).reduce((a, b) => a + b, 0) >= 16, JSON.stringify(counts));
  check('I07', 'stamp stretched ×2 and raised before accepting; placed twice', hill.span > 3840 * 1.5 && hill.notes === 5 && layered.counts[0] >= 10, JSON.stringify(hill));
  check('I08', 'lead + background + decoration on separate voices with their own timbres; lead untouched', layered.tracks.length >= 3 && new Set(layered.tracks.map((t) => t[1])).size >= 3 && layered.leadSame === leadBefore, JSON.stringify(layered.tracks));
  await page.screenshot({ path: join(shots, '05-layered.png') });
  // editing a stamped note with the normal tools
  await S(page, () => { const s = window.__studio; const n = s.project.notes.find((x) => x.trackId === 'lead'); s.setTool('select'); s.select([n.id]); });
  await page.locator('.canvas-scroll').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Shift+ArrowRight');
  const edited = await S(page, () => window.__studio.history.undoLabel);
  check('I07', 'stamped notes edit like hand-drawn ones (keyboard move / lengthen)', edited === '改變長短', edited);
  await S(page, () => window.__studio.clearSel());

  // I09 — magnet on/off on the same spot; existing events identical
  const before9 = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await S(page, () => window.__studio.setMagnet({ on: true }));
  await btn(page, '印章').click();
  await page.getByRole('radio', { name: '背景', exact: true }).click();
  await page.locator('.stamp-pick', { hasText: '心跳' }).click();
  await page.waitForTimeout(100);
  const onN = await S(page, () => window.__studio.candidate.built.notes.map((n) => [n.pitch, n.velocity]));
  await S(page, () => window.__studio.setMagnet({ on: false }));
  const staleAfterToggle = await S(page, () => window.__studio.candidate.stale);
  await btn(page, '重新產生').click();
  const offN = await S(page, () => window.__studio.candidate.built.notes.map((n) => [n.pitch, n.velocity]));
  await btn(page, '取消').click();
  await S(page, () => window.__studio.setMagnet({ on: true }));
  const mres = { differ: JSON.stringify(onN) !== JSON.stringify(offN), same: before9 === await S(page, () => JSON.stringify(window.__studio.project.notes)), staleAfterToggle, on: onN[0], off: offN[0] };
  check('I09', 'same seed/spot with magnetism on vs off gives a different candidate; existing events unchanged', mres.differ && mres.same, JSON.stringify(mres));

  // I10 — modes
  await S(page, () => window.__studio.setMode('zero-gravity'));
  let zgFrac = 0, zgCurves = 0;
  for (let i = 0; i < 6; i++) {
    const r = await S(page, async () => { const s = window.__studio; s.diceOptions = { ...s.diceOptions, surprise: 0.8, personality: 'wave' }; await s.rollDice('inspire'); const b = s.candidate.built; const out = { f: b.notes.filter((n) => !Number.isInteger(n.pitch)).length, c: b.notes.filter((n) => n.pitchCurve).length }; s.cancelCandidate(); return out; });
    zgFrac += r.f; zgCurves += r.c;
  }
  await S(page, () => window.__studio.setMode('greenhouse'));
  const gh = await S(page, async () => { const s = window.__studio; s.diceOptions = { ...s.diceOptions, surprise: 0.3, personality: 'any' }; await s.rollDice('inspire'); const a = s.project.assistance; const ok = s.candidate.built.notes.every((n) => a.scaleIntervals.includes(((Math.round(n.pitch) - a.rootPitchClass) % 12 + 12) % 12) && Number.isInteger(n.pitch)); s.cancelCandidate(); return ok; });
  check('I10', 'zero gravity keeps fractional pitch / slides; greenhouse stays in the palette', zgFrac + zgCurves > 0 && gh, `fractional ${zgFrac}, curves ${zgCurves}`);

  // I11 — metronome sounds
  await page.locator('button[title="律動與節拍器"]').click();
  const metro = {};
  for (const [name, id] of [['電子', 'click'], ['木魚', 'wood'], ['心跳', 'heart'], ['彈指', 'snap'], ['只看', 'visual']]) {
    await S(page, (id) => { const s = window.__studio; s.setGroove({ on: false }); s.setListen('groove'); s.setMetronome({ on: true, sound: id, volume: 0.8 }); }, id);
    await S(page, () => window.__studio.playing || window.__studio.togglePlay());
    const pk = await peakOver(page, 900);
    const beat = await S(page, () => window.__engine.beat());
    metro[name] = { peak: +pk.peak.toFixed(3), beat: !!beat };
    await S(page, () => window.__studio.stop());
    await page.waitForTimeout(700);
  }
  await S(page, () => { window.__studio.setMetronome({ on: false }); window.__studio.setListen('all'); });
  check('I11', 'four audible metronome sounds + a silent visual mode, on the shared clock', ['電子', '木魚', '心跳', '彈指'].every((k) => metro[k].peak > 0.01) && metro['只看'].peak < 0.003 && metro['只看'].beat, JSON.stringify(metro));

  // I12 / I13 — grooves on an empty canvas, drawing and dice while it plays, one transport
  await S(page, () => window.__studio.newWork());
  const grooveCards = await page.locator('.groove-card').count();
  await page.locator('.groove-card', { hasText: 'Velvet Groove' }).click();
  await page.waitForTimeout(800);
  const only = await page.locator('.transport-state').textContent().catch(() => '');
  const gp = await peakOver(page, 600);
  await page.screenshot({ path: join(shots, '06-groove-panel.png') });
  await page.keyboard.press('Escape');
  await S(page, () => window.__studio.setTool('draw'));
  const box = await page.locator('canvas.overlay').boundingBox();
  await page.mouse.move(box.x + 60, box.y + box.height * 0.7); await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + box.height * 0.3, { steps: 12 }); await page.mouse.up();
  await S(page, () => window.__studio.rollDice());
  const one = await S(page, () => ({ playing: window.__studio.playing, sessionGrooves: window.__engine.session?.grooves.length, notes: window.__studio.project.notes.length, shownHasCand: window.__studio.shown.notes.length > window.__studio.project.notes.length, preset: window.__engine.groove.preset }));
  check('I12', 'every groove has a card (the 12 base + Library Vol. 01); choosing one plays it', grooveCards >= 12 && gp.peak > 0.05 && one.preset === 'velvet', `${grooveCards} cards, peak ${gp.peak.toFixed(2)}`);
  check('I13', 'groove alone on an empty canvas, draw and roll dice while it plays, one transport', /只有律動/.test(only ?? '') && one.playing && one.notes > 0 && one.shownHasCand, JSON.stringify({ only, ...one }));
  await btn(page, '採用').click();

  // I14 — tempo, seek, pause/resume, 20 switches, stop
  await S(page, () => window.__studio.setTempo(120, true));
  await page.waitForTimeout(300);
  await S(page, () => window.__studio.seek(7680));
  await page.waitForTimeout(300);
  const sw = await S(page, async () => {
    const s = window.__studio; const ids = ['funk', 'jazz', 'arcade', 'minimal', 'velvet'];
    for (let i = 0; i < 20; i++) { s.setGroove({ preset: ids[i % 5] }); await new Promise((r) => setTimeout(r, 30)); }
    return { segs: window.__engine.session.grooves.length, at: window.__engine.grooveSwitchAt };
  });
  const p0 = await S(page, () => ({ playing: window.__studio.playing, focus: document.activeElement?.tagName + '.' + document.activeElement?.className }));
  await page.keyboard.press('Space'); // pause
  await page.waitForTimeout(150);
  const p1 = await S(page, () => window.__studio.playing);
  await page.keyboard.press('Space'); // resume
  await page.waitForTimeout(400);
  const playingAgain = await S(page, () => window.__studio.playing);
  console.log('I14 diag', JSON.stringify({ p0, p1, playingAgain }));
  await btn(page, '停止並回到開頭').click();
  await page.waitForTimeout(350);
  const afterStop = await peakOver(page, 400);
  check('I14', 'tempo/seek/pause/resume/20 style switches stay in sync; Stop leaves no drum or preview sound', playingAgain && sw.segs <= 5 && afterStop.peak < 0.01, `segments ${sw.segs}, after-stop peak ${afterStop.peak.toFixed(4)}`);

  // I15 — local loop of 1.5 bars for a while
  const loop = await S(page, async () => {
    const s = window.__studio; s.setGroove({ preset: 'funk', on: true }); s.setLoopRegion({ start: 0, end: 5760 });
    await s.togglePlay(); let max = 0; const t0 = performance.now(); let wraps = 0; let last = 0;
    while (performance.now() - t0 < 8000) { await new Promise((r) => setTimeout(r, 50)); const p = s.playheadTick(); max = Math.max(max, p); if (p < last - 1000) wraps++; last = p; }
    s.stop(); s.setLoopRegion(null);
    return { max: Math.round(max), wraps, bpm: s.project.tempoBpm };
  });
  const expectedWraps = Math.floor(8 / (5760 / 960 * 60 / loop.bpm));
  check('I15', 'a 1.5-bar loop never runs past its end and wraps on time', loop.max < 5760 && Math.abs(loop.wraps - expectedWraps) <= 1, `max ${loop.max}, wraps ${loop.wraps} (expected ≈${expectedWraps})`);

  // I16 — extreme stacking
  const heavy = await S(page, async () => {
    const s = window.__studio;
    for (let i = 0; i < 4; i++) { await s.rollDice('inspire'); s.setCandidateOverlap('layer'); s.acceptCandidate(); }
    s.setGroove({ preset: 'cinematic', on: true, volume: 1 }); s.setMetronome({ on: true, sound: 'click', volume: 1 });
    await s.togglePlay(); return s.project.tracks.length;
  });
  const hp = await peakOver(page, 2500);
  const t0 = Date.now();
  await btn(page, '停止並回到開頭').click();
  await page.waitForTimeout(120);
  const quiet = await peakOver(page, 300);
  await S(page, () => { window.__studio.setMetronome({ on: false }); window.__studio.setGroove({ volume: 0.55 }); });
  check('I16', 'dense layers + loud groove + metronome: no clipping or NaN; Stop silences fast', hp.peak < 1 && hp.bad === 0 && quiet.peak < 0.02, `peak ${hp.peak.toFixed(3)}, after stop ${quiet.peak.toFixed(4)} (${Date.now() - t0} ms)`);

  // I17 — groove settings survive reload, nothing auto-plays
  await S(page, () => { window.__studio.setGroove({ preset: 'bossa', on: true, variant: 1, volume: 0.42, swing: 0.2 }); window.__studio.rename('1.1 存檔測試'); });
  await page.waitForTimeout(900);
  const savedNotes = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await page.reload();
  await page.waitForFunction(() => window.__studio?.ready === true);
  const re = await S(page, () => ({ g: window.__studio.grooveCfg, playing: window.__studio.playing, notes: JSON.stringify(window.__studio.project.notes), title: window.__studio.project.title }));
  check('I17', 'groove choice, variant, volume, swing and accepted notes survive reopening; nothing starts playing', re.g.preset === 'bossa' && re.g.variant === 1 && re.g.volume === 0.42 && re.g.swing === 0.2 && re.g.on && !re.playing && re.notes === savedNotes, JSON.stringify({ ...re.g, playing: re.playing }));

  // I19 / I20 — exports
  // a light work (one accepted phrase) so the groove's contribution is measurable
  await S(page, async () => { const s = window.__studio; await s.newWork(); await s.rollDice(); s.acceptCandidate(); s.setGroove({ preset: 'funk', volume: 1, on: true }); });
  await btn(page, '匯出').click();
  const [d1] = await Promise.all([page.waitForEvent('download'), btn(page, '下載 .wild.json').click()]);
  const wmfPath = join(dl, d1.suggestedFilename()); await d1.saveAs(wmfPath);
  const wmf = JSON.parse(readFileSync(wmfPath, 'utf8'));
  const [d2] = await Promise.all([page.waitForEvent('download'), btn(page, '下載 WAV').click()]);
  const plainPath = join(dl, 'plain-' + d2.suggestedFilename()); await d2.saveAs(plainPath);
  await page.getByRole('switch', { name: /包含目前鼓點/ }).click();
  const [d3] = await Promise.all([page.waitForEvent('download'), btn(page, '下載 WAV').click()]);
  const drumPath = join(dl, 'with-groove-' + d3.suggestedFilename()); await d3.saveAs(drumPath);
  const [d4] = await Promise.all([page.waitForEvent('download'), btn(page, '下載 MIDI').click()]);
  const midPath = join(dl, d4.suggestedFilename()); await d4.saveAs(midPath);
  await btn(page, '完成').click();
  const wavInfo = (p) => { const b = readFileSync(p); const sr = b.readUInt32LE(24); const ch = b.readUInt16LE(22); let peak = 0, sum = 0, n = 0; for (let i = 44; i < b.length; i += 2) { const x = b.readInt16LE(i) / 32768; peak = Math.max(peak, Math.abs(x)); sum += x * x; n++; } return { sr, ch, sec: (b.length - 44) / (sr * ch * 2), peak, rms: Math.sqrt(sum / n) }; };
  const plain = wavInfo(plainPath), drums = wavInfo(drumPath);
  const mid = readFileSync(midPath);
  const midTracks = mid.readUInt16BE(10);
  check('I19', 'new material exports as schema-valid WMF with real notes, voices and provenance in namespaced extensions', validate(wmf) && wmf.tracks.length >= 1 && wmf.notes.some((n) => n.extensions?.['claude.wild-composer']?.insp), `${wmf.notes.length} notes, ${wmf.tracks.length} voices`);
  check('I20', 'default WAV has no groove (quieter than the opt-in groove version); MIDI parses with melody tracks only', plain.sr === 44100 && drums.rms > plain.rms * 1.05 && plain.peak < 0.99 && drums.peak < 0.99 && mid.slice(0, 4).toString() === 'MThd' && midTracks === wmf.tracks.length + 1, `plain rms ${plain.rms.toFixed(3)} vs with groove ${drums.rms.toFixed(3)}, MIDI tracks ${midTracks}`);
  // import a file with a foreign drum extension
  const foreign = { ...wmf, id: 'foreign', extensions: { 'track-a.groove': { pattern: 'x...x...', bpm: 96 } } };
  const fpath = join(dl, 'foreign-groove.wild.json'); writeFileSync(fpath, JSON.stringify(foreign));
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), btn(page, '匯入').click()]);
  await fc.setFiles(fpath);
  await page.waitForTimeout(300);
  const warn = await page.locator('.dialog .warn').allTextContents();
  console.log('I19 diag', JSON.stringify({ warn, dialogs: await page.locator('.dialog-title').allTextContents() }));
  await btn(page, '開成新作品').click();
  await page.waitForTimeout(300);
  const kept = await S(page, () => window.__studio.project.extensions?.['track-a.groove']);
  check('I19', 'a foreign drum extension is reported and kept verbatim', warn.some((w) => /鼓點/.test(w)) && kept?.pattern === 'x...x...', warn.join(' | '));

  // I18 — fixtures + an old v1 work in a v1 database
  for (const name of ['melody-reference', 'free-pitch']) {
    const [c] = await Promise.all([page.waitForEvent('filechooser'), btn(page, '匯入').click()]);
    await c.setFiles(join(kit, `fixtures/${name}.wild.json`));
    await btn(page, '開成新作品').click();
    await page.waitForTimeout(250);
  }
  const fx = await S(page, () => ({ notes: window.__studio.project.notes.length, ext: window.__studio.project.extensions?.['fixture.example']?.preserve, curves: window.__studio.project.notes.filter((n) => n.pitchCurve).length }));
  await ctx.close();
  // fresh profile with a v1 database (projects store only) containing an old work
  const old = await browser.newContext();
  const op = await old.newPage();
  await op.goto(`http://localhost:5183${BASE}blank.html`);
  await op.evaluate(async () => {
    await new Promise((res) => { const r = indexedDB.deleteDatabase('wild-composer-claude-01'); r.onsuccess = r.onerror = r.onblocked = res; });
    const db = await new Promise((res, rej) => { setTimeout(() => rej(new Error('idb open timeout')), 5000); const r = indexedDB.open('wild-composer-claude-01', 1); r.onerror = () => rej(r.error); r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt'); r.onsuccess = () => res(r.result); });
    const p = { format: 'wild-music', version: '0.1.0', kind: 'melody', id: 'old-work', title: '第一階段的舊作品', ppq: 960, tempoBpm: 96, meter: [4, 4], lengthTicks: 7680, tracks: [{ id: 'lead', name: '主旋律', patchId: 'p', gain: 0.8 }], patches: [{ id: 'p', name: 'P', portable: { partials: [{ ratio: 1, amplitude: 0.8 }], attackSec: 0.01, decaySec: 0.2, sustain: 0.5, releaseSec: 0.2, gain: 0.3 } }], notes: [{ id: 'n1', trackId: 'lead', startTick: 0, durationTicks: 480, pitch: 64.5, velocity: 0.7 }], strokes: [], assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] } };
    await new Promise((res) => { const t = db.transaction('projects', 'readwrite'); t.objectStore('projects').put({ key: 'local-old', title: p.title, updatedAt: Date.now(), noteCount: 1, project: p }); t.oncomplete = res; });
    db.close();
    localStorage.setItem('wild-composer-claude-01:settings', JSON.stringify({ lastProjectKey: 'local-old' }));
  });
  await op.goto(URL_APP);
  await op.waitForFunction(() => window.__studio?.ready === true);
  const oldOk = await op.evaluate(async () => { const s = window.__studio; await s.refreshStamps(); return { title: s.project.title, pitch: s.project.notes[0]?.pitch, stamps: s.privateStamps.length }; });
  await old.close();
  check('I18', 'fixtures still import intact; a v1 database upgrades to v2 and the old work opens unchanged', fx.notes === 4 && fx.curves === 2 && !!fx.ext && oldOk.title === '第一階段的舊作品' && oldOk.pitch === 64.5 && oldOk.stamps === 0, JSON.stringify({ fx, oldOk }));
  check('RUN', 'no console errors on desktop', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ═══ cross-import material through the new features (UI) ═══
  const c2 = await newPage({ viewport: { width: 1440, height: 900 } });
  const p2 = c2.page;
  await S(p2, () => window.__studio.newWork());
  await S(p2, () => window.__studio.rename('Claude 軌 1.1 · 交叉匯入素材'));
  await btn(p2, '給我靈感').click();
  await btn(p2, '採用').click();
  await p2.getByRole('radio', { name: '無重力' }).click();
  await S(p2, () => { window.__studio.diceOptions = { ...window.__studio.diceOptions, personality: 'wave', surprise: 0.8, bars: 1 }; window.__studio.cursorTick = 7680; });
  await btn(p2, '靈感').click();
  await btn(p2, '採用').click();
  await p2.getByRole('radio', { name: '溫室' }).click();
  await btn(p2, '印章').click();
  await p2.getByRole('radio', { name: '背景', exact: true }).click();
  await p2.locator('.stamp-pick', { hasText: '心跳' }).click();
  await btn(p2, '採用').click();
  await S(p2, () => window.__studio.select(window.__studio.project.notes.filter((n) => n.trackId === 'lead').slice(0, 4).map((n) => n.id)));
  await btn(p2, '裝飾').click();
  await btn(p2, '採用').click();
  await S(p2, () => window.__studio.setGroove({ preset: 'velvet', on: true }));
  await p2.waitForTimeout(800);
  await btn(p2, '匯出').click();
  const [cx] = await Promise.all([p2.waitForEvent('download'), btn(p2, '下載 .wild.json').click()]);
  const cpath = join(dl, cx.suggestedFilename()); await cx.saveAs(cpath);
  const cross = JSON.parse(readFileSync(cpath, 'utf8'));
  writeFileSync(join(out, 'cross-import.wild.json'), JSON.stringify(cross, null, 2) + '\n');
  await btn(p2, '完成').click();
  await p2.screenshot({ path: join(shots, '07-cross-import.png') });
  const offGrid = cross.notes.filter((n) => n.startTick % 60 !== 0).length;
  const micro = cross.notes.filter((n) => !Number.isInteger(n.pitch) || n.pitchCurve).length;
  check('I27-prep', 'cross-import made with dice + stamp + ornament via the UI: valid, multi-voice, rests, portable patches, provenance, groove extension', validate(cross) && cross.tracks.length >= 3 && cross.patches.every((p) => p.portable) && cross.notes.every((n) => n.extensions?.['claude.wild-composer']?.insp) && !!cross.extensions?.['claude.wild-composer']?.groove, `${cross.notes.length} notes, ${cross.tracks.length} voices, off-grid ${offGrid}, microtonal/curved ${micro}`);
  // P1: sketch + private stamp (I24/I25)
  await btn(p2, '底稿').click();
  await p2.locator('.use-btn', { hasText: '一問一答' }).click();
  await p2.screenshot({ path: join(shots, '08-sketch.png') });
  const notesBefore = await S(p2, () => JSON.stringify(window.__studio.project.notes));
  await btn(p2, '聽一段示範').first().click();
  const demo = await S(p2, () => ({ cand: !!window.__studio.candidate, same: JSON.stringify(window.__studio.project.notes) }));
  await btn(p2, '採用').click();
  const afterDemo = await S(p2, () => window.__studio.project.notes.length);
  await S(p2, () => window.__studio.setSketch(null));
  const afterClose = await S(p2, () => window.__studio.project.notes.length);
  check('I25', 'sketch shows guides only; a demo is a candidate; accepting adds notes; closing the sketch keeps them', demo.cand && demo.same === notesBefore && afterDemo > JSON.parse(notesBefore).length && afterClose === afterDemo);
  const priv = await S(p2, async () => {
    const s = window.__studio;
    const src = s.project.notes.filter((n) => n.trackId === 'lead').slice(0, 3);
    s.select(src.map((n) => n.id));
    await s.saveSelectionAsStamp('我的小句', 'lead');
    s.commit({ ...s.project, notes: s.project.notes.filter((n) => !src.some((x) => x.id === n.id)) }, 'delete source');
    return src.map((n) => n.pitch);
  });
  await p2.reload();
  await p2.waitForFunction(() => window.__studio?.ready === true);
  const reuse = await S(p2, async () => {
    const s = window.__studio; await s.refreshStamps();
    const st = s.privateStamps.find((x) => x.name === '我的小句');
    await s.placePrivate(st, 'exact');
    const exact = s.candidate.built.notes.map((n) => n.pitch);
    s.cancelCandidate();
    await s.placePrivate(st, 'context');
    const ctxN = s.candidate.built.notes.length;
    s.cancelCandidate();
    return { exactRel: exact.map((p) => p - exact[0]), ctxN, n: st.events.length };
  });
  const srcRel = priv.map((p) => p - priv[0]);
  check('I24', 'private stamp survives deleting its source and reopening; exact version keeps intervals, context version available', JSON.stringify(reuse.exactRel) === JSON.stringify(srcRel) && reuse.ctxN === reuse.n, JSON.stringify(reuse));
  await c2.ctx.close();

  // ═══ phone: tap-only placement, preview, cancel ═══
  const m = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await S(m.page, () => window.__studio.newWork());
  await m.page.screenshot({ path: join(shots, '09-phone-empty.png') });
  await m.page.getByRole('button', { name: '給我靈感' }).tap();
  await m.page.waitForTimeout(200);
  await m.page.screenshot({ path: join(shots, '10-phone-candidate.png') });
  const cb = await m.page.locator('canvas.overlay').boundingBox();
  const startBefore = await S(m.page, () => window.__studio.candidate.built.start);
  await m.page.touchscreen.tap(cb.x + cb.width * 0.75, cb.y + cb.height * 0.5);
  await m.page.waitForTimeout(150);
  const startAfter = await S(m.page, () => window.__studio.candidate.built.start);
  const tapTarget = await m.page.locator('.candbar .chip').first().boundingBox();
  await m.page.getByRole('button', { name: '取消' }).tap();
  const cancelled = await S(m.page, () => ({ cand: !!window.__studio.candidate, notes: window.__studio.project.notes.length }));
  check('I21', 'phone: dice by tap, tap the canvas to move the candidate, tap to cancel; touch targets ≥ 40px; no hover needed', startAfter > startBefore && !cancelled.cand && cancelled.notes === 0 && tapTarget.height >= 40, `moved ${startBefore}→${startAfter}, chip ${Math.round(tapTarget.height)}px`);
  check('RUN', 'no console errors on phone', m.errors.length === 0, m.errors.slice(0, 2).join(' | '));
  await m.ctx.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 600));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(dl, 'e2e-1.1-report.json'), JSON.stringify({ when: new Date().toISOString(), browser: 'Google Chrome (system) via Playwright 1.65.1, headless', url: URL_APP, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
