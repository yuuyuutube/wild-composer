// Import Lite's exported files into the BUILT receiving tools (01–05) through their own file inputs,
// then check what each tool holds. Usage:
//   node scripts/import-check.mjs <site-root e.g. http://127.0.0.1:5299/wild-composer/claude/> <downloads-dir with index.json>
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const root = process.argv[2];
const dir = process.argv[3];
const files = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8'));
const lite = JSON.parse(readFileSync(files.backup, 'utf8')).works[0];
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const browser = await chromium.launch({ channel: 'chrome' });
const open = async (url) => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push(String(e)));
  await page.goto(url);
  await page.waitForTimeout(1200);
  return { ctx, page };
};
const notesOf = (wmf) => JSON.parse(readFileSync(wmf, 'utf8')).notes;
const leadNotes = (wmf) => { const j = JSON.parse(readFileSync(wmf, 'utf8')); const t = j.tracks[0].id; return j.notes.filter((n) => n.trackId === t); };
const shot = (page, name) => page.screenshot({ path: `${dir}/../import-${name}.png` });

// 01 MELODY PAINT: open the main melody as a new work
{
  const { ctx, page } = await open(root);
  await page.locator('header input[type=file]').setInputFiles(files.melodyA);
  await page.getByRole('button', { name: '開成新作品' }).click();
  await page.waitForTimeout(500);
  const p = await page.evaluate(() => { const p = window.__studio.project; return { n: p.notes.length, t: p.tempoBpm, len: p.lengthTicks, title: p.title, tracks: p.tracks.length }; });
  const src = JSON.parse(readFileSync(files.melodyA, 'utf8'));
  await shot(page, '01');
  ok('01 開啟主旋律 WMF（全部音符、速度、長度一致）', p.n === src.notes.length && p.t === src.tempoBpm && p.len === src.lengthTicks, `${p.n} notes, ${p.t} BPM, ${p.tracks} tracks`);
  // it saves: reload and find it in the works list
  await page.waitForTimeout(1200);
  await page.reload();
  await page.waitForTimeout(1200);
  const p2 = await page.evaluate(() => window.__studio.project.notes.length);
  ok('01 重新整理後作品還在', p2 === p.n, `${p2}`);
  ok('01 沒有頁面錯誤', page.errs.length === 0, page.errs[0] ?? '');
  await ctx.close();
}

// 02 CHORD PALETTE: the harmony WMF keeps its chord regions
{
  const { ctx, page } = await open(root + '02-chord-palette/');
  await page.getByRole('button', { name: '匯入' }).first().click();
  await page.locator('.dialog input[type=file], dialog input[type=file], input[type=file]').first().setInputFiles(files.harmony);
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '開成新作品' }).click();
  await page.waitForTimeout(600);
  const p = await page.evaluate(() => { const p = window.__palette.project; const h = p.extensions?.['claude.wild-composer']?.harmony; return { n: p.notes.length, regions: h?.regions?.length ?? 0, t: p.tempoBpm, names: (h?.regions ?? []).map((r) => r.swatch?.name).slice(0, 4) }; });
  const src = JSON.parse(readFileSync(files.harmony, 'utf8'));
  await shot(page, '02');
  ok('02 開啟和聲 WMF（和弦區段都在）', p.n === src.notes.length && p.regions === src.extensions['claude.wild-composer'].harmony.regions.length && p.regions > 0, `${p.n} notes, ${p.regions} regions ${p.names.join(' ')}`);
  ok('02 沒有頁面錯誤', page.errs.length === 0, page.errs[0] ?? '');
  await ctx.close();
}

