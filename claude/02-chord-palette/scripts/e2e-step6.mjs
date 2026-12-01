/**
 * STEP 6 — the whole 01 + 02 creation flow as one journey, on the BUILT apps,
 * served in the deployed layout (…/claude/ = 01, …/claude/02-chord-palette/ = 02)
 * so the one-click hand-over works exactly as on the site.
 *   (cd ../01-melody-paint && npm run build) && npm run build && node scripts/e2e-step6.mjs
 * Writes ../evaluation/step6/{report.json, *.png, the finished files}.
 *
 * S1–S10 are the ten points of the STEP 6 brief. Mostly real clicks; page
 * evaluation only to read state (and for drawing helpers that 01 has no button for).
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/step6');
mkdirSync(out, { recursive: true });
const KIT = resolve(root, '../../docs/wild-composer-kit');
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(readFileSync(`${KIT}/contracts/wmf-melody-v0.1.schema.json`, 'utf8')));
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
await new Promise((r) => server.listen(5199, r));
const O = 'http://localhost:5199';
const A01 = `${O}/wc/claude/`;
const A02 = `${O}/wc/claude/02-chord-palette/`;
const results = [];
const notes = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });
/** Theory words a no-theory user should not meet by default (chord symbols, scale / function names, BPM). */
const THEORY = /(?<![A-Za-z])[A-G][b#]?(maj7|maj9|m7b5|m7|m9|m11|7|9|11|13|sus[24]|add9|dim|aug|m)(?![A-Za-z])|\bBPM\b|和弦進行|調性|大調|小調|屬七|主和弦|音階|tonic|dominant|voicing/;
const theoryAudit = [];
async function audit(page, where) {
  const text = await S(page, () => document.body.innerText);
  const hits = [...new Set((text.match(new RegExp(THEORY, 'g')) ?? []))];
  theoryAudit.push({ where, hits });
}
const melOf = (p) => {
  const h = p.extensions?.['claude.wild-composer']?.harmony;
  const harm = h ? [h.harmonyTrackId, h.bassTrackId] : [];
  return p.notes.filter((n) => !harm.includes(n.trackId)).map((n) => JSON.stringify({ ...n, trackId: undefined })).sort();
};
async function draw(page, x0f, x1f, f, steps = 40) {
  const box = await page.locator('canvas.overlay').boundingBox();
  const at = (u) => [box.x + box.width * (x0f + (x1f - x0f) * u), box.y + box.height * f(u)];
  await page.mouse.move(...at(0)); await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(...at(i / steps));
  await page.mouse.up();
  await page.waitForTimeout(150);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${page.url().includes('02-chord') ? '02' : '01'}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${page.url().includes('02-chord') ? '02' : '01'}: ${m.text()}`); });

  // ── S1 / S2: 02 wizard 「今天完全沒有靈感」 — choose by listening: recipe, change, drums, timbre ──
  await page.goto(`${A02}#guide`);
  await page.waitForFunction(() => window.__palette?.ready === true);
  await page.waitForSelector('[data-entry="noidea"]');
  await audit(page, '02 wizard entries');
  await page.locator('[data-entry="noidea"]').click();
  await page.waitForTimeout(300);
  const heard = [];
  const chosen = [];
  for (let k = 0; k < 8; k++) {
    const kind = await S(page, () => window.__palette.wizard?.steps[window.__palette.wizard.index].kind);
    if (kind === 'done') break;
    const card = page.locator('.wz-card').nth(kind === 'feel' ? 0 : 1);
    chosen.push(`${kind}:${(await card.locator('strong').textContent())?.trim()}`);
    await card.click();
    await page.waitForTimeout(350);
    heard.push(await S(page, () => window.__palette.playing && !!window.__palette.candidate));
    await audit(page, `02 wizard ${kind}`);
    if (kind === 'draw') await shot(page, '01-02-wizard-draw');
    await btn(page, '下一步').click();
    await page.waitForTimeout(200);
  }
  await page.waitForFunction(() => window.__palette.saveState === 'saved', null, { timeout: 5000 }).catch(() => {});
  const s1 = await S(page, () => {
    const p = window.__palette;
    const h = p.project.extensions['claude.wild-composer'].harmony;
    const t = (id) => p.project.patches.find((x) => x.id === p.project.tracks.find((y) => y.id === id).patchId)?.name;
    return { step: p.wizard?.steps[p.wizard.index].kind, regions: p.regions.filter((r) => r.upper.length).length, groove: p.grooveCfg.on ? p.grooveCfg.preset : null, timbre: t(h.harmonyTrackId), tempo: p.project.tempoBpm, title: p.project.title, len: p.project.lengthTicks, save: p.saveState, key: p.localKey };
  });
  await shot(page, '02-02-wizard-done');
  check('S1', '02 wizard 「今天完全沒有靈感」 walked to the end; every choice was heard before it was taken', s1.step === 'done' && s1.regions > 0 && heard.every(Boolean) && s1.save === 'saved', `${chosen.join(' → ')} | ${JSON.stringify(s1)}`);
  check('S2', 'the chosen recipe, drums and timbre are in the work (not just previewed)', !!s1.groove && !!s1.timbre && s1.len >= 3840, `drums ${s1.groove}, harmony timbre ${s1.timbre}, ${s1.tempo} BPM`);
  const work02 = await S(page, async () => JSON.parse(await window.__palette.exportMerged().blob.text()));

  // ── S3: into 01 with one click (02 saved first; a new 01 work; harmony = locked backing; guide known) ──
  await Promise.all([page.waitForURL((u) => u.pathname === '/wc/claude/'), page.locator('[data-send01="free"]').click()]);
  await page.waitForFunction(() => window.__studio?.ready === true && !!window.__studio.backing);
  await page.waitForTimeout(300);
  const s3 = await S(page, () => {
    const s = window.__studio; const g = s.guide;
    return { locked: [...s.lockedTracks], regions: g?.regions.length, known: g?.regions.every((r) => r.confidence === 'known'), groove: s.grooveCfg.on ? s.grooveCfg.preset : null, tempo: s.project.tempoBpm, hash: location.hash, notes: s.project.notes.map((n) => [n.startTick, n.durationTicks, n.pitch]).sort(), key: s.localKey };
  });
  const sent = work02.notes.map((n) => [n.startTick, n.durationTicks, n.pitch]).sort();
  await shot(page, '03-01-received');
  await audit(page, '01 after hand-over');
  check('S3', 'one click 「帶去 01 畫旋律」: 01 opens a new work, the harmony is the locked backing with a known guide; notes, drums and tempo arrive unchanged', s3.locked.length === 2 && s3.regions === work02.extensions['claude.wild-composer'].harmony.regions.length && s3.known && JSON.stringify(s3.notes) === JSON.stringify(sent) && s3.groove === s1.groove && s3.tempo === s1.tempo && s3.hash === '', JSON.stringify({ ...s3, notes: s3.notes.length }));

  // ── S4 / S5: a melody in 01 by hand, then dice and a stamp; the guide leads held notes onto chord tones ──
  await S(page, () => window.__studio.setTool('draw'));
  await draw(page, 0.04, 0.3, (u) => 0.5 - 0.15 * Math.sin(u * Math.PI));
  await draw(page, 0.34, 0.48, () => 0.42);
  const drawn = await S(page, () => window.__studio.project.notes.filter((n) => !window.__studio.lockedTracks.has(n.trackId)).length);
  await S(page, async () => { const s = window.__studio; s.cursorTick = 3840 * 2; await s.rollDice('inspire'); s.acceptCandidate(); s.stop(); });
  await btn(page, '印章').click();
  await page.locator('.stamp-pick', { hasText: '山丘' }).click();
  await page.waitForTimeout(150);
  await S(page, () => { window.__studio.acceptCandidate(); window.__studio.stop(); });
  await btn(page, '印章').click().catch(() => {});
  const s5 = await S(page, () => {
    const s = window.__studio; const g = s.guide;
    const mel = s.project.notes.filter((n) => !s.lockedTracks.has(n.trackId));
    const held = mel.filter((n) => (n.durationTicks >= 720 || n.startTick % 960 === 0) && Math.abs(n.pitch - Math.round(n.pitch)) < 1e-6 && !n.pitchCurve);
    const on = held.filter((n) => g.at(n.startTick)?.core.includes(((Math.round(n.pitch) % 12) + 12) % 12));
    return { mel: mel.length, held: held.length, on: on.length, strength: s.guideCfg.strength };
  });
  await shot(page, '04-01-melody');
  check('S4', '01 free editing: strokes drawn on the canvas over the backing become melody notes (the backing is untouched)', drawn > 0, `${drawn} notes from two strokes`);
  check('S5', 'dice and a stamp add material that follows the harmony guide: most held / on-beat notes land on that bar\'s chord tones', s5.mel > drawn && s5.held > 0 && s5.on / s5.held >= 0.6, JSON.stringify(s5));
  const melody01 = await S(page, async () => JSON.parse(await window.__studio.exportWildFile('all').blob.text()));
  writeFileSync(join(out, 'flow-01-melody-over-02.wild.json'), JSON.stringify(melody01, null, 2));
  // 01's guided route from the same harmony (the 「一步步」 hand-over): open 02 again in a second tab
  const p2 = await ctx.newPage();
  await p2.goto(A02);
  await p2.waitForFunction(() => window.__palette?.ready === true);
  await S(p2, async (k) => { await window.__palette.openWork(k); window.__palette.stop(); }, s1.key);
  await S(p2, async () => { await window.__palette.startWizard('continue'); });
  for (let k = 0; k < 6 && (await S(p2, () => window.__palette.wizard.steps[window.__palette.wizard.index].kind)) !== 'done'; k++) { await btn(p2, '跳過').click(); await p2.waitForTimeout(120); }
  await Promise.all([p2.waitForURL((u) => u.pathname === '/wc/claude/'), p2.locator('[data-send01="guide"]').click()]);
  await p2.waitForFunction(() => window.__studio?.ready === true && !!window.__studio.wizard);
  const wz = [];
  for (let k = 0; k < 10; k++) {
    const id = await S(p2, () => { const w = window.__studio.wizard; return w ? (w.choosing ? 'choose' : w.route[w.step] ?? 'done') : null; });
    wz.push(id);
    if (!id || id === 'done') break;
    const n = await p2.locator('.wizard-options .wizard-card').count();
    if (!n) { await btn(p2, '跳過').click(); await p2.waitForTimeout(150); continue; }
    await p2.locator('.wizard-options .wizard-card').nth(Math.min(1, n - 1)).click();
    await p2.waitForTimeout(300);
    await btn(p2, '下一步').click();
    await p2.waitForTimeout(200);
  }
  const g4 = await S(p2, () => { const s = window.__studio; return { backing: s.lockedTracks.size, lead: s.project.notes.filter((n) => !s.lockedTracks.has(n.trackId)).length, tempo: s.project.tempoBpm }; });
  await shot(p2, '05-01-wizard-from-02');
  await audit(p2, '01 wizard done');
  check('S4b', '「帶去 01，一步步寫旋律」 opens 01\'s guided route on the same harmony and it walks to the end with a melody', wz.at(-1) === 'done' && g4.backing === 2 && g4.lead > 0, `${wz.join(' → ')} ${JSON.stringify(g4)}`);
  await p2.close();

  // ── S6 / S7: back to 02 with one click; other harmonies under the SAME melody; the melody never changes ──
  await btn(page, '匯出').click().catch(async () => { await page.getByRole('button', { name: /匯出|帶走/ }).first().click(); });
  await page.waitForSelector('[data-send02]');
  await Promise.all([page.waitForURL((u) => u.pathname === '/wc/claude/02-chord-palette/'), page.locator('[data-send02]').click()]);
  await page.waitForFunction(() => window.__palette?.ready === true && window.__palette.bp.draw?.cards.length === 3, null, { timeout: 15000 });
  const in02 = await S(page, () => { const p = window.__palette; return { regions: p.regions.length, edited: p.regions.filter((r) => r.edited).length, tab: p.bp.libTab, cards: p.bp.draw.cards.map((c) => c.tendency), key: p.localKey }; });
  await shot(page, '06-02-back-with-melody');
  await audit(page, '02 back with the melody');
  const m01 = melOf(melody01);
  const explore = await S(page, async () => {
    const p = window.__palette;
    const melOf = (q) => { const h = q.extensions['claude.wild-composer'].harmony; return q.notes.filter((n) => n.trackId !== h.harmonyTrackId && n.trackId !== h.bassTrackId).map((n) => JSON.stringify({ ...n, trackId: undefined })).sort(); };
    const sigA = p.regions.map((r) => r.upper.join('.')).join(' ');
    p.addVersion();
    const tried = [];
    for (const c of p.bp.draw.cards) { await p.bp.withMelody(c.recipeId, c.transpose); tried.push(JSON.stringify(melOf(p.candidate.project))); }
    p.acceptCandidate(); p.stop();
    const sigB = p.regions.map((r) => r.upper.join('.')).join(' ');
    const melB = JSON.stringify(melOf(p.project));
    p.switchVersion(0); const melA = JSON.stringify(melOf(p.project)); const backA = p.regions.map((r) => r.upper.join('.')).join(' ') === sigA;
    p.switchVersion(1); p.stop();
    return { tried, melB, melA, sigChanged: sigA !== sigB, backA };
  });
  const m01s = JSON.stringify(m01);
  check('S6', 'one click 「帶去 02 配和聲」: 02 opens the work with its strips (none marked edited) and three other harmonies for this melody; a version B takes one, A is still there', in02.regions > 0 && in02.edited === 0 && in02.tab === 'recipes' && in02.cards.join() === 'fit,contrast,surprise' && explore.sigChanged && explore.backA, JSON.stringify(in02));
  check('S7', 'the melody is identical (every note, id, curve) after 01 → 02, while auditioning three harmonies, after choosing one, and in both versions', explore.tried.every((t) => t === m01s) && explore.melB === m01s && explore.melA === m01s);

  // S6b: the same exploration by tapping: 用這組 → 「做成新版本」 → 採用 (the earlier harmony stays as a version)
  const vBefore = await S(page, () => window.__palette.versions?.list.length ?? 1);
  await page.locator('.draw-round [data-use]').nth(1).click();
  await page.locator('[data-apply="version"]').click();
  await page.waitForTimeout(250);
  await page.locator('.cand-bar .pill-solid').click();
  await page.waitForTimeout(200);
  const v6 = await S(page, () => { const p = window.__palette; const q = p.project; const h = q.extensions['claude.wild-composer'].harmony; return { n: p.versions?.list.length, mel: JSON.stringify(q.notes.filter((n) => n.trackId !== h.harmonyTrackId && n.trackId !== h.bassTrackId).map((n) => JSON.stringify({ ...n, trackId: undefined })).sort()) }; });
  await S(page, () => window.__palette.stop());
  check('S6b', 'tapping 用這組 → 「做成新版本」 → 採用 adds a version and keeps the melody exact', v6.n === vBefore + 1 && v6.mel === m01s, `versions ${vBefore} → ${v6.n}`);

  // ── S8: wizard ↔ free editing in both apps never loses the work ──
  const sw02 = await S(page, async () => {
    const p = window.__palette; const before = JSON.stringify(p.project);
    await p.startWizard('continue'); const inWiz = !!p.wizard;
    p.wizardExit(); const same = JSON.stringify(p.project) === before;
    return { inWiz, same, versions: p.versions?.list.length };
  });
  await page.getByRole('button', { name: '帶我一步步做' }).first().click();
  await page.locator('[data-entry="mymelody"]').click();
  await page.waitForTimeout(250);
  await page.locator('.wz-card').first().click(); await page.waitForTimeout(250);
  await btn(page, '下一步').click();
  await page.getByRole('button', { name: '離開' }).click();
  const sw02b = await S(page, () => { const p = window.__palette; return { wiz: p.wizard, versions: p.versions?.list.length, regions: p.regions.length, resume: !!p.savedWizard }; });
  const melAfterWiz = await S(page, () => { const q = window.__palette.project; const h = q.extensions['claude.wild-composer'].harmony; return JSON.stringify(q.notes.filter((n) => n.trackId !== h.harmonyTrackId && n.trackId !== h.bassTrackId).map((n) => JSON.stringify({ ...n, trackId: undefined })).sort()); });
  check('S8', 'switching in and out of the 02 wizard keeps everything (the older harmonies stay as versions, the melody stays exact, the session can be resumed)', sw02.inWiz && sw02.same && sw02b.wiz === null && sw02b.versions === 3 && sw02b.resume && melAfterWiz === m01s, JSON.stringify({ ...sw02, ...sw02b }));
  const final02 = await S(page, async () => { await window.__palette.saveNow(); return { key: window.__palette.localKey, wmf: await window.__palette.exportMerged().blob.text() }; });

  // ── S9: save, reload, reopen (both apps) — same concrete notes ──
  await page.reload();
  await page.waitForFunction(() => window.__palette?.ready === true);
  const re02 = await S(page, async (k) => { const p = window.__palette; if (p.localKey !== k) await p.openWork(k); return await p.exportMerged().blob.text(); }, final02.key);
  const p01 = await ctx.newPage();
  await p01.goto(A01);
  await p01.waitForFunction(() => window.__studio?.ready === true);
  const re01 = await S(p01, async (k) => { const s = window.__studio; if (s.localKey !== k) await s.openWork(k); s.stop(); return await s.exportWildFile('all').blob.text(); }, s3.key);
  const sameNotes = (a, b) => JSON.stringify(JSON.parse(a).notes.map((n) => JSON.stringify(n)).sort()) === JSON.stringify(JSON.parse(b).notes.map((n) => JSON.stringify(n)).sort());
  check('S9', 'after a reload, both apps reopen their works with exactly the same notes', sameNotes(re02, final02.wmf) && sameNotes(re01, JSON.stringify(melody01)));

  // ── S10: WAV / MIDI / WMF from both apps; compatibility both ways ──
  const ex02 = await S(page, async () => {
    const p = window.__palette;
    const wav = await p.exportWavFile('mix', p.grooveCfg.on, () => {});
    const head = new Uint8Array(await wav.blob.slice(0, 12).arrayBuffer());
    const midi = new Uint8Array(await p.exportMidiFile('mix').blob.arrayBuffer());
    const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
    return { riff: String.fromCharCode(...head.slice(0, 4)) + String.fromCharCode(...head.slice(8, 12)), sec: wav.seconds, peak: wav.peak, midi: String.fromCharCode(...midi.slice(0, 4)), wavB64: await b64(wav.blob), midiB64: await b64(p.exportMidiFile('mix').blob), len: p.project.lengthTicks, bpm: p.project.tempoBpm };
  });
  const ex01 = await S(p01, async () => {
    const s = window.__studio;
    const wav = await s.exportWavFile(undefined, () => {}, s.grooveCfg.on);
    const head = new Uint8Array(await wav.blob.slice(0, 12).arrayBuffer());
    const midi = new Uint8Array(await s.exportMidiFile().blob.arrayBuffer());
    const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let x = ''; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(x); };
    return { riff: String.fromCharCode(...head.slice(0, 4)) + String.fromCharCode(...head.slice(8, 12)), sec: wav.seconds, peak: wav.peak, midi: String.fromCharCode(...midi.slice(0, 4)), wavB64: await b64(wav.blob), midiB64: await b64(s.exportMidiFile().blob) };
  });
  writeFileSync(join(out, 'flow-02-final.wav'), Buffer.from(ex02.wavB64, 'base64'));
  writeFileSync(join(out, 'flow-02-final.mid'), Buffer.from(ex02.midiB64, 'base64'));
  writeFileSync(join(out, 'flow-02-final.wild.json'), final02.wmf);
  writeFileSync(join(out, 'flow-01-melody-over-02.wav'), Buffer.from(ex01.wavB64, 'base64'));
  writeFileSync(join(out, 'flow-01-melody-over-02.mid'), Buffer.from(ex01.midiB64, 'base64'));
  // cross: 02's final opens in 01 (as a backing, melody editable), 01's file opens in 02; unedited round trips are semantically equal
  const cross01 = await S(p01, async (t) => { const s = window.__studio; const r = s.readImport(t); const h = r.project.extensions['claude.wild-composer'].harmony; await s.importBacking(r.project, { backing: [h.harmonyTrackId, h.bassTrackId], melody: r.project.tracks.map((x) => x.id).filter((x) => x !== h.harmonyTrackId && x !== h.bassTrackId) }, 'new'); return { ok: r.ok, warnings: r.warnings, back: await s.exportWildFile('all').blob.text() }; }, final02.wmf);
  const cross02 = await S(page, async (t) => { const p = window.__palette; const r = p.inspectImport(t); await p.openImported(r.project); return { ok: r.ok, back: await p.exportMerged().blob.text() }; }, JSON.stringify(melody01));
  const deepSort = (v) => Array.isArray(v) ? v.map(deepSort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, deepSort(v[k])])) : v;
  const byId = (p) => ({ ...p, notes: [...p.notes].sort((a, b) => a.id.localeCompare(b.id)), tracks: [...p.tracks].sort((a, b) => a.id.localeCompare(b.id)), patches: [...p.patches].sort((a, b) => a.id.localeCompare(b.id)) });
  const semEq = (a, b) => JSON.stringify(deepSort(byId(JSON.parse(a)))) === JSON.stringify(deepSort(byId(JSON.parse(b))));
  const melKept01 = JSON.stringify(melOf(JSON.parse(cross01.back))) === JSON.stringify(melOf(JSON.parse(final02.wmf)));
  check('S10', 'WAV (RIFF/WAVE), MIDI (MThd) and schema-valid WMF from both apps; 02 → 01 and 01 → 02 open with every melody note kept; 01 → 02 unedited round trip is semantically equal',
    ex02.riff === 'RIFFWAVE' && ex01.riff === 'RIFFWAVE' && ex02.midi === 'MThd' && ex01.midi === 'MThd' && ex02.peak > 0.05 && ex02.peak <= 1 && validate(JSON.parse(final02.wmf)) && validate(melody01) && validate(JSON.parse(cross01.back)) && cross01.ok && melKept01 && cross02.ok && semEq(cross02.back, JSON.stringify(melody01)),
    `02 WAV ${ex02.sec.toFixed(1)} s peak ${ex02.peak.toFixed(2)}, 01 WAV ${ex01.sec.toFixed(1)} s`);
  await p01.close();

  // ── for someone with no theory: no chord names / theory words on the default screens of this journey ──
  const theoryHits = theoryAudit.filter((a) => a.hits.length);
  check('NT', 'no chord symbols or theory words on the default screens of the whole journey (chord names appear only when 「顯示音名」 is on)', theoryHits.length === 0, theoryHits.map((a) => `${a.where}: ${a.hits.join(',')}`).join(' | ') || `${theoryAudit.length} screens checked`);
  check('RUN', 'no console errors in either app', errors.length === 0, errors.slice(0, 3).join(' | '));
  notes.push({ chosen, s1, s3: { ...s3, notes: s3.notes.length }, s5, wz, in02, theoryAudit });
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e).slice(0, 900));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(out, 'report.json'), JSON.stringify({ when: new Date().toISOString(), results, notes }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
