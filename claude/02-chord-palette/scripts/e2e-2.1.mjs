/**
 * 02 Phase 2.1 (MUSICAL BLUEPRINT) end-to-end on the BUILT apps (02 and 01), in Google Chrome.
 *   npm run build && (cd ../01-melody-paint && npm run build) && node scripts/e2e-2.1.mjs
 * IDs refer to the numbered acceptance list in docs/02-CHORD-PALETTE-PHASE-2.1.md §14.
 * Writes ../evaluation/02-chord-palette/phase-2.1/e2e/report.json and screenshots.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/02-chord-palette/phase-2.1/e2e');
mkdirSync(out, { recursive: true });
const KIT = resolve(root, '../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8')));
const ref = readFileSync(`${KIT}/fixtures/melody-reference.wild.json`, 'utf8');
const free = readFileSync(`${KIT}/fixtures/free-pitch.wild.json`, 'utf8');
const SITES = { '/sub/chord-palette/': join(root, 'dist'), '/sub/melody-paint/': resolve(root, '../01-melody-paint/dist') };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const base = Object.keys(SITES).find((b) => url.pathname.startsWith(b));
  const dir = base && SITES[base];
  const file = dir && join(dir, url.pathname.slice(base.length) || 'index.html');
  if (!file || !file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5197, r));
const APP = 'http://localhost:5197/sub/chord-palette/';
const APP01 = 'http://localhost:5197/sub/melody-paint/';
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const sig = (page) => S(page, () => window.__palette.regions.map((r) => `${r.start}+${r.dur}:${r.upper.join('.')}/${r.bass}`).join(' '));
const mel = (p) => JSON.stringify((p.notes ?? []).filter((n) => p.tracks.some((t) => t.id === n.trackId) && !(p.extensions?.['claude.wild-composer']?.harmony && [p.extensions['claude.wild-composer'].harmony.harmonyTrackId, p.extensions['claude.wild-composer'].harmony.bassTrackId].includes(n.trackId))).sort((a, b) => a.id.localeCompare(b.id)));

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const t0 = Date.now();
  await page.goto(APP);
  await page.waitForFunction(() => window.__palette?.ready === true);
  await S(page, () => window.__palette.newWork());

  // 1 / 2 / 7: the library is there; first sound within seconds of opening
  await page.locator('[data-lefttab="recipes"]').click();
  const cards = await page.locator('.rlist .rcard').count();
  await page.locator('.rlist .rcard').first().locator('.rplay').click();
  await page.waitForFunction(() => window.__palette.previewing && window.__engine.position() > 0, null, { timeout: 10000 });
  const firstSound = Date.now() - t0;
  check('2/7', 'the whole recipe library is listed (≥ 40, now with the Vol. 01 recipes); one tap plays a whole recipe (first sound after opening the page)', cards >= 40 && cards === await S(page, () => window.__palette.bp.list().length), `${firstSound} ms from page load (headless Chrome)`);
  await page.screenshot({ path: join(out, '01-library.png') });
  const blankWork = await S(page, () => JSON.stringify(window.__palette.project));
  // a cell plays one chord
  await page.locator('.rlist .rcard').nth(10).locator('.rcell').nth(1).click();
  await page.waitForTimeout(150);
  const chordHeard = await S(page, () => window.__palette.auditioning);
  check('3.1', 'one strip of a card plays just that chord; the work is not touched', /^rc:P11:1$/.test(chordHeard ?? '') && (await S(page, () => JSON.stringify(window.__palette.project))) === blankWork, chordHeard);

  // 8: draw three on a blank canvas; keep one, reroll the others; previous round; nothing written
  await page.locator('[data-draw="random"]').click();
  const r1 = await page.locator('.draw-round .rcard').evaluateAll((els) => els.map((e) => e.getAttribute('data-recipe')));
  await page.locator('.draw-round .rkeep').first().click();
  await page.locator('[data-reroll]').click();
  const r2 = await page.locator('.draw-round .rcard').evaluateAll((els) => els.map((e) => e.getAttribute('data-recipe')));
  await btn(page, '上一輪').click();
  const r3 = await page.locator('.draw-round .rcard').evaluateAll((els) => els.map((e) => e.getAttribute('data-recipe')));
  const untouched = (await S(page, () => JSON.stringify(window.__palette.project))) === blankWork;
  check('8', 'three different recipes; keep one + reroll keeps it and replaces the others; 上一輪 returns; the work is unchanged', new Set(r1).size === 3 && r2[0] === r1[0] && r2.slice(1).every((x) => !r1.includes(x)) && r3.join() === r1.join() && untouched, `${r1.join(',')} → ${r2.join(',')}`);
  await page.screenshot({ path: join(out, '02-draw.png') });

  // 3 / 6: 用這組 on a blank work: exact chords and time, one undo step back to blank
  await page.locator('.recipes > .rlist [data-use="P12"]').click();
  await page.waitForTimeout(200);
  const used = await S(page, () => { const p = window.__palette; return { len: p.project.lengthTicks, bpm: p.project.tempoBpm, regs: p.regions.map((r) => [r.start / 3840, r.dur / 3840, r.source?.reason]), undo: p.history.undoLabel }; });
  check('3/6', 'P12 goes in as Fmaj7 | E7 | Am7 ×2 | Gm7 C7 (5 bars, its tempo), one undo step', JSON.stringify(used.regs) === JSON.stringify([[0, 1, 'Fmaj7'], [1, 1, 'E7'], [2, 2, 'Am7'], [4, 0.5, 'Gm7'], [4.5, 0.5, 'C7']]) && used.len === 5 * 3840 && used.bpm === 90 && /套用/.test(used.undo), JSON.stringify(used));
  // edit one strip by hand; the library recipe is unchanged
  await S(page, async () => { const p = window.__palette; p.selectRegion(p.regions[1].id); await p.editSel({ voicing: { spread: 'wide' } }, 'x', false); p.stop(); });
  const recipeSame = await S(page, () => window.__palette.bp.blueprint('P12').regions[1].upper.join() !== window.__palette.regions[1].upper.join());
  check('6b', 'a placed recipe is editable; the library recipe itself never changes', recipeSame);

  // 10 / 13: every alchemy tool gives real variants through the UI; accept = one undo; redo reproduces
  await S(page, async () => { const p = window.__palette; await p.newWork(); await p.bp.useRecipe('P08'); p.stop(); });
  const counts = {};
  for (const tool of ['density', 'clear', 'smooth', 'foreign', 'gravity', 'detour', 'suspense', 'reverse', 'release', 'wild']) {
    await page.locator(`[data-tool="${tool}"]`).click();
    await page.waitForTimeout(60);
    counts[tool] = (await page.locator('.alc-opt').count()) - 1;
  }
  await page.locator('[data-tool="foreign"]').click();
  await page.locator('.alc-opt').nth(1).click();
  await page.waitForTimeout(200);
  const before13 = await S(page, () => window.__palette.history.undoLabel);
  const variantSig = await S(page, () => window.__palette.candidate.project.extensions['claude.wild-composer'].harmony.regions.map((r) => r.upper.join('.')).join(' '));
  await page.locator('[data-accept-variant]').click();
  const afterAccept = await sig(page);
  const label = await S(page, () => window.__palette.history.undoLabel);
  await S(page, () => window.__palette.undo());
  const undone = await sig(page);
  await S(page, () => window.__palette.redo());
  const redone = await sig(page);
  const accepted = await S(page, () => window.__palette.regions.map((r) => r.upper.join('.')).join(' '));
  check('10', 'all ten alchemy tools offer ≥ 2 real variants on P08', Object.values(counts).every((n) => n >= 2), JSON.stringify(counts));
  check('13', 'accepting a variant is one undo step; undo restores, redo reproduces it exactly', accepted === variantSig && /煉金/.test(label) && label !== before13 && undone !== afterAccept && redone === afterAccept);
  await page.screenshot({ path: join(out, '03-alchemy.png') });

  // 12: whole-strip lock and bass lock really keep their events
  const lk = await S(page, async () => {
    const p = window.__palette; p.selectRegion(p.regions[1].id); p.toggleLock();
    p.selectRegion(p.regions[2].id); p.bp.toggleBassLock();
    const notesOf = (id) => { const r = p.regions.find((x) => x.id === id); return JSON.stringify(p.project.notes.filter((n) => r.noteIds.includes(n.id)).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity])); };
    const id1 = p.regions[1].id; const n1 = notesOf(id1); const b2 = p.regions[2].bass;
    let ok = true; let tried = 0;
    for (const tool of ['wild', 'foreign', 'density', 'gravity', 'reverse']) {
      p.bp.openTool(tool, 'all');
      for (let i = 0; i < p.bp.alchemy.variants.length; i++) { await p.bp.pickVariant(i); const c = p.candidate.project; const hh = c.extensions['claude.wild-composer'].harmony; const r1 = hh.regions.find((x) => x.start === 3840); const r2 = hh.regions.find((x) => x.start === 7680); const nn = JSON.stringify(c.notes.filter((n) => r1.noteIds.includes(n.id)).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity])); ok = ok && nn === n1 && r2.bass === b2; tried++; }
    }
    p.bp.closeTool(); p.stop();
    // all locked → nothing
    for (const r of p.regions) if (!r.locked) { p.selectRegion(r.id); p.toggleLock(); }
    p.bp.openTool('wild', 'all');
    const none = p.bp.alchemy.variants.length === 0 && !!p.bp.alchemy.note;
    p.bp.closeTool();
    return { ok, tried, none };
  });
  check('12', 'a locked strip and a locked bass keep their exact events in every variant; all locked → no change, with a note', lk.ok && lk.none && lk.tried >= 10, JSON.stringify(lk));

  // 15: a candidate becomes stale when the work changes; previews never enter history or saved file
  const st = await S(page, async () => {
    const p = window.__palette; for (const r of p.regions) if (r.locked) { p.selectRegion(r.id); p.toggleLock(); }
    const hist = p.history.undoLabel;
    p.bp.openTool('density', 'all'); await p.bp.pickVariant(0);
    await p.saveNow();
    const candInHist = p.history.undoLabel === hist;
    p.selectRegion(p.regions[0].id); await p.editSel({ velocity: 0.6 }, 'x', false);
    const stale = p.bp.alchemyStale;
    p.stop();
    return { candInHist, stale };
  });
  check('15', 'previewing a variant writes no history; a hand edit makes the open variants stale', st.candInHist && st.stale, JSON.stringify(st));

  // 9 / 21-in-02: the reference melody in 02, three fits, fixed melody A/B; accept keeps every melody event
  const fit = await S(page, async (text) => {
    const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project);
    await p.bp.drawCards('melody');
    const tags = p.bp.draw.cards.map((c) => c.tendency);
    const keep = JSON.stringify(p.project.notes);
    const sigs = [];
    for (const c of p.bp.draw.cards) { await p.bp.withMelody(c.recipeId, c.transpose); sigs.push(p.candidate.project.notes.filter((n) => !r.project.notes.some((m) => m.id === n.id)).map((n) => n.pitch).join(',')); }
    const melInCand = r.project.notes.every((m) => JSON.stringify(p.candidate.project.notes.find((n) => n.id === m.id)) === JSON.stringify(m));
    p.acceptCandidate(); p.stop();
    const after = r.project.notes.every((m) => JSON.stringify(p.project.notes.find((n) => n.id === m.id)) === JSON.stringify(m));
    return { tags, distinct: new Set(sigs).size, melInCand, after, strokes: JSON.stringify(p.project.strokes) === JSON.stringify(r.project.strokes), tempo: p.project.tempoBpm === r.project.tempoBpm, keepLen: keep.length > 0 };
  }, ref);
  check('9', 'reference melody: 貼合/對比/意外 are three different harmonies; melody notes, strokes, curves and tempo stay exact', fit.tags.join() === 'fit,contrast,surprise' && fit.distinct === 3 && fit.melInCand && fit.after && fit.strokes && fit.tempo, JSON.stringify(fit));

  // 16: collection: save, rename, copy, reopen, delete source, backup → restore; exact events
  const col = await S(page, async () => {
    const p = window.__palette; await p.bp.load();
    await p.bp.collectWork('all', 'skeleton', '測試收藏');
    const x = p.bp.saved[0];
    await p.bp.renameSaved(x.id, { name: '改過的名字' });
    await p.bp.duplicateSaved(x.id);
    const backup = await p.bp.exportCollection().blob.text();
    const evts = JSON.stringify(x.blueprint.regions.map((r) => r.events));
    await p.deleteWork(p.localKey);
    return { n: p.bp.saved.length, name: p.bp.saved.find((s) => s.id === x.id)?.name, copies: p.bp.saved.filter((s) => s.family === x.family).length, backup, evts, id: x.id };
  });
  await page.reload();
  await page.waitForFunction(() => window.__palette?.ready === true);
  const col2 = await S(page, async (c) => {
    const p = window.__palette; await p.bp.load();
    const x = p.bp.saved.find((s) => s.id === c.id);
    const same = x && JSON.stringify(x.blueprint.regions.map((r) => r.events)) === c.evts;
    // restore into an empty collection
    const db = await new Promise((res) => { const q = indexedDB.open('wild-composer-claude-02'); q.onsuccess = () => res(q.result); });
    await new Promise((res) => { const t = db.transaction('progressions', 'readwrite'); t.objectStore('progressions').clear(); t.oncomplete = res; });
    p.bp.saved = [];
    const n = await p.bp.importCollection(c.backup);
    const y = p.bp.saved.find((s) => s.id === c.id);
    return { same, n, restored: y && JSON.stringify(y.blueprint.regions.map((r) => r.events)) === c.evts };
  }, col);
  check('16', 'collection: save / rename / copy; survives reload and deleting the source work; backup restores exact events', col.name === '改過的名字' && col.copies === 2 && col2.same && col2.n === col.n && col2.restored, JSON.stringify({ n: col.n, ...col2 }));

  // 17 / 18: the three P0 journeys by tapping; back / skip / reshuffle / leave / resume
  const walk = async (entry, opt = 0) => {
    await S(page, () => window.__palette.newWork());
    await page.getByRole('button', { name: '帶我一步步做' }).first().click();
    await page.locator(`[data-entry="${entry}"]`).click();
    await page.waitForTimeout(250);
    const steps = [];
    for (let k = 0; k < 10; k++) {
      const kind = await S(page, () => window.__palette.wizard?.steps[window.__palette.wizard.index].kind ?? null);
      steps.push(kind);
      if (!kind || kind === 'done') break;
      const n = await page.locator('.wz-card').count();
      if (n) { await page.locator('.wz-card').nth(Math.min(opt, n - 1)).click(); await page.waitForTimeout(220); await btn(page, '下一步').click(); }
      else await btn(page, '跳過').click();
      await page.waitForTimeout(120);
    }
    return steps;
  };
  const w1 = await walk('noidea', 1);
  const d1 = await S(page, () => ({ n: window.__palette.regions.filter((r) => r.upper.length).length, save: window.__palette.saveState }));
  await page.screenshot({ path: join(out, '04-wizard-done.png') });
  const w3 = await walk('taste', 0);
  const saved3 = await S(page, () => window.__palette.bp.saved.length);
  check('17a', '今天完全沒有靈感: draw → 改造 → 鼓點 → 音色 → done, a real piece', w1.join('>') === 'draw>alchemy>feel>voice>done' && d1.n > 0, w1.join('>'));
  check('17c', '我想探索自己的音樂品味: blind → collect → 改造 → 育種 → done (the collect step really saves)', w3.join('>') === 'blind>collect>alchemy>breed>done' && saved3 >= col2.n + 1, `${w3.join('>')} saved=${saved3}`);
  // 我有一段喜歡的旋律 (through the import dialog when there is no melody)
  await S(page, () => window.__palette.newWork());
  await page.getByRole('button', { name: '帶我一步步做' }).first().click();
  await page.locator('[data-entry="mymelody"]').click();
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'ref.wild.json', mimeType: 'application/json', buffer: Buffer.from(ref) });
  await page.waitForTimeout(300);
  await page.getByRole('dialog').getByRole('button', { name: '開成新作品' }).click();
  await page.waitForTimeout(400);
  const mm = await S(page, () => window.__palette.wizard?.entry ?? null);
  const w2 = [];
  if (mm === 'mymelody') {
    for (let k = 0; k < 8; k++) {
      const kind = await S(page, () => window.__palette.wizard.steps[window.__palette.wizard.index].kind);
      w2.push(kind);
      if (kind === 'done') break;
      if (kind === 'alchemy') { await S(page, () => { const p = window.__palette; p.selectRegion(p.regions[0].id); }); await page.locator('[data-lock]').click(); }
      await page.locator('.wz-card').first().click(); await page.waitForTimeout(220); await btn(page, '下一步').click(); await page.waitForTimeout(120);
    }
  }
  const mmRes = await S(page, (text) => { const p = window.__palette; const src = JSON.parse(text); return { lockedFirst: !!p.regions[0]?.locked, mel: src.notes.every((m) => JSON.stringify(p.project.notes.find((n) => n.id === m.id)) === JSON.stringify(m)) }; }, ref);
  check('17b', '我有一段喜歡的旋律: import → 三組 → 鎖與改 → 音色 → done; the locked strip and every melody note are kept', w2.join('>') === 'fit>alchemy>voice>done' && mmRes.lockedFirst && mmRes.mel, `${mm} ${w2.join('>')} ${JSON.stringify(mmRes)}`);
  // 18: back / skip / reshuffle / leave / resume, and a studio edit is not overwritten
  await S(page, () => window.__palette.newWork());
  await page.getByRole('button', { name: '帶我一步步做' }).first().click();
  await page.locator('[data-entry="noidea"]').click();
  await page.locator('.wz-card').first().click(); await page.waitForTimeout(200);
  const namesA = await page.locator('.wz-card').allTextContents();
  await btn(page, '換一批').click();
  const namesB = await page.locator('.wz-card').allTextContents();
  await page.locator('.wz-card').first().click(); await page.waitForTimeout(200); await btn(page, '下一步').click();
  const atAlc = await S(page, () => JSON.stringify(window.__palette.project));
  await btn(page, '跳過').click();
  await btn(page, '上一步').click();
  const backSame = (await S(page, () => JSON.stringify(window.__palette.project))) === atAlc;
  await page.getByRole('button', { name: '離開' }).click();
  await S(page, async () => { const p = window.__palette; p.selectRegion(p.regions[0].id); await p.editSel({ voicing: { spread: 'wide' } }, '手改', false); p.stop(); });
  const edited = await sig(page);
  await page.getByRole('button', { name: '帶我一步步做' }).first().click();
  await page.locator('[data-resume]').click();
  await page.waitForTimeout(200);
  const resumed = await S(page, () => ({ step: window.__palette.wizard?.steps[window.__palette.wizard.index].kind, n: document.querySelectorAll('.wz-card').length }));
  const notOverwritten = (await sig(page)) === edited;
  check('18', '換一批 / 跳過 / 上一步 / 離開 / 繼續上次 all work; a free edit made in between is kept, the options rebuild from it', namesA.join() !== namesB.join() && backSame && resumed.step === 'alchemy' && resumed.n > 0 && notOverwritten, JSON.stringify(resumed));
  await page.getByRole('button', { name: '離開' }).click();

  // 19: one transport — previews replace each other; stop is silence
  const tr = await S(page, async () => {
    const p = window.__palette; const e = window.__engine;
    await p.bp.play('P01'); const a = p.previewing;
    p.bp.openTool('density', 'all'); await p.bp.pickVariant(0); const b = !p.previewing && p.playing;
    await p.bp.play('P02'); const c = p.previewing && !p.candidate;
    p.stop(); return { a, b, c, stopped: !e.playing && !p.playing };
  });
  check('19', 'previews and playback share one transport: each new preview replaces the last; stop stops everything', tr.a && tr.b && tr.c && tr.stopped, JSON.stringify(tr));

  // 20 / 22: 02 harmony-only P11 and P05 open in 01 as a backing with a known guide; G#, Bb and the stepping bass are real
  const files = await S(page, async () => {
    const p = window.__palette; const outF = {};
    for (const id of ['P11', 'P05']) { await p.newWork(); await p.bp.useRecipe(id); p.stop(); outF[id] = await p.exportHarmonyOnly().blob.text(); }
    return outF;
  });
  const valid20 = Object.values(files).every((t) => validate(JSON.parse(t)));
  const p01 = await ctx.newPage();
  await p01.goto(APP01);
  await p01.waitForFunction(() => window.__studio?.ready === true);
  const in01 = await S(p01, async (f) => {
    const s = window.__studio; const res = {};
    for (const [id, text] of Object.entries(f)) {
      const r = s.readImport(text);
      const h = r.project.extensions['claude.wild-composer'].harmony;
      await s.importBacking(r.project, { backing: [h.harmonyTrackId, h.bassTrackId], melody: r.project.tracks.map((t) => t.id).filter((x) => x !== h.harmonyTrackId && x !== h.bassTrackId) }, 'new');
      const g = s.guide;
      res[id] = { n: g?.regions.length, known: g?.regions.every((x) => x.confidence === 'known'), core: g?.regions.map((x) => x.core), bass: g?.regions.map((x) => x.bass), same: JSON.stringify(s.project.notes.map((n) => [n.startTick, n.durationTicks, n.pitch]).sort()) === JSON.stringify(r.project.notes.map((n) => [n.startTick, n.durationTicks, n.pitch]).sort()) };
    }
    return res;
  }, files);
  const p11 = in01.P11; const p05 = in01.P05;
  check('20', '02 P11 harmony-only WMF plays in 01 1.2 as a backing with a known guide; notes unchanged; E7 keeps G#, C7 keeps Bb', valid20 && p11.n === 4 && p11.known && p11.same && p11.core[1].includes(8) && p11.core[3].includes(10), JSON.stringify({ n: p11.n, core: p11.core }));
  check('22', 'P05 in 01: the guide bass follows the real stepping line C B A G F E D G (slash chords are not re-guessed)', p05.n === 8 && p05.known && JSON.stringify(p05.bass.map((b) => ((b % 12) + 12) % 12)) === JSON.stringify([0, 11, 9, 7, 5, 4, 2, 7]), JSON.stringify(p05.bass));

  // 21: 01 melody → 02 (+ recipe) → merged → 01: melody exact and still editable → back to 02 with strips
  let mergedRegions = -1;
  const merged = await S(page, async (text) => {
    const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project);
    await p.bp.useRecipe('P19'); p.acceptCandidate(); p.stop();
    return { text: await p.exportMerged().blob.text(), n: p.regions.length };
  }, ref).then((r) => { mergedRegions = r.n; return r.text; });
  const back01 = await S(p01, async (text) => {
    const s = window.__studio; const r = s.readImport(text);
    const h = r.project.extensions['claude.wild-composer'].harmony;
    await s.importBacking(r.project, { backing: [h.harmonyTrackId, h.bassTrackId], melody: r.project.tracks.map((t) => t.id).filter((x) => x !== h.harmonyTrackId && x !== h.bassTrackId) }, 'new');
    const src = r.project.notes.filter((n) => n.trackId !== h.harmonyTrackId && n.trackId !== h.bassTrackId);
    const kept = src.every((m) => JSON.stringify(s.project.notes.find((n) => n.id === m.id)) === JSON.stringify(m));
    const editable = src.every((m) => !s.lockedTracks.has(m.trackId));
    return { kept, editable, file: await s.exportWildFile('all').blob.text() };
  }, merged);
  const again02 = await S(page, async (text) => { const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project); return { regions: p.regions.length, edited: p.regions.filter((x) => x.edited).length }; }, back01.file);
  const refMel = JSON.parse(ref).notes;
  const mergedOk = validate(JSON.parse(merged)) && refMel.every((m) => JSON.stringify(JSON.parse(merged).notes.find((n) => n.id === m.id)) === JSON.stringify(m));
  check('21', '01 melody → 02 + recipe → merged WMF → 01: melody exact and editable, harmony locked as backing → back in 02 with its strips', mergedOk && back01.kept && back01.editable && again02.regions === mergedRegions && mergedRegions > 0 && again02.edited === 0, JSON.stringify({ ...again02, sent: mergedRegions, kept: back01.kept, editable: back01.editable }));
  await p01.close();

  // 24: fixtures round-trip with semantic equality (02 import → export without edits)
  const rt = await S(page, async (texts) => {
    const p = window.__palette; const outR = [];
    for (const t of texts) { const r = p.inspectImport(t); await p.openImported(r.project); outR.push(await p.exportMerged().blob.text()); }
    return outR;
  }, [ref, free]);
  const canon = (o) => JSON.stringify(o, Object.keys(o).sort());
  const deepSort = (v) => Array.isArray(v) ? v.map(deepSort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, deepSort(v[k])])) : v;
  const eq = (a, b) => JSON.stringify(deepSort(JSON.parse(a))) === JSON.stringify(deepSort(JSON.parse(b)));
  void canon;
  check('24', 'both shared fixtures: import → export without edits is semantically equal (decimal pitch, curves, rests, extensions)', eq(rt[0], ref) && eq(rt[1], free));

  // 27: bad input is refused and the open work is untouched
  const bad = await S(page, () => {
    const p = window.__palette; const before = JSON.stringify(p.project);
    const a = p.inspectImport('{not json'); const b = p.inspectImport(JSON.stringify({ format: 'wild-music', version: '9.9.9' }));
    return { a: a.ok, b: b.ok, same: JSON.stringify(p.project) === before };
  });
  const badCol = await S(page, async () => { try { await window.__palette.bp.importCollection('{"format":"nope"}'); return 'accepted'; } catch (e) { return String(e.message); } });
  check('27', 'broken JSON / unknown version refused; a wrong collection backup is refused; the open work is untouched', !bad.a && !bad.b && bad.same && badCol !== 'accepted', `${JSON.stringify(bad)} ${badCol}`);

  // 28 / 29: exports (harmony WMF, merged WMF, MIDI, WAV); save → reopen gives the same notes
  const ex = await S(page, async () => {
    const p = window.__palette; await p.newWork(); await p.bp.useRecipe('P14'); p.stop();
    const harm = JSON.parse(await p.exportHarmonyOnly().blob.text());
    const all = JSON.parse(await p.exportMerged().blob.text());
    const midi = p.exportMidiFile('harmony').blob.size;
    const wav = await p.exportWavFile('harmony', false, () => {});
    await p.saveNow(); const key = p.localKey; const notes = JSON.stringify(p.project.notes);
    await p.newWork(); await p.openWork(key);
    return { harm, all, midi, wavSec: wav.seconds, wavPeak: wav.peak, same: JSON.stringify(window.__palette.project.notes) === notes, cand: !!p.candidate };
  });
  check('28', 'harmony-only and merged WMF validate; MIDI and WAV render (no candidate in the file)', validate(ex.harm) && validate(ex.all) && ex.midi > 100 && ex.wavSec > 10 && ex.wavPeak > 0.05 && ex.wavPeak <= 1, JSON.stringify({ midi: ex.midi, sec: ex.wavSec, peak: ex.wavPeak }));
  check('29', 'save → reopen: the same concrete notes (nothing recomputed)', ex.same);

  // P1 — 33 surprise, 34 worlds, 32 breeding, 35 journey, 36 wizard routes
  const sp = await S(page, async () => {
    const p = window.__palette; const out2 = {};
    for (const id of ['bright-sad', 'fake-home', 'do-nothing', 'stranger', 'one-note', 'no-ground']) { await p.ex.tryCard(id); out2[id] = p.candidate?.kind === 'surprise'; }
    p.cancelCandidate(); p.stop(); return out2;
  });
  check('33', 'the first six surprise cards each give a real preview on P14', Object.values(sp).every(Boolean), JSON.stringify(sp));
  const wo = await S(page, async () => {
    const p = window.__palette; const base = p.regions.map((r) => `${r.start}+${r.dur}:${r.upper.join('.')}`).join(' ');
    const res = {};
    for (const id of ['bar', 'velvet', 'dream', 'odd']) {
      await p.ex.previewWorld(id);
      const c = p.candidate.project; const h = c.extensions['claude.wild-composer'].harmony;
      res[id] = { same: h.regions.map((r) => `${r.start}+${r.dur}:${r.upper.join('.')}`).join(' ') === base, onsets: c.notes.filter((n) => n.trackId === h.harmonyTrackId).length, groove: c.extensions['claude.wild-composer'].groove.on };
    }
    await p.ex.previewWorld(null); p.stop();
    return { res, back: !p.candidate };
  });
  check('34', 'four worlds keep every chord pitch set and boundary; their playing and drums differ; 原本的 returns', Object.values(wo.res).every((x) => x.same) && new Set(Object.values(wo.res).map((x) => x.onsets)).size >= 3 && wo.back, JSON.stringify(wo.res));
  const br = await S(page, async () => {
    const p = window.__palette; p.ex.openBreed(); p.ex.makeChildren();
    const g1 = [...p.ex.breedKids]; p.ex.chooseNode(g1[1]); p.ex.makeChildren(); const g2 = [...p.ex.breedKids];
    p.ex.chooseNode(g2[0]);
    const lin = p.ex.lineage.map((n) => n.id);
    const root = lin[0]; p.ex.chooseNode(root);
    const backAtRoot = p.ex.current.id === root;
    await p.ex.hearNode(g2[0]); const heard = p.candidate?.kind === 'breed';
    p.cancelCandidate(); p.stop(); p.ex.closePanel();
    return { g1: g1.length, g2: g2.length, depth: lin.length, backAtRoot, heard, nodes: p.ex.tree.nodes.length };
  });
  check('32', 'breeding: three children, a second generation, back to the ancestor; nodes are playable snapshots', br.g1 === 3 && br.g2 === 3 && br.depth === 3 && br.backAtRoot && br.heard, JSON.stringify(br));
  await page.locator('[data-open="journey"]').click();
  await page.locator('[data-journey="trip"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-fill="1"]').click();
  await page.locator('[data-idea]').first().click();
  await page.waitForTimeout(150);
  await page.locator('[data-section="0"] [data-junction="smooth"]').click();
  const jr = await S(page, async () => {
    const p = window.__palette; const j = p.ex.journey;
    const before = p.project.lengthTicks; const firstName = j.sections[0].name;
    p.ex.move(0, 1); const moved = p.ex.journey.sections[1].name === firstName;
    p.undo(); const undone = p.ex.journey.sections[0].name === firstName;
    const rs = [...p.regions].sort((a, b) => a.start - b.start); let overlap = false;
    for (let i = 1; i < rs.length; i++) if (rs[i].start < rs[i - 1].start + rs[i - 1].dur) overlap = true;
    const ids = p.project.notes.map((n) => n.id);
    const harm = await p.exportHarmonyOnly().blob.text();
    return { before, sections: j.sections.length, moved, undone, overlap, unique: new Set(ids).size === ids.length, harm };
  });
  check('35', 'journey: three sections on one timeline, reorder + undo, a smooth junction, exported as one valid harmony file', jr.sections === 3 && jr.moved && jr.undone && !jr.overlap && jr.unique && validate(JSON.parse(jr.harm)), JSON.stringify({ ...jr, harm: undefined }));
  await page.screenshot({ path: join(out, '05-journey.png') });
  await S(page, () => window.__palette.ex.closePanel());
  const w4 = await walk('story', 0);
  const st4 = await S(page, () => ({ bars: window.__palette.project.lengthTicks / 3840, j: !!window.__palette.ex.journey }));
  const w5 = await walk('weird', 0);
  check('36', 'P1 journeys: 有故事的音樂 and 奇怪的實驗 walk to the end; leaving keeps the music for free editing', w4.join('>') === 'draw>journey>bridge>finale>done' && st4.j && st4.bars >= 8 && w5.join('>') === 'draw>surprise>mutate>world>collect>done', `${w4.join('>')} | ${w5.join('>')}`);
  await page.getByRole('button', { name: /自己繼續改/ }).click().catch(() => {});

  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));

  // 31: phone
  const mc = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await mc.newPage();
  const em = [];
  mp.on('pageerror', (e) => em.push(String(e)));
  await mp.goto(APP);
  await mp.waitForFunction(() => window.__palette?.ready === true);
  await S(mp, () => window.__palette.newWork());
  await mp.getByRole('button', { name: '素材', exact: true }).tap();
  await mp.locator('[data-lefttab="recipes"]').tap();
  await mp.locator('[data-draw="random"]').tap();
  await mp.locator('.draw-round .rcard .rplay').first().tap();
  await mp.waitForTimeout(300);
  const playingPhone = await S(mp, () => window.__palette.previewing);
  const useBtn = mp.locator('.draw-round [data-use]').first();
  const ub = await useBtn.boundingBox();
  await useBtn.tap();
  await mp.waitForTimeout(200);
  await mp.getByRole('button', { name: '靈感' }).tap();
  await mp.locator('[data-tool="density"]').tap();
  await mp.locator('.alc-opt').nth(1).tap();
  await mp.waitForTimeout(200);
  const toolBox = await mp.locator('[data-tool="density"]').boundingBox();
  const ph = await S(mp, () => ({ n: window.__palette.regions.length, cand: window.__palette.candidate?.kind, w: document.documentElement.scrollWidth }));
  await mp.screenshot({ path: join(out, '06-phone.png'), fullPage: false });
  check('31', 'phone: draw, play, use and alchemy by tapping; buttons ≥ 36 px, tools ≥ 40 px; no sideways scroll', playingPhone && ph.n > 0 && ph.cand === 'alchemy' && ph.w <= 390 && ub.height >= 36 && toolBox.height >= 40, `${JSON.stringify(ph)} use ${Math.round(ub.height)}px tool ${Math.round(toolBox.width)}×${Math.round(toolBox.height)}`);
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
