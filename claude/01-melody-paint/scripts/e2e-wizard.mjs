/**
 * Guided mode (wizard) end-to-end on the BUILT app under a sub-path, in Google Chrome.
 *   npm run build && node scripts/e2e-wizard.mjs
 * Writes evaluation/phase-1.1/e2e/e2e-wizard-report.json and wizard screenshots.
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
for (const d of [join(out, 'screenshots'), join(out, 'e2e')]) mkdirSync(d, { recursive: true });
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(resolve(root, '../../docs/wild-composer-kit/contracts/wmf-melody-v0.1.schema.json'), 'utf8')));
const BASE = '/sub/melody-paint/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const file = join(dist, url.pathname.slice(BASE.length) || 'index.html');
  if (!url.pathname.startsWith(BASE) || !file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5184, r));
const URL_APP = `http://localhost:5184${BASE}`;
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_APP);
  await page.waitForFunction(() => window.__studio?.ready === true);

  // W1: starting from a work that has notes keeps that work and opens a new 4-bar one
  const oldKey = await S(page, async () => { const s = window.__studio; await s.newWork(); s.rename('舊的作品'); await s.rollDice(); s.acceptCandidate(); await s.saveNow(); return s.localKey; });
  await btn(page, '作品').click();
  await page.getByRole('button', { name: '用精靈一步步做一首' }).click();
  await page.locator('[data-entry="blank"]').click();
  await page.waitForTimeout(300);
  const started = await S(page, async () => { const s = window.__studio; return { wiz: s.wizard?.step, key: s.localKey, len: s.project.lengthTicks, notes: s.project.notes.length, mode: s.project.assistance.mode }; });
  check('W1', 'starting the wizard opens a fresh 4-bar work and keeps the previous work', started.wiz === 0 && started.key !== oldKey && started.len === 15360 && started.notes === 0 && started.mode === 'greenhouse', JSON.stringify(started));

  // step 1–3: pick by listening, then next
  for (const i of [1, 0, 0]) {
    await page.locator('.wizard-card').nth(i).click();
    await page.waitForTimeout(400);
    await btn(page, '下一步').click();
    await page.waitForTimeout(200);
  }
  const afterSound = await S(page, () => ({ step: window.__studio.wizard.step, groove: window.__studio.grooveCfg.on, bpm: window.__studio.project.tempoBpm }));
  check('W2', 'groove, colour and voice steps apply and advance', afterSound.step === 3 && afterSound.groove && afterSound.bpm === 86, JSON.stringify(afterSound));

  // W3: listening to a phrase does not commit it
  const before = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await page.locator('.wizard-card').nth(1).click();
  await page.waitForTimeout(500);
  const preview = await S(page, () => ({ cand: !!window.__studio.candidate, same: JSON.stringify(window.__studio.project.notes) }));
  check('W3', 'tapping a card only previews (translucent candidate, work unchanged)', preview.cand && preview.same === before);
  await page.screenshot({ path: join(out, 'screenshots/wizard-1-phrase.png') });

  // W4: 換一批 gives other options, nothing committed
  const names1 = await page.locator('.wizard-card').allTextContents();
  await btn(page, '換一批').click();
  await page.waitForTimeout(200);
  const names2 = await page.locator('.wizard-card').allTextContents();
  check('W4', '換一批 shows a different set and clears the preview', names1.join() !== names2.join() && !(await S(page, () => !!window.__studio.candidate)), `${names1.length} → ${names2.length} cards`);

  // W5: draw your own first phrase instead
  await page.getByRole('button', { name: /我自己畫一句/ }).click();
  const nextDisabled = await btn(page, '下一步').isDisabled();
  const box = await page.locator('canvas.overlay').boundingBox();
  await page.mouse.move(box.x + 30, box.y + box.height * 0.6); await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.35, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(150);
  const nextEnabled = !(await btn(page, '下一步').isDisabled());
  check('W5', '「我自己畫一句」: next waits until you have drawn in the first two bars', nextDisabled && nextEnabled);
  await btn(page, '下一步').click();
  await page.waitForTimeout(250);

  // W6: back restores the state exactly
  const atPhrase2 = await S(page, () => JSON.stringify(window.__studio.project));
  await page.locator('.wizard-card').first().click();
  await page.waitForTimeout(300);
  await btn(page, '下一步').click();
  await page.waitForTimeout(200);
  const advanced = await S(page, () => window.__studio.project.notes.length);
  await btn(page, '上一步').click();
  await page.waitForTimeout(200);
  const restored = await S(page, () => ({ step: window.__studio.wizard.step, notes: window.__studio.project.notes }));
  const atPhrase2Notes = JSON.parse(atPhrase2).notes;
  check('W6', '上一步 returns to the previous step with the work exactly as it was', restored.step === 4 && JSON.stringify(restored.notes) === JSON.stringify(atPhrase2Notes) && advanced > atPhrase2Notes.length, `step ${restored.step}`);

  // W7: skip commits nothing
  const pre = await S(page, () => window.__studio.project.notes.length);
  await btn(page, '跳過').click();
  await page.waitForTimeout(200);
  check('W7', '跳過 moves on without adding anything', (await S(page, () => window.__studio.project.notes.length)) === pre && (await S(page, () => window.__studio.wizard.step)) === 5);

  // finish: floor, sparkle, ending
  for (let i = 0; i < 3; i++) {
    await page.locator('.wizard-card').first().click();
    await page.waitForTimeout(350);
    await btn(page, '下一步').click();
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, 'screenshots/wizard-2-done.png') });
  const done = await S(page, async () => {
    const s = window.__studio; await s.saveNow();
    const p = s.project;
    return { step: s.wizard?.step, playing: s.playing, voices: p.tracks.length, notes: p.notes.length, inside: p.notes.every((n) => n.startTick + n.durationTicks <= p.lengthTicks), save: s.saveState, wmf: JSON.parse((await s.exportWildFile().blob.text())) };
  });
  check('W8', 'the finished piece: inside 4 bars, several voices, playing in a loop, saved, valid WMF', done.step === 8 && done.playing && done.voices >= 2 && done.inside && done.save === 'saved' && validate(done.wmf), `${done.notes} notes, ${done.voices} voices`);

  // W9: leaving keeps everything and returns to the normal editor
  await btn(page, '自己繼續改').click();
  const left = await S(page, () => ({ wiz: window.__studio.wizard, notes: window.__studio.project.notes.length }));
  const selbarOk = await page.locator('.rail').isVisible();
  check('W9', '「自己繼續改」 closes the wizard; the work and the editor stay as they are', left.wiz === null && left.notes === done.notes && selbarOk);
  // leaving mid-way
  await btn(page, '作品').click();
  await page.getByRole('button', { name: '用精靈一步步做一首' }).click();
  await page.locator('[data-entry="blank"]').click();
  await page.waitForTimeout(200);
  await page.locator('.wizard-card').first().click();
  await btn(page, '下一步').click();
  await page.getByRole('button', { name: /離開/ }).click();
  check('W9', '離開 mid-way closes the wizard and keeps what was chosen', (await S(page, () => window.__studio.wizard)) === null && (await S(page, () => window.__studio.grooveCfg.on)));
  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();

  // W10: phone, tap only
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const mp = await m.newPage();
  await mp.goto(URL_APP);
  await mp.waitForFunction(() => window.__studio?.ready === true);
  await S(mp, () => window.__studio.newWork());
  await mp.getByRole('button', { name: '帶我一步步做' }).tap();
  await mp.locator('[data-entry="blank"]').tap();
  await mp.waitForTimeout(200);
  for (let i = 0; i < 4; i++) { await mp.locator('.wizard-card').first().tap(); await mp.waitForTimeout(300); await mp.getByRole('button', { name: '下一步', exact: true }).tap(); await mp.waitForTimeout(200); }
  await mp.locator('.wizard').scrollIntoViewIfNeeded();
  await mp.screenshot({ path: join(out, 'screenshots/wizard-3-phone.png') });
  const card = await mp.locator('.wizard-card').first().boundingBox();
  const st = await S(mp, () => ({ step: window.__studio.wizard.step, notes: window.__studio.project.notes.length }));
  check('W10', 'phone: the whole flow works by tapping; cards are large touch targets', st.step === 4 && st.notes > 0 && card.height >= 60, `${Math.round(card.width)}×${Math.round(card.height)} px`);
  await m.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 500));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(out, 'e2e/e2e-wizard-report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
