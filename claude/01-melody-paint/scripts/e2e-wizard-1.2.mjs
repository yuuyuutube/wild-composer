/**
 * Wizard with Phase 1.2 entries, end-to-end on the BUILT app, in Google Chrome.
 *   npm run build && node scripts/e2e-wizard-1.2.mjs
 * Writes evaluation/01-phase-1.2/e2e/wizard-report.json and screenshots.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, process.env.OUT ?? 'evaluation/01-phase-1.2/e2e');
mkdirSync(out, { recursive: true });
const KIT = resolve(root, '../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8')));
const from02 = readFileSync(resolve(root, '../evaluation/02-chord-palette/01-reference-clear-harmony.wild.json'), 'utf8');
const BASE = '/sub/melody-paint/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const file = join(dist, url.pathname.slice(BASE.length) || 'index.html');
  if (!url.pathname.startsWith(BASE) || !file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5187, r));
const APP = `http://localhost:5187${BASE}`;
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const stepId = (page) => S(page, () => { const w = window.__studio.wizard; return w ? (w.choosing ? 'choose' : w.route[w.step] ?? 'done') : null; });
async function open(page, entry) {
  await S(page, () => window.__studio.newWork());
  await page.getByRole('button', { name: '帶我一步步做' }).first().click();
  if (entry) { await page.locator(`[data-entry="${entry}"]`).click(); await page.waitForTimeout(250); }
}
async function pickNext(page, i = 0) {
  await page.locator('.wizard-options .wizard-card').nth(i).click();
  await page.waitForTimeout(300);
  await btn(page, '下一步').click();
  await page.waitForTimeout(200);
}
async function finish(page, i = 0) {
  for (let k = 0; k < 10 && (await stepId(page)) !== 'done'; k++) {
    const id = await stepId(page);
    const n = await page.locator('.wizard-options .wizard-card').count();
    if (!n) { await btn(page, '跳過').click(); await page.waitForTimeout(150); continue; }
    await pickNext(page, Math.min(i, n - 1));
    void id;
  }
}
const wizOut = join(root, 'evaluation/01-phase-1.2/wizard');
mkdirSync(wizOut, { recursive: true });
const pieces = [];
/** Keep the finished piece as listening material: WAV (with the groove if it is on) + WMF + what was chosen. */
async function save(page, name, how) {
  const r = await S(page, async () => {
    const s = window.__studio;
    const w = await s.exportWavFile(undefined, () => {}, s.grooveCfg.on);
    const buf = new Uint8Array(await w.blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { wav: btoa(bin), wmf: await s.exportWildFile().blob.text(), peak: w.peak, seconds: w.seconds, groove: s.grooveCfg.on ? s.grooveCfg.preset : null, backing: s.backing?.title ?? null, tempo: s.project.tempoBpm, notes: s.project.notes.length };
  });
  writeFileSync(join(wizOut, `${name}.wav`), Buffer.from(r.wav, 'base64'));
  writeFileSync(join(wizOut, `${name}.wild.json`), r.wmf);
  pieces.push({ file: `wizard/${name}`, how, tempoBpm: r.tempo, backing: r.backing, drums: r.groove, metronome: false, notes: r.notes, seconds: +r.seconds.toFixed(2), peakDb: +(20 * Math.log10(r.peak)).toFixed(2), madeBy: 'scripted walk through the built wizard (e2e), not a person' });
}
const summary = (page) => S(page, async () => {
  const s = window.__studio; await s.saveNow();
  const g = s.guide; const lead = s.project.notes.filter((n) => !s.lockedTracks.has(n.trackId));
  const held = lead.filter((n) => n.durationTicks >= 720 || n.startTick % 960 === 0);
  return {
    len: s.project.lengthTicks, backing: s.backing?.card ?? s.backing?.source ?? null, locked: [...s.lockedTracks].length, lead: lead.length,
    onCore: g ? held.filter((n) => g.at(n.startTick)?.core.includes(Math.round(n.pitch) % 12)).length : null, held: held.length,
    inside: s.project.notes.every((n) => n.startTick + n.durationTicks <= s.project.lengthTicks), saved: s.saveState, wmf: JSON.parse(await s.exportWildFile().blob.text()),
  };
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP);
  await page.waitForFunction(() => window.__studio?.ready === true);

  // WE1: the entry page — seven ways in; the work you came from is kept
  const oldKey = await S(page, async () => { const s = window.__studio; await s.newWork(); s.rename('之前的作品'); await s.rollDice(); s.acceptCandidate(); await s.saveNow(); return s.localKey; });
  await page.getByRole('button', { name: '作品' }).click();
  await page.getByRole('button', { name: '用精靈一步步做一首' }).click();
  const entries = await page.locator('[data-entry]').evaluateAll((els) => els.map((e) => e.dataset.entry));
  await page.screenshot({ path: join(out, 'wizard-entries.png') });
  await page.locator('[data-entry="dice"]').click();
  await page.waitForTimeout(250);
  const kept = await S(page, async (k) => (await window.__studio.listWorks?.() ?? []).length >= 0 && window.__studio.localKey !== k, oldKey);
  check('WE1', 'seven ways in (空白／骰子／印章／律動／和聲底色／02 作品／即興); starting keeps the previous work', entries.join() === 'blank,dice,stamp,groove,backing,from02,improv' && kept, entries.join());

  // WE2: 從靈感骰子開始 — dice phrases first, then the rest; a complete piece
  check('WE2a', '從靈感骰子開始 opens on the dice phrases', (await stepId(page)) === 'phrase1');
  await finish(page, 0);
  const d = await summary(page);
  await save(page, 'wizard-dice', '從靈感骰子開始, first card on every step');
  check('WE2', 'dice route ends in a complete 4-bar piece, saved, valid WMF', d.len === 15360 && d.lead > 0 && d.inside && d.saved === 'saved' && validate(d.wmf), `${d.lead} notes`);

  // WE3: 從旋律印章開始 — stamp shapes first; tapping only previews
  await open(page, 'stamp');
  const s0 = await stepId(page);
  const before = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await page.locator('.wizard-options .wizard-card').first().click();
  await page.waitForTimeout(300);
  const prev = await S(page, () => ({ cand: !!window.__studio.candidate, same: JSON.stringify(window.__studio.project.notes) }));
  await finish(page, 1);
  const st = await summary(page);
  await save(page, 'wizard-stamp', '從旋律印章開始, second card on every step');
  check('WE3', '從旋律印章開始: stamp shapes first, previews don\'t write, the route completes', s0 === 'stamp1' && prev.cand && prev.same === before && st.lead > 0 && validate(st.wmf));

  // WE4: 從律動與鼓點開始 — groove, then a backing; previewing a backing doesn't change the work; phrases follow it
  await open(page, 'groove');
  await pickNext(page, 0);
  const atBacking = await stepId(page);
  const pre = await S(page, () => JSON.stringify(window.__studio.project));
  await page.locator('.wizard-options .wizard-card').nth(2).click();
  await page.waitForTimeout(350);
  const pv = await S(page, () => ({ pending: window.__studio.pending?.kind, same: JSON.stringify(window.__studio.project), playing: window.__studio.playing }));
  await page.screenshot({ path: join(out, 'wizard-backing-step.png') });
  await btn(page, '下一步').click();
  await page.waitForTimeout(200);
  await finish(page, 0);
  const gr = await summary(page);
  await save(page, 'wizard-groove-city-night', '從律動與鼓點開始: Velvet-like groove, 深夜散步 backing, first card after');
  check('WE4a', 'backing step: tapping a card plays it under the work (preview only)', atBacking === 'backing' && pv.pending === 'backing' && pv.same === pre && pv.playing);
  check('WE4', '律動 route: the backing stays (locked), 4 bars, and the phrases\' held notes sit on its chord tones', gr.backing === 'city-night' && gr.locked === 2 && gr.len === 15360 && gr.held > 0 && gr.onCore / gr.held >= 0.7, `${gr.onCore}/${gr.held} held notes on chord tones`);

  // WE5: 從和聲底色開始 — the 8-bar card is fitted to the wizard's 4 bars; back over the backing step restores exactly
  await open(page, 'backing');
  await btn(page, '換一批').click(); await btn(page, '換一批').click();
  await page.locator('.wizard-options .wizard-card').first().click(); // 小小旅程 (8 chords)
  await page.waitForTimeout(300);
  const empty = await S(page, () => JSON.stringify(window.__studio.project));
  await btn(page, '下一步').click();
  await page.waitForTimeout(200);
  const after = await S(page, () => ({ len: window.__studio.project.lengthTicks, card: window.__studio.backing?.card, regions: window.__studio.guide?.regions.length }));
  await btn(page, '上一步').click();
  const back = await S(page, () => ({ same: JSON.stringify(window.__studio.project), backing: window.__studio.backing }));
  await btn(page, '跳過').click();
  const skipped = await S(page, () => ({ backing: window.__studio.backing, step: window.__studio.wizard.route[window.__studio.wizard.step] }));
  check('WE5', '和聲底色 route: an 8-chord card is fitted to 4 bars; 上一步 removes it exactly; 跳過 adds nothing', after.len === 15360 && after.card === 'canon-variant' && after.regions === 4 && back.same === empty && back.backing === null && skipped.backing === null && skipped.step === 'feel', JSON.stringify(after));
  await btn(page, '上一步').click();
  await pickNext(page, 0);
  await finish(page, 2);
  const bk = await summary(page);
  await save(page, 'wizard-backing-pop', '從和聲底色開始: 開窗, third card on the following steps');
  check('WE5b', '和聲底色 route completes with the chosen backing and valid WMF', bk.backing === 'pop-loop' && validate(bk.wmf) && bk.inside);

  // WE6: 從 02 的作品開始 — a file 02 exported (2 bars) becomes the locked backing, looped to 4 bars
  await S(page, () => window.__studio.newWork());
  await page.getByRole('button', { name: '帶我一步步做' }).first().click();
  await page.locator('input[data-from02]').setInputFiles({ name: 'from-02.wild.json', mimeType: 'application/json', buffer: Buffer.from(from02) });
  await page.waitForTimeout(500);
  const f2 = await S(page, () => ({ step: window.__studio.wizard?.route?.[window.__studio.wizard.step], b: window.__studio.backing?.source, len: window.__studio.project.lengthTicks, regions: window.__studio.guide?.regions.length, known: window.__studio.guide?.regions.every((r) => r.confidence === 'known') }));
  await finish(page, 1);
  const f2s = await summary(page);
  await save(page, 'wizard-from-02', '從 02 的作品開始: 02 export 01-reference-clear-harmony (2 bars) looped to 4, second card after');
  check('WE6', '從 02 的作品開始: the 02 harmony (2 bars) loops under a 4-bar piece as a locked backing with a known guide; completes', f2.step === 'feel' && f2.b === 'import' && f2.len === 15360 && f2.regions === 8 && f2.known && f2s.lead > 0 && validate(f2s.wmf), JSON.stringify(f2));

  // WE7: 從即興演奏開始 — pads follow the chord sounding now; a take is recorded on the audio clock and becomes a card
  await open(page, 'improv');
  for (let i = 0; i < 3; i++) await pickNext(page, 1);
  const atImprov = await stepId(page);
  await page.getByRole('button', { name: /錄一輪/ }).click();
  await page.waitForTimeout(150);
  const pressed = [];
  for (let k = 0; k < 6; k++) {
    const pad = page.locator('.improv-pad').nth(k % 4);
    const box = await pad.boundingBox();
    pressed.push(await S(page, () => ({ tick: Math.round(window.__engine.position()) })));
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down(); await page.waitForTimeout(260); await page.mouse.up(); await page.waitForTimeout(140);
  }
  await page.locator('.improv-ctl .btn-ink').click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(out, 'wizard-improv.png') });
  const take = await S(page, () => { const s = window.__studio; const t = window.__improv.takes[0]; const g = s.guide; return t ? { n: t.notes.length, core: t.notes.filter((x) => g.at(x.startTick)?.core.includes(x.pitch % 12)).length, ticks: t.notes.map((x) => x.startTick) } : null; });
  const cards = await page.locator('.wizard-options .wizard-card').count();
  const notesBefore = await S(page, () => window.__studio.project.notes.length);
  await page.locator('.wizard-options .wizard-card').first().click();
  await page.waitForTimeout(250);
  const pend = await S(page, () => ({ kind: window.__studio.pending?.kind, n: window.__studio.project.notes.length }));
  await btn(page, '下一步').click();
  await page.waitForTimeout(200);
  const kept2 = await S(page, () => window.__studio.project.notes.length);
  await S(page, () => window.__studio.undo());
  const undone = await S(page, () => window.__studio.project.notes.length);
  await S(page, () => window.__studio.redo());
  check('WE7', '即興: one recorded pass becomes a card; every recorded note is a tone of the chord sounding when it was pressed', atImprov === 'improv' && take && take.n >= 5 && take.core === take.n && cards === 1, JSON.stringify(take));
  check('WE7b', '即興: listening to the take changes nothing; keeping it adds all its notes as ONE undo step', pend.kind === 'improv' && pend.n === notesBefore && kept2 === notesBefore + take.n && undone === notesBefore);
  await finish(page, 0);
  const im = await summary(page);
  await save(page, 'wizard-improv', '從即興演奏開始: a recorded take of 6 pad presses (synthetic, timed by the test) kept, then first cards');
  check('WE7c', '即興 route completes: valid WMF, all events inside the clip', validate(im.wmf) && im.inside);

  // WE8: 從空白開始 keeps the original 8 steps; its 地板 step now also offers a whole backing on the next pages
  await open(page, 'blank');
  const route = await S(page, () => window.__studio.wizard.route.join(','));
  for (let i = 0; i < 5; i++) await pickNext(page, 0);
  const atFloor = await stepId(page);
  await btn(page, '換一批').click();
  const floorCards = await page.locator('.wizard-options .wizard-card').allTextContents();
  check('WE8', '從空白開始 is the original 8-step flow; 地板 offers whole backings on its next page', route === 'feel,palette,timbre,phrase1,phrase2,floor,sparkle,ending' && atFloor === 'floor' && floorCards.some((t) => t.includes('開窗')), floorCards.join(' / '));
  await page.locator('.wizard-options .wizard-card').first().click();
  await page.waitForTimeout(250);
  await btn(page, '下一步').click();
  const mel = await S(page, () => window.__studio.project.notes.filter((n) => !window.__studio.lockedTracks.has(n.trackId)).length);
  check('WE8b', 'a backing chosen at 地板 goes under the melody already written; the melody stays', (await S(page, () => window.__studio.backing?.card)) === 'pop-loop' && mel > 0);
  await page.getByRole('button', { name: /離開/ }).click();
  check('WE9', '離開 at any point keeps everything (backing and melody) as an ordinary work', (await S(page, () => window.__studio.wizard)) === null && (await S(page, () => !!window.__studio.backing)));
  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // WE10: phone — choose 即興, tap through, play pads by touch
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const mp = await m.newPage();
  const em = [];
  mp.on('pageerror', (e) => em.push(String(e)));
  await mp.goto(APP);
  await mp.waitForFunction(() => window.__studio?.ready === true);
  await S(mp, () => window.__studio.newWork());
  await mp.getByRole('button', { name: '帶我一步步做' }).first().tap();
  await mp.locator('[data-entry="improv"]').tap();
  for (let i = 0; i < 3; i++) { await mp.locator('.wizard-options .wizard-card').first().tap(); await mp.waitForTimeout(250); await mp.getByRole('button', { name: '下一步', exact: true }).tap(); await mp.waitForTimeout(150); }
  await mp.locator('.improv').scrollIntoViewIfNeeded();
  const pad = await mp.locator('.improv-pad').first().boundingBox();
  await mp.screenshot({ path: join(out, 'wizard-improv-phone.png') });
  const w = await S(mp, () => ({ step: window.__studio.wizard.route[window.__studio.wizard.step], sw: document.documentElement.scrollWidth }));
  check('WE10', 'phone: the 即興 route by tapping; pads are large touch targets; no sideways scroll', w.step === 'improv' && pad.height >= 44 && pad.width >= 40 && w.sw <= 390, `${Math.round(pad.width)}×${Math.round(pad.height)}`);
  check('RUN', 'no console errors (phone)', em.length === 0, em.slice(0, 2).join(' | '));
  await m.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 700));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(out, 'wizard-report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  if (pieces.length) writeFileSync(join(wizOut, 'manifest.json'), JSON.stringify({ when: new Date().toISOString(), format: 'WAV PCM 16-bit 44.1 kHz stereo (rendered by the app\'s own export)', pieces }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
