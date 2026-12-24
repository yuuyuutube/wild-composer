// End-to-end checks in a real browser (Chrome, fresh profile = isolated test data).
// Usage: node scripts/e2e.mjs <base-url> <out-dir>
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5230/';
const out = process.argv[3] ?? 'e2e-out';
mkdirSync(`${out}/downloads`, { recursive: true });
mkdirSync(`${out}/shots`, { recursive: true });
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const newPage = async (opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true, ...opts });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  return { ctx, page };
};
/** The open work as saved: waits for the autosave, then reads IndexedDB. */
const work = async (page) => {
  await page.waitForTimeout(350);
  await page.waitForFunction(() => !document.querySelector('.save.saving'), null, { timeout: 5000 }).catch(() => undefined);
  return page.evaluate(async () => {
    const id = location.hash.split('/')[2];
    const all = await window.__lite.listWorks();
    return all.find((w) => w.id === id);
  });
};
const cards = (page) => page.locator('[data-testid=card]');
const materialsShown = (page) => cards(page).evaluateAll((els) => els.map((e) => e.dataset.material));
const waitState = (page, state, ms = 30000) => page.waitForFunction((s) => window.__litePlayer.snap.state === s, state, { timeout: ms });

// ── 1. every public scene from zero, through the six steps, to a playing finished piece ──
for (const gid of ['jazz', 'fest', 'isekai']) {
  const { ctx, page } = await newPage();
  await page.goto(base + '#/');
  await page.click('[data-testid=start]');
  await page.click(`[data-testid=go-${gid}]`);
  await page.waitForURL(/#\/w\/.+\/step\/1/);
  for (let n = 1; n <= 6; n++) {
    await page.waitForSelector('[data-testid=card]');
    // preview the second card; it must play (loading → playing) and not be adopted yet
    await cards(page).nth(1).locator('[data-testid=preview]').click();
    await waitState(page, 'playing');
    const before = await work(page);
    const stepId = ['harmony', 'rhythm', 'melodyA', 'melodyB', 'arrange', 'ending'][n - 1];
    if (n === 1) ok(`${gid}: 試聽不會採用`, !before?.chosen?.[stepId]);
    await page.click('[data-testid=choose]');
  }
  await page.waitForURL(/\/done$/);
  await page.click('[data-testid=play-song]');
  await waitState(page, 'playing', 40000);
  await page.waitForTimeout(1500);
  const t = await page.locator('[data-testid=time-pos]').textContent();
  const len = await page.locator('[data-testid=time-len]').textContent();
  ok(`${gid}: 完成並播放整首`, /^\d\d:\d\d$/.test(t) && /^\d\d:\d\d$/.test(len) && t !== '00:00', `${t} / ${len}`);
  // stop vs natural end
  await page.click('[data-testid=play-song]');
  const st = await page.locator('[data-testid=play-status]').textContent();
  ok(`${gid}: 停止顯示為「已停止」`, st === '已停止', st);
  // the rendered song: finite, not silent, under full scale
  const s = await page.evaluate(async () => {
    const id = location.hash.split('/')[2];
    const w = (await window.__lite.listWorks()).find((x) => x.id === id);
    const r = window.__lite.songRequest(w);
    const buf = await window.__litePlayer.buffer(r.key, r.make);
    return { ...window.__lite.stats(buf), pre: window.__lite.renderInfo(buf).prePeak };
  });
  ok(`${gid}: 整首聲音有效（無 NaN、不靜音、不破音）`, s.nonFinite === 0 && s.rms > 0.02 && s.peak <= 0.98, `peak ${s.peak.toFixed(3)} (pre ${s.pre.toFixed(3)}) rms ${s.rms.toFixed(3)} ${s.seconds.toFixed(1)}s`);
  ok(`${gid}: 沒有頁面錯誤`, page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── 2. redraw: first round + two redraws show all 9; never the same three; keep ──
{
  const { ctx, page } = await newPage();
  await page.goto(base + '#/new');
  await page.click('[data-testid=go-fest]');
  await page.waitForSelector('[data-testid=card]');
  const seen = new Set();
  const rounds = [];
  for (let i = 0; i < 3; i++) {
    const m = await materialsShown(page);
    m.forEach((x) => seen.add(x));
    rounds.push(m.slice().sort().join(','));
    await page.click('[data-testid=redraw]');
    await page.waitForTimeout(80);
  }
  ok('重新抽選：三輪看到全部 9 種', seen.size === 9, [...seen].join(' '));
  let same = 0;
  let prev = rounds[2];
  for (let i = 0; i < 12; i++) {
    const m = (await materialsShown(page)).slice().sort().join(',');
    if (m === prev) same++;
    prev = m;
    await page.click('[data-testid=redraw]');
    await page.waitForTimeout(50);
  }
  ok('重新抽選：連續 12 次不會出現同樣三張', same === 0);
  // keep two cards with their real music
  const k0 = await cards(page).nth(0).getAttribute('data-material');
  const k1 = await cards(page).nth(2).getAttribute('data-material');
  await cards(page).nth(0).locator('.check').click();
  await cards(page).nth(2).locator('.check').click();
  const w0 = await work(page);
  const keptIds = w0.decks.harmony.kept.slice();
  const keptMusic = JSON.stringify(w0.decks.harmony.shown.filter((c) => keptIds.includes(c.id)).map((c) => c.pick.comp));
  await page.click('[data-testid=redraw]');
  await page.waitForTimeout(400);
  const m2 = await materialsShown(page);
  const w1 = await work(page);
  const keptMusic2 = JSON.stringify(w1.decks.harmony.shown.filter((c) => keptIds.includes(c.id)).map((c) => c.pick.comp));
  ok('保留：重新抽選後保留的兩張還在，音樂完全相同', m2.includes(k0) && m2.includes(k1) && keptMusic === keptMusic2 && keptIds.length === 2);
  // a third keep is refused
  const third = cards(page).filter({ hasNot: page.locator('.check.on') }).first();
  await third.locator('.check').click();
  const w2 = await work(page);
  ok('保留：最多兩張', w2.decks.harmony.kept.length === 2);

  // ── 3. rapid switching: only the latest request sounds ──
  for (let i = 0; i < 6; i++) await cards(page).nth(i % 3).locator('[data-testid=preview]').click({ delay: 0 });
  await waitState(page, 'playing');
  const snap = await page.evaluate(() => ({ owner: window.__litePlayer.snap.owner, n: window.__litePlayer.sounding }));
  const lastId = await page.evaluate(() => null);
  const lastCard = await cards(page).nth(5 % 3).getAttribute('data-material');
  const w3 = await work(page);
  const lastCandidate = w3.decks.harmony.shown[2].id;
  ok('快速切換：只播最後點的那張，不重疊', snap.n === 1 && snap.owner === `card:${lastCandidate}`, `${snap.owner} ${lastCard} ${lastId ?? ''}`);
  // sample the sounding count while clicking quickly
  const maxSounding = await page.evaluate(async () => {
    let max = 0;
    const id = setInterval(() => { max = Math.max(max, window.__litePlayer.sounding); }, 5);
    const btns = [...document.querySelectorAll('[data-testid=preview]')];
    for (let i = 0; i < 9; i++) { btns[i % 3].click(); await new Promise((r) => setTimeout(r, 40)); }
    await new Promise((r) => setTimeout(r, 1500));
    clearInterval(id);
    return max;
  });
  ok('快速切換：同時發聲的來源最多 1 個', maxSounding <= 1, `max ${maxSounding}`);
  await page.evaluate(() => window.__litePlayer.stop());

  // ── 4. dependencies: reach step 4, go back, change the accompaniment ──
  await cards(page).nth(0).locator('[data-testid=preview]').click();
  await page.click('[data-testid=choose]');           // 1 harmony
  for (let n = 2; n <= 3; n++) { await page.waitForSelector('[data-testid=card]'); await cards(page).nth(0).locator('[data-testid=preview]').click(); await page.click('[data-testid=choose]'); }
  await page.waitForURL(/step\/4/);
  const before = await work(page);
  // re-confirm the same accompaniment: nothing later changes
  await page.goto(page.url().replace(/step\/4/, 'step/1'));
  await page.waitForSelector('[data-testid=card].sel', { timeout: 5000 }).catch(() => undefined);
  const selNow = await page.locator('[data-testid=card].sel').count();
  if (selNow === 0) {
    // the chosen card may not be among the cards shown: find it
  }
  await page.click('[data-testid=choose]');
  await page.waitForURL(/step\/2/);
  const same1 = await work(page);
  ok('同一張再確認：後面的步驟不會被清掉', JSON.stringify(same1.picks.melodyA) === JSON.stringify(before.picks.melodyA) && !!same1.picks.rhythm);
  // now choose a different accompaniment
  await page.goto(page.url().replace(/step\/2/, 'step/1'));
  await page.waitForSelector('[data-testid=card]');
  const cur = before.chosen.harmony;
  const idx = (await work(page)).decks.harmony.shown.findIndex((c) => c.id !== cur);
  await cards(page).nth(idx).locator('[data-testid=preview]').click();
  await page.click('[data-testid=choose]');
  await page.waitForURL(/step\/2/);
  const after = await work(page);
  const melOk = after.picks.melodyA && after.picks.melodyA.materialId === before.picks.melodyA.materialId
    && JSON.stringify(after.picks.melodyA.notes) !== JSON.stringify(before.picks.melodyA.notes)
    && after.decks.melodyA.basis === after.chosen.harmony;
  ok('換伴奏：主旋律保留同一個設計，照新和弦重寫', !!melOk);
  // step 3 cards now belong to the new accompaniment
  await page.goto(page.url().replace(/step\/2/, 'step/3'));
  await page.waitForSelector('[data-testid=card]');
  const w4 = await work(page);
  ok('換伴奏：第三步的卡片都是新伴奏的版本', w4.decks.melodyA.shown.every((c) => c.basis === w4.chosen.harmony));
  // preview of a melody card uses the new harmony (cache key carries the chosen accompaniment)
  await cards(page).nth(0).locator('[data-testid=preview]').click();
  await waitState(page, 'playing');
  const key = await page.evaluate(() => window.__litePlayer.snap.key);
  ok('換伴奏：旋律試聽用的是新的伴奏', key.includes(w4.chosen.harmony), key.split('|').slice(0, 4).join('|'));
  // reload in the middle of the wizard (hash route + IndexedDB)
  await page.reload();
  await page.waitForSelector('[data-testid=card]');
  ok('重新整理：停在同一步，作品還在', /step\/3/.test(page.url()));
  ok('過程中沒有頁面錯誤', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── 5. quick mode, rename, reload, modify (new version), downloads, backup restore ──
{
  const { ctx, page } = await newPage();
  await page.goto(base + '#/');
  await page.click('[data-testid=quick]');
  await page.click('[data-testid=go-isekai]');
  await page.waitForURL(/\/done$/);
  await page.fill('[data-testid=name]', '測試作品 一號');
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForSelector('[data-testid=name]');
  ok('隨機產生一首：完成、可命名、重新整理後還在', (await page.inputValue('[data-testid=name]')) === '測試作品 一號');
  const orig = await work(page);
  // downloads
  await page.click('[data-testid=export-toggle]');
  const kinds = ['wav', 'backup', 'cover', 'melodyA', 'melodyB', 'harmony', 'rhythm', 'collage'];
  const files = {};
  for (const k of kinds) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click(`[data-testid=export-${k}]`)]);
    const path = `${out}/downloads/${dl.suggestedFilename()}`;
    await dl.saveAs(path);
    files[k] = path;
  }
  ok('匯出：八種檔案都能下載', Object.keys(files).length === 8, Object.values(files).map((p) => p.split('/').pop()).join(', '));
  writeFileSync(`${out}/downloads/index.json`, JSON.stringify(files, null, 1));
  // modify → a new version; the original stays
  await page.click('[data-testid=modify]');
  await page.waitForURL(/step\/1/);
  await page.waitForSelector('[data-testid=card]');
  await cards(page).nth(0).locator('[data-testid=preview]').click();
  await page.click('[data-testid=choose]');
  const all = await page.evaluate(() => window.__lite.listWorks());
  const o2 = all.find((w) => w.id === orig.id);
  const v2 = all.find((w) => w.id !== orig.id);
  ok('修改作品：另存第 2 版，原作品不變', all.length === 2 && JSON.stringify(o2.score) === JSON.stringify(orig.score) && v2.version === 2 && v2.parentId === orig.id);
  // restore the backup: opens as a copy
  await page.goto(base + '#/works');
  await page.waitForSelector('[data-testid=works]');
  await page.setInputFiles('[data-testid=import]', files.backup);
  await page.waitForFunction(() => document.querySelectorAll('.work').length === 3, null, { timeout: 5000 }).catch(() => undefined);
  const all2 = await page.evaluate(() => window.__lite.listWorks());
  const o3 = all2.find((w) => w.id === orig.id);
  const copy = all2.find((w) => w.id !== orig.id && w.id !== v2.id);
  ok('匯入備份：另存成新的一首，原有作品不變', all2.length === 3 && JSON.stringify(o3) === JSON.stringify(o2) && copy && JSON.stringify(copy.score) === JSON.stringify(orig.score));
  // a broken file changes nothing
  writeFileSync(`${out}/broken.json`, '{"format":"claude.wild-composer.lite-backup","version":1,"works":[{"bad":1}]}');
  await page.setInputFiles('[data-testid=import]', `${out}/broken.json`);
  await page.waitForTimeout(500);
  ok('匯入壞掉的檔案：什麼都不改', (await page.evaluate(() => window.__lite.listWorks())).length === 3);
  // delete with the custom dialog (cancel first)
  await page.locator('.work').first().getByText('刪除').click();
  ok('刪除：用自己的確認視窗', await page.locator('.dialog').isVisible());
  await page.getByRole('button', { name: '取消' }).click();
  ok('刪除：取消後作品還在', (await page.evaluate(() => window.__lite.listWorks())).length === 3);
  ok('沒有頁面錯誤', page.errors.length === 0, page.errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ── 6. a hidden-scene (海岸公路) work still opens, plays and exports ──
{
  const { ctx, page } = await newPage();
  await page.goto(base + '#/new');
  const scenes = await page.locator('.scene-card h2').allTextContents();
  ok('場景順序：餐酒館、音樂祭、異世界；沒有海岸公路', scenes.join(',') === '餐酒館,音樂祭,異世界', scenes.join(','));
  const id = await page.evaluate(async () => { const w = window.__lite.quickWork('citypop', 99); await window.__lite.saveWork(w); return w.id; });
  await page.goto(base + `#/w/${id}/done`);
  await page.click('[data-testid=play-song]');
  await waitState(page, 'playing', 40000);
  await page.click('[data-testid=export-toggle]');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-testid=export-wav]')]);
  await dl.saveAs(`${out}/downloads/citypop.wav`);
  ok('海岸公路的舊作品：能開、能播、能匯出', true);
  await page.goto(base + '#/lab');
  await page.click('.select-btn');
  await page.waitForSelector('.select-list li');
  const labScenes = await page.locator('.select-list li').allTextContents();
  ok('實驗室：沒有海岸公路', !labScenes.includes('海岸公路') && labScenes.length === 3, labScenes.join(','));
  await ctx.close();
}

// ── 7. lab never writes to the works database ──
{
  const { ctx, page } = await newPage();
  await page.goto(base + '#/lab');
  await page.waitForSelector('[data-testid=lab-list] li');
  const n = await page.locator('[data-testid=lab-list] li').count();
  await page.locator('[data-testid=lab-play]').nth(4).click();
  await waitState(page, 'playing');
  await page.getByText('節奏', { exact: true }).click();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.locator('[data-testid=lab-list] li').nth(2).getByText('WRF').click()]);
  await dl.saveAs(`${out}/downloads/lab-rhythm.wild-rhythm.json`);
  const count = await page.evaluate(() => window.__lite.listWorks().then((w) => w.length));
  ok('實驗室：9 種、可試聽與下載、不寫入作品資料庫', n === 9 && count === 0, `items ${n}, works ${count}`);
  await ctx.close();
}

// ── 8. reduced motion: pictures stay still ──
{
  const { ctx, page } = await newPage({ reducedMotion: 'reduce' });
  await page.goto(base + '#/');
  await page.waitForTimeout(400);
  const a = await page.locator('canvas.hero').screenshot();
  await page.waitForTimeout(900);
  const b = await page.locator('canvas.hero').screenshot();
  ok('減少動態：首頁插畫不動', Buffer.compare(a, b) === 0);
  await ctx.close();
  const { ctx: c2, page: p2 } = await newPage();
  await p2.goto(base + '#/');
  await p2.waitForTimeout(400);
  const c = await p2.locator('canvas.hero').screenshot();
  await p2.waitForTimeout(900);
  const d = await p2.locator('canvas.hero').screenshot();
  ok('一般情況：首頁插畫會慢慢動', Buffer.compare(c, d) !== 0);
  await c2.close();
}

// ── 9. layout: no horizontal overflow at phone / tablet / desktop widths ──
for (const [w, h, tag] of [[390, 844, '390'], [768, 1024, '768'], [1280, 860, '1280']]) {
  const { ctx, page } = await newPage({ viewport: { width: w, height: h } });
  let worst = 0;
  for (const route of ['#/', '#/new', '#/lab', '#/works']) {
    await page.goto(base + route);
    await page.waitForTimeout(300);
    worst = Math.max(worst, await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
    await page.screenshot({ path: `${out}/shots/${tag}-${route.replace(/\W/g, '') || 'home'}.png`, fullPage: true });
  }
  await page.goto(base + '#/new');
  await page.click('[data-testid=go-jazz]');
  await page.waitForSelector('[data-testid=card]');
  worst = Math.max(worst, await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  await page.screenshot({ path: `${out}/shots/${tag}-step.png`, fullPage: true });
  const id = await page.evaluate(async () => { const w = window.__lite.quickWork('fest', 5); await window.__lite.saveWork(w); return w.id; });
  await page.goto(base + `#/w/${id}/done`);
  await page.waitForSelector('[data-testid=player]');
  worst = Math.max(worst, await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
  await page.screenshot({ path: `${out}/shots/${tag}-done.png`, fullPage: true });
  ok(`版面 ${w}px：沒有橫向捲動`, worst <= 0, `overflow ${worst}`);
  await ctx.close();
}

await browser.close();
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
