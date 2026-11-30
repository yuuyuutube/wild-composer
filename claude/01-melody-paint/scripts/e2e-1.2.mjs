/**
 * Phase 1.2 (HARMONY GUIDE) end-to-end on the BUILT apps under sub-paths, in Google Chrome.
 *   npm run build && (cd ../02-chord-palette && npm run build) && node scripts/e2e-1.2.mjs
 * Writes evaluation/01-phase-1.2/e2e/report.json and screenshots.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, process.env.OUT ?? 'evaluation/01-phase-1.2/e2e');
mkdirSync(out, { recursive: true });
const KIT = resolve(root, '../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8')));
const ref = readFileSync(`${KIT}/fixtures/melody-reference.wild.json`, 'utf8');
const free = readFileSync(`${KIT}/fixtures/free-pitch.wild.json`, 'utf8');
const SITES = { '/sub/melody-paint/': join(root, 'dist'), '/sub/chord-palette/': resolve(root, '../02-chord-palette/dist') };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const base = Object.keys(SITES).find((b) => url.pathname.startsWith(b));
  const dir = base && SITES[base];
  const file = dir && join(dir, url.pathname.slice(base.length) || 'index.html');
  if (!file || !file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5186, r));
const APP = 'http://localhost:5186/sub/melody-paint/';
const APP02 = 'http://localhost:5186/sub/chord-palette/';
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });

/** Draw a stroke on the canvas with real pointer events: f(u) = vertical position 0..1 for u in 0..1. */
async function draw(page, x0f, x1f, f, steps = 40) {
  const box = await page.locator('canvas.overlay').boundingBox();
  const at = (u) => [box.x + box.width * (x0f + (x1f - x0f) * u), box.y + box.height * f(u)];
  await page.mouse.move(...at(0)); await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(...at(i / steps));
  await page.mouse.up();
  await page.waitForTimeout(150);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP);
  await page.waitForFunction(() => window.__studio?.ready === true);

  // G01: an old 1.1 work behaves exactly as before (no backing → no guide, same compile)
  const old = await S(page, async () => { const s = window.__studio; await s.newWork(); return { guide: s.guide, picker: s.guidePicker() }; });
  await page.locator('canvas.overlay').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await draw(page, 0.05, 0.45, (u) => 0.5 - 0.2 * Math.sin(u * 6));
  const oldNotes = await S(page, () => window.__studio.project.notes.length);
  check('G01', 'a work without a backing: no guide, drawing works as in 1.1', old.guide === null && old.picker === undefined && oldNotes > 0);

  // G02: blank canvas → 跟著和聲畫 → cards: tapping previews (plays) without changing the work; 套用 applies
  await S(page, () => window.__studio.newWork());
  await page.getByRole('button', { name: /跟著和聲畫/ }).click();
  const cards = await page.locator('.backing-card').count();
  const before = await S(page, () => JSON.stringify(window.__studio.project));
  await page.locator('.backing-card[data-backing="city-night"]').click();
  await page.waitForTimeout(400);
  const prev = await S(page, () => ({ same: JSON.stringify(window.__studio.project), pending: window.__studio.pending?.kind, playing: window.__studio.playing, shownNotes: window.__studio.shown.notes.length }));
  await page.screenshot({ path: join(out, '01-backing-preview.png') });
  await page.locator('.panel-backing').getByRole('button', { name: '套用' }).click();
  const applied = await S(page, () => ({ b: window.__studio.backing?.card, len: window.__studio.project.lengthTicks, regions: window.__studio.guide?.regions.length, active: window.__studio.activeTrackId }));
  check('G02', '7 backing cards; tapping one plays it under the work without changing it; 套用 applies it', cards === 7 && prev.same === before && prev.pending === 'backing' && prev.playing && prev.shownNotes > 0 && applied.b === 'city-night' && applied.regions === 4 && applied.active === 'lead', JSON.stringify(applied));

  // G19 + G08: while it loops, draw in bar 2 (the playhead is elsewhere); the stroke follows bar 2's harmony
  await page.keyboard.press('Escape');
  await S(page, () => window.__studio.setTool('draw'));
  await page.waitForTimeout(200);
  const ph = await S(page, () => window.__studio.playheadTick());
  await draw(page, 0.27, 0.48, () => 0.5 + 0.0, 30);
  const g8 = await S(page, () => {
    const s = window.__studio; const g = s.guide;
    const mine = s.project.notes.filter((n) => n.trackId === 'lead');
    return { playing: s.playing, mine: mine.map((n) => ({ t: n.startTick, p: n.pitch, core: g.at(n.startTick).core.includes(n.pitch % 12), region: g.regions.indexOf(g.at(n.startTick)) })) };
  });
  check('G19', 'drawing while the backing loops: playback never stops, the new notes are in the work', g8.playing && g8.mine.length > 0);
  check('G08', 'notes take the harmony of the bar they land in (bar 2), not the playhead\'s', g8.mine.every((n) => n.region === 1 || n.region === 2) && g8.mine.filter((n) => n.t % 960 === 0).every((n) => n.core), `playhead was at ${Math.round(ph)}; ${JSON.stringify(g8.mine.slice(0, 4))}`);
  await page.screenshot({ path: join(out, '02-drawing-over-backing.png') });

  // G20: backing can't be selected/erased while locked; mute and lock are separate; everything goes back
  const lock = await S(page, () => {
    const s = window.__studio; const b = s.backing;
    s.select(s.project.notes.filter((n) => b.trackIds.includes(n.trackId)).map((n) => n.id));
    const selLocked = s.sel.size;
    s.setActiveTrack(b.trackIds[0]);
    const activeStays = s.activeTrackId === 'lead';
    s.toggleBackingMute(); const muted = s.backingMuted(); const stillLocked = s.lockedTracks.size === 2;
    s.toggleBackingMute();
    s.setGuide({ show: false }); const hidden = !s.guideCfg.show; s.setGuide({ show: true });
    return { selLocked, activeStays, muted, stillLocked, hidden, back: !s.backingMuted() && s.guideCfg.show };
  });
  check('G20', 'locked backing is never selected or made active; mute, lock and guide display are independent and reversible', lock.selLocked === 0 && lock.activeStays && lock.muted && lock.stillLocked && lock.hidden && lock.back, JSON.stringify(lock));

  // G14 + G21 + G17: compare another backing (A/B): the melody never changes; cancel restores; an open dice candidate goes stale
  const mel = await S(page, () => JSON.stringify(window.__studio.project.notes.filter((n) => n.trackId === 'lead')));
  await S(page, async () => { await window.__studio.rollDice('inspire'); });
  const candBefore = await S(page, () => window.__studio.candidate?.stale);
  await page.locator('.backing-card[data-backing="royal"]').click().catch(async () => { await page.locator('.rail-btn[title^="和聲底色"]').click(); await page.locator('.backing-card[data-backing="royal"]').click(); });
  await page.waitForTimeout(300);
  const ab = await S(page, () => ({ pending: window.__studio.pending?.label, mel: JSON.stringify(window.__studio.shown.notes.filter((n) => n.trackId === 'lead')), project: window.__studio.backing?.card }));
  await S(page, () => window.__studio.cancelPending());
  const afterCancel = await S(page, () => ({ card: window.__studio.backing?.card, mel: JSON.stringify(window.__studio.project.notes.filter((n) => n.trackId === 'lead')) }));
  check('G21', 'A/B: another backing is heard under the same melody; cancelling leaves the work as it was', ab.pending?.includes('青春的陰影') && ab.mel === mel && afterCancel.card === 'city-night' && afterCancel.mel === mel);
  await S(page, () => window.__studio.applyBackingNow('royal'));
  const stale = await S(page, () => window.__studio.candidate ? window.__studio.candidate.stale || window.__studio.isCandidateStale?.() : 'gone');
  const melAfter = await S(page, () => JSON.stringify(window.__studio.project.notes.filter((n) => n.trackId === 'lead')));
  check('G14', 'replacing the backing never touches the accepted melody notes', melAfter === mel);
  check('G17', 'an open dice candidate is stale (or dropped) once the backing changes', candBefore === false && (stale === true || stale === 'gone'), String(stale));
  await S(page, () => window.__studio.cancelCandidate?.());

  // G15: dice in two different chord regions give chord-aware material
  const dice = await S(page, async () => {
    const s = window.__studio; const g = s.guide; const out = [];
    for (const at of [0, 7680]) {
      s.cursorTick = at; s.stop(); s.cursorTick = at;
      await s.rollDice('inspire');
      const ns = s.candidate?.built.notes ?? [];
      const longs = ns.filter((n) => n.durationTicks >= 720 || n.startTick % 960 === 0);
      out.push({ at, n: ns.length, onCore: longs.filter((n) => g.at(n.startTick)?.core.includes(n.pitch % 12)).length, longs: longs.length });
      s.cancelCandidate();
    }
    return out;
  });
  check('G15', 'dice in different chord regions land their held / on-beat notes on that region\'s chord tones', dice.every((d) => d.n > 0 && d.longs > 0 && d.onCore / d.longs >= 0.7), JSON.stringify(dice));

  // G13 + follow harmony: a long held note across bars stays one note; 跟著和聲分段 is an explicit preview
  const follow = await S(page, () => {
    const s = window.__studio; const g = s.guide;
    const long = { id: 'long1', trackId: 'lead', startTick: 1920, durationTicks: 3840, pitch: 64, velocity: 0.7 };
    s.commit({ ...s.project, notes: [...s.project.notes, long] }, 'test');
    s.select(['long1']);
    const crossing = g.between(1920, 5760).length;
    return { crossing, kept: s.project.notes.find((n) => n.id === 'long1').durationTicks };
  });
  await page.getByRole('button', { name: /跟著和聲分段/ }).click();
  const split = await S(page, () => ({ pending: window.__studio.pending?.kind, parts: window.__studio.shown.notes.filter((n) => n.id.startsWith('long1')).length, real: window.__studio.project.notes.filter((n) => n.id.startsWith('long1')).length }));
  await S(page, () => window.__studio.cancelPending());
  check('G13', 'a long note across a chord change is kept whole; 跟著和聲分段 is only a preview until 套用', follow.crossing === 2 && follow.kept === 3840 && split.pending === 'follow-split' && split.parts === 2 && split.real === 1, JSON.stringify(split));
  await S(page, () => window.__studio.undo());

  // G28 / G26: exports — melody only, full ensemble (valid WMF), WAV scopes (no metronome / candidate)
  const exp = await S(page, async () => {
    const s = window.__studio;
    const melodyOnly = JSON.parse(await s.exportWildFile('melody').blob.text());
    const all = JSON.parse(await s.exportWildFile('all').blob.text());
    s.setMetronome({ on: true });
    const ids = new Set(s.project.tracks.filter((t) => !s.backing.trackIds.includes(t.id)).map((t) => t.id));
    const wMel = await s.exportWavFile(ids, () => {}, false);
    const wAll = await s.exportWavFile(undefined, () => {}, false);
    const wDrums = await s.exportWavFile(undefined, () => {}, true);
    s.setMetronome({ on: false });
    return { melodyOnly, all, sizes: [wMel.peak, wAll.peak, wDrums.peak].map((x) => +x.toFixed(3)), secs: [wMel.seconds, wAll.seconds, wDrums.seconds].map((x) => +x.toFixed(2)) };
  });
  check('G26', 'melody-only and full exports pass the shared schema; melody-only has no backing voices', validate(exp.melodyOnly) && validate(exp.all) && exp.melodyOnly.tracks.length === 1 && exp.all.tracks.length === 3, `${exp.melodyOnly.notes.length} / ${exp.all.notes.length} notes`);
  check('G28', 'three WAV scopes render (melody / + backing / + drums), all under full scale', exp.sizes.every((p) => p > 0.01 && p < 1) && exp.sizes[1] !== exp.sizes[0], `peaks ${exp.sizes.join(' / ')}, seconds ${exp.secs.join(' / ')}`);

  // G03 / G04 in the real UI: a 02 file (from the built 02) brought in through the panel with roles
  const p02 = await ctx.newPage();
  await p02.goto(APP02);
  await p02.waitForFunction(() => window.__palette?.ready === true);
  const from02 = await S(p02, async (text) => {
    const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project);
    for (let t = 0; t < p.project.lengthTicks; t += 1920) { p.selectSpan({ start: t, end: t + 1920 }); p.findMatches(true); await p.pickSuggestion(0); p.acceptCandidate(); }
    p.stop();
    return { harm: await p.exportHarmonyOnly().blob.text(), merged: await p.exportMerged().blob.text() };
  }, ref);
  await p02.close();
  await S(page, () => window.__studio.newWork());
  await draw(page, 0.05, 0.4, (u) => 0.45 + 0.1 * u);
  const myMel = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await page.locator('.rail-btn[title^="和聲底色"]').click().catch(() => {});
  if (!(await page.locator('.panel-backing').isVisible())) await page.locator('.rail-btn[title^="和聲底色"]').click();
  await page.locator('.panel-backing input[type=file]').setInputFiles({ name: 'harmony.wild.json', mimeType: 'application/json', buffer: Buffer.from(from02.harm) });
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(out, '03-import-roles.png') });
  const rolesShown = await page.locator('.role-list li').count();
  await page.getByRole('button', { name: '加入目前作品' }).click();
  await page.waitForTimeout(200);
  const g3 = await S(page, () => { const s = window.__studio; return { b: s.backing?.source, regions: s.guide?.regions.length, known: s.guide?.regions.every((r) => r.confidence === 'known'), len: s.project.lengthTicks }; });
  const melKept = await S(page, (m) => JSON.stringify(window.__studio.project.notes.filter((n) => JSON.parse(m).some((x) => x.id === n.id))) === m, myMel);
  check('G03', '02 harmony-only WMF comes in as a backing (role dialog), with a known guide; my melody is unchanged', rolesShown === 2 && g3.b === 'import' && g3.regions > 0 && g3.known && melKept, JSON.stringify(g3));
  // merged file opened through 匯入 → 「當伴奏，在上面畫」: melody voices stay editable, the harmony is the locked backing
  const g4 = await S(page, async (text) => {
    const s = window.__studio; const r = s.readImport(text);
    const { suggestRolesFor } = window; void suggestRolesFor;
    const roles = { backing: [], melody: [] };
    const ext = r.project.extensions['claude.wild-composer'].harmony;
    roles.backing = [ext.harmonyTrackId, ext.bassTrackId];
    roles.melody = r.project.tracks.map((t) => t.id).filter((id) => !roles.backing.includes(id));
    await s.importBacking(r.project, roles, 'new');
    return { locked: [...s.lockedTracks], melodyLocked: s.lockedTracks.has('lead') || s.lockedTracks.has('reply'), all: s.project.tracks.length, playingVoices: s.project.notes.length };
  }, from02.merged);
  check('G04', '02 melody + harmony WMF: every voice is there; the melody voices stay editable, only the chosen harmony is the backing', g4.locked.length === 2 && !g4.melodyLocked && g4.all === 4, JSON.stringify(g4));
  // and back to 02: the 01 work with its backing opens in 02 with strips (G26)
  const back = await S(page, async () => await window.__studio.exportWildFile('all').blob.text());
  const p02b = await ctx.newPage();
  await p02b.goto(APP02);
  await p02b.waitForFunction(() => window.__palette?.ready === true);
  const in02 = await S(p02b, async (text) => { const p = window.__palette; const r = p.inspectImport(text); await p.openImported(r.project); return { regions: p.regions.length, edited: p.regions.filter((x) => x.edited).length, notes: p.project.notes.length }; }, back);
  await p02b.close();
  check('G26b', '01 → 02: the work comes back to 02 with its strips, nothing marked as edited', in02.regions > 0 && in02.edited === 0, JSON.stringify(in02));

  // G24: fixtures unchanged by the new code (import → export without edits)
  const g24 = await S(page, async ({ ref, free }) => { const s = window.__studio; const out = []; for (const t of [ref, free]) { const r = s.readImport(t); await s.loadAsNew(r.project); out.push(await s.exportWildFile().blob.text()); } return out; }, { ref, free });
  const same = (a, b) => JSON.stringify(JSON.parse(a).notes) === JSON.stringify(JSON.parse(b).notes) && JSON.stringify(JSON.parse(a).extensions ?? {}) === JSON.stringify(JSON.parse(b).extensions ?? {});
  check('G24', 'both shared fixtures export again with identical notes and extensions', same(g24[0], ref) && same(g24[1], free));

  // G30: reload — backing and guide settings come back
  await S(page, async () => { const s = window.__studio; await s.newWork(); s.applyBackingNow('return-home'); s.setGuideStrength('strong'); s.setGuide({ show: true }); await s.saveNow(); });
  await page.reload();
  await page.waitForFunction(() => window.__studio?.ready === true);
  const g30 = await S(page, () => ({ card: window.__studio.backing?.card, strength: window.__studio.guideCfg.strength, regions: window.__studio.guide?.regions.length }));
  check('G30', 'after a reload the backing, the guide strength and the regions are back', g30.card === 'return-home' && g30.strength === 'strong' && g30.regions === 4, JSON.stringify(g30));

  // G32: fast repeated previews / cancels / play-stop leave nothing stuck
  const g32 = await S(page, async () => {
    const s = window.__studio; const e = window.__engine;
    for (let i = 0; i < 12; i++) { await s.previewBacking(['pop-loop', 'royal', 'city-night'][i % 3]); if (i % 4 === 3) s.cancelPending(); await new Promise((r) => setTimeout(r, 60)); }
    s.cancelPending(); s.stop();
    await new Promise((r) => setTimeout(r, 300));
    return { session: !!e.session, playing: s.playing, pending: !!s.pending };
  });
  check('G32', 'rapid backing previews, cancels and stop leave no running session or pending state', !g32.session && !g32.playing && !g32.pending, JSON.stringify(g32));
  check('RUN', 'no console errors (desktop)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // G31: phone, taps: open the panel, preview, apply, draw
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const mp = await m.newPage();
  const em = [];
  mp.on('pageerror', (e) => em.push(String(e)));
  await mp.goto(APP);
  await mp.waitForFunction(() => window.__studio?.ready === true);
  await S(mp, () => window.__studio.newWork());
  await mp.getByRole('button', { name: /跟著和聲畫/ }).tap();
  await mp.locator('.backing-card').nth(1).tap();
  await mp.waitForTimeout(300);
  await mp.locator('.panel-backing').getByRole('button', { name: '套用' }).tap();
  await mp.screenshot({ path: join(out, '04-phone-panel.png') });
  const phone = await S(mp, () => ({ b: window.__studio.backing?.card, w: document.documentElement.scrollWidth }));
  const cardBox = await mp.locator('.backing-card').first().boundingBox();
  check('G31', 'phone: choose and apply a backing by tapping; cards are real touch targets; no sideways scroll', phone.b === 'nostalgic' && cardBox.height >= 44 && phone.w <= 390, `${Math.round(cardBox.width)}×${Math.round(cardBox.height)}`);
  check('RUN', 'no console errors (phone)', em.length === 0, em.slice(0, 2).join(' | '));
  await m.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 700));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(out, 'report.json'), JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
