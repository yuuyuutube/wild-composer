/**
 * 導覽 (01, 02, 04) end-to-end on the BUILT apps, in Google Chrome, served like the live site
 * (/claude/01-melody-paint/, /claude/02-chord-palette/, /claude/04-music-collage/ on one origin).
 *   (cd ../01-melody-paint && npm run build) && (cd ../02-chord-palette && npm run build) && (cd ../04-music-collage && npm run build)
 *   node scripts/e2e-tour.mjs
 * Writes ../evaluation/tour/report.json and a screenshot of every step (desktop and phone).
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const claude = resolve(root, '..');
const out = resolve(claude, 'evaluation/tour');
mkdirSync(out, { recursive: true });
const SITES = {
  '/claude/01-melody-paint/': join(claude, '01-melody-paint/dist'),
  '/claude/02-chord-palette/': join(claude, '02-chord-palette/dist'),
  '/claude/04-music-collage/': join(claude, '04-music-collage/dist'),
  '/claude/03-rhythm-stamp/': join(claude, '03-rhythm-stamp/dist'),
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const base = Object.keys(SITES).find((b) => url.pathname.startsWith(b));
  const dir = base && SITES[base];
  const file = dir && join(dir, url.pathname.slice(base.length) || 'index.html');
  if (!file || !file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5188, r));
const ORIGIN = 'http://localhost:5188';
const UNITS = [
  { id: '01', path: '/claude/01-melody-paint/', ready: () => window.__studio?.ready === true, work: () => JSON.stringify(window.__studio?.project?.notes ?? null) },
  { id: '02', path: '/claude/02-chord-palette/', ready: () => window.__palette?.ready === true, work: () => JSON.stringify(window.__palette.project) },
  { id: '04', path: '/claude/04-music-collage/', ready: () => !!window.__collage && !!document.querySelector('.mc-top'), work: () => JSON.stringify(window.__collage.song) },
  // 03 opens on its start page; the tour lives in the studio (where the pads are): open a blank work first
  { id: '03', path: '/claude/03-rhythm-stamp/', ready: () => window.__rstore?.ready === true, setup: async () => { const s = window.__rstore; if (s.view !== 'studio') await s.startBlank(2); }, work: () => JSON.stringify(window.__rstore.work.patterns.map((p) => p.hits)) },
];
const setup = async (page, u) => { if (u.setup) { await page.evaluate(u.setup); await page.waitForTimeout(300); } };
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

/** What the tour shows right now: step, lit box, the element the step points at, the dialog. */
const state = (page) => page.evaluate(() => {
  const t = document.querySelector('.tour');
  if (!t) return null;
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
  const light = r(document.querySelector('.tour-light'));
  const dlg = r(document.querySelector('.tour-dialog'));
  return { step: t.getAttribute('data-tour-step'), light, dlg, lens: document.querySelector('.tour-lens')?.textContent, title: document.querySelector('.tour-title')?.textContent, count: document.querySelector('.tour-count')?.textContent, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth };
});
const overlap = (a, b) => !!a && !!b && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
const inside = (a, vw, vh) => !!a && a.x >= 0 && a.y >= 0 && a.x + a.w <= vw + 0.5 && a.y + a.h <= vh + 0.5;

