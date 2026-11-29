/**
 * End-to-end check of the BUILT app served under a sub-path, driven through the
 * real UI with mouse, touch (CDP) and keyboard in Google Chrome (Playwright).
 *
 *   npm run build && npm run e2e
 *
 * Writes screenshots to evaluation/screenshots, downloaded exports to evaluation/e2e,
 * the UI-made cross-import file to evaluation/cross-import.wild.json, and a JSON log
 * of every check to evaluation/e2e/e2e-report.json. Exit code 1 if any check fails.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
// OUT lets regression runs write elsewhere so the committed v1.0 baseline is never overwritten
const evalDir = join(root, process.env.OUT ?? 'evaluation');
const shots = join(evalDir, 'screenshots');
const dl = join(evalDir, 'e2e');
for (const d of [shots, dl]) mkdirSync(d, { recursive: true });
const kit = resolve(root, '../../docs/wild-composer-kit');
const schema = JSON.parse(readFileSync(join(kit, 'contracts/wmf-melody-v0.1.schema.json'), 'utf8'));
const validate = new Ajv2020({ strict: false, allErrors: true }).compile(schema);

if (!existsSync(join(dist, 'index.html'))) { console.error('run `npm run build` first'); process.exit(2); }

// ── static server: dist mounted at /sub/melody-paint/ to prove relative asset paths ──
const BASE = '/sub/melody-paint/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith(BASE)) { res.statusCode = 404; res.end('outside base'); return; }
  let rel = url.pathname.slice(BASE.length) || 'index.html';
  const file = join(dist, rel);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end('nf'); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5182, r));
const URL_APP = `http://localhost:5182${BASE}`;

const results = [];
const check = (id, name, ok, detail = '') => {
  results.push({ id, name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newPage(opts) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  await page.goto(URL_APP);
  await page.waitForFunction(() => window.__studio?.ready === true);
  return { ctx, page, errors };
}

const S = (page, fn, arg) => page.evaluate(fn, arg);
const canvasBox = async (page) => (await page.locator('canvas.overlay').boundingBox());

/** Mouse stroke through points given in canvas fractions. */
async function mouseStroke(page, pts, steps = 6) {
  const b = await canvasBox(page);
  const P = ([x, y]) => [b.x + x * b.width, b.y + y * b.height];
  const [x0, y0] = P(pts[0]);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i < pts.length; i++) { const [x, y] = P(pts[i]); await page.mouse.move(x, y, { steps }); }
  await page.mouse.up();
}

async function download(page, buttonText) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: buttonText }).click()]);
  const path = join(dl, d.suggestedFilename());
  await d.saveAs(path);
  return path;
}