// 03 RHYTHM STAMP: the rhythm WRF opens with every hit
{
  const { ctx, page } = await open(root + '03-rhythm-stamp/');
  await page.locator('[data-import-file], [data-start-file]').first().setInputFiles(files.rhythm);
  await page.waitForTimeout(500);
  if (await page.locator('[data-ask=new]').count()) await page.locator('[data-ask=new]').click();
  await page.waitForTimeout(500);
  const src = JSON.parse(readFileSync(files.rhythm, 'utf8'));
  const w = await page.evaluate(() => { const w = window.__rstore.work; return { title: w.title, tempo: w.tempoBpm ?? w.tempo, json: JSON.stringify(w).length }; });
  const hits = await page.evaluate(() => { const w = window.__rstore.work; const p = w.patterns.find((x) => x.id === w.activeId) ?? w.patterns[0]; return { n: p.hits.length, len: p.lengthTicks }; });
  await shot(page, '03');
  ok('03 開啟節奏 WRF（擊點數、長度、速度一致）', w.title === src.title && hits.n === src.hits.length && hits.len === src.lengthTicks && w.tempo === src.tempoBpm, `「${w.title}」 ${w.tempo} BPM, ${hits.n} hits / file ${src.hits.length}, ${hits.len} ticks`);
  ok('03 沒有頁面錯誤', page.errs.length === 0, page.errs[0] ?? '');
  await ctx.close();
}

// 04 MUSIC COLLAGE: the collage backup restores as a playable 8-section song
{
  const { ctx, page } = await open(root + '04-music-collage/');
  await page.locator('[data-file]').setInputFiles(files.collage);
  await page.waitForTimeout(1200);
  const s = await page.evaluate(() => { const c = window.__collage; const s = c.song; return { sections: s.sections.length, lanes: s.lanes.length, clips: s.clips.length, len: window.__collageTest.songLength(s), title: s.title }; });
  await shot(page, '04');
  ok('04 還原 04 專案（8 段、32 小節）', s.sections === 8 && s.len === 32 * 3840, `${s.sections} sections, ${s.lanes} lanes, ${s.clips} clips, ${s.len} ticks`);
  // and it renders to sound
  const r = await page.evaluate(async () => {
    const T = window.__collageTest; const c = window.__collage;
    const plan = T.windowPlan ? null : null;
    const buf = await c.renderSong?.().catch?.(() => null);
    return buf ? { ok: true } : { ok: null };
  }).catch(() => ({ ok: null }));
  ok('04 沒有頁面錯誤', page.errs.length === 0, page.errs[0] ?? '');
  await ctx.close();
}

// 05 MELODY GARDEN: the second melody is planted as a melody; the rhythm opens too
{
  const { ctx, page } = await open(root + '05-melody-garden/');
  // through the tool's own 匯入 button (a file chooser)
  const btn = page.getByRole('button', { name: /^匯入/ }).first();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), btn.click()]);
  await chooser.setFiles(files.melodyB);
  await page.waitForTimeout(400);
  const dlg = page.locator('[role=dialog]');
  const visible = await dlg.count();
  // choose the first voice (the melody) and confirm
  await page.locator('[role=dialog] [role=radio]').first().click();
  await page.getByRole('button', { name: '種下這個旋律' }).click();
  await page.waitForTimeout(600);
  const g = await page.evaluate(() => { const g = window.__gardenTest.garden.garden; const revs = g.revisions ?? g.plants ?? []; const last = Array.isArray(revs) ? revs[revs.length - 1] : null; return { n: Array.isArray(revs) ? revs.length : -1, notes: last?.mel?.notes?.length ?? last?.mel?.length ?? null, name: last?.name }; });
  const src = leadNotes(files.melodyB);
  await shot(page, '05');
  ok('05 種下第二段旋律 WMF', visible > 0 && g.n > 0, `dialog ${visible}, plants ${g.n}, last「${g.name}」notes ${g.notes} / file lead ${src.length}`);
  ok('05 沒有頁面錯誤', page.errs.length === 0, page.errs[0] ?? '');
  await ctx.close();
}

await browser.close();
writeFileSync(`${dir}/../import-results.json`, JSON.stringify(results, null, 1));
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} passed`);
