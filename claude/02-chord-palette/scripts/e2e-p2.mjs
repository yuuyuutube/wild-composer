/**
 * 02 Phase 2.1 P2 end-to-end on the BUILT 02, in Google Chrome: world mixing (whole work and a
 * selection), 我的世界, the private harmony DNA (log on/off, clear, export), 跳出舒適圈,
 * the database upgrade from version 2, and the phone layout.
 *   npm run build && node scripts/e2e-p2.mjs
 * Writes ../evaluation/02-chord-palette/phase-2.1/e2e-p2/report.json and screenshots.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/02-chord-palette/phase-2.1/e2e-p2');
mkdirSync(out, { recursive: true });
const DIST = join(root, 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/sub/chord-palette/')) { res.statusCode = 404; res.end(); return; }
  const file = join(DIST, url.pathname.slice('/sub/chord-palette/'.length) || 'index.html');
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5195, r));
const APP = 'http://localhost:5195/sub/chord-palette/';
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const S = (page, fn, arg) => page.evaluate(fn, arg);
const skel = (page, which = 'project') => S(page, (w) => { const p = w === 'candidate' ? window.__palette.candidate.project : window.__palette.project; const h = p.extensions['claude.wild-composer'].harmony; return h.regions.map((r) => `${r.start}+${r.dur}:${r.root}:${r.upper.join('.')}`).join(' '); }, which);
const melody = (page) => S(page, () => { const p = window.__palette.project; const h = p.extensions['claude.wild-composer'].harmony; return JSON.stringify(p.notes.filter((n) => n.trackId !== h.harmonyTrackId && n.trackId !== h.bassTrackId)); });
const dbCount = (page, store) => S(page, (st) => new Promise((res) => { const q = indexedDB.open('wild-composer-claude-02'); q.onsuccess = () => { const d = q.result; const r = d.transaction(st).objectStore(st).count(); r.onsuccess = () => { res(r.result); d.close(); }; }; }), store);
const confirmBtn = (page, name) => page.getByRole('dialog').last().getByRole('button', { name, exact: true });

try {
  // ── 6 first: a database written by the previous version (2) opens in version 3 with everything kept ──
  // records made by the real app (a work, a private swatch, a saved progression), then written into a v2 database
  const fc = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const fp = await fc.newPage();
  await fp.goto(APP);
  await fp.waitForFunction(() => window.__palette?.ready === true);
  const fixture = await S(fp, async () => {
    const p = window.__palette; await p.newWork(); await p.bp.useRecipe('P14'); p.stop();
    p.selectRegion(p.regions[0].id); await p.saveSwatch('舊的色票', '#88aacc', 'template'); await p.bp.collectRecipe('P11');
    await new Promise((r) => setTimeout(r, 1500));
    const d = await new Promise((res) => { const q = indexedDB.open('wild-composer-claude-02'); q.onsuccess = () => res(q.result); });
    const all = (st) => new Promise((res) => { const r = d.transaction(st).objectStore(st).getAll(); r.onsuccess = () => res(r.result); });
    const [works, swatches, progressions] = [await all('projects'), await all('swatches'), await all('progressions')];
    d.close();
    return { work: works[0], swatch: swatches[0], progression: progressions[0] };
  });
  await fc.close();
  const uc = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const up = await uc.newPage();
  await up.route(APP + 'blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
  await up.goto(APP + 'blank');
  await S(up, (fx) => new Promise((res, rej) => {
    const q = indexedDB.open('wild-composer-claude-02', 2);
    q.onupgradeneeded = () => { const d = q.result; d.createObjectStore('projects', { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt'); d.createObjectStore('swatches', { keyPath: 'id' }); d.createObjectStore('progressions', { keyPath: 'id' }); };
    q.onsuccess = () => { const d = q.result; const t = d.transaction(['projects', 'swatches', 'progressions'], 'readwrite'); t.objectStore('projects').put(fx.work); t.objectStore('swatches').put(fx.swatch); t.objectStore('progressions').put(fx.progression); t.oncomplete = () => { d.close(); res(); }; t.onerror = () => rej(t.error); };
    q.onerror = () => rej(q.error);
  }), fixture);
  await up.goto(APP);
  await up.waitForFunction(() => window.__palette?.ready === true);
  const upg = await S(up, async () => {
    const p = window.__palette; await p.bp.load(); await p.me.load();
    const d = await new Promise((res) => { const q = indexedDB.open('wild-composer-claude-02'); q.onsuccess = () => res(q.result); });
    const stores = [...d.objectStoreNames].sort(); const version = d.version; d.close();
    return { version, stores, saved: p.bp.saved.map((x) => x.name), privates: p.privates.length, worlds: p.me.worlds.length };
  });
  const upWorks = await dbCount(up, 'projects');
  check('P2-6', 'a version-2 database opens as version 3: works, private swatches and saved progressions are all kept; the two new stores start empty', upg.version === 3 && upg.stores.join() === 'dna,progressions,projects,swatches,worlds' && upWorks === 1 && upg.saved.includes(fixture.progression.name) && upg.privates === 1 && upg.worlds === 0, JSON.stringify({ ...upg, works: upWorks }));
  await uc.close();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP);
  await page.waitForFunction(() => window.__palette?.ready === true);
  await S(page, async () => { const p = window.__palette; await p.newWork(); await p.bp.useRecipe('P08'); p.stop(); });
  await page.waitForTimeout(200);

  // ── 1: mix parts from three worlds, preview, accept, undo ──
  const before = { skel: await skel(page), mel: await melody(page), proj: await S(page, () => JSON.stringify(window.__palette.project)) };
  await page.locator('[data-open-mixer]').click();
  const pickPart = async (part, world) => { await page.locator(`[data-part="${part}"] .wmix-pick`).click(); await page.locator(`[data-part="${part}"] [data-pick="${world}"]`).click(); await page.waitForTimeout(120); };
  await pickPart('sound', 'dream');
  await pickPart('playing', 'bar');
  await pickPart('drums', 'odd');
  const prev = await S(page, () => { const p = window.__palette; const c = p.candidate; return { kind: c?.kind, ref: c?.ref, label: c?.label, playing: p.playing, ext: c?.project.extensions['claude.wild-composer'].world }; });
  const untouched = (await S(page, () => JSON.stringify(window.__palette.project))) === before.proj;
  const candSkel = await skel(page, 'candidate');
  await page.screenshot({ path: join(out, '01-mixer.png') });
  await page.locator('[data-accept-mix]').click();
  await page.waitForTimeout(150);
  const after = await S(page, () => { const p = window.__palette; const h = p.project.extensions['claude.wild-composer']; return { world: h.world, perfs: [...new Set(h.harmony.regions.map((r) => r.perf))], groove: h.groove.on, cand: !!p.candidate }; });
  const skelAfter = await skel(page);
  const melAfter = await melody(page);
  await S(page, () => window.__palette.undo());
  const undone = (await S(page, () => JSON.stringify(window.__palette.project.extensions['claude.wild-composer'].harmony))) === JSON.stringify(JSON.parse(before.proj).extensions['claude.wild-composer'].harmony);
  check('P2-1', 'world mixer: 和聲的聲音 from one world, 彈法 from another, 鼓 from a third; previewed as a looping candidate without touching the work; 採用 keeps every chord and the melody; one 復原 returns', prev.kind === 'world' && prev.ref === 'mix' && prev.playing && untouched && candSkel === before.skel && after.world?.id === 'mix' && after.world.mix.sound === 'dream' && after.world.mix.playing === 'bar' && after.world.mix.drums === 'odd' && !after.cand && skelAfter === before.skel && melAfter === before.mel && undone, JSON.stringify({ label: prev.label, after }));
  await S(page, () => window.__palette.redo());

  // ── 2: only the selected strip ──
  await S(page, () => { const p = window.__palette; p.selectRegion(p.regions[1].id); });
  await page.locator('[data-open-mixer]').click().catch(() => {});
  if (!(await page.locator('[data-mixer]').count())) await S(page, () => window.__palette.me.openMixer());
  await pickPart('sound', 'velvet');
  await pickPart('playing', 'velvet');
  await page.getByRole('switch', { name: /只用在選取的格子/ }).click();
  await page.waitForTimeout(150);
  const loc = await S(page, () => { const p = window.__palette; const c = p.candidate; const sel = p.regions[1].id; const hb = p.project.extensions['claude.wild-composer'].harmony.regions; const hc = c.project.extensions['claude.wild-composer'].harmony.regions; return { ids: c.regionIds, sel, reason: c.reason, others: hc.filter((r) => r.id !== sel).every((r) => r.perf === hb.find((x) => x.id === r.id).perf), mine: hc.find((r) => r.id === sel).perf, soundSame: JSON.stringify(c.project.patches) === JSON.stringify(p.project.patches), soundOff: document.querySelector('[data-part="sound"] .wmix-pick').disabled }; });
  await page.screenshot({ path: join(out, '02-local.png') });
  check('P2-2', 'only the selected strip: 彈法 changes in that strip alone; the harmony sound stays and the preview says why (整首共用)', loc.ids.length === 1 && loc.ids[0] === loc.sel && loc.others && loc.soundSame && /整首共用/.test(loc.reason) && loc.soundOff, JSON.stringify(loc));
  await S(page, () => { const p = window.__palette; p.cancelCandidate(); p.selectRegion(null); p.me.closeMixer(); p.stop(); });

  // ── 3: save, reload, listen, rename, delete 我的世界 ──
  await page.locator('[data-open-mixer]').click();
  await pickPart('sound', 'bar');
  await pickPart('bassline', 'dream');
  await page.locator('[data-save-world]').click();
  await page.getByRole('textbox', { name: '給這個世界一個名字' }).fill('雨天的爵士');
  await page.getByRole('textbox', { name: '給這個世界一個名字' }).press('Enter');
  await page.waitForTimeout(200);
  const saved1 = await dbCount(page, 'worlds');
  await S(page, () => { window.__palette.cancelCandidate(); window.__palette.stop(); });
  await page.reload();
  await page.waitForFunction(() => window.__palette?.ready === true);
  await page.waitForSelector('[data-myworld]');
  const listed = await page.locator('[data-myworld]').first().innerText();
  await page.locator('[data-myworld]').first().getByRole('button', { name: /^聽/ }).click();
  await page.waitForTimeout(200);
  const tried = await S(page, () => ({ ref: window.__palette.candidate?.ref, mix: window.__palette.me.mix }));
  await page.locator('[data-myworld]').first().getByRole('button', { name: '改名' }).click();
  await page.getByRole('textbox', { name: '世界名稱' }).fill('雨天');
  await page.getByRole('textbox', { name: '世界名稱' }).press('Enter');
  await page.waitForTimeout(150);
  const renamed = await S(page, () => window.__palette.me.worlds[0]?.name);
  await page.screenshot({ path: join(out, '03-my-worlds.png') });
  await page.locator('[data-myworld]').first().getByRole('button', { name: /^刪除/ }).click();
  await confirmBtn(page, '刪除').click();
  await page.waitForTimeout(200);
  const gone = await dbCount(page, 'worlds');
  check('P2-3', '存成我的世界 → it survives a reload, plays as a preview, can be renamed, and is deleted only after a confirm', saved1 === 1 && /雨天的爵士/.test(listed) && tried.ref === 'mix' && tried.mix.sound === 'bar' && tried.mix.bassline === 'dream' && renamed === '雨天' && gone === 0, JSON.stringify({ saved1, listed, tried, renamed, gone }));
  await S(page, () => { window.__palette.cancelCandidate(); window.__palette.me.closeMixer(); window.__palette.stop(); });

  // ── 4: the harmony DNA ──
  await S(page, async () => { const p = window.__palette; await p.bp.collectRecipe('P11'); await p.bp.collectRecipe('P05'); });
  await page.locator('[data-lefttab="mine"]').click();
  await page.locator('[data-open-dna]').click();
  await page.waitForSelector('[data-dna-meta]');
  await page.waitForTimeout(200);
  const d1 = await S(page, () => { const r = window.__palette.me.report; const q = r.sections.find((s) => s.id === 'quality'); return { counts: r.counts, quality: { total: q.total, enough: q.enough, sum: q.rows.reduce((a, x) => a + x.count, 0) + (q.unknown?.count ?? 0) }, exploring: document.querySelectorAll('[data-exploring]').length, meta: document.querySelector('[data-dna-meta]').textContent, rowsText: [...document.querySelectorAll('.dna-count')].map((e) => e.textContent).slice(0, 3), pct: /%/.test(document.querySelector('[data-dna-dialog]').textContent) }; });
  await page.screenshot({ path: join(out, '04-dna.png') });
  check('P2-4a', '和聲基因 counts only what was kept (2 saved, the works, accepted actions), every number shows its denominator, sections below the minimum say 還在探索, no percentages', d1.counts.saved === 2 && d1.counts.works >= 1 && d1.counts.events >= 2 && d1.quality.sum === d1.quality.total && d1.exploring > 0 && d1.rowsText.every((t) => / \/ \d+/.test(t)) && !d1.pct, JSON.stringify(d1));
  // log off: an accepted world is not recorded
  const ev0 = await dbCount(page, 'dna');
  await page.getByRole('switch', { name: /記錄採用的操作/ }).click();
  await S(page, async () => { const p = window.__palette; p.me.closeDna(); await p.ex.previewWorld('velvet'); p.acceptCandidate(); p.stop(); });
  await page.waitForTimeout(150);
  const evOff = await dbCount(page, 'dna');
  await S(page, async () => { const p = window.__palette; p.me.setLogging(true); await p.ex.previewWorld('bar'); p.acceptCandidate(); await p.ex.previewWorld('dream'); p.cancelCandidate(); p.stop(); });
  await page.waitForTimeout(150);
  const evOn = await dbCount(page, 'dna');
  const lastEv = await S(page, () => new Promise((res) => { const q = indexedDB.open('wild-composer-claude-02'); q.onsuccess = () => { const r = q.result.transaction('dna').objectStore('dna').getAll(); r.onsuccess = () => res(r.result.sort((a, b) => a.at - b.at).pop()); }; }));
  check('P2-4b', 'the log is optional: switched off, an accepted world is not recorded; switched on, only 採用 is recorded (a preview that is cancelled is not)', evOff === ev0 && evOn === ev0 + 1 && lastEv.ref === 'world:bar' && lastEv.kind === 'world', JSON.stringify({ ev0, evOff, evOn, lastEv }));
  // export, then clear (with a confirm)
  await page.locator('[data-open-dna]').click();
  await page.waitForSelector('[data-dna-meta]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-dna-export]').click()]);
  const file = await dl.path();
  const exp = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(join(out, 'harmony-dna.json'), JSON.stringify(exp, null, 2));
  await page.locator('[data-dna-clear]').click();
  await confirmBtn(page, '清除').click();
  await page.waitForTimeout(300);
  const evCleared = await dbCount(page, 'dna');
  const keptAfterClear = await S(page, () => ({ saved: window.__palette.me.report.counts.saved, events: window.__palette.me.report.counts.events }));
  check('P2-4c', '匯出 gives a readable JSON (counts + the log, nothing else); 清除採用紀錄 asks first, empties only the log, the collection is untouched', dl.suggestedFilename() === 'harmony-dna.json' && exp.format === 'claude.wild-composer.harmony-dna' && exp.version === 1 && Array.isArray(exp.report.sections) && exp.events.length === evOn && evCleared === 0 && keptAfterClear.saved === 2 && keptAfterClear.events === 0, JSON.stringify({ name: dl.suggestedFilename(), events: exp.events.length, evCleared, keptAfterClear }));

  // ── 5: 跳出舒適圈 ──
  const z1 = await S(page, () => window.__palette.me.zone.map((z) => z.recipeId));
  const styles = await S(page, (ids) => ids.map((id) => window.__palette.bp.list().find((r) => r.id === id)?.style), z1);
  await page.locator('[data-zone-reroll]').click();
  const z2 = await S(page, () => window.__palette.me.zone.map((z) => z.recipeId));
  await page.locator('[data-zone-card] .rplay').first().click();
  await page.waitForTimeout(250);
  const zp = await S(page, () => window.__palette.previewing);
  await page.screenshot({ path: join(out, '05-comfort-zone.png') });
  const projBeforeUse = await S(page, () => JSON.stringify(window.__palette.project));
  await page.locator('[data-zone-card] [data-use]').first().click();
  await page.waitForTimeout(250);
  const zu = await S(page, () => ({ dna: window.__palette.me.dnaOpen, ask: !!window.__palette.bp.ask, same: true }));
  const untouchedByUse = (await S(page, () => JSON.stringify(window.__palette.project))) === projBeforeUse;
  await page.keyboard.press('Escape');
  await S(page, () => { window.__palette.bp.cancelAsk(); window.__palette.stop(); });
  await S(page, () => window.__palette.me.randomZone());
  const zr = await S(page, () => window.__palette.me.zone.map((z) => z.random));
  check('P2-5', '跳出舒適圈: three recipes from three different styles; 換三張 gives another three; a card plays; 用這組 closes the DNA and asks how to put it in (nothing is written yet); 完全隨機 draws from everything', z1.length === 3 && new Set(styles).size === 3 && z2.join() !== z1.join() && zp && !zu.dna && zu.ask && untouchedByUse && zr.length === 3 && zr.every(Boolean), JSON.stringify({ z1, styles, z2, zp, zu }));

  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ── 7: phone ──
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await mc.newPage();
  const em = [];
  mp.on('pageerror', (e) => em.push(String(e)));
  await mp.goto(APP);
  await mp.waitForFunction(() => window.__palette?.ready === true);
  await S(mp, async () => { const p = window.__palette; await p.newWork(); await p.bp.useRecipe('P11'); p.stop(); });
  await mp.getByRole('button', { name: '靈感' }).tap();
  await mp.locator('[data-open-mixer]').scrollIntoViewIfNeeded();
  await mp.locator('[data-open-mixer]').tap();
  await mp.locator('[data-part="playing"] .wmix-pick').tap();
  await mp.locator('[data-part="playing"] [data-pick="dream"]').tap();
  await mp.waitForTimeout(200);
  const pickBox = await mp.locator('[data-part="sound"] .wmix-pick').boundingBox();
  const acc = await mp.locator('[data-accept-mix]').boundingBox();
  const phone1 = await S(mp, () => ({ cand: window.__palette.candidate?.ref, w: document.documentElement.scrollWidth }));
  await mp.locator('[data-mixer]').scrollIntoViewIfNeeded();
  await mp.screenshot({ path: join(out, '06-phone-mixer.png') });
  await mp.locator('[data-accept-mix]').tap();
  await mp.getByRole('button', { name: '素材', exact: true }).tap();
  await mp.locator('[data-lefttab="mine"]').tap();
  await mp.locator('[data-open-dna]').tap();
  await mp.waitForSelector('[data-dna-meta]');
  await mp.waitForTimeout(200);
  const phone2 = await S(mp, () => { const d = document.querySelector('[data-dna-dialog]').closest('.dialog'); return { w: document.documentElement.scrollWidth, dw: d.getBoundingClientRect().width, inner: d.scrollWidth <= d.clientWidth + 1 }; });
  await mp.screenshot({ path: join(out, '07-phone-dna.png') });
  check('P2-7', 'phone: the mixer and the DNA work by tapping; choosers ≥ 36 px tall; no sideways scroll', phone1.cand === 'mix' && pickBox.height >= 36 && acc.height >= 30 && phone1.w <= 390 && phone2.w <= 390 && phone2.inner, JSON.stringify({ phone1, phone2, pick: Math.round(pickBox.height), accept: Math.round(acc.height) }));
  check('RUN', 'no console errors (phone)', em.length === 0, em.slice(0, 2).join(' | '));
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
