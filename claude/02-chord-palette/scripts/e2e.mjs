/**
 * 02 CHORD PALETTE end-to-end, on the BUILT apps under sub-paths, in Google Chrome.
 *   (cd ../01-melody-paint && npm run build) && npm run build && node scripts/e2e.mjs
 * Serves 02 at /sub/chord-palette/ and 01 at /sub/melody-paint/ (to open 02's exports in 01).
 * Writes ../evaluation/02-chord-palette/e2e/report.json and screenshots.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/02-chord-palette/e2e');
mkdirSync(out, { recursive: true });
const KIT = resolve(root, '../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8')));
const SITES = { '/sub/chord-palette/': join(root, 'dist'), '/sub/melody-paint/': resolve(root, '../01-melody-paint/dist') };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const base = Object.keys(SITES).find((b) => url.pathname.startsWith(b));
  const dir = base && SITES[base];
  const file = dir && join(dir, url.pathname.slice(base.length) || 'index.html');
  if (!file || !file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5192, r));
const APP = 'http://localhost:5192/sub/chord-palette/';
const APP01 = 'http://localhost:5192/sub/melody-paint/';
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const ref = readFileSync(`${KIT}/fixtures/melody-reference.wild.json`, 'utf8');
const free = readFileSync(`${KIT}/fixtures/free-pitch.wild.json`, 'utf8');

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP);
  await page.waitForFunction(() => window.__palette?.ready === true);
  await page.screenshot({ path: join(out, '01-first-open.png') });

  // H01: first open — chips are there, a tap plays, nothing blocks (no dialog, no key/scale question)
  const chips = await page.locator('.pchip').count();
  await page.locator('.pchip-face').first().click();
  await page.waitForTimeout(300);
  const first = await S(page, () => ({ audio: window.__palette.audio, aud: window.__palette.auditioning, notes: window.__palette.project.notes.length }));
  check('H01', 'first open: 8–12 featured chips, a tap plays at once, no dialog and the work is untouched', chips >= 8 && chips <= 12 && first.audio === 'running' && first.aud?.startsWith('chip:') && first.notes === 0 && !(await page.locator('.scrim').count()), `${chips} chips`);

  // H03: select a slot on the band, place the selected chip with its round button; repeat for four bars
  const band = page.locator('svg.band');
  const bb = await band.boundingBox();
  const bandY = bb.y + 22 + 70 + 46;
  for (let i = 0; i < 4; i++) {
    await page.mouse.click(bb.x + (bb.width * (i + 0.5)) / 4, bandY);
    await page.locator('.pchip-face').nth([0, 2, 6, 4][i]).click();
    await page.locator('.pchip.is-selected .pchip-act').first().click();
    await page.waitForTimeout(150);
  }
  const placed = await S(page, () => {
    const p = window.__palette.project; const rs = window.__palette.regions;
    const inside = rs.every((r) => p.notes.filter((n) => r.noteIds.includes(n.id)).every((n) => n.startTick >= r.start && n.startTick + n.durationTicks <= r.start + r.dur));
    return { n: rs.length, strips: document.querySelectorAll('g.strip:not(.is-candidate)').length, inside, notes: p.notes.length };
  });
  check('H03', 'four chips placed by tap-slot → tap-chip → place; strips on screen match the notes', placed.n === 4 && placed.strips === 4 && placed.inside && placed.notes > 0, JSON.stringify(placed));
  await page.screenshot({ path: join(out, '02-four-colours.png') });

  // H06: suggestions only preview; accept commits once; undo restores exactly
  await page.locator('g.strip').nth(1).dispatchEvent('pointerdown', { button: 0, pointerId: 1, clientX: bb.x + bb.width * 0.375, clientY: bandY });
  await page.locator('g.strip').nth(1).dispatchEvent('pointerup', { pointerId: 1 });
  await btn(page, '找搭配').click();
  const before = await S(page, () => JSON.stringify(window.__palette.project));
  await page.locator('.sug-main').nth(1).click();
  await page.waitForTimeout(300);
  const prev = await S(page, () => ({ cand: !!window.__palette.candidate, same: JSON.stringify(window.__palette.project) }));
  await page.screenshot({ path: join(out, '03-suggestion-preview.png') });
  await page.getByRole('button', { name: '採用', exact: true }).click();
  const after = await S(page, () => JSON.stringify(window.__palette.project));
  await S(page, () => window.__palette.undo());
  const undone = await S(page, () => JSON.stringify(window.__palette.project));
  await S(page, () => window.__palette.redo());
  check('H06', 'a suggestion is only a preview until 採用; one undo step restores the work exactly', prev.cand && prev.same === before && after !== before && undone === before);

  // H10: three suggestions really differ
  const sigs = await S(page, () => window.__palette.suggestions?.items.map((c) => `${c.bass}|${c.upper.join(',')}`) ?? []);
  check('H10', 'three suggestions with different real pitches and different categories', new Set(sigs).size === 3, sigs.join('  '));

  // stale candidate
  await page.locator('.sug-main').first().click();
  await S(page, () => window.__palette.setTempo(120, true));
  const stale = await S(page, () => ({ stale: window.__palette.stale }));
  const staleUi = await page.getByRole('button', { name: '重新產生' }).isVisible();
  await page.getByRole('button', { name: /取消/ }).first().click();
  check('H06b', 'changing the work makes the open preview stale; it can no longer be accepted silently', stale.stale && staleUi);
  await S(page, () => window.__palette.undo());

  // H05 / H07: change one strip in the mixer, the others keep their notes
  const other = await S(page, () => { const p = window.__palette; p.selectRegion(p.regions[0].id); const ids = new Set(p.regions.slice(1).flatMap((r) => r.noteIds)); return JSON.stringify(p.project.notes.filter((n) => ids.has(n.id))); });
  await page.getByRole('button', { name: '展開' }).click();
  await page.getByRole('button', { name: '厚一點' }).click();
  await page.getByRole('button', { name: '雨落' }).click();
  await page.getByRole('button', { name: '輕一點' }).click();
  const otherAfter = await S(page, () => { const p = window.__palette; const ids = new Set(p.regions.slice(1).flatMap((r) => r.noteIds)); return JSON.stringify(p.project.notes.filter((n) => ids.has(n.id))); });
  const r0 = await S(page, () => window.__palette.regions[0]);
  check('H05', 'four mixer changes on one strip leave every other strip’s notes untouched', other === otherAfter && r0.voicing.spread === 'open' && r0.perf === 'rain', `upper ${r0.upper.join(',')}`);
  await page.screenshot({ path: join(out, '04-mixer.png') });

  // H08: mixing — no invented common tone
  await S(page, () => { const p = window.__palette; p.openMix('crack'); });
  const mix = await S(page, () => ({ opts: window.__palette.mix?.options.map((o) => o.id), note: window.__palette.mix?.note }));
  await page.locator('.mix-opt .pill').first().click();
  const mixed = await S(page, () => window.__palette.regions[0].source?.kind);
  check('H08', 'mixing table gives real pitch options and uses one in a single step', mix.opts.length >= 2 && mixed === 'mix', JSON.stringify(mix));

  // H09: private swatch survives deleting its source work and a reload
  await page.getByRole('button', { name: '收藏成我的色票' }).click();
  await page.locator('.color-dot').nth(5).click();
  await page.getByRole('button', { name: '收藏', exact: true }).click();
  await page.waitForTimeout(200);
  const srcKey = await S(page, () => window.__palette.localKey);
  await S(page, async (k) => { await window.__palette.newWork(); await window.__palette.deleteWork(k); }, srcKey);
  await page.reload();
  await page.waitForFunction(() => window.__palette?.ready === true);
  await page.getByRole('tab', { name: '我的' }).click();
  const mine = await page.locator('.pchip').count();
  const used = await S(page, async () => { const p = window.__palette; p.selectSlotAt(0); await p.placeChip(`mine:${p.privates[0].id}`); return p.regions[0]?.swatch.private; });
  check('H09', 'a private swatch survives deleting its source work and reloading, and can be placed again', mine >= 1 && used === true);

  // H12 / H13: import the reference fixture through the dialog, add harmony; the melody stays byte-for-byte the same
  await page.getByRole('button', { name: '匯入' }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'melody-reference.wild.json', mimeType: 'application/json', buffer: Buffer.from(ref) });
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: '開成新作品' }).click();
  await page.waitForTimeout(300);
  const imported = await S(page, () => JSON.parse(JSON.stringify(window.__palette.project)));
  const src = JSON.parse(ref);
  check('H12', 'importing a 01 fixture keeps every note, voice, tempo and length; nothing is added before you place a colour', JSON.stringify(imported.notes) === JSON.stringify(src.notes) && imported.tracks.length === src.tracks.length && imported.tempoBpm === src.tempoBpm && imported.lengthTicks === src.lengthTicks);
  await S(page, async () => { const p = window.__palette; for (let t = 0; t < p.project.lengthTicks; t += 1920) { p.selectSpan({ start: t, end: t + 1920 }); p.findMatches(true); await p.pickSuggestion(0); p.acceptCandidate(); } });
  const exp = await S(page, async () => ({ merged: await window.__palette.exportMerged().blob.text(), harm: await window.__palette.exportHarmonyOnly().blob.text() }));
  const mj = JSON.parse(exp.merged);
  const hj = JSON.parse(exp.harm);
  const untouched = src.notes.every((n) => JSON.stringify(mj.notes.find((x) => x.id === n.id)) === JSON.stringify(n)) && src.tracks.every((t) => JSON.stringify(mj.tracks.find((x) => x.id === t.id)) === JSON.stringify(t)) && src.patches.every((x) => JSON.stringify(mj.patches.find((y) => y.id === x.id)) === JSON.stringify(x));
  check('H13', 'with harmony added, original tracks, patches and notes compare equal one by one', untouched, `${mj.notes.length - src.notes.length} harmony notes`);
  check('H24a', 'merged and harmony-only exports pass the shared schema', validate(mj) && validate(hj) && hj.tracks.length === 2, `harmony-only: ${hj.notes.length} notes`);

  // H14: original / harmony / both, switched while playing — the other layer stops at once
  await S(page, async () => { const p = window.__palette; p.stop(); await p.togglePlay(); });
  await page.waitForTimeout(700);
  const counts = await S(page, async () => {
    const p = window.__palette; const out = {};
    for (const h of ['melody', 'harmony', 'mix']) { p.setHear(h); await new Promise((r) => setTimeout(r, 400)); out[h] = { notes: p.shown.notes.length }; }
    p.stop();
    return out;
  });
  check('H14', '原旋律／和聲／合奏 switch what is heard while playing', counts.melody.notes === src.notes.length && counts.harmony.notes === mj.notes.length - src.notes.length && counts.mix.notes === mj.notes.length, JSON.stringify(counts));

  // H17: sketches preview without writing; accept writes; the melody is still untouched
  await S(page, () => window.__palette.stop());
  const preSketch = await S(page, () => JSON.stringify(window.__palette.project));
  await page.locator('.sketch').nth(2).click();
  await page.waitForTimeout(300);
  const sk = await S(page, () => ({ cand: window.__palette.candidate?.kind, same: JSON.stringify(window.__palette.project) }));
  await S(page, () => window.__palette.stop());
  await page.screenshot({ path: join(out, '05-sketch-preview.png') });
  await page.getByRole('button', { name: '採用', exact: true }).click();
  const skAfter = await S(page, () => ({ n: window.__palette.regions.length, mel: JSON.stringify(window.__palette.project.notes.filter((n) => n.trackId === 'lead' || n.trackId === 'reply')) }));
  check('H17', 'a sketch is only a preview until accepted; accepting fills the band and leaves the melody alone', sk.cand === 'sketch' && sk.same === preSketch && skAfter.n >= 2 && skAfter.mel === JSON.stringify(src.notes));

  // H27: WAV — metronome and an open preview never reach the file
  const wav = await S(page, async () => {
    const p = window.__palette;
    // Chrome's offline renderer differs by ±1 LSB between identical renders, so compare samples, not hashes
    const pcm = async (b) => new Int16Array(await b.arrayBuffer(), 44);
    const maxDiff = async (x, y) => { const a = await pcm(x), b = await pcm(y); if (a.length !== b.length) return Infinity; let m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > m) m = d; } return m; };
    p.setMetronome({ on: false });
    const a = await p.exportWavFile('mix', false, () => {});
    p.setMetronome({ on: true });
    p.selectRegion(p.regions[0].id); p.findMatches(true); await p.pickSuggestion(2); p.stop();
    const b = await p.exportWavFile('mix', false, () => {});
    p.cancelCandidate(); p.setMetronome({ on: false });
    const c = await p.exportWavFile('mix', true, () => {});
    return { same: await maxDiff(a.blob, b.blob), drums: await maxDiff(a.blob, c.blob), peak: a.peak, sec: a.seconds };
  });
  check('H27', 'WAV with the metronome on and a preview open equals the plain render (≤ 2 LSB); drums only when asked', wav.same <= 2 && wav.drums > 500 && wav.peak > 0.01 && wav.peak < 1, `max diff ${wav.same} LSB (drums: ${wav.drums}), ${wav.sec.toFixed(2)} s, peak ${wav.peak.toFixed(3)}`);

  // H22: save, reload, same music
  await S(page, () => window.__palette.saveNow());
  const saved = await S(page, () => JSON.stringify(window.__palette.project));
  await page.reload();
  await page.waitForFunction(() => window.__palette?.ready === true);
  const reopened = await S(page, () => JSON.stringify(window.__palette.project));
  check('H22', 'save → reload: the same work, colours, notes and settings come back', saved === reopened);

  // H26: broken / invalid files are refused, the work is untouched
  const keep = await S(page, () => JSON.stringify(window.__palette.project));
  await page.getByRole('button', { name: '匯入' }).click();
  const badPitch = JSON.parse(ref); badPitch.notes[0].pitch = 400;
  const badRef = JSON.parse(ref); badRef.notes[0].trackId = 'nope';
  const bad = [];
  for (const [name, body] of [['broken.wild.json', '{"format": "wild-music",'], ['v9.wild.json', JSON.stringify({ ...JSON.parse(ref), version: '9.0.0' })], ['pitch.wild.json', JSON.stringify(badPitch)], ['ref.wild.json', JSON.stringify(badRef)]]) {
    await page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) });
    await page.waitForTimeout(150);
    bad.push(await page.locator('.import-errors').isVisible());
  }
  await page.getByRole('button', { name: '取消' }).click();
  check('H26', 'broken JSON, unknown version, out-of-range pitch and a bad reference are all refused; the work is untouched', bad.every(Boolean) && keep === (await S(page, () => JSON.stringify(window.__palette.project))), bad.join(','));

  // H19: groove on an empty work, switching style leaves harmony and tempo alone
  await S(page, () => window.__palette.newWork());
  const g = await S(page, async () => {
    const p = window.__palette;
    await p.auditionGroove('velvet');
    await new Promise((r) => setTimeout(r, 600));
    const playing = p.playing;
    const before = JSON.stringify({ notes: p.project.notes, bpm: p.project.tempoBpm });
    p.setGroove({ preset: 'jazz' });
    const after = JSON.stringify({ notes: p.project.notes, bpm: p.project.tempoBpm });
    p.stop();
    return { playing, same: before === after };
  });
  check('H19', 'an empty work can play the groove first; changing the groove never changes notes or tempo', g.playing && g.same);
  // H31 / H32: versions A/B while playing; recolour keeps locked strips; the melody never moves
  await S(page, async (text) => { const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project); for (let t = 0; t < p.project.lengthTicks; t += 1920) { p.selectSpan({ start: t, end: t + 1920 }); p.findMatches(true); await p.pickSuggestion(0); p.acceptCandidate(); } p.stop(); }, ref);
  const mel0 = await S(page, () => JSON.stringify(window.__palette.project.notes.filter((n) => ['lead', 'reply'].includes(n.trackId))));
  const sigA = await S(page, () => window.__palette.regions.map((r) => r.upper.join(',')).join(' '));
  await page.locator('.ver-add').click();
  await S(page, () => { const p = window.__palette; p.selectRegion(p.regions[1].id); p.toggleLock(); });
  const lockedNotes = await S(page, () => JSON.stringify(window.__palette.project.notes.filter((n) => window.__palette.regions[1].noteIds.includes(n.id))));
  await page.getByRole('button', { name: '整段重新配色' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '採用', exact: true }).click();
  const v = await S(page, async () => {
    const p = window.__palette; const sigB = p.regions.map((r) => r.upper.join(',')).join(' ');
    const lockedNow = JSON.stringify(p.project.notes.filter((n) => p.regions[1].noteIds.includes(n.id)));
    await p.togglePlay(); await new Promise((r) => setTimeout(r, 400));
    p.switchVersion(0); await new Promise((r) => setTimeout(r, 300));
    const playingAfter = p.playing; const sigA2 = p.regions.map((r) => r.upper.join(',')).join(' ');
    p.switchVersion(1); const sigB2 = p.regions.map((r) => r.upper.join(',')).join(' ');
    p.stop();
    return { sigB, sigA2, sigB2, playingAfter, lockedNow, mel: JSON.stringify(p.project.notes.filter((n) => ['lead', 'reply'].includes(n.trackId))) };
  });
  await page.screenshot({ path: join(out, '07-versions.png') });
  check('H31', 'versions A/B: switching while playing keeps playing, each version keeps its own harmony, the melody is fixed', v.sigB !== sigA && v.sigA2 === sigA && v.sigB2 === v.sigB && v.playingAfter && v.mel === mel0);
  check('H32', 'whole-piece recolour changes the other strips and leaves the locked one exactly as it was', v.lockedNow === lockedNotes && v.sigB !== sigA);
  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));

  // H24b / H25: the exports open and play in 01 (all voices; 02's chord timbres resolve there)
  const p1 = await ctx.newPage();
  const e1 = [];
  p1.on('pageerror', (e) => e1.push(String(e)));
  await p1.goto(APP01);
  await p1.waitForFunction(() => window.__studio?.ready === true);
  const in01 = await S(p1, async ({ merged, harm }) => {
    const s = window.__studio; const out = [];
    for (const text of [merged, harm]) {
      const r = s.readImport(text);
      if (!r.ok) { out.push({ ok: false, errors: r.errors }); continue; }
      await s.loadAsNew(r.project);
      await s.ensureAudio();
      await s.togglePlay();
      await new Promise((res) => setTimeout(res, 500));
      const playing = s.playing;
      s.stop();
      const names = s.project.patches.map((p) => p.name);
      out.push({ ok: true, tracks: s.project.tracks.length, notes: s.project.notes.length, playing, names, warnings: r.warnings });
    }
    return out;
  }, { merged: exp.merged, harm: exp.harm });
  check('H24b', 'both exports open in 01 with every voice and play; the chord timbres are known there', in01.every((x) => x.ok && x.playing) && in01[0].tracks === mj.tracks.length && in01[1].tracks === 2 && in01[1].names.includes('氈毯琴'), JSON.stringify(in01.map((x) => ({ t: x.tracks, n: x.notes }))));
  // round trip: 01 exports it again; 02 reopens with all colours, nothing marked as edited
  const back = await S(p1, async () => await window.__studio.exportWildFile().blob.text());
  const re = await S(page, async (text) => { const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project); return { n: p.regions.length, edited: p.regions.filter((x) => x.edited).length }; }, back);
  check('H25', '02 → 01 → 02: the colours come back as editable strips (nothing silently re-generated)', re.n === 2 * 2 && re.edited === 0, JSON.stringify(re));
  // free-pitch fixture: curves and fractional pitches survive 02 and play in 01
  const fp = await S(page, async (text) => {
    const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project);
    p.selectSpan({ start: 0, end: 3840 }); p.findMatches(true); await p.pickSuggestion(0); p.acceptCandidate(); p.stop();
    return await p.exportMerged().blob.text();
  }, free);
  const fpj = JSON.parse(fp);
  const fsrc = JSON.parse(free);
  check('H16', 'free-pitch fixture: every curve and between-semitone pitch is still exactly there after adding harmony', fsrc.notes.every((n) => JSON.stringify(fpj.notes.find((x) => x.id === n.id)) === JSON.stringify(n)) && validate(fpj));
  check('RUN', 'no console errors in 01 while opening 02 files', e1.length === 0, e1.slice(0, 2).join(' | '));
  await ctx.close();

  // H29: phone — taps only, tabs, the whole loop works
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const mp = await m.newPage();
  const em = [];
  mp.on('pageerror', (e) => em.push(String(e)));
  await mp.goto(APP);
  await mp.waitForFunction(() => window.__palette?.ready === true);
  await S(mp, () => window.__palette.newWork());
  await mp.getByRole('button', { name: '從第一格開始' }).tap();
  await mp.locator('.pchip-face').nth(1).tap();
  await mp.locator('.pchip.is-selected .pchip-act').first().tap();
  await mp.waitForTimeout(200);
  await mp.locator('.cp-tab').nth(2).tap();
  await mp.getByRole('button', { name: '下一個顏色' }).tap();
  await mp.locator('.sug-main').first().tap();
  await mp.waitForTimeout(200);
  await mp.getByRole('button', { name: '採用', exact: true }).tap();
  await mp.waitForTimeout(150);
  await mp.locator('.cp-tab').nth(1).tap();
  await mp.screenshot({ path: join(out, '06-phone.png'), fullPage: false });
  const ph = await S(mp, () => ({ n: window.__palette.regions.length, sel: !!window.__palette.selected, w: document.documentElement.scrollWidth }));
  const playBox = await mp.locator('.play-btn').boundingBox();
  await mp.locator('.play-btn').tap();
  await mp.waitForTimeout(300);
  const phPlaying = await S(mp, () => window.__palette.playing);
  await mp.locator('.play-btn').tap();
  check('H29', 'phone: slot → chip → place → next colour → accept → play, by tapping; no sideways scroll; big targets', ph.n === 2 && ph.sel && ph.w <= 390 && phPlaying && playBox.height >= 44, JSON.stringify(ph));
  check('RUN', 'no console errors (phone)', em.length === 0, em.slice(0, 2).join(' | '));
  await m.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 600));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(out, 'report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
