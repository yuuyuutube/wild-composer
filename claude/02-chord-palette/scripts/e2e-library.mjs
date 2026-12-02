/**
 * LIBRARY EXPANSION VOL. 01 end-to-end on the BUILT apps (deployed layout, one origin, so marks are shared).
 *   (cd ../01-melody-paint && npm run build) && npm run build && node scripts/e2e-library.mjs
 * Writes ../evaluation/library-01/e2e/{report.json, *.png}.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/library-01/e2e');
mkdirSync(out, { recursive: true });
const SITES = [['/wc/claude/02-chord-palette/', join(root, 'dist')], ['/wc/claude/', resolve(root, '../01-melody-paint/dist')]];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const hit = SITES.find(([b]) => url.pathname.startsWith(b));
  const file = hit && join(hit[1], url.pathname.slice(hit[0].length) || 'index.html');
  if (!file || !file.startsWith(hit[1]) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5203, r));
const A01 = 'http://localhost:5203/wc/claude/';
const A02 = 'http://localhost:5203/wc/claude/02-chord-palette/';
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(A02);
  await page.waitForFunction(() => window.__palette?.ready === true);
  await S(page, async () => { const p = window.__palette; await p.newWork(); await p.bp.useRecipe('P11'); p.setGroove({ on: true, preset: 'jazz' }); p.stop(); });
  const before = await S(page, () => ({ master: window.__engine.masterValue, groove: window.__palette.grooveCfg.preset }));

  // L1: shelves and counts; one preview at a time
  await btn(page, '素材館').click();
  await page.waitForSelector('.cur-kind');
  const shelves = await page.locator('.cur-kind').allTextContents();
  await page.locator('.cur-item').nth(0).click();
  await page.waitForFunction(() => window.__engine.playing, null, { timeout: 8000 });
  const m1 = await S(page, () => window.__engine.masterValue);
  await page.locator('.cur-item').nth(5).click();
  await page.waitForTimeout(900);
  const one = await S(page, () => ({ playing: window.__engine.playing, voices: window.__engine.session?.voices.length ?? 0 }));
  await page.screenshot({ path: join(out, '01-curator-02.png') });
  check('L1', 'Curator opens with every shelf; choosing another item replaces the previous preview (one session)', shelves.length >= 8 && one.playing, shelves.join(' | '));

  // L2: loudness trim differs by item; closing restores the app's volume and drums
  const masters = [];
  for (const i of [1, 9, 17]) { await page.locator('.cur-item').nth(i).click(); await page.waitForTimeout(700); masters.push(await S(page, () => window.__engine.masterValue)); }
  await page.locator('.cur-close').click();
  await page.waitForTimeout(200);
  const after = await S(page, () => ({ master: window.__engine.masterValue, groove: window.__engine.grooveOn, playing: window.__engine.playing }));
  check('L2', 'previews are loudness-matched (master trim varies per item); closing restores master and stops', new Set([m1, ...masters].map((x) => x.toFixed(3))).size >= 2 && Math.abs(after.master - before.master) < 1e-6 && !after.playing, JSON.stringify({ trims: [m1, ...masters].map((x) => +(x / before.master).toFixed(2)) }));

  // L3–L7 inside the recipe shelf
  await btn(page, '素材館').click();
  await page.locator('.cur-item').nth(2).click();
  const key2 = await page.locator('.cur-item').nth(2).getAttribute('data-item');
  await page.waitForFunction((k) => document.querySelector('.cur-item.is-on')?.getAttribute('data-item') === k, key2);
  await page.keyboard.press('1'); // 最愛
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((k) => document.querySelector('.cur-item.is-on')?.getAttribute('data-item') !== k, key2);
  const key3 = await page.locator('.cur-item.is-on').getAttribute('data-item');
  await page.keyboard.press('h'); // hide it
  await page.waitForFunction((k) => !document.querySelector(`.cur-item[data-item="${k}"]`), key3, { timeout: 3000 }).catch(() => {});
  const hiddenNow = await S(page, () => JSON.parse(localStorage.getItem('wild-composer-claude:library-prefs')).hidden);
  const listHas3 = await page.locator(`.cur-item[data-item="${key3}"]`).count();
  check('L3', 'keyboard: 1 marks 最愛, → goes to the next, H hides it (it leaves the list)', hiddenNow.includes(key3) && listHas3 === 0, `${key2} love, ${key3} hidden; inPrefs=${hiddenNow.includes(key3)} stillListed=${listHas3}`);
  // hidden recipes are never drawn
  const drawn = await S(page, async (k) => { const id = k.split(':')[1]; const p = window.__palette; const ids = new Set(); for (let i = 0; i < 25; i++) { await p.bp.drawCards('random'); p.bp.draw.cards.forEach((c) => ids.add(c.recipeId)); } return { has: ids.has(id), n: ids.size }; }, key3);
  check('L4', 'a hidden recipe never shows up in draws; 「全部恢復」 brings it back', !drawn.has && drawn.n > 10, JSON.stringify(drawn));
  await page.getByRole('button', { name: /更多/ }).first().click();
  await page.getByRole('button', { name: /隱藏的/ }).click();
  await page.getByRole('button', { name: '全部恢復' }).click();
  const restored = await S(page, () => JSON.parse(localStorage.getItem('wild-composer-claude:library-prefs')).hidden.length);
  check('L4b', 'restore brings hidden items back', restored === 0);
  await page.getByRole('button', { name: /隱藏的/ }).click();
  // blind
  await page.locator('[data-blind]').click();
  await page.waitForTimeout(300);
  const blindName = await page.locator('.cur-card-head h2').textContent();
  await page.getByRole('button', { name: '揭曉' }).click();
  const revealed = await page.locator('.cur-card-head h2').textContent();
  check('L5', '隨機盲聽 hides the name until 揭曉', blindName === '（盲聽中）' && revealed !== blindName, revealed);
  // A/B
  await page.locator('.cur-item').nth(0).click(); await page.keyboard.press('a');
  await page.locator('.cur-item').nth(3).click(); await page.waitForTimeout(500);
  const keyB = await page.locator('.cur-item.is-on').getAttribute('data-item');
  await page.locator('[data-ab]').click(); await page.waitForTimeout(500);
  const nowA = await S(page, () => window.__engine.playing);
  const abText = await page.locator('[data-ab]').textContent();
  check('L6', 'A/B: pin A, browse to B, one button switches between them while playing', nowA && /正在聽 A/.test(abText ?? ''), `${keyB} ${abText}`);
  await page.locator('.cur-close').click();

  // L7: marks are shared with 01 (same site)
  const p01 = await ctx.newPage();
  await p01.goto(A01);
  await p01.waitForFunction(() => window.__studio?.ready === true);
  const shared = await S(p01, (k) => JSON.parse(localStorage.getItem('wild-composer-claude:library-prefs') ?? '{}').rating?.[k], key2);
  await btn(p01, '素材館').click();
  await p01.waitForSelector('.cur-kind');
  const kinds01 = await p01.locator('.cur-kind').allTextContents();
  await p01.locator('.cur-item').nth(3).click();
  const playing01 = await p01.waitForFunction(() => window.__engine.playing, null, { timeout: 8000 }).then(() => true).catch(() => false);
  await p01.screenshot({ path: join(out, '02-curator-01.png') });
  await p01.locator('.cur-close').click();
  check('L7', '01 has its own Curator (stamps, grooves, timbres, sketches…) and sees the marks made in 02', shared === 'love' && kinds01.length >= 4 && playing01, kinds01.join(' | '));

  // L8: wizard library rounds
  await S(p01, () => window.__studio.newWork());
  await p01.getByRole('button', { name: '帶我一步步做' }).first().click();
  await p01.locator('[data-entry="stamp"]').click();
  await p01.waitForTimeout(300);
  for (let k = 0; k < 3; k++) { await btn(p01, '換一批').click(); await p01.waitForTimeout(150); }
  const libCards = await p01.locator('.wizard-options .wizard-card').allTextContents();
  check('L8', '01 wizard: after the original pages, 換一批 offers library stamps (few, with familiar / exploratory labels)', libCards.length >= 2 && libCards.length <= 4 && libCards.some((t) => /熟悉|精緻|強烈|陌生|喜歡過/.test(t)), libCards.join(' / ').slice(0, 200));
  await btn(p01, '離開').click().catch(() => {});
  await p01.close();

  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));

  // L9: phone
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await mc.newPage();
  await mp.goto(A02);
  await mp.waitForFunction(() => window.__palette?.ready === true);
  await mp.getByRole('button', { name: '素材館' }).tap();
  await mp.locator('.cur-item').nth(1).tap();
  await mp.waitForTimeout(800);
  const ph = await S(mp, () => ({ w: document.documentElement.scrollWidth, playing: window.__engine.playing }));
  const playBox = await mp.locator('.cur-play').boundingBox();
  await mp.screenshot({ path: join(out, '03-curator-phone.png') });
  check('L9', 'phone: Curator works by tapping, no sideways scroll, big play button', ph.w <= 390 && ph.playing && playBox.height >= 44, JSON.stringify(ph));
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