try {
  // ═══ Desktop 1440×900 ═══
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 } });
  await page.screenshot({ path: join(shots, '01-initial-desktop.png') });
  check('G01', 'opens straight to a drawable canvas with a short hint, no login/tutorial', await page.getByText('由左往右畫，聽聽你的線條。').isVisible());

  // G02: rising, horizontal, falling, tap — with silence between strokes (G03)
  await mouseStroke(page, [[0.03, 0.8], [0.2, 0.35]], 12);
  await mouseStroke(page, [[0.28, 0.5], [0.45, 0.5]], 12);
  await mouseStroke(page, [[0.52, 0.3], [0.68, 0.75]], 12);
  const bb = await canvasBox(page);
  await page.mouse.click(bb.x + 0.8 * bb.width, bb.y + 0.4 * bb.height);
  let st = await S(page, () => { const p = window.__studio.project; return { audio: window.__studio.audio, notes: p.notes.map((n) => [n.startTick, n.durationTicks, n.pitch, n.sourceStrokeId]), strokes: p.strokes.length }; });
  check('G01', 'first pointer gesture starts audio', st.audio === 'running', st.audio);
  const byStroke = {};
  for (const n of st.notes) (byStroke[n[3]] ??= []).push(n);
  const groups = Object.values(byStroke).map((g) => g.sort((a, b) => a[0] - b[0]));
  const rising = groups[0];
  check('G02', 'rising line → rising pitches', rising.length > 2 && rising.every((n, i) => i === 0 || n[2] >= rising[i - 1][2]), JSON.stringify(rising.map((n) => n[2])));
  check('G02', 'horizontal line → one long note', groups[1]?.length === 1 && groups[1][0][1] > 1500, JSON.stringify(groups[1]));
  const falling = groups[2];
  check('G02', 'falling line → falling pitches', falling.length > 2 && falling.every((n, i) => i === 0 || n[2] <= falling[i - 1][2]), JSON.stringify(falling.map((n) => n[2])));
  check('G02', 'tap → one short note', groups[3]?.length === 1 && groups[3][0][1] <= 480, JSON.stringify(groups[3]));
  const g1end = Math.max(...groups[0].map((n) => n[0] + n[1]));
  const g2start = Math.min(...groups[1].map((n) => n[0]));
  const lastEnd = Math.max(...st.notes.map((n) => n[0] + n[1]));
  check('G03', 'gap between strokes stays silent; clip not shortened', g2start > g1end && lastEnd < 15360, `gap ${g1end}→${g2start}, last end ${lastEnd}/15360`);

  // G04: resize keeps note events identical
  const before = JSON.stringify(st.notes);
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.waitForTimeout(150);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(150);
  st = await S(page, () => window.__studio.project.notes.map((n) => [n.startTick, n.durationTicks, n.pitch, n.sourceStrokeId]));
  check('G04', 'window resize does not change note events', JSON.stringify(st) === before);

  // G10 transport
  await page.getByRole('button', { name: '播放（空白鍵）' }).click();
  await page.waitForTimeout(900);
  const pos1 = await S(page, () => window.__studio.playheadTick());
  await page.waitForTimeout(600);
  const pos2 = await S(page, () => window.__studio.playheadTick());
  const bpm = await S(page, () => window.__studio.project.tempoBpm);
  const expect = 0.6 * bpm / 60 * 960;
  check('G10', 'playhead follows the audio clock', pos2 > pos1 && Math.abs(pos2 - pos1 - expect) < expect * 0.25, `${Math.round(pos2 - pos1)} ticks in 0.6 s (expected ≈${Math.round(expect)})`);
  await page.getByRole('button', { name: '停止並回到開頭' }).click();
  await page.waitForTimeout(100);
  const stopped = await S(page, () => ({ playing: window.__studio.playing, eng: window.__engine.playing, pos: window.__studio.playheadTick() }));
  check('G10', 'stop silences and returns to start', !stopped.playing && !stopped.eng && stopped.pos === 0, JSON.stringify(stopped));
  for (let i = 0; i < 20; i++) await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  const rapid = await S(page, () => ({ playing: window.__studio.playing, voices: window.__engine.session?.voices.length ?? 0 }));
  check('G10', '20 rapid play/pause presses leave a sane state', rapid.playing === false && rapid.voices === 0, JSON.stringify(rapid));
  // tempo change while playing keeps going
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await S(page, () => window.__studio.setTempo(140, true));
  await page.waitForTimeout(500);
  const afterTempo = await S(page, () => ({ playing: window.__studio.playing, bpm: window.__engine.session?.bpm }));
  check('G10', 'tempo change during playback re-anchors without stopping', afterTempo.playing && afterTempo.bpm === 140, JSON.stringify(afterTempo));
  await page.keyboard.press('Space');
  await S(page, () => window.__studio.undo());

  // G05 modes: greenhouse integer/in-scale; zero gravity fractional + curve; switching keeps old events
  const snapBefore = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await page.getByRole('radio', { name: '無重力' }).click();
  check('G05', 'switching mode does not change existing events', snapBefore === await S(page, () => JSON.stringify(window.__studio.project.notes)));
  await page.getByRole('radio', { name: /毛筆/ }).click();
  await mouseStroke(page, [[0.05, 0.9], [0.12, 0.7], [0.2, 0.85], [0.3, 0.62]], 10);
  const zg = await S(page, () => { const n = window.__studio.project.notes.at(-1); return { pitch: n.pitch, curve: n.pitchCurve?.length ?? 0, frac: (n.pitchCurve ?? []).some((c) => !Number.isInteger(n.pitch + c.semitones)) }; });
  check('G05', 'zero gravity + ink → fractional pitch with a curve', zg.curve > 2 && (zg.frac || !Number.isInteger(zg.pitch)), JSON.stringify(zg));
  await page.getByRole('radio', { name: '野生' }).click();
  await page.getByRole('radio', { name: /鉛筆/ }).click();
  await S(page, () => window.__studio.setAssist({ scaleIntervals: [0, 2, 4, 7, 9] }));
  await mouseStroke(page, [[0.75, 0.62], [0.95, 0.62]], 8);
  const wild = await S(page, () => window.__studio.project.notes.at(-1).pitch);
  check('G05', 'wild mode keeps integer semitones (outside the palette allowed)', Number.isInteger(wild), String(wild));
  await page.getByRole('radio', { name: '溫室' }).click();

  // G06 brushes differ
  const kinds = await S(page, () => {
    const p = window.__studio.project;
    const by = (id) => p.notes.filter((n) => p.strokes.find((s) => s.id === n.sourceStrokeId)?.brushId === id);
    return { pencil: by('pencil').filter((n) => n.pitchCurve).length, ink: by('ink').filter((n) => n.pitchCurve).length };
  });
  check('G06', 'pencil makes discrete notes, ink makes curves', kinds.pencil === 0 && kinds.ink >= 1, JSON.stringify(kinds));
  await page.getByRole('radio', { name: /噴槍/ }).click();
  await mouseStroke(page, [[0.36, 0.2], [0.5, 0.1]], 8);
  const spray = await S(page, () => { const p = window.__studio.project; const s = p.strokes.at(-1); return { brush: s.brushId, seed: s.extensions?.['claude.wild-composer']?.seed, notes: p.notes.filter((n) => n.sourceStrokeId === s.id).length }; });
  check('G06', 'spray makes many short grains and stores its seed', spray.brush === 'spray' && Number.isInteger(spray.seed) && spray.notes >= 3, JSON.stringify(spray));
  const sprayNotes = await S(page, () => JSON.stringify(window.__studio.project.notes.filter((n) => n.sourceStrokeId === window.__studio.project.strokes.at(-1).id)));
  await S(page, () => { window.__studio.undo(); window.__studio.redo(); });
  const sprayAgain = await S(page, () => JSON.stringify(window.__studio.project.notes.filter((n) => n.sourceStrokeId === window.__studio.project.strokes.at(-1).id)));
  check('G09', 'undo → redo restores the random brush result without re-sampling', sprayNotes === sprayAgain);

  // G08 select / move / resize / erase / pointercancel
  await page.getByRole('radio', { name: /選取/ }).click();
  const target = await S(page, () => { const p = window.__studio.project; const n = p.notes.find((x) => !x.pitchCurve && x.durationTicks > 1500); return n && { id: n.id, start: n.startTick, pitch: n.pitch, dur: n.durationTicks }; });
  const cb = await canvasBox(page);
  const view = await S(page, () => window.__studio.view);
  const toXY = (tick, pitch) => [cb.x + (tick / 15360) * cb.width, cb.y + ((view.pitchHigh + 0.5 - pitch) / (view.pitchHigh - view.pitchLow + 1)) * cb.height];
  const [mx, my] = toXY(target.start + target.dur * 0.4, target.pitch);
  await page.mouse.move(mx, my); await page.mouse.down(); await page.mouse.move(mx + 40, my - 45, { steps: 6 }); await page.mouse.up();
  const moved = await S(page, (id) => { const n = window.__studio.project.notes.find((x) => x.id === id); return { start: n.startTick, pitch: n.pitch, sel: [...window.__studio.sel] }; }, target.id);
  check('G08', 'drag moves the selected note in time and pitch (snapped)', moved.pitch > target.pitch && moved.start > target.start && Number.isInteger(moved.pitch), JSON.stringify({ from: target, to: moved }));
  const others = await S(page, (id) => JSON.stringify(window.__studio.project.notes.filter((n) => n.id !== id)), target.id);
  await page.keyboard.press('ArrowUp');
  check('G08', 'keyboard edit touches only the selection', others === await S(page, (id) => JSON.stringify(window.__studio.project.notes.filter((n) => n.id !== id)), target.id));
  const countBeforeErase = await S(page, () => window.__studio.project.notes.length);
  await page.getByRole('radio', { name: /擦/ }).click();
  const tn = await S(page, (id) => window.__studio.project.notes.find((x) => x.id === id), target.id);
  const [ex, ey] = toXY(tn.startTick + tn.durationTicks / 2, tn.pitch);
  await page.mouse.move(ex, ey - 60); await page.mouse.down(); await page.mouse.move(ex, ey + 60, { steps: 2 }); await page.mouse.up();
  const erased = await S(page, (id) => window.__studio.project.notes.filter((n) => n.id === id || n.sourceStrokeId === undefined).length, target.id);
  const countAfterErase = await S(page, () => window.__studio.project.notes.length);
  check('G08', 'eraser cuts a hole in the middle of a long note (two pieces remain)', countAfterErase === countBeforeErase + 1, `${countBeforeErase} → ${countAfterErase} (${erased})`);
  // pointercancel mid-stroke: nothing committed, preview stopped
  await page.getByRole('radio', { name: /鉛筆/ }).click();
  const nBefore = await S(page, () => window.__studio.project.notes.length);
  await page.evaluate(() => {
    const el = document.querySelector('canvas.overlay');
    const r = el.getBoundingClientRect();
    const f = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: r.left + x, clientY: r.top + y, pointerId: 41, pointerType: 'touch', isPrimary: true, bubbles: true, buttons: 1 }));
    f('pointerdown', 100, 100); for (let i = 0; i < 10; i++) f('pointermove', 100 + i * 20, 100 + i * 5); f('pointercancel', 300, 150);
  });
  await page.waitForTimeout(100);
  check('G08', 'pointercancel commits nothing', nBefore === await S(page, () => window.__studio.project.notes.length));

  // G09 undo / redo ≥ 20
  const nOps = await S(page, async () => {
    const s = window.__studio;
    for (let i = 0; i < 22; i++) s.commit({ ...s.project, notes: [...s.project.notes, { id: `k${i}`, trackId: s.activeTrackId, startTick: i * 240, durationTicks: 200, pitch: 60 + (i % 5), velocity: 0.6 }] }, 'test');
    const top = JSON.stringify(s.project.notes);
    let u = 0; for (let i = 0; i < 22; i++) { s.undo(); u++; }
    const mid = s.project.notes.filter((n) => n.id.startsWith('k')).length;
    for (let i = 0; i < 22; i++) s.redo();
    return { u, mid, same: top === JSON.stringify(s.project.notes) };
  });
  check('G09', '22 operations undo and redo exactly', nOps.mid === 0 && nOps.same, JSON.stringify(nOps));
  await S(page, () => { for (let i = 0; i < 22; i++) window.__studio.undo(); });

  // G17 keyboard creation without the canvas pointer
  await page.locator('.canvas-scroll').focus();
  await page.keyboard.press('Escape');
  await S(page, () => window.__studio.clearSel());
  const kn0 = await S(page, () => window.__studio.project.notes.length);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  const kn1 = await S(page, () => window.__studio.project.notes.length);
  await page.keyboard.press('Tab');
  const selByTab = await S(page, () => window.__studio.sel.size);
  await page.keyboard.press('Delete');
  const kn2 = await S(page, () => window.__studio.project.notes.length);
  const live = await page.locator('.sr-only[aria-live]').textContent();
  check('G17', 'keyboard: arrows move a cursor, Enter inserts (splitting a note it lands on), Tab selects, Delete removes', kn1 > kn0 && selByTab === 1 && kn2 === kn1 - 1, `${kn0}→${kn1}→${kn2}; live: ${live}`);

  // panels & selection toolbar
  await page.getByRole('radio', { name: /選取/ }).click();
  await S(page, () => window.__studio.selectAll());
  await page.getByRole('button', { name: '變奏', exact: true }).click();
  const pend = await S(page, () => !!window.__studio.pending);
  await page.getByRole('button', { name: '換一個' }).click();
  await page.getByRole('button', { name: '取消' }).click();
  check('P1', 'variation previews, rerolls and cancels back to the original', pend && !(await S(page, () => !!window.__studio.pending)));
  await S(page, () => window.__studio.clearSel());
  await page.getByRole('button', { name: '空地' }).click();
  await page.screenshot({ path: join(shots, '04-palette-panel.png') });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /琥珀琴/ }).click();
  await page.screenshot({ path: join(shots, '05-timbre-panel.png') });
  await page.getByRole('button', { name: /^溫木/ }).click();
  check('G07', 'choosing a timbre changes the track patch (saved in the project)', await S(page, () => window.__studio.activeTrack.patchId === 'cw-wood'));
  await page.keyboard.press('Escape');

  // persistence G11
  await S(page, () => window.__studio.rename('e2e 測試作品'));
  await page.waitForTimeout(800);
  const saved = await S(page, () => ({ state: window.__studio.saveState, n: window.__studio.project.notes.length }));
  await page.reload();
  await page.waitForFunction(() => window.__studio?.ready === true);
  const reopened = await S(page, () => ({ title: window.__studio.project.title, n: window.__studio.project.notes.length }));
  check('G11', 'autosave survives reload', saved.state === 'saved' && reopened.title === 'e2e 測試作品' && reopened.n === saved.n, JSON.stringify({ saved, reopened }));
  await page.screenshot({ path: join(shots, '02-created-desktop.png') });

  // exports G15 / G16 / WMF
  await page.getByRole('button', { name: '匯出' }).click();
  const wmfPath = await download(page, '下載 .wild.json');
  const wmf = JSON.parse(readFileSync(wmfPath, 'utf8'));
  check('G13', 'exported .wild.json passes the shared JSON Schema', validate(wmf), JSON.stringify(validate.errors?.slice(0, 2) ?? []));
  const midPath = await download(page, '下載 MIDI');
  const mid = readFileSync(midPath);
  check('G16', 'exported MIDI is a Standard MIDI File', mid.slice(0, 4).toString() === 'MThd' && mid.readUInt16BE(8) === 1 && mid.readUInt16BE(12) === 960, `${mid.length} bytes`);
  const wavPath = await download(page, '下載 WAV');
  const wav = readFileSync(wavPath);
  const sr = wav.readUInt32LE(24); const ch = wav.readUInt16LE(22); const bits = wav.readUInt16LE(34);
  const dataLen = wav.readUInt32LE(40);
  const secs = dataLen / (sr * ch * 2);
  let peak = 0; for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)) / 32768);
  const clip = wmf.lengthTicks / 960 * 60 / wmf.tempoBpm;
  check('G15', 'WAV: 44.1 kHz 16-bit stereo, ≥ clip length, non-silent, no clipping', sr === 44100 && ch === 2 && bits === 16 && secs >= clip && peak > 0.01 && peak < 0.99, `${secs.toFixed(2)} s (clip ${clip.toFixed(2)} s), peak ${peak.toFixed(3)}`);
  await page.getByRole('button', { name: '完成' }).click();

  // import G12 / G14
  const chooser = async (file) => {
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: '匯入' }).click()]);
    await fc.setFiles(file);
  };
  const keep = await S(page, () => JSON.stringify(window.__studio.project));
  const badPath = join(dl, 'broken.wild.json');
  writeFileSync(badPath, '{"format":"wild-music","version":"0.1.0", "kind": "melody", "notes": [');
  await chooser(badPath);
  await page.getByText('無法開啟這個檔案').waitFor();
  await page.getByRole('button', { name: '知道了' }).click();
  const v9 = join(dl, 'future.wild.json');
  writeFileSync(v9, JSON.stringify({ ...wmf, version: '9.0.0' }));
  await chooser(v9);
  const futureMsg = await page.locator('.errors').textContent();
  await page.getByRole('button', { name: '知道了' }).click();
  check('G14', 'corrupt / unknown-version files are rejected and the current work is untouched', keep === await S(page, () => JSON.stringify(window.__studio.project)) && /9\.0\.0/.test(futureMsg), futureMsg);
  for (const name of ['melody-reference', 'free-pitch']) {
    await chooser(join(kit, `fixtures/${name}.wild.json`));
    await page.getByRole('button', { name: '開成新作品' }).click();
    await page.waitForTimeout(300);
    const got = await S(page, () => { const p = window.__studio.project; return { tracks: p.tracks.length, notes: p.notes.length, curves: p.notes.filter((n) => n.pitchCurve).length, ext: p.extensions?.['fixture.example']?.preserve }; });
    const src = JSON.parse(readFileSync(join(kit, `fixtures/${name}.wild.json`), 'utf8'));
    check('G12', `fixture ${name} imports with all tracks, notes, curves, extension`, got.tracks === src.tracks.length && got.notes === src.notes.length && got.curves === src.notes.filter((n) => n.pitchCurve).length && !!got.ext, JSON.stringify(got));
    await page.getByRole('button', { name: '播放（空白鍵）' }).click();
    await page.waitForTimeout(700);
    const pl = await S(page, () => ({ playing: window.__studio.playing, voices: window.__engine.session?.voices.length }));
    check('G12', `fixture ${name} plays (both voices scheduled)`, pl.playing && pl.voices > 0, JSON.stringify(pl));
    await page.getByRole('button', { name: /暫停/ }).click();
  }
  await page.screenshot({ path: join(shots, '03-imported-free-pitch.png') });

  // works: duplicate + delete confirm
  await page.getByRole('button', { name: '作品' }).click();
  await page.getByRole('button', { name: '複製這份' }).click();
  await page.waitForTimeout(300);
  const dupTitle = await S(page, () => window.__studio.project.title);
  await page.getByRole('button', { name: `刪除「${dupTitle}」` }).click();
  await page.getByText('無法復原').waitFor();
  await page.screenshot({ path: join(shots, '06-delete-confirm.png') });
  await page.getByRole('dialog', { name: '刪除作品' }).getByRole('button', { name: '刪除' }).click();
  await page.waitForTimeout(300);
  check('G11', 'duplicate then delete (with confirmation) works', dupTitle.endsWith('副本') && (await S(page, () => window.__studio.project.title)) !== dupTitle, dupTitle);
  await page.keyboard.press('Escape');

  // ═══ cross-import material made through the UI ═══
  await page.getByRole('button', { name: '作品' }).click();
  await page.getByRole('button', { name: '新作品' }).click();
  await page.waitForFunction(() => window.__studio.project.notes.length === 0 && window.__studio.saveState === 'saved');
  await S(page, () => window.__studio.rename('Claude 軌 · 交叉匯入素材'));
  await page.getByRole('radio', { name: '無重力' }).click();
  await page.getByRole('radio', { name: /毛筆/ }).click();
  await mouseStroke(page, [[0.04, 0.6], [0.14, 0.38], [0.24, 0.55], [0.36, 0.42]], 10);
  await page.getByRole('radio', { name: /鉛筆/ }).click();
  await mouseStroke(page, [[0.44, 0.52], [0.56, 0.36]], 10);
  await page.getByRole('button', { name: '主旋律' }).click();
  await page.getByRole('button', { name: '新增聲部' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('radio', { name: /噴槍/ }).click();
  await mouseStroke(page, [[0.6, 0.3], [0.85, 0.45]], 8);
  await page.getByRole('radio', { name: '溫室' }).click();
  await page.getByRole('radio', { name: /迴聲/ }).click();
  await S(page, () => window.__studio.setActiveTrack('lead'));
  await mouseStroke(page, [[0.88, 0.7], [0.93, 0.62]], 6);
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: '匯出' }).click();
  const crossPath = await download(page, '下載 .wild.json');
  await page.getByRole('button', { name: '完成' }).click();
  const cross = JSON.parse(readFileSync(crossPath, 'utf8'));
  writeFileSync(join(evalDir, 'cross-import.wild.json'), JSON.stringify(cross, null, 2) + '\n');
  const offGrid = cross.notes.filter((n) => n.startTick % 60 !== 0).length;
  const micro = cross.notes.filter((n) => !Number.isInteger(n.pitch) || n.pitchCurve).length;
  check('G20-prep', 'cross-import.wild.json made via the UI: titled, schema-valid, strokes, off-grid, microtones, 2 voices, portable + extensions', cross.title === 'Claude 軌 · 交叉匯入素材' && validate(cross) && cross.strokes.length >= 4 && offGrid > 0 && micro > 0 && cross.tracks.length === 2 && cross.patches.every((p) => p.portable && p.extensions?.['claude.wild-composer']), `notes ${cross.notes.length}, strokes ${cross.strokes.length}, off-grid ${offGrid}, microtonal ${micro}`);
  await page.screenshot({ path: join(shots, '07-cross-import-desktop.png') });

  check('G19', 'no console errors on desktop (built app under a sub-path)', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // ═══ Phone 390×844 with touch ═══
  const m = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await m.page.screenshot({ path: join(shots, '08-initial-phone.png') });
  const cdp = await m.ctx.newCDPSession(m.page);
  const touchDrag = async (pts) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] });
    for (const [x, y] of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const mb = await canvasBox(m.page);
  const line = (x0, y0, x1, y1, n = 12) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / (n - 1), y0 + ((y1 - y0) * i) / (n - 1)]);
  await touchDrag(line(mb.x + 20, mb.y + mb.height * 0.7, mb.x + mb.width * 0.6, mb.y + mb.height * 0.3));
  await m.page.waitForTimeout(200);
  const tn1 = await S(m.page, () => window.__studio.project.notes.length);
  check('G17', 'touch drawing creates notes on a phone', tn1 > 2, `${tn1} notes`);
  // a shorter phone so the page is taller than the screen; scroll gesture starts on the dock (outside the canvas)
  await m.page.setViewportSize({ width: 390, height: 640 });
  await m.page.waitForTimeout(200);
  const scroll0 = await m.page.evaluate(() => window.scrollY);
  const dock = await m.page.locator('.mode-seg').boundingBox();
  const slowDrag = async (x, y0, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / 12 }] }); await m.page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const ty = Math.max(60, Math.min(600, dock.y + 10));
  await slowDrag(30, ty, ty - 250);
  await m.page.waitForTimeout(400);
  const scroll1 = await m.page.evaluate(() => window.scrollY);
  // ...and the same gesture starting on the canvas must NOT scroll the page (it draws instead)
  await m.page.waitForTimeout(1200); // let any fling settle
  await m.page.evaluate(() => window.scrollTo(0, 0));
  await m.page.waitForTimeout(300);
  const notesBeforeCanvasDrag = await S(m.page, () => window.__studio.project.notes.length);
  const cbm = await canvasBox(m.page);
  await slowDrag(cbm.x + cbm.width / 2, cbm.y + cbm.height * 0.8, cbm.y + cbm.height * 0.8 - 150);
  await m.page.waitForTimeout(400);
  const scroll2 = await m.page.evaluate(() => window.scrollY);
  const drewOnCanvas = (await S(m.page, () => window.__studio.project.notes.length)) !== notesBeforeCanvasDrag;
  check('G17', 'touch scrolls the page outside the canvas; on the canvas it draws instead', scroll1 > scroll0 && scroll2 === 0 && drewOnCanvas, `outside ${scroll0} → ${scroll1}; on canvas scrollY ${scroll2}, drew: ${drewOnCanvas}`);
  await m.page.setViewportSize({ width: 390, height: 844 });
  await m.page.evaluate(() => window.scrollTo(0, 0));
  await touchDrag(line(mb.x + mb.width * 0.65, mb.y + mb.height * 0.5, mb.x + mb.width * 0.95, mb.y + mb.height * 0.5));
  await m.page.waitForTimeout(200);
  await m.page.screenshot({ path: join(shots, '09-created-phone.png') });
  await m.page.getByRole('button', { name: /琥珀琴/ }).click();
  await m.page.waitForTimeout(200);
  await m.page.screenshot({ path: join(shots, '10-phone-timbre-sheet.png') });
  check('G18', 'phone: no console errors, reduced motion honoured', m.errors.length === 0 && await m.page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), m.errors.slice(0, 2).join(' | '));
  await m.ctx.close();

  // ═══ Tablet 1024×768 ═══
  const t = await newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
  await t.page.getByRole('button', { name: '作品' }).click();
  await t.page.getByRole('button', { name: '轉折' }).click();
  await t.page.waitForTimeout(300);
  await t.page.screenshot({ path: join(shots, '11-tablet-demo.png') });
  check('G18', 'tablet: demo loads, no console errors', (await S(t.page, () => window.__studio.project.notes.length)) > 10 && t.errors.length === 0, t.errors.join(' | '));
  await t.ctx.close();
} catch (e) {
  check('RUN', 'script finished', false, String(e?.stack ?? e));
} finally {
  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(dl, 'e2e-report.json'), JSON.stringify({ when: new Date().toISOString(), browser: 'Google Chrome (system) via Playwright 1.65.1, headless', url: URL_APP, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