try {
  // ── desktop: one browser profile for all three (same site, like the live one) ──
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  for (const u of UNITS) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${u.id}: ${e}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${u.id}: ${m.text()}`); });
    await page.goto(ORIGIN + u.path);
    await page.waitForFunction(u.ready);
    await setup(page, u);
    await page.waitForTimeout(400);
    const ownStart = await page.locator('.scrim').count();
    if (ownStart) await page.getByRole('button', { name: '先不要' }).click();
    const first = await page.evaluate(() => ({ invite: !!document.querySelector('[data-tour-invite]'), dot: !!document.querySelector('[aria-label="導覽"].has-dot'), open: !!document.querySelector('.tour') }));
    check(`${u.id}-1`, `${u.id}: first visit shows the invitation and a dot on 導覽; the tour does not open by itself`, first.invite && first.dot && !first.open, JSON.stringify(first));
    await page.screenshot({ path: join(out, `${u.id}-0-invite.png`) });

    const ownStartOk = true;
    const before = await page.evaluate(u.work);
    await page.locator('.tour-invite-go').click();
    await page.waitForSelector('.tour-dialog');
    const steps = [];
    for (let k = 0; k < 8; k++) {
      await page.waitForTimeout(450);
      const st = await state(page);
      if (!st) break;
      const target = await page.evaluate(() => { const l = document.querySelector('.tour-light'); if (!l) return null; const b = l.getBoundingClientRect(); const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return el ? (el.className?.baseVal ?? el.className ?? el.tagName) : null; });
      const outsideHit = await page.evaluate(() => { const el = document.elementFromPoint(4, innerHeight / 2); return el?.className ?? ''; });
      steps.push({ ...st, outsideHit, target });
      await page.screenshot({ path: join(out, `${u.id}-${k + 1}-${st.step}.png`) });
      // try it, when the step offers it (previews only)
      const tryBtn = page.locator('[data-tour-try]');
      if (await tryBtn.count()) { await tryBtn.click(); await page.waitForTimeout(500); steps[steps.length - 1].tried = true; }
      const next = page.locator('[data-tour-next]');
      const label = await next.innerText();
      steps[steps.length - 1].next = label;
      await next.click();
      if (label === '開始玩') break;
    }
    await page.waitForTimeout(200);
    const after = await page.evaluate(u.work);
    const big = (x) => x.light.w * x.light.h > x.vw * x.vh * 0.45;
    const lit = steps.filter((x) => x.light && x.light.w > 20 && x.light.h > 20);
    check(`${u.id}-2`, `${u.id}: five steps — 這裡能做出什麼、核心能力、會練到什麼、下一站、從這裡開始; each lights a real element and the dialog sits beside it, inside the screen`,
      steps.length === 5 && steps.map((x) => x.lens).join() === '這裡能做出什麼,核心能力,會練到什麼,下一站,從這裡開始' && lit.length >= 4 && lit.every((x) => (!overlap(x.light, x.dlg) || big(x)) && inside(x.dlg, x.vw, x.vh)) && steps.every((x) => /tour-block/.test(x.outsideHit) || !x.light) && steps.at(-1).next === '開始玩',
      JSON.stringify(steps.map((x) => ({ s: x.step, lit: x.light ? `${Math.round(x.light.w)}×${Math.round(x.light.h)}` : null, beside: x.light ? !overlap(x.light, x.dlg) : null, out: String(x.outsideHit).slice(0, 20), tried: !!x.tried }))));
    // 01's 「給我一筆靈感」 leaves a preview candidate: still a preview, the work itself is unchanged
    await page.evaluate(() => { window.__studio?.cancelCandidate?.(); window.__palette?.cancelCandidate?.(); window.__collage?.cancelCandidate?.(); window.__rstore?.cancelCandidate?.(); window.__rstore?.stop?.(); window.__studio?.stop?.(); window.__palette?.stop?.(); window.__collage?.stop?.(); });
    const afterCancel = await page.evaluate(u.work);
    check(`${u.id}-3`, `${u.id}: 「試一下」 only previews — the work is the same after the tour`, before === afterCancel && ownStartOk, before === after ? 'unchanged' : 'a preview was still open, cancelled');

    // reopen from 導覽, keyboard, Esc; after a reload the invitation stays away
    await page.reload();
    await page.waitForFunction(u.ready);
    await setup(page, u);
    await page.waitForTimeout(300);
    const again = await page.evaluate(() => ({ invite: !!document.querySelector('[data-tour-invite]'), dot: !!document.querySelector('[aria-label="導覽"].has-dot') }));
    await page.locator('[aria-label="導覽"]').click();
    await page.waitForSelector('.tour-dialog');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    const s2 = (await state(page))?.count;
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(250);
    const s1 = (await state(page))?.count;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const closed = !(await page.locator('.tour').count());
    check(`${u.id}-4`, `${u.id}: seen is remembered (no invitation or dot after reload); 導覽 reopens at step 1; → / ← move, Esc leaves`, !again.invite && !again.dot && s2 === '2 / 5' && s1 === '1 / 5' && closed, JSON.stringify({ again, s2, s1, closed }));
    await page.close();
  }
  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // ── dismissing the invitation ──
  const dc = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const dp = await dc.newPage();
  await dp.goto(ORIGIN + UNITS[1].path);
  await dp.waitForFunction(UNITS[1].ready);
  await dp.locator('.tour-invite-x').click();
  await dp.reload();
  await dp.waitForFunction(UNITS[1].ready);
  await dp.waitForTimeout(300);
  const dis = await dp.evaluate(() => ({ invite: !!document.querySelector('[data-tour-invite]'), open: !!document.querySelector('.tour') }));
  await dp.goto(ORIGIN + UNITS[2].path);
  await dp.waitForFunction(UNITS[2].ready);
  await dp.waitForTimeout(300);
  const other = await dp.evaluate(() => !!document.querySelector('[data-tour-invite]'));
  check('D', '「不用了」 hides the invitation for good on that tool only (04 still invites); nothing opens', !dis.invite && !dis.open && other, JSON.stringify({ dis, other }));
  await dc.close();

  // ── phone ──
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const em = [];
  for (const u of UNITS) {
    const mp = await mc.newPage();
    mp.on('pageerror', (e) => em.push(`${u.id}: ${e}`));
    await mp.goto(ORIGIN + u.path);
    await mp.waitForFunction(u.ready);
    await setup(mp, u);
    await mp.waitForTimeout(400);
    if (await mp.locator('.scrim').count()) await mp.getByRole('button', { name: '先不要' }).tap();
    const head = await mp.evaluate(() => ({ inviteShown: (() => { const el = document.querySelector('[data-tour-invite]'); return !!el && getComputedStyle(el).display !== 'none'; })(), dot: !!document.querySelector('[aria-label="導覽"].has-dot') }));
    await mp.locator('[aria-label="導覽"]').tap();
    await mp.waitForSelector('.tour-dialog');
    const steps = [];
    for (let k = 0; k < 8; k++) {
      await mp.waitForTimeout(600);
      const st = await state(mp);
      if (!st) break;
      steps.push(st);
      await mp.screenshot({ path: join(out, `${u.id}-phone-${k + 1}-${st.step}.png`) });
      const next = mp.locator('[data-tour-next]');
      const nb = await next.boundingBox();
      steps[steps.length - 1].nextH = Math.round(nb.height);
      const label = await next.innerText();
      await next.tap();
      if (label === '開始玩') break;
    }
    const lit = steps.filter((x) => x.light && x.light.w > 20 && x.light.h > 20);
    check(`${u.id}-P`, `${u.id} phone: the invitation folds into a dot; every step is a sheet inside the screen that does not cover the lit part; the right phone tab is shown; buttons ≥ 40 px; no sideways scroll`,
      !head.inviteShown && head.dot && steps.length === 5 && lit.length >= 4 && steps.every((x) => inside(x.dlg, x.vw, x.vh) && x.sw <= 390 && x.nextH >= 40) && lit.every((x) => !overlap(x.light, x.dlg) || x.light.h > x.vh * 0.5),
      JSON.stringify(steps.map((x) => ({ s: x.step, lit: !!x.light, box: x.light ? `${Math.round(x.light.y)}+${Math.round(x.light.h)}` : null, clear: x.light ? !overlap(x.light, x.dlg) : null, sheet: x.dlg ? `${Math.round(x.dlg.y)}+${Math.round(x.dlg.h)}` : null }))));
    await mp.close();
  }
  check('RUN', 'no console errors (phone)', em.length === 0, em.slice(0, 3).join(' | '));
  await mc.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 800));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(out, 'report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
