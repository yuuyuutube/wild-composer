/**
 * 02 guided mode (精靈) end-to-end on the BUILT app, in Google Chrome.
 *   npm run build && node scripts/e2e-wizard.mjs
 * Writes ../evaluation/02-chord-palette/e2e/wizard-report.json and screenshots.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = resolve(root, '../evaluation/02-chord-palette/e2e');
mkdirSync(out, { recursive: true });
const KIT = resolve(root, '../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8')));
const ref = readFileSync(`${KIT}/fixtures/melody-reference.wild.json`, 'utf8');
const BASE = '/sub/chord-palette/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const file = join(dist, url.pathname.slice(BASE.length) || 'index.html');
  if (!url.pathname.startsWith(BASE) || !file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5194, r));
const APP = `http://localhost:5194${BASE}`;
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const step = (page) => S(page, () => window.__palette.wizard ? window.__palette.wizard.steps[window.__palette.wizard.index].kind : null);
const pickNext = async (page, i = 0) => { await page.locator('.wz-card').nth(i).click(); await page.waitForTimeout(250); await btn(page, '下一步').click(); await page.waitForTimeout(150); };

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP);
  await page.waitForFunction(() => window.__palette?.ready === true);

  // WZ1: a work with colours exists; 從空白開始 keeps it and opens a fresh 4-bar work
  const oldKey = await S(page, async () => { const p = window.__palette; await p.newWork(); p.rename('舊的和聲'); p.selectSlotAt(0); await p.placeChip('dawn'); p.stop(); await p.saveNow(); return p.localKey; });
  await page.getByRole('button', { name: '帶我一步步做' }).click();
  await page.getByRole('button', { name: /從空白開始/ }).click();
  await page.waitForTimeout(300);
  const st1 = await S(page, () => ({ key: window.__palette.localKey, len: window.__palette.project.lengthTicks, regions: window.__palette.regions.length, step: window.__palette.wizard?.index }));
  const oldKept = await S(page, async (k) => (await window.__palette.listWorks()).some((w) => w.key === k && w.regionCount === 1), oldKey);
  check('WZ1', '從空白開始 opens a fresh 4-bar work; the previous work is kept untouched', st1.key !== oldKey && st1.len === 15360 && st1.regions === 0 && st1.step === 0 && oldKept);
  await page.screenshot({ path: join(out, 'wizard-1-feel.png') });

  // WZ2: tapping a card only previews; 下一步 commits it
  const before = await S(page, () => JSON.stringify(window.__palette.project));
  await page.locator('.wz-card').nth(0).click();
  await page.waitForTimeout(400);
  const prev = await S(page, () => ({ same: JSON.stringify(window.__palette.project), playing: window.__palette.playing, groove: window.__engine.grooveOn }));
  await btn(page, '下一步').click();
  const after = await S(page, () => ({ on: window.__palette.grooveCfg.on, bpm: window.__palette.project.tempoBpm, step: window.__palette.wizard.index }));
  check('WZ2', 'a card is heard (groove playing) without changing the work; 下一步 keeps it', prev.same === before && prev.playing && prev.groove && after.on && after.step === 1, JSON.stringify(after));

  // WZ3: 換一批 shows other options and clears the preview
  const n1 = await page.locator('.wz-card').allTextContents();
  await page.locator('.wz-card').nth(1).click();
  await btn(page, '換一批').click();
  const n2 = await page.locator('.wz-card').allTextContents();
  check('WZ3', '換一批 shows a different set; nothing stays previewed', n1.join() !== n2.join() && !(await S(page, () => !!window.__palette.candidate)));
  await pickNext(page, 0); // voice

  // WZ4: colour 1 — place your own chip by hand; 下一步 accepts that
  check('WZ4a', 'colour step selects its bar on the band and waits for a choice', (await step(page)) === 'colour' && await btn(page, '下一步').isDisabled() && await S(page, () => window.__palette.slot?.start === 0));
  await page.locator('.pchip-face').nth(5).click();
  await page.locator('.pchip.is-selected .pchip-act').first().click();
  await page.waitForTimeout(250);
  const enabled = !(await btn(page, '下一步').isDisabled());
  await btn(page, '下一步').click();
  check('WZ4', 'choosing a chip yourself from the library fills the bar; 下一步 goes on', enabled && (await S(page, () => window.__palette.regions.length)) === 1);
  await page.screenshot({ path: join(out, 'wizard-2-colour.png') });

  // WZ5: colour 2 by suggestion, then 上一步 restores exactly
  const atColour2 = await S(page, () => JSON.stringify(window.__palette.project));
  const sugNames = await page.locator('.wz-card').allTextContents();
  await pickNext(page, 1);
  const added = await S(page, () => window.__palette.regions.length);
  await btn(page, '上一步').click();
  const restored = await S(page, () => ({ p: JSON.stringify(window.__palette.project), i: window.__palette.wizard.index }));
  check('WZ5', '上一步 brings the work back to exactly how it was when the step began', added === 2 && restored.p === atColour2, `${sugNames.length} suggestions`);

  // WZ6: 跳過 adds nothing
  const pre = await S(page, () => window.__palette.regions.length);
  await btn(page, '跳過').click();
  check('WZ6', '跳過 moves on without adding anything', (await S(page, () => window.__palette.regions.length)) === pre && (await step(page)) === 'colour');

  // WZ7: sketch shortcut fills the rest and jumps to 調一格
  await btn(page, '上一步').click();
  await page.locator('.wz-short .wz-card').first().click();
  await page.waitForTimeout(300);
  await btn(page, '下一步').click();
  const sk = await S(page, () => ({ step: window.__palette.wizard.steps[window.__palette.wizard.index].kind, n: window.__palette.regions.length }));
  check('WZ7', 'a sketch shortcut fills the remaining bars at once and goes to 調一格', sk.step === 'shape' && sk.n === 4, JSON.stringify(sk));

  // WZ8: 調一格 follows the strip you tap on the band
  const firstTarget = await page.locator('.wz-card').first().textContent();
  await S(page, () => window.__palette.selectRegion(window.__palette.regions[3].id));
  await page.waitForTimeout(100);
  await page.locator('.wz-card').first().click();
  await page.waitForTimeout(200);
  const shapeOnly = await S(page, () => { const p = window.__palette; const a = p.project; const b = p.candidate.project; const ra = window.__palette.regions; const ids = new Set(ra.slice(0, 3).flatMap((r) => r.noteIds)); return JSON.stringify(a.notes.filter((n) => ids.has(n.id))) === JSON.stringify(b.notes.filter((n) => ids.has(n.id))); });
  check('WZ8', '調一格 works on the strip you tapped; the other strips are left alone', shapeOnly, firstTarget);
  await btn(page, '下一步').click();
  // play + ending
  await pickNext(page, 1);
  await pickNext(page, 0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, 'wizard-3-done.png') });
  const done = await S(page, async () => {
    const p = window.__palette; await p.saveNow();
    return { step: p.wizard.steps[p.wizard.index].kind, playing: p.playing, n: p.regions.length, perf: p.regions.filter((r) => r.upper.length).every((r) => r.perf === 'rain'), save: p.saveState, wmf: JSON.parse(await p.exportMerged().blob.text()) };
  });
  check('WZ9', 'the finished piece: all bars coloured, the chosen playing style, playing in a loop, saved, valid WMF', done.step === 'done' && done.n === 4 && done.perf && done.playing && done.save === 'saved' && validate(done.wmf));

  // WZ10: 同一段旋律，再做一個版本 — the finished harmony stays as version A
  const sigA = await S(page, () => window.__palette.regions.map((r) => r.upper.join(',')).join(' '));
  await page.getByRole('button', { name: /再做一個版本/ }).click();
  await page.waitForTimeout(300);
  const v = await S(page, () => { const p = window.__palette; return { step: p.wizard.steps[p.wizard.index].kind, n: p.regions.length, versions: p.versions?.list.length, active: p.versions?.active }; });
  const aKept = await S(page, () => { const p = window.__palette; p.switchVersion(0); const s = p.regions.map((r) => r.upper.join(',')).join(' '); p.switchVersion(1); return s; });
  check('WZ10', '再做一個版本 keeps the finished harmony as A and starts again on B from the first colour', v.step === 'colour' && v.n === 0 && v.versions === 2 && v.active === 1 && aKept === sigA, JSON.stringify(v));

  // WZ11: leave mid-way: everything stays, the free editor is back
  await pickNext(page, 0);
  const kept = await S(page, () => window.__palette.regions.length);
  await page.getByRole('button', { name: /離開/ }).click();
  const left = await S(page, () => ({ wiz: window.__palette.wizard, n: window.__palette.regions.length }));
  await S(page, () => window.__palette.selectRegion(window.__palette.regions[0].id));
  const mixerBack = await page.locator('.mixer').isVisible();
  check('WZ11', '離開 mid-way keeps what was chosen; the normal mixer is back for free editing', left.wiz === null && left.n === kept && mixerBack);

  // WZ12: 從我的旋律開始 without a melody → import → the wizard starts on that melody; the melody never changes
  await S(page, () => window.__palette.newWork());
  await page.getByRole('button', { name: '帶我一步步做' }).first().click();
  await page.getByRole('button', { name: /從我的旋律開始/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'melody-reference.wild.json', mimeType: 'application/json', buffer: Buffer.from(ref) });
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: '開成新作品' }).click();
  await page.waitForTimeout(400);
  const melStart = await step(page);
  for (let i = 0; i < 7 && (await step(page)) !== 'done'; i++) await pickNext(page, i % 2);
  const m = await S(page, () => ({ step: window.__palette.wizard?.steps[window.__palette.wizard.index].kind, notes: window.__palette.project.notes.filter((n) => n.trackId === 'lead' || n.trackId === 'reply'), n: window.__palette.regions.length }));
  check('WZ12', '從我的旋律開始: import first, then the wizard dresses that melody; every melody note is unchanged', melStart === 'feel' && m.step === 'done' && m.n === 2 && JSON.stringify(m.notes) === JSON.stringify(JSON.parse(ref).notes));
  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // WZ13: phone, taps only
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const mp = await mc.newPage();
  const em = [];
  mp.on('pageerror', (e) => em.push(String(e)));
  await mp.goto(APP);
  await mp.waitForFunction(() => window.__palette?.ready === true);
  await S(mp, () => window.__palette.newWork());
  await mp.getByRole('button', { name: '帶我一步步做' }).first().tap();
  await mp.getByRole('button', { name: /從空白開始/ }).tap();
  await mp.waitForTimeout(200);
  for (let i = 0; i < 4; i++) { await mp.locator('.wz-card').first().tap(); await mp.waitForTimeout(250); await mp.getByRole('button', { name: '下一步', exact: true }).tap(); await mp.waitForTimeout(150); }
  await mp.locator('.wizard-02').scrollIntoViewIfNeeded();
  await mp.screenshot({ path: join(out, 'wizard-4-phone.png') });
  const card = await mp.locator('.wz-card').first().boundingBox();
  const ph = await S(mp, () => ({ step: window.__palette.wizard.index, n: window.__palette.regions.length, w: document.documentElement.scrollWidth }));
  check('WZ13', 'phone: the flow works by tapping; big cards; no sideways scroll', ph.step === 4 && ph.n === 2 && card.height >= 60 && ph.w <= 390, `${Math.round(card.width)}×${Math.round(card.height)}`);
  check('RUN', 'no console errors (phone)', em.length === 0, em.slice(0, 2).join(' | '));
  await mc.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 600));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(out, 'wizard-report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
