/**
 * 01 P2 end-to-end checks (Q01–Q20) on the BUILT app, in Google Chrome.
 *   npm run build && node scripts/e2e-p2.mjs
 * Advanced brushes (萬花筒／藤蔓／野生) with before/after preview, tone tweak,
 * 伴奏夥伴, 跟著旋律 drums, MIDI pitch bend, keyboard / MIDI improvisation,
 * per-voice motion, 16-bar clips, phone layout.
 * Outputs: evaluation/p2/{screenshots, e2e, results.json}
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, process.env.OUT ?? 'evaluation/p2');
const shots = join(out, 'screenshots');
const dl = join(out, 'e2e');
for (const d of [shots, dl]) mkdirSync(d, { recursive: true });

const BASE = '/sub/melody-paint/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith(BASE)) { res.statusCode = 404; res.end(); return; }
  const file = join(dist, url.pathname.slice(BASE.length) || 'index.html');
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5189, r));
const URL_APP = `http://localhost:5189${BASE}`;

const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

/** A fake Web MIDI keyboard (the real permission prompt cannot run headless). */
const fakeMidi = () => {
  const input = { id: 'fake-1', name: 'Fake Keys', onmidimessage: null };
  window.__fakeMidiInput = input;
  navigator.requestMIDIAccess = async () => ({ inputs: new Map([['fake-1', input]]), outputs: new Map(), onstatechange: null });
};

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...opts });
  await ctx.addInitScript(fakeMidi);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL_APP);
  await page.waitForFunction(() => window.__studio?.ready === true);
  return { ctx, page, errors };
}
const S = (page, fn, arg) => page.evaluate(fn, arg);
const btn = (page, name, exact = true) => page.getByRole('button', { name, exact });
const canvasBox = async (page) => page.locator('canvas.overlay').boundingBox();
async function mouseStroke(page, pts, steps = 6) {
  const b = await canvasBox(page);
  const P = ([x, y]) => [b.x + x * b.width, b.y + y * b.height];
  const [x0, y0] = P(pts[0]);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i < pts.length; i++) { const [x, y] = P(pts[i]); await page.mouse.move(x, y, { steps }); }
  await page.mouse.up();
}
const wave = (x0, x1, yMid, amp, n = 14) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / (n - 1), yMid + amp * Math.sin(i / 1.7)]);
async function download(page, run) {
  const [d] = await Promise.all([page.waitForEvent('download'), run()]);
  const p = join(dl, d.suggestedFilename());
  await d.saveAs(p);
  return p;
}
const wavPeak = (buf) => { let peak = 0; for (let i = 44; i + 1 < buf.length; i += 2) peak = Math.max(peak, Math.abs(buf.readInt16LE(i)) / 32768); return peak; };
/** Pitch-bend events in a Standard MIDI File (enough of a reader for this check). */
function midiBends(bytes) {
  let pos = 14;
  const out = [];
  while (pos < bytes.length) {
    const len = bytes.readUInt32BE(pos + 4);
    let p = pos + 8;
    const end = p + len;
    let running = 0;
    while (p < end) {
      let v = 0; let b; do { b = bytes[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80);
      let st = bytes[p];
      if (st & 0x80) p++; else st = running;
      if (st === 0xff) { p++; let l = 0; do { b = bytes[p++]; l = (l << 7) | (b & 0x7f); } while (b & 0x80); p += l; continue; }
      running = st;
      const k = st & 0xf0;
      if (k === 0xe0) out.push((bytes[p + 1] << 7) | bytes[p]);
      p += k === 0xc0 || k === 0xd0 ? 1 : 2;
    }
    pos = end;
  }
  return out;
}

try {
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 } });
  await S(page, () => window.__studio.newWork());
  await S(page, () => window.__studio.ensureAudio());

  // Q01 — the rail keeps the seven brushes, plus one 進階筆 button; key 8 picks it
  const railBrushes = await page.locator('.rail .brushes [role=radio]').count();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('8');
  let st = await S(page, () => ({ brush: window.__studio.brush, tool: window.__studio.tool }));
  const advBtn = page.locator('[data-advanced-brush]');
  const advLabel = await advBtn.getAttribute('aria-label');
  await advBtn.click();
  const chooser = await page.getByRole('radiogroup', { name: '進階筆' }).getByRole('radio').allTextContents();
  check('Q01', 'rail: the 7 brushes + one 進階筆 button (key 8); its panel offers 萬花筒／藤蔓／野生', railBrushes === 8 && st.brush === 'kaleido' && st.tool === 'draw' && advLabel === '進階筆：萬花筒' && chooser.join() === '萬花筒,藤蔓,野生', `${railBrushes} radios, ${JSON.stringify(st)}, ${advLabel}, [${chooser}]`);
  await page.screenshot({ path: join(shots, '01-advanced-brush-panel.png') });
  await page.keyboard.press('Escape');

  // Q02 — 萬花筒: drawing makes a preview; the work is untouched until 套用
  const before = await S(page, () => ({ n: window.__studio.project.notes.length, undo: window.__studio.history.canUndo }));
  await mouseStroke(page, [[0.05, 0.6], [0.12, 0.5], [0.2, 0.45], [0.24, 0.35]]);
  await page.waitForTimeout(150);
  st = await S(page, () => {
    const s = window.__studio;
    const shown = s.shown.notes;
    const drawnEnd = Math.max(...s.pending.project.strokes.at(-1).points.map(() => s.pending.project.strokes.at(-1).endTick));
    return { kind: s.pending?.kind, label: s.pending?.label, project: s.project.notes.length, shown: shown.length, past: shown.filter((n) => n.startTick >= drawnEnd).length, undo: s.history.canUndo, playing: s.playing };
  });
  const barText = await page.locator('.selbar').innerText();
  check('Q02', '萬花筒 stroke → preview with mirrored copies past the drawn span; the work and history unchanged; heard right away', st.kind === 'brush' && st.project === before.n && !st.undo && st.shown > 4 && st.past >= 3 && /預覽中/.test(barText) && /聽原本/.test(barText) && /套用/.test(barText) && st.playing, JSON.stringify(st));
  await page.screenshot({ path: join(shots, '02-kaleido-preview.png') });

  // Q03 — 聽原本 / 聽新的 flips what is heard and drawn, without changing anything
  await page.locator('[data-compare]').click();
  const ab1 = await S(page, () => ({ view: window.__studio.pendingView, shown: window.__studio.shown.notes.length, project: window.__studio.project.notes.length, label: document.querySelector('[data-compare]').textContent }));
  await page.screenshot({ path: join(shots, '03-compare-before.png') });
  await page.locator('[data-compare]').click();
  const ab2 = await S(page, () => ({ view: window.__studio.pendingView, shown: window.__studio.shown.notes.length }));
  check('Q03', '聽原本 shows / plays the work as it was, 聽新的 brings the preview back', ab1.view === 'before' && ab1.shown === ab1.project && /聽新的/.test(ab1.label) && ab2.view === 'after' && ab2.shown === st.shown, `${JSON.stringify(ab1)} → ${JSON.stringify(ab2)}`);

  // Q04 — 套用 = one undo step; undo / redo give back exactly the same notes
  await btn(page, '套用').click();
  const applied = await S(page, () => ({ notes: JSON.stringify(window.__studio.project.notes), label: window.__studio.history.undoLabel, ext: window.__studio.project.strokes.at(-1).extensions['claude.wild-composer'] }));
  await page.keyboard.press('Meta+z');
  const undone = await S(page, () => window.__studio.project.notes.length);
  await page.keyboard.press('Meta+Shift+z');
  const redone = await S(page, () => JSON.stringify(window.__studio.project.notes));
  check('Q04', '套用 writes it as one step 「畫一筆（萬花筒）」; undo removes it; redo restores the identical notes', applied.label === '畫一筆（萬花筒）' && undone === before.n && redone === applied.notes && applied.ext.params.mirror === 2, `label ${applied.label}, undo→${undone}, redo same ${redone === applied.notes}`);

  // Q05 — 野生: reroll gives different takes; the kept one survives a reload exactly (seed stored)
  await S(page, () => { window.__studio.newWork(); });
  await page.waitForTimeout(100);
  await S(page, () => window.__studio.setBrush('wild'));
  await mouseStroke(page, wave(0.05, 0.6, 0.5, 0.12, 18));
  await page.waitForTimeout(100);
  const takes = new Set();
  takes.add(await S(page, () => window.__studio.shown.notes.map((n) => `${n.startTick}:${n.pitch}`).join()));
  for (let i = 0; i < 6; i++) {
    await btn(page, '換一個').click();
    takes.add(await S(page, () => window.__studio.shown.notes.map((n) => `${n.startTick}:${n.pitch}`).join()));
  }
  await page.screenshot({ path: join(shots, '04-wild-preview.png') });
  await btn(page, '套用').click();
  await S(page, () => window.__studio.saveNow());
  await page.waitForTimeout(400);
  const keptWild = await S(page, () => ({ notes: JSON.stringify(window.__studio.project.notes), seed: window.__studio.project.strokes.at(-1).extensions['claude.wild-composer'].seed }));
  await page.reload();
  await page.waitForFunction(() => window.__studio?.ready === true);
  const reopened = await S(page, () => JSON.stringify(window.__studio.project.notes));
  check('Q05', '野生: 7 rerolls → different takes; the kept take has its seed and reopens identically', takes.size >= 6 && typeof keptWild.seed === 'number' && reopened === keptWild.notes, `${takes.size}/7 distinct, seed ${keptWild.seed}, reopen same ${reopened === keptWild.notes}`);

  // Q06 — 藤蔓: grows from the main line into another voice; the main line is not touched
  await S(page, () => { window.__studio.newWork(); });
  await page.waitForTimeout(100);
  await S(page, () => window.__studio.setBrush('pencil'));
  await mouseStroke(page, [[0.05, 0.6], [0.2, 0.55], [0.35, 0.6], [0.5, 0.5], [0.65, 0.55]]);
  await page.waitForTimeout(100);
  const mainBefore = await S(page, () => JSON.stringify(window.__studio.project.notes));
  await S(page, () => window.__studio.setBrush('vine'));
  await mouseStroke(page, [[0.05, 0.3], [0.35, 0.28], [0.65, 0.3]]);
  await page.waitForTimeout(100);
  const vine = await S(page, () => {
    const s = window.__studio;
    const lead = s.activeTrackId;
    const shown = s.shown;
    return {
      lead,
      mainSame: JSON.stringify(shown.notes.filter((n) => n.trackId === lead)) === JSON.stringify(s.project.notes.filter((n) => n.trackId === lead)),
      branches: shown.notes.filter((n) => n.trackId !== lead).length,
      tracks: shown.tracks.length,
      anchors: shown.strokes.at(-1).extensions['claude.wild-composer'].anchors?.length ?? 0,
      above: (() => { const avg = (ns) => ns.reduce((a, n) => a + n.pitch, 0) / ns.length; return avg(shown.notes.filter((n) => n.trackId !== lead)) > avg(s.project.notes); })(),
    };
  });
  await page.screenshot({ path: join(shots, '05-vine-preview.png') });
  await btn(page, '套用').click();
  const mainAfter = await S(page, () => JSON.stringify(window.__studio.project.notes.filter((n) => n.trackId === window.__studio.activeTrackId)));
  check('Q06', '藤蔓: branches go to a new voice above the drawn main line; the main line stays exactly as it was', vine.mainSame && vine.branches >= 4 && vine.tracks === 2 && vine.anchors >= 2 && vine.above && mainAfter === mainBefore, JSON.stringify(vine));

  // Q07 — drawing again while a brush preview waits keeps the previewed stroke (undoable), never loses it
  await S(page, () => window.__studio.setBrush('kaleido'));
  await mouseStroke(page, [[0.05, 0.7], [0.15, 0.65]]);
  await page.waitForTimeout(80);
  const n1 = await S(page, () => window.__studio.pending ? window.__studio.pending.project.notes.length : -1);
  await mouseStroke(page, [[0.7, 0.4], [0.8, 0.45]]);
  await page.waitForTimeout(80);
  const keep = await S(page, () => ({ project: window.__studio.project.notes.length, pending: !!window.__studio.pending, toast: document.querySelector('.toast')?.textContent ?? '' }));
  check('Q07', 'a new stroke during a brush preview keeps the previous preview (one undo step) and says so', n1 > 0 && keep.project === n1 && keep.pending && /已留下/.test(keep.toast), JSON.stringify({ n1, ...keep }));
  await btn(page, '取消').click();

  // Q08 — tone tweak: three sliders, one undo step per change, 回到原本 removes it
  await page.locator('.dock-chip[title="音色"]').click();
  const bright = page.getByRole('slider', { name: '亮度' });
  await page.waitForTimeout(150); // the panel focuses its first control on open
  await bright.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.getByRole('slider', { name: '尾音' }).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  const tone = await S(page, () => ({ tone: window.__studio.toneOf(window.__studio.activeTrackId), label: window.__studio.history.undoLabel }));
  await page.locator('[data-tone]').screenshot({ path: join(shots, '06-tone.png') });
  await page.locator('[data-tone-reset]').click();
  const reset = await S(page, () => ({ ext: JSON.stringify(window.__studio.activeTrack.extensions ?? {}), label: window.__studio.history.undoLabel }));
  await page.keyboard.press('Meta+z');
  const back = await S(page, () => window.__studio.toneOf(window.__studio.activeTrackId));
  check('Q08', '音色微調: 亮度 up / 尾音 down are saved on the voice; 回到原本 removes them; undo brings them back', Math.abs(tone.tone.bright - 0.3) < 1e-6 && Math.abs(tone.tone.release + 0.2) < 1e-6 && tone.label === '音色微調' && !/tone/.test(reset.ext) && reset.label === '音色回到原本' && Math.abs(back.bright - 0.3) < 1e-6, `${JSON.stringify(tone)} / reset ${reset.ext} / undo ${JSON.stringify(back)}`);
  await page.keyboard.press('Escape');

  // Q09 — 伴奏夥伴: heard, not written; follows the colour root
  await S(page, () => { window.__studio.newWork(); });
  await page.waitForTimeout(100);
  await page.locator('.dock-chip[title="律動與節拍器"]').click();
  await page.getByRole('switch', { name: /^伴奏夥伴/ }).click();
  await page.waitForTimeout(200);
  const partner = await S(page, () => {
    const s = window.__studio;
    const h = s.heard;
    return { on: s.partnerCfg.on, playing: s.playing, heard: h.notes.filter((n) => n.trackId === '__partner__').length, saved: s.project.notes.length, savedTracks: s.project.tracks.length, pcs: [...new Set(h.notes.filter((n) => n.trackId === '__partner__').map((n) => n.pitch % 12))].sort((a, b) => a - b), root: s.project.assistance.rootPitchClass };
  });
  const peak = await page.evaluate(async () => {
    const e = window.__engine; const an = e.ctx.createAnalyser(); an.fftSize = 4096; e.graph.out.connect(an);
    const buf = new Float32Array(4096); let pk = 0; const t0 = performance.now();
    while (performance.now() - t0 < 900) { await new Promise((r) => setTimeout(r, 60)); an.getFloatTimeDomainData(buf); for (const x of buf) pk = Math.max(pk, Math.abs(x)); }
    e.graph.out.disconnect(an); return pk;
  });
  await page.locator('[data-partner]').screenshot({ path: join(shots, '07-partner.png') });
  await page.getByRole('radio', { name: /簡單低音/ }).click();
  const bass = await S(page, () => window.__studio.heard.notes.filter((n) => n.trackId === '__partner__').length);
  check('Q09', '伴奏夥伴: on → plays the root (+ fifth) of the colour under an empty canvas; nothing is written into the work; 簡單低音 changes the pattern', partner.on && partner.playing && partner.heard > 0 && partner.saved === 0 && partner.savedTracks === 1 && partner.pcs.includes(partner.root) && peak > 0.01 && bass !== partner.heard, `${JSON.stringify(partner)}, peak ${peak.toFixed(3)}, bass ${bass}`);
  await S(page, () => window.__studio.stop());

  // Q10 — 跟著旋律: the switch is on the groove; an adaptive WAV differs from the plain one
  await page.getByRole('switch', { name: /^跟著旋律/ }).click();
  const adaptiveOn = await S(page, () => ({ cfg: window.__studio.grooveCfg.adaptive, engine: window.__engine.groove.adaptive }));
  await page.keyboard.press('Escape');
  await S(page, () => {
    const s = window.__studio;
    const notes = [];
    for (let t = 0; t < 7680; t += 240) notes.push({ id: `b${t}`, trackId: 'lead', startTick: t, durationTicks: 200, pitch: 64 + ((t / 240) % 5), velocity: 0.7 });
    s.commit({ ...s.project, notes }, 'busy');
  });
  const wavOf = async (adaptive) => page.evaluate(async (adaptive) => {
    const s = window.__studio;
    s.setGroove({ on: true, adaptive });
    const r = await s.exportWavFile(undefined, () => {}, true);
    const b = new Uint8Array(await r.blob.arrayBuffer());
    let h = 0; for (let i = 44; i < b.length; i += 7) h = (h * 31 + b[i]) >>> 0;
    return { h, n: b.length };
  }, adaptive);
  const wa = await wavOf(true);
  const wb = await wavOf(false);
  check('Q10', '跟著旋律: saved with the groove, sent to the engine, and the exported drums really change under a busy melody', adaptiveOn.cfg === true && adaptiveOn.engine === true && wa.h !== wb.h && wa.n === wb.n, `${JSON.stringify(adaptiveOn)}, wav hash ${wa.h} vs ${wb.h}`);

  // Q11 — WAV: 包含伴奏夥伴 is opt-in
  await S(page, () => { const s = window.__studio; s.setGroove({ on: false }); s.commit({ ...s.project, notes: [] }, 'clear'); s.setPartner({ on: true, kind: 'drone' }); });
  await page.getByRole('button', { name: '匯出', exact: true }).click();
  const pPlain = wavPeak(readFileSync(await download(page, () => btn(page, '下載 WAV').click())));
  await page.getByRole('switch', { name: /^包含伴奏夥伴/ }).click();
  const pPartner = wavPeak(readFileSync(await download(page, () => btn(page, '下載 WAV').click())));
  const q11 = await S(page, () => ({ notes: window.__studio.project.notes.length, groove: window.__studio.grooveCfg.on, partner: window.__studio.partnerCfg.on, sw: [...document.querySelectorAll('.dialog [role=switch]')].map((e) => `${e.textContent.slice(0, 8)}=${e.getAttribute('aria-checked')}`) }));
  check('Q11', 'WAV leaves the companion out by default; 包含伴奏夥伴 mixes it in', pPlain < 0.001 && pPartner > 0.02, `peak ${pPlain.toFixed(4)} → ${pPartner.toFixed(3)} ${JSON.stringify(q11)}`);
  await btn(page, '完成').click();
  await S(page, () => window.__studio.setPartner({ on: false }));

  // Q12 — MIDI: 保留滑音 writes Pitch Bend; off writes none
  await S(page, () => {
    const s = window.__studio;
    s.commit({ ...s.project, notes: [{ id: 'g1', trackId: 'lead', startTick: 0, durationTicks: 1920, pitch: 60, velocity: 0.8, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: 960, semitones: 0 }, { tickOffset: 1920, semitones: 4 }] }, { id: 'g2', trackId: 'lead', startTick: 1920, durationTicks: 960, pitch: 62.5, velocity: 0.8 }] }, 'glide');
  });
  await page.getByRole('button', { name: '匯出', exact: true }).click();
  const bendSwitch = page.getByRole('switch', { name: /^保留滑音/ });
  const bendDefault = await bendSwitch.getAttribute('aria-checked');
  const lossOn = await page.locator('.loss').innerText();
  await page.locator('.dialog').screenshot({ path: join(shots, '08-export-bend.png') });
  const midOn = midiBends(readFileSync(await download(page, () => btn(page, '下載 MIDI').click())));
  await bendSwitch.click();
  const lossOff = await page.locator('.loss').innerText();
  const midOff = midiBends(readFileSync(await download(page, () => btn(page, '下載 MIDI').click())));
  check('Q12', 'MIDI: 保留滑音 (on by default when there are glides) writes a smooth bend up and back; off writes none and warns as before', bendDefault === 'true' && midOn.length > 20 && Math.max(...midOn) > 12000 && midOn.includes(8192) && midOff.length === 0 && /Pitch Bend/.test(lossOn) && /起音的音高/.test(lossOff), `${midOn.length} bends (max ${Math.max(...midOn)}), off ${midOff.length}`);
  await btn(page, '完成').click();

  // Q13 — 鍵盤即興: computer keys play the active voice; tool shortcuts stay quiet while it is open
  await S(page, () => { window.__studio.newWork(); window.__studio.setTool('draw'); });
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: '鍵盤即興' }).click();
  await page.locator('[data-livekeys]').waitFor();
  const pads = await page.locator('.lk-pad').count();
  await page.keyboard.down('a');
  await page.waitForTimeout(120);
  const down = await S(page, () => ({ held: [...window.__livekeys.held.keys()], pitch: window.__livekeys.held.get('k:KeyA')?.pitch, voice: !!window.__livekeys.held.get('k:KeyA')?.voice, pressed: document.querySelectorAll('.lk-pad.is-down').length }));
  await page.screenshot({ path: join(shots, '09-livekeys.png') });
  await page.keyboard.up('a');
  await page.keyboard.press('e');
  await page.keyboard.press('d');
  const after = await S(page, () => ({ held: window.__livekeys.held.size, tool: window.__studio.tool, cand: !!window.__studio.candidate }));
  await page.keyboard.press('x');
  const up8 = await S(page, () => window.__livekeys.pitchOf('KeyA'));
  check('Q13', '鍵盤即興: A plays (lit pad, live voice), release stops; E / D do not switch tools or roll dice; X moves up an octave', pads >= 18 && down.held.includes('k:KeyA') && down.voice && down.pressed === 1 && after.held === 0 && after.tool === 'draw' && !after.cand && up8 === down.pitch + 12, `${pads} pads, ${JSON.stringify(down)}, ${JSON.stringify(after)}, X → ${up8}`);
  await page.keyboard.press('z');

  // Q14 — on-screen pads with the pointer (mouse / touch)
  const padBox = await page.locator('.lk-pad').nth(13).boundingBox();
  await page.mouse.move(padBox.x + padBox.width / 2, padBox.y + padBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(80);
  const padDown = await S(page, () => [...window.__livekeys.held.keys()]);
  await page.mouse.up();
  const padUp = await S(page, () => window.__livekeys.held.size);
  check('Q14', 'on-screen pads play while pressed and stop on release', padDown.length === 1 && padDown[0].startsWith('p:') && padUp === 0, `${padDown} → ${padUp}`);

  // Q15 — 錄音: plays the clip, catches what you play, gives a preview to keep
  await page.locator('[data-lk-rec]').click();
  await page.waitForFunction(() => window.__livekeys.recording && window.__studio.playing);
  for (const k of ['a', 'd', 'g', 'j']) { await page.keyboard.down(k); await page.waitForTimeout(260); await page.keyboard.up(k); await page.waitForTimeout(90); }
  await page.locator('[data-lk-rec]').click();
  await page.waitForTimeout(100);
  const rec = await S(page, () => ({ kind: window.__studio.pending?.kind, label: window.__studio.pending?.label, take: window.__studio.pending?.project.notes.length, saved: window.__studio.project.notes.length, playing: window.__studio.playing, ordered: (window.__studio.pending?.project.notes ?? []).map((n) => n.startTick).every((t, i, a) => i === 0 || t >= a[i - 1]) }));
  if (rec.kind !== 'livekeys') console.log('  Q15 state', JSON.stringify(rec), await S(page, () => ({ toast: document.querySelector('.toast')?.textContent, rec: window.__livekeys.recording, held: window.__livekeys.held.size })));
  await page.screenshot({ path: join(shots, '10-livekeys-take.png') });
  await btn(page, '套用').click();
  const recKept = await S(page, () => ({ n: window.__studio.project.notes.length, label: window.__studio.history.undoLabel, track: [...new Set(window.__studio.project.notes.map((n) => n.trackId))] }));
  check('Q15', '錄音: 4 key presses during playback → a 4-note take, in order, as a preview; 套用 keeps it in the active voice (one step)', rec.kind === 'livekeys' && rec.take === 4 && rec.saved === 0 && !rec.playing && rec.ordered && recKept.n === 4 && recKept.track.length === 1, `${JSON.stringify(rec)} → ${JSON.stringify(recKept)}`);

  // Q16 — Web MIDI keyboard (a fake device stands in for the permission prompt)
  await page.locator('[data-lk-midi]').click();
  await page.waitForFunction(() => window.__livekeys.midi === 'on');
  const midiLabel = await page.locator('[data-lk-midi]').innerText();
  await S(page, () => window.__fakeMidiInput.onmidimessage({ data: new Uint8Array([0x90, 64, 100]) }));
  await page.waitForTimeout(80);
  const mOn = await S(page, () => ({ held: [...window.__livekeys.held.keys()], vel: window.__livekeys.held.get('m64')?.vel }));
  await S(page, () => window.__fakeMidiInput.onmidimessage({ data: new Uint8Array([0x90, 64, 0]) }));
  const mOff = await S(page, () => window.__livekeys.held.size);
  check('Q16', 'MIDI keyboard: 連接 finds the device; note-on plays with its velocity; note-on 0 releases', /MIDI 鍵盤 1/.test(midiLabel) && mOn.held.includes('m64') && Math.abs(mOn.vel - 100 / 127) < 1e-6 && mOff === 0, `${midiLabel.trim()}, ${JSON.stringify(mOn)}, off → ${mOff}`);
  await page.getByRole('button', { name: '收起鍵盤' }).click();

  // Q17 — per-voice motion: while playing, the sounding notes light up at the playhead
  const lit = async () => page.evaluate(() => {
    const c = document.querySelector('canvas.overlay'); const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n;
  });
  await S(page, () => { const s = window.__studio; s.commit({ ...s.project, notes: [{ id: 'l1', trackId: 'lead', startTick: 0, durationTicks: 7680, pitch: 64, velocity: 0.9 }] }, 'long'); s.seek(1000); });
  await page.waitForTimeout(150);
  const still = await lit();
  await S(page, () => window.__studio.togglePlay());
  await page.waitForTimeout(250);
  const moving = await lit();
  await S(page, () => window.__studio.stop());
  check('Q17', 'per-voice motion: a sounding note lights up at the playhead (more lit pixels than when paused)', moving > still + 60, `${still} → ${moving} lit pixels`);

  // Q18 — 16-bar clips
  await page.getByRole('button', { name: '更多設定' }).click();
  await page.getByRole('radio', { name: /16 小節/ }).click();
  const len16 = await S(page, () => window.__studio.project.lengthTicks);
  await page.keyboard.press('Escape');
  check('Q18', '片段長度 offers 16 小節 (61440 ticks)', len16 === 61440, String(len16));

  check('Q19', 'no console errors on desktop', errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // Q20 — phone: the 進階筆 button and the keys bar fit; touch targets ≥ 40 px; no sideways page scroll
  const m = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await S(m.page, () => window.__studio.newWork());
  await m.page.locator('[data-advanced-brush]').scrollIntoViewIfNeeded();
  const advVisible = await m.page.locator('[data-advanced-brush]').isVisible();
  await m.page.getByRole('button', { name: '鍵盤即興' }).tap();
  await m.page.locator('[data-livekeys]').waitFor();
  const phone = await S(m.page, () => {
    const pads = [...document.querySelectorAll('.lk-pad')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    const bar = document.querySelector('[data-livekeys]').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.lk-row')].map((r) => r.scrollWidth <= r.clientWidth + 1);
    return { pads: pads.length, minW: Math.min(...pads.map((r) => r.width)), minH: Math.min(...pads.map((r) => r.height)), rowsFit: rows.every(Boolean), barRight: bar.right, vw: innerWidth, scroll: document.documentElement.scrollWidth > innerWidth, entryHidden: !document.querySelector('.entry') };
  });
  const pb = await m.page.locator('.lk-pad').first().boundingBox();
  await m.page.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await m.page.screenshot({ path: join(shots, '11-phone-livekeys.png') });
  check('Q20', 'phone 390: 進階筆 reachable on the rail; keys bar: 8 + 8 keys that fit without scrolling, ≥ 40 px, start overlay out of the way; no sideways scroll, no errors', advVisible && phone.pads === 16 && phone.rowsFit && phone.entryHidden && phone.minW >= 40 && phone.minH >= 40 && phone.barRight <= phone.vw + 0.5 && !phone.scroll && m.errors.length === 0, `${JSON.stringify(phone)} ${m.errors.slice(0, 2).join(' | ')}`);
  await m.ctx.close();
} catch (e) {
  console.error(e);
  check('X', 'script finished without an exception', false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
  const passed = results.filter((r) => r.ok).length;
  writeFileSync(join(out, 'results.json'), JSON.stringify({ date: new Date().toISOString(), passed, total: results.length, results }, null, 2));
  console.log(`${passed}/${results.length} checks passed`);
  process.exitCode = passed === results.length ? 0 : 1;
}
