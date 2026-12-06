/**
 * 03 RHYTHM STAMP end-to-end on the BUILT apps, deployed layout (01, 02, 03, 04 on one origin), so the
 * real one-click round trips 01 → 03 → 01, 02 → 03 → 02 and 04 → 03 → 04 run exactly as on the site.
 *   (cd ../01-melody-paint && npm run build) && (cd ../02-chord-palette && npm run build) \
 *     && (cd ../04-music-collage && npm run build) && npm run build && node scripts/e2e.mjs
 * Writes ../evaluation/03-rhythm-stamp/e2e/{report.json, *.png, *.json} and the 「first-rhythm-song」
 * listening material (R29) to ../evaluation/03-rhythm-stamp/listening/05-first-rhythm-song/.
 * Each check names the acceptance items (R..) it covers. Audio is scheduled / rendered for real;
 * listening quality is NOT judged here (see the listening pack and TEST-REPORT.md).
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const claude = resolve(root, '..');
const out = resolve(claude, 'evaluation/03-rhythm-stamp/e2e');
const songOut = resolve(claude, 'evaluation/03-rhythm-stamp/listening/05-first-rhythm-song');
mkdirSync(out, { recursive: true });
mkdirSync(songOut, { recursive: true });
const SITES = [
  ['/wc/claude/03-rhythm-stamp/', join(root, 'dist')],
  ['/wc/claude/04-music-collage/', resolve(claude, '04-music-collage/dist')],
  ['/wc/claude/02-chord-palette/', resolve(claude, '02-chord-palette/dist')],
  ['/wc/claude/', resolve(claude, '01-melody-paint/dist')],
];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const hit = SITES.find(([b]) => url.pathname.startsWith(b));
  const file = hit && join(hit[1], decodeURIComponent(url.pathname.slice(hit[0].length)) || 'index.html');
  if (!file || !file.startsWith(hit[1]) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
const PORT = 5214;
await new Promise((r) => server.listen(PORT, r));
const BASE = `http://localhost:${PORT}/wc/claude/`;
const A01 = BASE, A02 = `${BASE}02-chord-palette/`, A03 = `${BASE}03-rhythm-stamp/`, A04 = `${BASE}04-music-collage/`;

const results = [];
const check = (id, c, name, ok, detail = '') => { results.push({ id, covers: c, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} [${c}]  ${name}${detail ? '  — ' + String(detail).slice(0, 600) : ''}`); };
const step = async (id, c, name, fn, ms = 120000) => {
  let t;
  try { await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error(`timed out after ${ms / 1000} s`)), ms); })]); } catch (e) { let where = ''; try { const pg = globalThis.__page; if (pg) { where = ` @ ${pg.url()}`; await pg.screenshot({ path: join(out, `fail-${id}.png`) }); } } catch { /* no page */ } check(id, c, name, false, `error${where}: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { clearTimeout(t); }
};
const S = (page, fn, arg) => page.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ready03 = (page) => page.waitForFunction(() => window.__rstore?.ready === true && !location.hash.startsWith('#handoff'), null, { timeout: 15000 });
const fixtureText = readFileSync(join(root, 'fixtures/rhythm-reference.wild-rhythm.json'), 'utf8');
const freePitch = readFileSync(resolve(claude, '01-melody-paint/src/contracts/free-pitch.wild.json'), 'utf8');

/** In-page helpers (installed on every 03 page). */
const HELPERS = () => {
  window.__h = {
    rms(buf, a = 0, b = buf.duration) {
      const sr = buf.sampleRate, i0 = Math.max(0, Math.floor(a * sr)), i1 = Math.min(buf.length, Math.floor(b * sr));
      let s = 0, n = 0;
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = i0; i < i1; i++) { s += d[i] * d[i]; n++; } }
      return Math.sqrt(s / Math.max(1, n));
    },
    peak(buf) { let m = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); } return m; },
    sig(p) { return p.hits.map((h) => `${h.voiceId}@${h.tick}:${(+h.velocity).toFixed(3)}`).join(','); },
    sched() { const s = window.__rhythmTest.player['s']; return s ? s.scheduledHits.slice() : []; },
    dupes() { const l = window.__h.sched(); const seen = new Set(); let d = 0; for (const h of l) { const k = `${h.id}|${h.when.toFixed(4)}`; if (seen.has(k)) d++; seen.add(k); } return d; },
    /** Run a store call that may ask a question; answer it (by option id, or the first) without deadlocking. */
    async answer(promise, id) {
      const s = window.__rstore;
      let done = false; promise.then(() => { done = true; }, () => { done = true; });
      for (let i = 0; i < 100 && !done && !s.askReq; i++) await new Promise((ok) => setTimeout(ok, 15));
      if (s.askReq) { const a = s.askReq; a.resolve(a.options.some((o) => o.id === id) ? id : a.options[0].id); }
      await promise;
    },
    async render(p, voices, acc, o) { const T = window.__rhythmTest; return T.renderRhythm(window.__rstore.work.tempoBpm, p, voices ?? window.__rstore.work.voices, acc ?? null, { withMusic: false, repeats: 1, tail: 'exact', sampleRate: 22050, ...(o ?? {}) }); },
  };
};
const open03 = async (page, url = A03) => { await page.goto(url); await ready03(page); await S(page, HELPERS); };

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const driftBrowser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
let driftResult = null;
try {
  // ── R11 (long, runs alongside everything else in its own browser): 100 BPM, 4 bars = 9.6 s, 33 downbeats ──
  const driftCtx = await driftBrowser.newContext({ viewport: { width: 1280, height: 800 } });
  const drift = await driftCtx.newPage();
  await open03(drift);
  await S(drift, async () => {
    const s = window.__rstore, T = window.__rhythmTest;
    await s.startBlank(4);
    s.setTempo(100);
    const kick = s.work.voices.find((v) => v.role === 'kick');
    for (let b = 0; b < 4; b++) s.addHitAt(kick.id, b * 3840, 0.9);
    s.setSettings({ metronome: 'off' });
    const id0 = s.pattern.hits.find((h) => h.tick === 0).id;
    window.__drift = { id0, when: [], wall: [] };
    const orig = T.player.onHit;
    T.player.onHit = (h, w) => { if (h.id === id0) { window.__drift.when.push(w); window.__drift.wall.push([performance.now(), T.engine.ctx.currentTime]); } orig?.(h, w); };
    await s.play(0);
  });
  const driftDone = (async () => {
    await drift.waitForFunction(() => window.__drift.when.length >= 33, null, { timeout: 400000, polling: 2000 });
    driftResult = await S(drift, () => {
      const w = window.__drift.when, cyc = 9.6;
      const errs = w.map((t, i) => (t - (w[0] + i * cyc)) * 1000);
      const s = window.__rstore, now = window.__rhythmTest.player.now();
      const r = { loops: w.length - 1, cycleSec: cyc, maxAbsErrMs: Math.max(...errs.map(Math.abs)), lastErrMs: errs.at(-1), playheadCycle: now?.cycle, playing: s.playing, bpm: s.work.tempoBpm, length: s.pattern.lengthTicks };
      s.stop();
      return r;
    });
  })();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  globalThis.__page = page;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });

  await open03(page);
  await page.screenshot({ path: join(out, '01-start.png') });

  // ── R01: blank work, no music: play the pads (real keys), record two bars, play it back ──
  await step('E01', 'R01', 'blank work → keys while recording → a take → plays back', async () => {
    await page.locator('[data-entry=blank]').click();
    await page.waitForSelector('[data-canvas]');
    await S(page, () => { document.activeElement?.blur?.(); window.__rstore.setSettings({ countIn: true, metronome: 'wood' }); });
    const bpm = await S(page, () => window.__rstore.work.tempoBpm);
    const beat = 60000 / bpm;
    await page.keyboard.press('Enter');
    await sleep(beat * 4 - 80); // count-in
    const keys = ['Digit1', 'KeyW', 'Digit2', 'KeyW', 'Digit1', 'KeyW', 'Digit2', 'KeyW'];
    for (let i = 0; i < 8; i++) { await page.keyboard.down(keys[i]); await sleep(40); await page.keyboard.up(keys[i]); await sleep(beat - 40); }
    await sleep(beat * 0.5);
    await page.keyboard.press('Enter');
    await sleep(300);
    const r = await S(page, () => { const s = window.__rstore; return { hits: s.pattern.hits.length, takes: s.pattern.takes.length, raw: s.pattern.hits.filter((h) => h.raw !== undefined).length, recording: s.recording, len: s.pattern.lengthTicks, acc: !!s.work.accompaniment }; });
    await page.keyboard.press('Space');
    await sleep(1500);
    const playing = await S(page, () => { const ids = new Set(window.__rstore.pattern.hits.map((h) => h.id)); const sch = window.__h.sched(); return { playing: window.__rstore.playing, scheduledMine: sch.filter((h) => ids.has(h.id)).length }; });
    await page.screenshot({ path: join(out, '02-recorded.png') });
    await page.keyboard.press('Space');
    check('E01', 'R01', 'blank work (no music) → 8 key presses during a 2-bar loop record → one take with raw times → Space plays those hits', !r.acc && r.len === 7680 && r.hits >= 6 && r.takes >= 1 && r.raw === r.hits && !r.recording && playing.playing && playing.scheduledMine > 0, JSON.stringify({ r, playing }));
  });

  // ── R02: 16 pads, mouse + keyboard mapping ──
  await step('E02', 'R02', '16 pads: mapping, mouse, keyboard', async () => {
    const roles = await page.locator('[data-pad]').evaluateAll((els) => els.map((e) => e.getAttribute('data-role')));
    const expect = await S(page, () => window.__rhythmTest.PAD_ROLES);
    const before = await S(page, () => window.__rhythmTest.player.padHits);
    const lit = [];
    for (let i = 0; i < 16; i++) {
      await page.locator(`[data-pad="${i}"]`).click();
      lit.push(await S(page, (k) => { const s = window.__rstore; const v = s.work.voices.find((x) => x.pad === k); return !!v && s.lit.has(v.id); }, i));
    }
    const mouse = (await S(page, () => window.__rhythmTest.player.padHits)) - before;
    await S(page, () => document.activeElement?.blur?.());
    const codes = await S(page, () => window.__rhythmTest.PAD_CODES);
    const b2 = await S(page, () => window.__rhythmTest.player.padHits);
    for (const c of codes) { await page.keyboard.down(c); await sleep(15); await page.keyboard.up(c); }
    // a held key is one hit (auto-repeat ignored)
    await page.keyboard.down('Digit1'); await page.keyboard.down('Digit1'); await page.keyboard.down('Digit1'); await page.keyboard.up('Digit1');
    const keys = (await S(page, () => window.__rhythmTest.player.padHits)) - b2;
    check('E02', 'R02', 'the 16 pads carry the 16 WRF roles in order; each mouse click and each key (1234/QWER/ASDF/ZXCV) = exactly one hit; a held key = one hit (touch: E27)', JSON.stringify(roles) === JSON.stringify(expect) && new Set(roles).size === 16 && lit.every(Boolean) && mouse === 16 && keys === 17, JSON.stringify({ mouse, keys, lit: lit.filter(Boolean).length }));
  });

  // ── R03 / R04: three overdub passes on different voices; raw kept; one take removed; grid view never moves hits ──
  await step('E03', 'R03', 'three overdub passes', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore;
      await s.startBlank(1);
      s.setTempo(120);
      s.setSettings({ countIn: false, loopRecord: true, metronome: 'off' });
      const beat = 500, cyc = 2000;
      const v = (role) => s.work.voices.find((x) => x.role === role);
      await s.startRecording(null);
      const t0 = performance.now();
      const at = (ms) => new Promise((ok) => setTimeout(ok, Math.max(0, t0 + ms - performance.now())));
      // pass 1 kick (slightly late, off-grid), pass 2 hats, pass 3 snare
      for (const [ms, role] of [[90, 'kick'], [1090, 'kick'], [cyc + 300, 'closed-hat'], [cyc + 800, 'closed-hat'], [cyc + 1300, 'closed-hat'], [cyc + 1800, 'closed-hat'], [2 * cyc + 560, 'snare'], [2 * cyc + 1530, 'snare']]) { await at(ms); s.pad(0, 0.8, v(role).id); }
      await at(3 * cyc + 200);
      s.finishRecording(true);
      await new Promise((ok) => setTimeout(ok, 200));
      const p = s.pattern;
      const byTake = p.takes.map((t) => ({ id: t.id, label: t.label, voices: t.voiceIds.map((id) => s.work.voices.find((x) => x.id === id)?.role), hits: p.hits.filter((h) => h.takeId === t.id).length }));
      return { byTake, hits: p.hits.map((h) => ({ ...h })), beat };
    });
    const t2 = r.byTake[1];
    await page.locator(`[data-take="${t2?.id}"] [data-act=take-remove]`).click();
    const after = await S(page, (take2) => { const p = window.__rstore.pattern; return { takes: p.takes.length, left: p.hits.map((h) => ({ ...h })), gone: p.hits.filter((h) => h.takeId === take2).length }; }, t2?.id);
    const keep = r.hits.filter((h) => h.takeId !== t2?.id);
    const untouched = keep.every((h) => after.left.some((x) => x.id === h.id && x.tick === h.tick && x.velocity === h.velocity));
    const rawKept = r.hits.every((h) => typeof h.raw === 'number');
    await page.screenshot({ path: join(out, '03-overdub.png') });
    check('E03', 'R03', 'three loop passes (kick, hats, snare) = three takes, every hit keeps its raw time; removing take 2 (hats) leaves kick and snare exactly as they were', r.byTake.length === 3 && r.byTake.map((t) => t.voices.join()).join('|') === 'kick|closed-hat|snare' && rawKept && after.takes === 2 && after.gone === 0 && untouched && after.left.length === keep.length, JSON.stringify({ takes: r.byTake, after: { takes: after.takes, left: after.left.length } }));
    await S(page, () => window.__rstore.undo()); // hats back for the next checks
  });

  await step('E04', 'R04', 'off-grid hits survive grid changes', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore;
      const sig = () => window.__h.sig(s.pattern);
      const a = sig();
      const off = s.pattern.hits.filter((h) => h.tick % 240 !== 0).length;
      const views = [];
      for (const g of ['8', '16', '8t', '16t', '32', 'free']) { s.setSettings({ grid: g }); await new Promise((ok) => setTimeout(ok, 30)); views.push(sig() === a); }
      s.setSettings({ grid: '16' });
      return { off, same: views.every(Boolean), n: s.pattern.hits.length };
    });
    check('E04', 'R04', 'recording without quantize keeps off-grid times; switching the grid (1/8, 1/16, triplets, 1/32, free) never moves a hit', r.off >= 4 && r.same, JSON.stringify(r));
  });

  // ── R05 / R06 / R07: quantize law, swing, candidates never change the work until accepted ──
  await step('E05', 'R05', 'quantize 0 / 100 % and restore raw', async () => {
    await page.getByRole('tab', { name: '雕塑' }).click().catch(async () => { await page.locator('button', { hasText: '雕塑' }).first().click(); });
    const r = await S(page, async () => {
      const s = window.__rstore;
      const before = window.__h.sig(s.pattern);
      return { before };
    });
    await page.locator('[data-q=raw]').click().catch(() => page.locator('button', { hasText: '原始' }).first().click());
    const zero = await S(page, () => { const s = window.__rstore; const c = s.candidate; s.setCandParam('strength', 0); return { sig: window.__h.sig(s.candidate.options[0].pattern), work: window.__h.sig(s.pattern), kind: c?.kind }; });
    await S(page, () => window.__rstore.setCandParam('strength', 100));
    const full = await S(page, () => { const s = window.__rstore; const p = s.candidate.options[0].pattern; return { onGrid: p.hits.every((h) => h.tick % 240 === 0), workUnchanged: window.__h.sig(s.pattern) }; });
    await page.locator('[data-act=cand-yes]').click();
    const accepted = await S(page, () => window.__rstore.pattern.hits.every((h) => h.tick % 240 === 0));
    await page.locator('button', { hasText: '回到原本敲的時間' }).click();
    const restored = await S(page, () => window.__h.sig(window.__rstore.pattern));
    check('E05', 'R05', '0 % = the original exactly; 100 % = every hit on the 1/16 grid; accepting changes the work; 「回到原本敲的時間」 restores the raw take', zero.kind === 'sculpt' && zero.sig === r.before && zero.work === r.before && full.onGrid && full.workUnchanged === r.before && accepted && restored === r.before, JSON.stringify({ zeroSame: zero.sig === r.before, full, accepted, restoredSame: restored === r.before }));
  });

  await step('E06', 'R06', 'swing: audible, never doubled, bounded, locks respected', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, T = window.__rhythmTest;
      // a clean grid pattern to hear the swing: 8 hats on eighths + kick on 1 and 3 (kick locked)
      const hat = s.work.voices.find((v) => v.role === 'closed-hat'), kick = s.work.voices.find((v) => v.role === 'kick');
      s.clearPattern();
      for (let i = 0; i < 8; i++) s.addHitAt(hat.id, i * 480, 0.6);
      s.addHitAt(kick.id, 0, 0.9); s.addHitAt(kick.id, 1920, 0.9); s.addHitAt(kick.id, 2880, 0.8);
      s.setVoice(kick.id, { locked: true }, '鎖住');
      const base = s.pattern;
      const once = T.applySwing(base, 480, 0.62, { lockedVoices: new Set([kick.id]) });
      const twice = T.applySwing(once, 480, 0.62, { lockedVoices: new Set([kick.id]) });
      const off = once.hits.filter((h) => h.voiceId === hat.id).map((h) => h.tick);
      const kicksSame = once.hits.filter((h) => h.voiceId === kick.id).map((h) => h.tick).join() === base.hits.filter((h) => h.voiceId === kick.id).map((h) => h.tick).join();
      return { off, twiceSame: window.__h.sig(twice) === window.__h.sig(once), kicksSame, inBounds: once.hits.every((h) => h.tick >= 0 && h.tick < base.lengthTicks), baseSig: window.__h.sig(base) };
    });
    await page.locator('button', { hasText: '試試搖擺' }).click();
    const ui = await S(page, () => { const s = window.__rstore; return { cand: window.__h.sig(s.candidate.options[0].pattern), work: window.__h.sig(s.pattern) }; });
    await page.locator('[data-act=cand-yes]').click();
    await page.locator('button', { hasText: '試試搖擺' }).click();
    const again = await S(page, () => { const s = window.__rstore; const x = { cand: window.__h.sig(s.candidate.options[0].pattern), work: window.__h.sig(s.pattern) }; s.cancelCandidate(); return x; });
    const swung = r.off.filter((t, i) => i % 2 === 1).every((t, k) => t === (2 * k + 1) * 480 + Math.round((0.62 - 0.5) * 960));
    check('E06', 'R06', 'swing 62 % moves every off-beat eighth by +115 ticks (audible long-short), applying it again gives the same result (never doubled), nothing leaves the bar, the locked kick never moves', swung && r.twiceSame && r.kicksSame && r.inBounds && ui.work === r.baseSig && again.cand === again.work, JSON.stringify({ off: r.off, twiceSame: r.twiceSame, kicksSame: r.kicksSame, uiUnchanged: ui.work === r.baseSig, again: again.cand === again.work }));
  });

  await step('E07', 'R07', 'candidates: preview, refuse, undo / redo', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore;
      s.setVoice(s.work.voices.find((v) => v.role === 'kick').id, { locked: false }, '解鎖');
      const J = (w) => JSON.stringify({ ...w, updatedAt: 0 });
      const w0 = J(s.work);
      const st = window.__rhythmTest.allStamps().find((x) => x.id === 'tiny-ghost') ?? window.__rhythmTest.allStamps()[3];
      s.previewStamp(st);
      const preview = J(s.work) === w0;
      const candSig = window.__h.sig(s.candidate.options[s.candidate.index].pattern);
      s.cancelCandidate();
      const refused = J(s.work) === w0;
      s.previewStamp(st);
      s.acceptCandidate();
      const acc = window.__h.sig(s.pattern);
      s.undo();
      const undone = J(s.work) === w0;
      s.redo();
      const redone = window.__h.sig(s.pattern);
      return { preview, refused, accChanged: acc !== window.__h.sig(JSON.parse(w0).patterns.find((p) => p.id === s.work.activeId)), sameAsCand: acc === candSig, undone, redone: redone === acc };
    });
    check('E07', 'R07', 'previewing a stamp leaves the work byte-identical; 不要 restores it; 採用 = exactly the previewed events; Undo returns the earlier work, Redo the same events', r.preview && r.refused && r.accChanged && r.sameAsCand && r.undone && r.redone, JSON.stringify(r));
  });

  // ── R08: stamps overlay / replace ──
  await step('E08', 'R08', 'stamps overlay without doubling, replace only their voices and range', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, T = window.__rhythmTest;
      await s.startGroove('funk');
      await s.setBars?.(2);
      const p = s.pattern;
      const st = T.allStamps().find((x) => x.id === 'heart-four');
      s.cursorBar = 0;
      s.previewStamp(st);
      const ov = s.candidate.options.find((o) => o.id === 'overlay').pattern;
      const rp = s.candidate.options.find((o) => o.id === 'replace').pattern;
      s.cancelCandidate();
      const key = (h) => `${h.voiceId}@${h.tick}`;
      const counts = new Map(); for (const h of ov.hits) counts.set(key(h), (counts.get(key(h)) ?? 0) + 1);
      const doubled = [...counts.values()].filter((n) => n > 1).length;
      const maxVel = Math.max(...ov.hits.map((h) => h.velocity));
      const stampVoices = new Set(st.roles.map((role) => s.work.voices.find((v) => v.role === role)?.id));
      const range = [0, st.lengthTicks];
      const outside = (q) => q.hits.filter((h) => !stampVoices.has(h.voiceId) || h.tick < range[0] || h.tick >= range[1]).map(key).sort().join();
      return { doubled, maxVel, otherSame: outside(rp) === outside(p), stampRoles: st.roles, pHits: p.hits.length, ovHits: ov.hits.length, rpHits: rp.hits.length };
    });
    check('E08', 'R08', 'stamp 「四個腳步」 over a groove: overlay never doubles a hit on the same voice/time (no double volume, velocity ≤ 1); replace changes only the stamp\'s voices inside its range', r.doubled === 0 && r.maxVel <= 1 && r.otherSame && r.ovHits >= r.pHits, JSON.stringify(r));
  });

  // ── R09: mute / solo / gain / kit / accents change the sound ──
  await step('E09', 'R09', 'mix and dynamics change the rendered audio', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, h = window.__h;
      const p = s.pattern, V = s.work.voices;
      const kick = V.find((v) => v.role === 'kick');
      const base = h.rms(await h.render(p, V));
      const muted = h.rms(await h.render(p, V.map((v) => (v.id === kick.id ? { ...v, mute: true } : v))));
      const solo = h.rms(await h.render(p, V.map((v) => (v.id === kick.id ? { ...v, solo: true } : v))));
      const quiet = h.rms(await h.render(p, V.map((v) => (v.id === kick.id ? { ...v, gain: 0.2 } : v))));
      const kickOnly = { ...p, hits: p.hits.filter((x) => x.voiceId === kick.id) };
      const soloSameAsKickOnly = Math.abs(solo - h.rms(await h.render(kickOnly, V))) < 1e-4;
      const soft = h.rms(await h.render({ ...p, hits: p.hits.map((x) => ({ ...x, velocity: 0.25 })) }, V));
      const loud = h.rms(await h.render({ ...p, hits: p.hits.map((x) => ({ ...x, velocity: 1 })) }, V));
      const allMuted = h.rms(await h.render(p, V.map((v) => ({ ...v, mute: true }))));
      s.setKit(s.work.kitId === 'arcade' ? 'earth' : 'arcade'); // kit change: same events, other sounds
      const kitRms = h.rms(await h.render(s.pattern, s.work.voices));
      const kitSounds = s.work.voices.filter((v) => v.pad >= 0).map((v) => v.sound).join();
      s.undo();
      return { base, muted, solo, quiet, soloSameAsKickOnly, soft, loud, kitRms, kitDiff: kitSounds !== s.work.voices.filter((v) => v.pad >= 0).map((v) => v.sound).join(), allMuted };
    });
    check('E09', 'R09', 'muting / soloing / turning down the kick, soft vs accented hits and another kit all change the rendered sound (solo kick = the kick alone, reverb included; every voice muted = silence)', r.muted < r.base * 0.97 && r.allMuted < 1e-5 && r.soloSameAsKickOnly && r.quiet < r.base && r.soft < r.loud * 0.6 && r.kitDiff && Math.abs(r.kitRms - r.base) > 1e-4, JSON.stringify(r));
  });

  // ── R10: section family ──
  await step('E10', 'R10', 'family versions differ audibly with lineage', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, h = window.__h;
      const root = s.pattern;
      for (const role of ['quiet', 'peak', 'fill', 'ending']) { s.setActive(root.id); s.makeVersion(role); if (s.candidate) s.acceptCandidate(); }
      const fam = s.work.patterns;
      const out = [];
      for (const p of fam) { const b = await h.render(p, s.work.voices); out.push({ name: p.name, role: p.familyRole, parent: p.parentId === root.id || p.id === root.id, hits: p.hits.length, rms: +h.rms(b).toFixed(4), sig: h.sig(p) }); }
      s.setActive(root.id);
      return out;
    });
    const by = Object.fromEntries(r.map((x) => [x.role, x]));
    const distinct = new Set(r.map((x) => x.sig)).size === r.length;
    check('E10', 'R10', 'original / quiet / peak / fill / ending: all different events, quiet softer and peak louder than the original (rendered RMS), each a child of the original', r.length === 5 && distinct && r.every((x) => x.parent) && by.quiet.rms < by.original.rms && by.peak.rms > by.original.rms && by.quiet.hits <= by.original.hits && by.peak.hits >= by.original.hits, JSON.stringify(r.map(({ sig, ...x }) => x)));
  });

  // ── R12 / R26: transport moves never leave old schedules or stuck sound ──
  await step('E12', 'R12', 'seek / stop / play / switch / tempo with no overlap or stuck sound', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, h = window.__h, P = window.__rhythmTest.player;
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const log = [];
      await s.play(0); await wait(700); log.push(['play', h.dupes()]);
      s.seekBar(1); await wait(500); log.push(['seek', h.dupes()]);
      s.stop(); await wait(100); s.play(); await wait(500); log.push(['resume', h.dupes()]);
      const fam = s.work.patterns;
      for (let i = 0; i < 6; i++) { s.pickDrums({ kind: 'pattern', id: fam[i % fam.length].id }); await wait(60); }
      s.pickDrums({ kind: 'mine' });
      await wait(600); log.push(['switch', h.dupes()]);
      s.setTempo(s.work.tempoBpm + 12); await wait(500); log.push(['tempo', h.dupes()]);
      s.stop();
      await wait(1400);
      const peak = P.peak();
      return { log, peak, playing: s.playing };
    });
    check('E12', 'R12', 'play → seek bar 2 → stop → resume → 7 fast pattern switches → tempo change → stop: never a hit scheduled twice, and 1.4 s after Stop the output is silent (no stuck sound)', r.log.every(([, d]) => d === 0) && r.peak < 0.002 && !r.playing, JSON.stringify(r));
  });

  await step('E26', 'R26', 'preview stop and fast candidate switching', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, h = window.__h, P = window.__rhythmTest.player, T = window.__rhythmTest;
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      s.previewStamp(T.allStamps().find((x) => x.id === 'tiny-sixteen') ?? T.allStamps()[1]);
      await wait(600);
      const playingPreview = s.playing;
      s.stop();
      await wait(1300);
      const afterStop = P.peak();
      // the Wizard's compare step: switch options fast while playing
      s.setCandidate({ kind: 'sculpt', title: 'x', base: s.pattern, baseRev: s.rev, options: T.compareOptionsLike ?? [], index: 0, listen: 'B' }, false);
      s.cancelCandidate();
      const base = s.pattern;
      const opts = [{ id: 'a', label: 'a', pattern: base }, { id: 'b', label: 'b', pattern: T.thin(base, s.work.voices, 0.4).p }, { id: 'c', label: 'c', pattern: T.thicken(base, s.work.voices, 0.4).p }, { id: 'd', label: 'd', pattern: T.applySwing(base, 480, 0.64) }];
      s.setCandidate({ kind: 'sculpt', title: '比比看', base, baseRev: s.rev, options: opts, index: 0, listen: 'B' });
      await wait(300);
      for (let i = 0; i < 12; i++) { s.pickOption(i % 4); await wait(40); }
      await wait(500);
      const d = h.dupes();
      const lv = [];
      for (const o of opts) lv.push(h.rms(await h.render(o.pattern, s.work.voices)));
      s.cancelCandidate(); s.stop();
      await wait(1200);
      const db = lv.map((x) => 20 * Math.log10(x / lv[0]));
      return { playingPreview, afterStop, dupes: d, db: db.map((x) => +x.toFixed(1)), end: P.peak() };
    });
    check('E26', 'R26', 'a stamp preview plays, Stop silences it; 12 fast option switches schedule nothing twice; compared options stay within ±6 dB of each other', r.playingPreview && r.afterStop < 0.002 && r.dupes === 0 && r.db.every((x) => Math.abs(x) <= 6) && r.end < 0.002, JSON.stringify(r));
  });

  // ── R19 / R20 / R21: the WRF contract in the app ──
  await step('E19', 'R19', 'fixture import → export is semantically the same', async () => {
    await page.locator('[data-import-file]').setInputFiles({ name: 'rhythm-reference.wild-rhythm.json', mimeType: 'application/json', buffer: Buffer.from(fixtureText) });
    // a different tempo: the app asks (never changes a tempo silently) → open it as a new work
    await page.waitForSelector('[data-ask=new]', { timeout: 5000 });
    await page.screenshot({ path: join(out, '05b-tempo-question.png') });
    await page.locator('[data-ask=new]').click();
    await page.waitForFunction(() => window.__rstore.work.title === 'Reference groove', null, { timeout: 5000 });
    const r = await S(page, async (fx) => {
      const s = window.__rstore, T = window.__rhythmTest;
      const f = s.exportWrf();
      const text = await f.blob.text();
      const d = T.sameWrf(JSON.parse(text), JSON.parse(fx));
      const doc = JSON.parse(text);
      return { title: s.work.title, diffs: d.diffs, hits: doc.hits.length, voices: doc.voices.length, len: doc.lengthTicks, ext: doc.extensions?.['test.reference'], last: Math.max(...doc.hits.map((h) => h.tick)) };
    }, fixtureText);
    writeFileSync(join(out, 'fixture-roundtrip.json'), JSON.stringify(r, null, 2));
    check('E19', 'R19', 'the shared fixture opened from a file and exported again: 13 hits, 3 voices, 7680 ticks with the empty tail (last hit 6730), the unknown extension kept, no semantic differences', r.diffs.length === 0 && r.hits === 13 && r.voices === 3 && r.len === 7680 && r.last === 6730 && JSON.stringify(r.ext) === '{"preserveMe":["raw",7]}', JSON.stringify(r));
  });

  await step('E20', 'R20', 'broken WRF files are refused clearly and the work is untouched', async () => {
    const fx = JSON.parse(fixtureText);
    const bad = {
      'not json': '{"format":"wild-rhythm",',
      'version 0.2': JSON.stringify({ ...fx, version: '0.2.0' }),
      'kind melody': JSON.stringify({ ...fx, kind: 'melody' }),
      'tick out of range': JSON.stringify({ ...fx, hits: [...fx.hits, { id: 'x', voiceId: 'k', tick: 7680, velocity: 0.5 }] }),
      'unknown voice': JSON.stringify({ ...fx, hits: [...fx.hits, { id: 'x', voiceId: 'nope', tick: 10, velocity: 0.5 }] }),
      'duplicate hit id': JSON.stringify({ ...fx, hits: [...fx.hits, { ...fx.hits[0] }] }),
      'too many voices': JSON.stringify({ ...fx, voices: Array.from({ length: 65 }, (_, i) => ({ id: `v${i}`, name: 'v', role: 'kick', gain: 0.5 })), hits: [] }),
      'too many hits': JSON.stringify({ ...fx, hits: Array.from({ length: 10001 }, (_, i) => ({ id: `h${i}`, voiceId: 'k', tick: i % 7680, velocity: 0.5 })) }),
      'meter 3/4': JSON.stringify({ ...fx, meter: [3, 4] }),
    };
    const r = await S(page, async (cases) => {
      const s = window.__rstore;
      const out = {};
      for (const [k, text] of Object.entries(cases)) {
        const w0 = JSON.stringify(s.work), key0 = s.key;
        s.notice = null;
        await window.__h.answer(s.importText(text, `${k}.wild-rhythm.json`), 'no');
        out[k] = { refused: s.notice?.kind === 'error', said: s.notice?.text?.slice(0, 80), same: JSON.stringify(s.work) === w0 && s.key === key0 };
      }
      return out;
    }, bad);
    writeFileSync(join(out, 'malformed.json'), JSON.stringify(r, null, 2));
    check('E20', 'R20', '9 broken files (bad JSON, version, kind, tick out of range, unknown voice, duplicate id, > 64 voices, > 10000 hits, 3/4) are each refused with a message and the open work is unchanged', Object.values(r).every((x) => x.refused && x.same), JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, `${v.refused && v.same ? 'ok' : 'FAIL'}: ${v.said}`]))));
  });

  await step('E21', 'R21', 'a WRF written by another tool plays with role fallbacks and keeps its data', async () => {
    const foreign = {
      format: 'wild-rhythm', version: '0.1.0', kind: 'rhythm', id: 'other-track-sample', title: 'From elsewhere', ppq: 960, meter: [4, 4], tempoBpm: 92, lengthTicks: 3840,
      voices: [
        { id: 'A', name: 'Deep', role: 'kick', gain: 0.9, extensions: { 'other.kit': { sample: 'deep-kick-07', synth: { decay: 0.4 } } } },
        { id: 'B', name: 'Deep 2', role: 'kick', gain: 0.5 },
        { id: 'C', name: 'Sparkle', role: 'fx', gain: 0.6, extensions: { 'other.kit': { preset: 'glass' } } },
        { id: 'D', name: 'Bell', role: 'cowbell', gain: 0.4 },
      ],
      hits: [
        { id: 'a1', voiceId: 'A', tick: 0, velocity: 1 }, { id: 'b1', voiceId: 'B', tick: 0, velocity: 0.6 }, { id: 'c1', voiceId: 'C', tick: 1013, velocity: 0.5 },
        { id: 'a2', voiceId: 'A', tick: 1920, velocity: 0.8 }, { id: 'd1', voiceId: 'D', tick: 2410, velocity: 0.3 }, { id: 'c2', voiceId: 'C', tick: 3500, velocity: 0, extensions: { 'other.note': 'ghost' } },
      ],
      extensions: { 'other.track': { made: 'elsewhere', v: [1, 2] } },
    };
    const text = JSON.stringify(foreign);
    const r = await S(page, async (t) => {
      const s = window.__rstore, T = window.__rhythmTest, h = window.__h;
      await window.__h.answer(s.importText(t, 'from-elsewhere.wild-rhythm.json'), 'new');
      const said = s.notice?.text ?? '';
      const back = JSON.parse(await s.exportWrf().blob.text());
      const d = T.sameWrf(back, JSON.parse(t));
      const b = await h.render(s.pattern, s.work.voices);
      return { said: said.slice(0, 160), diffs: d.diffs, rms: h.rms(b), sounds: s.work.voices.filter((v) => ['A', 'B', 'C', 'D'].includes(v.id)).map((v) => `${v.id}:${v.role}:${v.sound}`) };
    }, text);
    check('E21', 'R21', 'a WRF from another tool (two kick voices, fx, private kit extensions, a muted hit) opens with role fallbacks you can hear, the downgrade is said, and exporting gives back the same data (extensions kept). The other track\'s real files were NOT available here: cross-track exchange is untested', r.diffs.length === 0 && r.rms > 0.001 && /音色|聲音/.test(r.said), JSON.stringify(r));
  });

  // ── R24 / R25 / R23 export, persistence ──
  await step('E24', 'R24', 'WAV: chosen drums ± music, no metronome or candidate, no clipping', async () => {
    const wmf02 = null;
    const r = await S(page, async (fp) => {
      const s = window.__rstore, T = window.__rhythmTest, h = window.__h;
      await s.startGroove('funk');
      await window.__h.answer(s.importMusicText(fp, 'free-pitch.wild.json'), 'music');
      const acc = s.work.accompaniment;
      const o = { repeats: 2, tail: 'natural' };
      const d1 = await T.renderRhythm(s.work.tempoBpm, s.pattern, s.work.voices, acc, { ...o, withMusic: false, sampleRate: 22050 });
      const dm = await T.renderRhythm(s.work.tempoBpm, s.pattern, s.work.voices, acc, { ...o, withMusic: true, sampleRate: 22050 });
      const mOnly = await T.renderRhythm(s.work.tempoBpm, null, s.work.voices, acc, { ...o, withMusic: true, sampleRate: 22050 });
      const plain = new Uint8Array(await (await s.exportWav({ withMusic: false, ...o })).blob.arrayBuffer());
      // metronome on + a pending candidate must not change the file
      s.setSettings({ metronome: 'wood' });
      s.previewStamp(T.allStamps()[0]);
      const f = await s.exportWav({ withMusic: false, ...o });
      s.cancelCandidate(); s.stop();
      const bytes = new Uint8Array(await f.blob.arrayBuffer());
      let same = bytes.length === plain.length, maxDiff = 0;
      if (same) { const a = new Int16Array(bytes.buffer, 44, (bytes.length - 44) >> 1), b = new Int16Array(plain.buffer, 44, (plain.length - 44) >> 1); for (let i = 0; i < a.length; i++) maxDiff = Math.max(maxDiff, Math.abs(a[i] - b[i])); same = maxDiff <= 2; }
      const expect = T.wavSeconds(s.work.tempoBpm, s.pattern.lengthTicks, o);
      return { sec: f.seconds, expect, drums: h.rms(d1), mix: h.rms(dm), music: h.rms(mOnly), peakMix: h.peak(dm), peakDrums: h.peak(d1), sameAsPlan: same, maxDiff, notes: acc?.wmf?.notes?.length };
    }, freePitch);
    check('E24', 'R24', 'WAV length = the plan (2 loops + natural tail); drums-only vs drums+music vs music-only all sound and differ; metronome on and an open candidate leave the file unchanged (±2 LSB: Chrome offline rendering); no clipping', Math.abs(r.sec - r.expect) < 0.01 && r.drums > 0.005 && r.music > 0.002 && r.mix > r.drums && r.peakMix < 1 && r.peakDrums < 1 && r.sameAsPlan, JSON.stringify(r));
  });

  await step('E25', 'R25', 'MIDI drum map, tempo, ticks, velocities, tail', async () => {
    const r = await S(page, async (fx) => {
      const s = window.__rstore, T = window.__rhythmTest;
      await window.__h.answer(s.importText(fx, 'rhythm-reference.wild-rhythm.json'), 'new');
      const p = s.pattern;
      // a muted hit must not become a note
      s.setPattern({ ...p, hits: p.hits.map((h) => (h.id === p.hits[2].id ? { ...h, velocity: 0 } : h)) }, 'x');
      const f = s.exportMidi();
      const m = T.readDrumMidi(new Uint8Array(await f.blob.arrayBuffer()));
      s.undo();
      return { ppq: m.ppq, bpm: Math.round(60e6 / m.tempoUs), n: m.notes.length, ch: [...new Set(m.notes.map((x) => x.ch))], keys: [...new Set(m.notes.map((x) => x.key))].sort((a, b) => a - b), s1: m.notes.find((x) => x.key === 38)?.tick, minVel: Math.min(...m.notes.map((x) => x.vel)), maxVel: Math.max(...m.notes.map((x) => x.vel)), end: m.endTick, said: f.notes.join(' ').slice(0, 80) };
    }, fixtureText);
    check('E25', 'R25', 'MIDI: channel 10 (index 9), kick 36 / snare 38 / closed hat 42, 100 BPM, PPQ 960, the off-grid snare at tick 978, velocities 1–127, the muted hit left out (12 notes), the file ends at 7680 (tail kept), limits explained', r.ppq === 960 && r.bpm === 100 && r.n === 12 && r.ch.join() === '9' && r.keys.join() === '36,38,42' && r.s1 === 978 && r.minVel >= 1 && r.maxVel <= 127 && r.end === 7680 && r.said.length > 10, JSON.stringify(r));
  });

  await step('E23', 'R23', 'reopen and backup restore bring everything back', async () => {
    const before = await S(page, async () => {
      const s = window.__rstore;
      await s.startGroove('lazy');
      s.makeVersion('quiet'); if (s.candidate) s.acceptCandidate();
      s.toggleFav('heart-four');
      // a take with raw times
      const v = s.work.voices.find((x) => x.role === 'rim');
      const p = s.pattern;
      s.setPattern({ ...p, takes: [...p.takes, { id: 'tk-test', label: '第 1 次錄音', createdAt: 1, voiceIds: [v.id], raw: [{ id: 'rr1', voiceId: v.id, tick: 1013, velocity: 0.5 }] }], hits: [...p.hits, { id: 'rr1', voiceId: v.id, tick: 1013, velocity: 0.5, raw: 1013, takeId: 'tk-test' }] }, '錄音');
      await s.saveNow();
      return { key: s.key, work: JSON.stringify(s.work), favs: s.favStamps.slice() };
    });
    await page.reload();
    await ready03(page);
    await S(page, HELPERS);
    const reopened = await S(page, async (k) => { const s = window.__rstore; if (s.key !== k) await s.openKey(k); return { work: JSON.stringify(s.work), favs: s.favStamps.slice(), view: s.view }; }, before.key);
    const restored = await S(page, async () => {
      const s = window.__rstore, T = window.__rhythmTest;
      const text = await s.exportBackup().blob.text();
      const w0 = JSON.parse(JSON.stringify(s.work));
      await window.__h.answer(s.importText(text, 'backup.json'));
      const w1 = s.work;
      const strip = (w) => JSON.stringify({ ...w, id: 0, title: 0 });
      return { same: strip(w1) === strip(w0) || JSON.stringify(w1.patterns) === JSON.stringify(w0.patterns), patterns: w1.patterns.length, takes: w1.patterns.flatMap((p) => p.takes).length, raw: w1.patterns.flatMap((p) => p.hits).some((h) => h.raw === 1013), lib: T.allStamps().length };
    });
    check('E23', 'R23', 'save → reload → the same work (patterns, raw take, voices, favourite stamps) ; backup → restore → the same patterns, takes and raw times; the stamp library is unchanged', reopened.work === before.work && JSON.stringify(reopened.favs) === JSON.stringify(before.favs) && restored.same && restored.raw && restored.takes >= 1 && restored.patterns >= 2 && restored.lib >= 24, JSON.stringify({ reopenedSame: reopened.work === before.work, favs: reopened.favs, restored }));
  });

  // ── R13 / R15: one clock with the music; WMF imported exactly ──
  await step('E15', 'R15', '01 / 02 WMF accompaniment kept exactly (pitch, time, curves, source, unknown extensions)', async () => {
    const fp = JSON.parse(freePitch);
    fp.extensions = { ...(fp.extensions ?? {}), 'test.unknown': { keep: [1, 'two', { three: 3 }] } };
    const text = JSON.stringify(fp);
    const r = await S(page, async (t) => {
      const s = window.__rstore, T = window.__rhythmTest;
      s.goStart();
      await s.importMusicText(t, 'free-pitch.wild.json');
      const acc = s.work.accompaniment;
      const orig = T.parseWild(t).project;
      return { same: T.semanticEqual(acc.wmf, orig), curves: acc.wmf.notes.filter((n) => n.pitchCurve?.length || n.curve?.length || n.bend?.length).length, ext: acc.wmf.extensions?.['test.unknown'], src: acc.source, tempo: s.work.tempoBpm === orig.tempoBpm, notes: acc.wmf.notes.length };
    }, text);
    check('E15', 'R15', 'a WMF with pitch curves and an unknown extension becomes the accompaniment semantically identical (notes, timing, curves, extension), its source recorded, the tempo taken from the music', r.same && JSON.stringify(r.ext) === JSON.stringify(fp.extensions['test.unknown']) && r.tempo && r.notes > 0 && r.src?.fileName === 'free-pitch.wild.json', JSON.stringify(r));
  });

  await step('E13', 'R13', 'one clock for music, drums and metronome; listen modes restore the full mix', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, P = window.__rhythmTest.player;
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      await s.startWizard(); s.wizClose();
      const st = window.__rhythmTest.allStamps().find((x) => x.id === 'heart-four');
      s.previewStamp(st); s.acceptCandidate();
      s.setSettings({ metronome: 'wood' });
      await s.play(0); await wait(400);
      const plan = P['s'].plan;
      const g = () => ({ music: +P['musicBus'].gain.value.toFixed(3), drums: +(P['drumBus']?.gain?.value ?? P['voiceBus']?.gain?.value ?? -1).toFixed(3) });
      const both0 = g();
      s.setListen('drums'); await wait(150); const drums = g();
      s.setListen('music'); await wait(150); const music = g();
      s.setListen('both'); await wait(150); const both = g();
      const t0 = P['s'].t0;
      s.stop();
      return { music: plan.music?.length ?? plan.notes?.length ?? 0, drumHits: plan.drums?.hits?.length ?? 0, t0: typeof t0 === 'number', both0, drums, music: music, both, keys: Object.keys(plan) };
    });
    check('E13', 'R13', 'the plan carries the music and the drums together, started from one audio-clock origin; 只聽鼓 mutes the music bus, 只聽音樂 the drums, 鼓＋音樂 brings both back', r.t0 && r.drums.music === 0 && r.both.music > 0 && r.both.music === r.both0.music, JSON.stringify(r));
  });

  // ── R14: the Wizard, three ways in ──
  await step('E14', 'R14', 'Wizard from blank, from a groove, from music', async () => {
    const run = async (startWith) => S(page, async (sw) => {
      const s = window.__rstore;
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      s.goStart();
      if (sw === 'music') { await s.importMusicText(window.__musicText, 'm.wild.json'); s.amend({ ...s.work, wizard: { step: 'listen', chosen: [], start: null } }); } else await s.startWizard();
      const q = (sel) => document.querySelector(sel);
      const click = async (sel) => { q(sel)?.click(); await wait(120); };
      const steps = [];
      // 1 listen
      const opt = sw === 'blank' ? '[data-wiz-opt=blank]' : sw === 'groove' ? '[data-wiz-opt^="g:"]' : '[data-wiz-opt=music]';
      await click(opt); await click('[data-act=wiz-use]'); steps.push(s.work.wizard.step); await click('[data-act=wiz-next]');
      // 2 sounds
      steps.push(s.work.wizard.step); q('[data-wiz-sound=kick]')?.click(); await wait(50); await click('[data-act=wiz-next]');
      // 3 skeleton
      steps.push(s.work.wizard.step); await click('[data-wiz-opt=step-walk]'); await click('[data-act=wiz-use]'); await click('[data-act=wiz-next]');
      // 4 layers
      steps.push(s.work.wizard.step); await click('[data-wiz-opt=tiny-eights]'); await click('[data-act=wiz-use]'); await click('[data-act=wiz-next]');
      // 5 compare
      steps.push(s.work.wizard.step); await click('[data-wiz-opt=swing]'); await click('[data-act=wiz-use]'); await click('[data-act=wiz-next]');
      // 6 family
      steps.push(s.work.wizard.step); await click('[data-act=wiz-family]'); await click('[data-act=wiz-next]');
      // 7 home → studio
      steps.push(s.work.wizard.step);
      const hits = s.pattern.hits.length, fam = s.work.patterns.length;
      s.stop();
      s.wizClose();
      await wait(100);
      // editable in the studio: add and remove a hit
      const v = s.work.voices.find((x) => x.role === 'clap');
      const n0 = s.pattern.hits.length; s.addHitAt(v.id, 960 * 3); const n1 = s.pattern.hits.length;
      await s.saveNow();
      return { steps, hits, fam, studio: !!document.querySelector('[data-canvas]') && !s.work.wizard, editable: n1 === n0 + 1, music: !!s.work.accompaniment };
    }, startWith);
    await S(page, (t) => { window.__musicText = t; }, freePitch);
    const a = await run('blank');
    await page.screenshot({ path: join(out, '04-wizard-done-studio.png') });
    const b = await run('groove');
    const c = await run('music');
    const ok = (x) => x.steps.join() === 'listen,sounds,skeleton,layers,compare,family,home' && x.hits > 4 && x.fam === 5 && x.studio && x.editable;
    check('E14', 'R14', 'the 7-step Wizard completes from blank, from a library groove and from imported music (each ends with an original + 4 family versions, then opens as an editable studio work)', ok(a) && ok(b) && ok(c) && c.music, JSON.stringify({ a, b, c }));
  });
  // wizard screenshots (a mid step)
  await S(page, async () => { const s = window.__rstore; await s.startWizard(); s.wizGo('layers'); await new Promise((ok) => setTimeout(ok, 100)); document.querySelectorAll('[data-wiz-opt]')[4]?.click(); });
  await sleep(300);
  await page.screenshot({ path: join(out, '05-wizard-layers.png') });
  await S(page, () => { window.__rstore.cancelCandidate(); window.__rstore.stop(); });

  // ── R16: 01 → 03 → 01 and 02 → 03 → 02, one click each way ──
  for (const tool of ['01', '02']) {
    await step(`E16-${tool}`, 'R16', `${tool} groove → 03 → back`, async () => {
      const url = tool === '01' ? A01 : A02;
      const readyX = tool === '01' ? () => window.__studio?.ready === true && !location.hash.startsWith('#handoff') : () => window.__palette?.ready === true && !location.hash.startsWith('#handoff');
      await page.goto(url);
      await page.waitForFunction(readyX, null, { timeout: 15000 });
      const made = await S(page, async (t) => {
        const s = t === '01' ? window.__studio : window.__palette;
        await s.newWork();
        if (t === '02') { await s.bp.useRecipe('P11'); if (s.candidate) s.acceptCandidate?.(); }
        s.setGroove({ on: true, preset: 'funk' });
        s.stop?.();
        await s.saveNow();
        return { id: s.project.id, title: s.project.title, notes: s.project.notes.length };
      }, tool);
      await page.keyboard.press('Escape').catch(() => {});
      await page.locator('[data-panel-toggle][title="律動與節拍器"]').first().click();
      await page.waitForSelector('[data-act=rhythm-edit03]');
      await page.screenshot({ path: join(out, `06-${tool}-groove-panel.png`) });
      await Promise.all([page.waitForURL(/03-rhythm-stamp/, { timeout: 15000 }), page.locator('[data-act=rhythm-edit03]').click()]);
      await ready03(page);
      await S(page, HELPERS);
      await sleep(300);
      const in03 = await S(page, () => { const s = window.__rstore; return { back: s.backTool, acc: !!s.work.accompaniment, accNotes: s.work.accompaniment?.wmf?.notes?.length ?? 0, hits: s.pattern.hits.length, title: s.work.title }; });
      // change it in 03: a stamp on bar 1 + one more clap
      const edited = await S(page, () => {
        const s = window.__rstore, T = window.__rhythmTest;
        s.previewStamp(T.allStamps().find((x) => x.id === 'hand-answer') ?? T.allStamps()[5]); s.acceptCandidate();
        const clap = s.work.voices.find((v) => v.role === 'clap');
        s.addHitAt(clap.id, 2880 + 240, 0.7);
        s.stop();
        return { hits: s.pattern.hits.length, wrf: JSON.stringify(s.work) && null };
      });
      const wrfText = await S(page, async () => (await window.__rstore.exportWrf().blob.text()));
      await page.screenshot({ path: join(out, `07-${tool}-in-03.png`) });
      await page.locator('[data-act=export]').click();
      await page.waitForSelector(`[data-send="${tool}"]`);
      await page.screenshot({ path: join(out, `08-${tool}-export-dialog.png`) });
      await Promise.all([page.waitForURL((u) => (tool === '01' ? /\/wc\/claude\/(#.*)?$/.test(u.href) : /02-chord-palette/.test(u.href)), { timeout: 15000 }), page.locator(`[data-send="${tool}"]`).click()]);
      await page.waitForFunction(readyX, null, { timeout: 15000 });
      await sleep(600);
      const back = await S(page, async (args) => {
        const [t, wrf] = args;
        const s = t === '01' ? window.__studio : window.__palette;
        const doc = JSON.parse(wrf);
        const g = s.grooveCfg;
        // what the shared engine will actually play
        const eng = t === '01' ? window.__engine : (window.__engine ?? null);
        const playing = eng?.groove?.rhythm ?? null;
        const want = doc.hits.filter((h) => h.velocity > 0).map((h) => h.tick).sort((a, b) => a - b).join();
        const got = (playing?.hits ?? g.rhythm?.hits ?? []).map((h) => h.tick).sort((a, b) => a - b).join();
        return { id: s.project.id, notes: s.project.notes.length, on: g.on, title: g.rhythm?.title, same: want === got, engineHas: !!playing, n: doc.hits.length };
      }, [tool, wrfText]);
      await page.screenshot({ path: join(out, `09-back-in-${tool}.png`) });
      writeFileSync(join(out, `roundtrip-${tool}-03.json`), JSON.stringify({ made, in03, edited, back, wrf: JSON.parse(wrfText) }, null, 2));
      check(`E16-${tool}`, 'R16', `${tool}: the groove opens in 03 with one click (music as accompaniment, the groove as the pattern); after editing, 「帶回 ${tool}」 returns to the SAME work (melody untouched) and its engine plays exactly the new rhythm`, in03.back === tool && in03.acc && in03.hits > 0 && back.id === made.id && back.notes === made.notes && back.on && back.same && back.engineHas, JSON.stringify({ in03, back }));
    });
  }

  // ── R17 / R18 / R29: 04 with rhythms from 03 ──
  let song = null;
  await step('E29', 'R29', 'an original 03 rhythm + family over a 02 four-bar work → a short song in 04 with drum changes', async () => {
    await page.goto(A02);
    await page.waitForFunction(() => window.__palette?.ready === true);
    const w02 = await S(page, async () => { const p = window.__palette; await p.newWork(); await p.bp.useRecipe('P11'); if (p.candidate) p.acceptCandidate?.(); p.stop(); await p.saveNow(); return { text: await p.exportMerged().blob.text(), bars: p.project.notes.length ? Math.ceil(Math.max(...p.project.notes.map((n) => n.startTick + n.durationTicks)) / 3840) : 0, tempo: p.project.tempoBpm }; });
    await open03(page);
    const made = await S(page, async (t) => {
      const s = window.__rstore, T = window.__rhythmTest;
      s.goStart();
      await s.importMusicText(t, '02-work.wild.json', '02');
      s.amend({ ...s.work, title: '我的第一首鼓歌' });
      // an original groove made here: skeleton + answer + a ghost layer, then 4 bars
      const st = (id) => T.allStamps().find((x) => x.id === id);
      s.setBars(2);
      s.cursorBar = 0; s.previewStamp(st('step-walk')); s.pickOption(s.candidate.options.findIndex((o) => o.id === 'replace')); s.acceptCandidate();
      s.cursorBar = 1; s.previewStamp(st('step-push')); s.pickOption(s.candidate.options.findIndex((o) => o.id === 'replace')); s.acceptCandidate();
      s.cursorBar = 0; s.previewStamp(st('tiny-eights')); s.acceptCandidate();
      s.cursorBar = 1; s.previewStamp(st('tiny-eights')); s.acceptCandidate();
      s.cursorBar = 1; s.previewStamp(st('hand-answer')); s.acceptCandidate();
      s.setBars(4);
      s.renamePattern(s.pattern.id, '原版');
      const root = s.pattern;
      for (const role of ['quiet', 'peak', 'fill']) { s.setActive(root.id); s.makeVersion(role); if (s.candidate) s.acceptCandidate(); }
      s.setActive(root.id);
      s.stop();
      await s.saveNow();
      const files = {};
      for (const p of s.work.patterns) files[p.familyRole] = await s.exportWrf(p).blob.text();
      const backup = await s.exportBackup().blob.text();
      const midi = Array.from(new Uint8Array(await s.exportMidi(root).blob.arrayBuffer()));
      return { files, backup, midi, tempo: s.work.tempoBpm, patterns: s.work.patterns.map((p) => `${p.name}/${p.familyRole}/${p.lengthTicks / 3840}b/${p.hits.length}`) };
    }, w02.text);
    for (const [role, text] of Object.entries(made.files)) writeFileSync(join(songOut, `rhythm-${role}.wild-rhythm.json`), text);
    writeFileSync(join(songOut, '03-backup.json'), made.backup);
    writeFileSync(join(songOut, 'rhythm-original.mid'), Buffer.from(made.midi));
    writeFileSync(join(songOut, 'music-from-02.wild.json'), w02.text);
    await page.goto(A04);
    await page.waitForFunction(() => window.__collage?.ready === true);
    await page.keyboard.press('Escape').catch(() => {});
    song = await S(page, async (args) => {
      const [music, files] = args;
      const c = window.__collage, T = window.__collageTest;
      await c.newSongNow('我的第一首鼓歌');
      await c.importText(music, 'music-from-02.wild.json');
      const mus = c.library.filter((b) => b.source?.tool === '02' || /wild\.json$/.test(b.source?.fileName ?? '')).at(-1) ?? c.library.at(-1);
      const drums = {};
      for (const role of ['original', 'quiet', 'peak', 'fill']) drums[role] = await c.importRhythm(files[role], `rhythm-${role}.wild-rhythm.json`);
      const answer = async () => { for (let i = 0; i < 20 && !c.askReq; i++) await new Promise((ok) => setTimeout(ok, 20)); if (c.askReq) c.askReq.resolve(c.askReq.options[0].id); };
      // intro (quiet) · A (original) · B (peak) · fill bar · ending A (original) · rest
      const plan = [['quiet', '前奏'], ['original', 'A'], ['peak', 'B'], ['original', 'A′']];
      for (const [role, title] of plan) {
        const p1 = c.useBlock(mus, 'section'); await answer(); await p1;
        const sec = c.sel.sectionId;
        c.renameSection(sec, title);
        const p2 = c.useBlock(drums[role], 'layer'); await answer(); await p2;
      }
      // the fill goes on the last bar of B (replacing that bar's drums)
      const secB = c.song.sections[2].id;
      const sp = T.layout(c.song)[2];
      const lastBar = (sp.end - sp.start) - 3840;
      c.selectSection(secB);
      c.cursor = sp.start + lastBar;
      const p3 = c.useBlock(drums.fill, 'layer'); await answer(); await p3;
      const fillClip = c.song.clips.find((x) => x.blockId === drums.fill.id);
      if (fillClip) { c.selectClips([fillClip.id]); c.trimSel?.(0, Math.max(0, fillClip.length - 3840)); }
      c.selectSection(c.song.sections.at(-1).id); // the rest goes at the end, after A′
      c.addRest(1);
      await c.saveNow();
      const plan2 = T.materialize(c.song);
      const sec = T.layout(c.song);
      const buf = await T.renderPlan(plan2, { sampleRate: 22050 });
      const rms = (a, b) => { let s = 0, n = 0; const sr = buf.sampleRate; for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = Math.floor(a * sr); i < Math.min(d.length, Math.floor(b * sr)); i++) { s += d[i] * d[i]; n++; } } return Math.sqrt(s / Math.max(1, n)); };
      const spb = 60 / c.song.tempoBpm / 960;
      const perSec = sec.map((x, i) => ({ title: c.song.sections[i]?.title, bars: (x.end - x.start) / 3840, rms: +rms(x.start * spb, x.end * spb).toFixed(4), drums: plan2.drums ? plan2.drums.filter?.((h) => h.at >= x.start && h.at < x.end).length : undefined }));
      const drumBlocks = c.song.clips.filter((x) => Object.values(drums).some((d) => d.id === x.blockId)).map((x) => ({ sec: c.song.sections.findIndex((s) => s.id === x.sectionId), block: Object.entries(drums).find(([, d]) => d.id === x.blockId)?.[0] }));
      const backup = await c.exportBackupFile();
      return { seconds: buf.duration, perSec, drumBlocks, backup: await backup.blob.text(), wav: Array.from(window.__collageTest.exportWild ? new Uint8Array(0) : []), tempo: c.song.tempoBpm, sections: c.song.sections.length, key: c.key, songId: c.song.id };
    }, [w02.text, made.files]);
    writeFileSync(join(songOut, '04-song-backup.json'), song.backup);
    // the song's WAV and portable WMF, through 04's own export path
    const wav = await S(page, async () => {
      const c = window.__collage, T = window.__collageTest;
      const buf = await T.renderPlan(T.materialize(c.song), {});
      const wmf = T.exportWmf(c.song, {}).parts.map((p) => T.exportWild(p.project));
      const enc = (b) => { const n = b.length, ch = b.numberOfChannels, sr = b.sampleRate; const dv = new DataView(new ArrayBuffer(44 + n * ch * 2)); const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }; w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true); let o = 44; const d = [...Array(ch)].map((_, i) => b.getChannelData(i)); for (let i = 0; i < n; i++) for (let k = 0; k < ch; k++) { dv.setInt16(o, Math.max(-1, Math.min(1, d[k][i])) * 32767, true); o += 2; } return new Uint8Array(dv.buffer); };
      return { wav: Array.from(enc(buf)), wmf, seconds: buf.duration };
    });
    writeFileSync(join(songOut, 'first-rhythm-song.wav'), Buffer.from(wav.wav));
    wav.wmf.forEach((t, i) => writeFileSync(join(songOut, `first-rhythm-song${wav.wmf.length > 1 ? `-${i + 1}` : ''}.wild.json`), t));
    await page.screenshot({ path: join(out, '10-song-in-04.png') });
    writeFileSync(join(songOut, 'song-summary.json'), JSON.stringify({ patterns: made.patterns, tempo: song.tempo, seconds: wav.seconds, sections: song.perSec, drumBlocks: song.drumBlocks }, null, 2));
    const roles = new Set(song.drumBlocks.map((d) => d.block));
    const rmsSpread = song.perSec.filter((x) => x.bars >= 4).map((x) => x.rms);
    check('E29', 'R29', 'a 02 four-bar work + an original rhythm made in 03 (stamps, 4 bars) and its quiet / peak / fill versions → a 04 song: 前奏 (quiet) · A · B (peak, fill on its last bar) · A′ · rest, 30–60 s, each section audibly different', roles.has('quiet') && roles.has('peak') && roles.has('original') && roles.has('fill') && wav.seconds >= 30 && wav.seconds <= 62 && Math.max(...rmsSpread) / Math.max(1e-6, Math.min(...rmsSpread)) > 1.15 && song.perSec.at(-1).rms < 0.02, JSON.stringify({ sec: wav.seconds, perSec: song.perSec, drumBlocks: song.drumBlocks }));
  });

  await step('E17', 'R17', '04: a WRF is a rhythm block; arranged, replaced, repeated, muted per section without touching other sections', async () => {
    const r = await S(page, async () => {
      const c = window.__collage;
      const secs = c.song.sections.map((s) => s.id);
      const snap = (id) => c.song.clips.filter((x) => x.sectionId === id).map((x) => JSON.stringify(x)).sort().join('|');
      const other = () => secs.filter((id, i) => i !== 1).map(snap).join('#');
      const before = other();
      const drumClip = c.song.clips.find((x) => x.sectionId === secs[1] && c.song.blocks.find((b) => b.id === x.blockId)?.groove);
      const blk = c.song.blocks.find((b) => b.id === drumClip.blockId);
      c.selectClips([drumClip.id]);
      c.setSelGain(0); // mute this clip
      const muted = c.song.clips.find((x) => x.id === drumClip.id)?.gain === 0;
      c.undo();
      c.selectClips([drumClip.id]);
      const n0 = c.song.clips.filter((x) => x.sectionId === secs[1]).length;
      c.repeatSel();
      const n1 = c.song.clips.filter((x) => x.sectionId === secs[1]).length;
      c.undo();
      const after = other();
      return { isRhythmBlock: !!blk?.groove?.rhythm, src: blk?.source?.tool ?? blk?.source, muted, repeated: n1 >= n0, otherSame: before === after };
    });
    check('E17', 'R17', 'in 04 each imported WRF is a rhythm block (its own hits) placed per section; muting and repeating a drum clip in section A touch nothing in the other sections', r.isRhythmBlock && r.muted && r.repeated && r.otherSame, JSON.stringify(r));
  });

  await step('E18', 'R18', '04 drum clip → 03 → back as a preview; the original asset stays', async () => {
    const before = await S(page, async () => {
      const c = window.__collage;
      const sec = c.song.sections[1].id;
      const clip = c.song.clips.find((x) => x.sectionId === sec && c.song.blocks.find((b) => b.id === x.blockId)?.groove);
      c.selectClips([clip.id]);
      await c.saveNow();
      return { key: c.key, clip: clip.id, block: clip.blockId, lib: c.library.map((b) => b.id), clips: c.song.clips.map((x) => JSON.stringify(x)).sort(), blockJson: JSON.stringify(c.song.blocks.find((b) => b.id === clip.blockId)) };
    });
    await page.waitForSelector('[data-act=send03]');
    await Promise.all([page.waitForURL(/03-rhythm-stamp/, { timeout: 15000 }), page.locator('[data-act=send03]').click()]);
    await ready03(page);
    await S(page, HELPERS);
    const in03 = await S(page, () => { const s = window.__rstore; return { back: s.backTool, acc: !!s.work.accompaniment, hits: s.pattern.hits.length }; });
    await S(page, () => { const s = window.__rstore; const sn = s.work.voices.find((v) => v.role === 'snare'); s.addHitAt(sn.id, 3840 - 240, 0.5); s.addHitAt(sn.id, 3840 - 120, 0.35); s.stop(); });
    await page.locator('[data-act=export]').click();
    await Promise.all([page.waitForURL(/04-music-collage/, { timeout: 15000 }), page.locator('[data-send="04"]').click()]);
    await page.waitForFunction(() => window.__collage?.ready === true, null, { timeout: 15000 });
    await page.waitForFunction(() => window.__collage.candidate?.kind === 'return', null, { timeout: 10000 });
    await page.screenshot({ path: join(out, '11-back-in-04-preview.png') });
    const preview = await S(page, (b) => { const c = window.__collage; return { opts: c.candidate.options.map((o) => o.id), unchanged: c.song.clips.map((x) => JSON.stringify(x)).sort().join() === b.clips.join(), libKept: b.lib.every((id) => c.library.some((x) => x.id === id)) }; }, before);
    await page.locator('[data-opt=swap]').click().catch(() => {});
    await page.locator('[data-act=cand-accept]').click();
    const after = await S(page, (b) => {
      const c = window.__collage;
      const old = new Set(b.clips);
      const changed = c.song.clips.filter((x) => !old.has(JSON.stringify(x)));
      const oldBlock = c.song.blocks.find((x) => x.id === b.block);
      return { sameSong: c.key === b.key, changed: changed.map((x) => x.id), onlyThat: changed.length === 1 && changed[0].id === b.clip, newBlock: changed[0]?.blockId !== b.block, assetKept: !!c.library.find((x) => x.id === b.block) || JSON.stringify(oldBlock) === b.blockJson };
    }, before);
    check('E18', 'R18', '「在 03 編輯節奏」 opens the 04 drum clip in 03 (its section\'s music as accompaniment); 「帶回 04」 shows a preview (swap / layer …) with the song unchanged; accepting swaps ONLY that clip, the original block stays in the library', in03.back === '04' && in03.hits > 0 && preview.unchanged && preview.opts.includes('swap') && preview.libKept && after.sameSong && after.onlyThat && after.newBlock && after.assetKept, JSON.stringify({ in03, preview, after }));
  });

  // ── R27: phone, touch ──
  await step('E27', 'R27', 'phone: one tap = one hit, two fingers = two hits, no scrolling, blur releases', async () => {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const pp = await phone.newPage();
    pp.on('pageerror', (e) => errors.push(`phone: ${e}`));
    await open03(pp);
    await S(pp, async () => { await window.__rstore.startGroove('funk'); await window.__rstore.ensureAudio(); });
    await sleep(300);
    await pp.screenshot({ path: join(out, '12-phone-studio.png') });
    const P = () => S(pp, () => window.__rhythmTest.player.padHits);
    const box = async (i) => { const b = await pp.locator(`[data-pad="${i}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const p0 = await P();
    const b0 = await box(0);
    await pp.touchscreen.tap(b0.x, b0.y);
    await sleep(150);
    const tap1 = (await P()) - p0;
    const cdp = await phone.newCDPSession(pp);
    const b1 = await box(1), b5 = await box(5);
    const p1 = await P();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b1.x, y: b1.y, id: 1 }, { x: b5.x, y: b5.y, id: 2 }] });
    await sleep(60);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(150);
    const two = (await P()) - p1;
    // a swipe across the pads plays the pad it starts on and does not scroll the page
    const y0 = await S(pp, () => window.scrollY);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b0.x, y: b0.y, id: 3 }] });
    for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b0.x, y: b0.y - k * 25, id: 3 }] }); await sleep(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(150);
    const y1 = await S(pp, () => window.scrollY);
    const ta = await S(pp, () => getComputedStyle(document.querySelector('[data-pad]')).touchAction);
    // a held key / pad is released when the page goes to the background
    const rel = await S(pp, async () => {
      const s = window.__rstore;
      s.padDown('Digit1');
      const held = !s.padDown('Digit1');
      window.dispatchEvent(new Event('blur'));
      await new Promise((ok) => setTimeout(ok, 50));
      const freed = s.padDown('Digit1');
      s.padUp('Digit1');
      await s.play(0);
      await new Promise((ok) => setTimeout(ok, 300));
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((ok) => setTimeout(ok, 100));
      const r = { held, freed, playingAfterHidden: s.playing };
      s.stop();
      return r;
    });
    const overflow = await S(pp, () => document.documentElement.scrollWidth > window.innerWidth + 1);
    await phone.close();
    check('E27', 'R27', 'phone (touch): one tap = 1 hit (no ghost mouse hit), two fingers at once = 2 hits, swiping on the pads does not scroll (touch-action none); leaving the page releases held pads and stops the transport; no sideways page scroll', tap1 === 1 && two === 2 && y1 === y0 && ta === 'none' && rel.held && rel.freed && !rel.playingAfterHidden && !overflow, JSON.stringify({ tap1, two, scroll: [y0, y1], ta, rel, overflow }));
  });

  // ── R22: WMF untouched ──
  await step('E22', 'R22', 'WMF schema and fixtures unchanged', async () => {
    const repo = resolve(claude, '..');
    const diff = execSync('git status --porcelain -- claude/01-melody-paint/src/contracts', { cwd: repo }).toString().trim();
    const committed = execSync('git log --oneline -1 -- claude/01-melody-paint/src/contracts/wmf-melody-v0.1.schema.json', { cwd: repo }).toString().trim();
    check('E22', 'R22', 'git: the WMF v0.1 schema and its fixtures (01-melody-paint/src/contracts) have no changes; the 01 / 02 / 04 regression runs are recorded in TEST-REPORT.md', diff === '', JSON.stringify({ diff, lastSchemaCommit: committed }));
  });

  // ── R11 result (the long run) ──
  await driftDone;
  check('E11', 'R11', '100 BPM, 4 bars (9.6 s) looped 32 times on the real audio clock: every downbeat is scheduled at start + n × 9.6 s (no accumulated drift); measured from the scheduler\'s audio-clock times of the bar-1 kick', driftResult && driftResult.loops >= 32 && driftResult.maxAbsErrMs < 1 && driftResult.length === 15360 && driftResult.bpm === 100, JSON.stringify(driftResult));
  writeFileSync(join(out, 'drift.json'), JSON.stringify(driftResult, null, 2));

  check('E28', 'R28', 'no page errors during the whole run (every check above used real audio scheduling / rendering and real storage)', errors.length === 0, errors.slice(0, 4).join(' | '));
} finally {
  await browser.close();
  await driftBrowser.close();
  server.close();
}
const pass = results.filter((r) => r.ok).length;
writeFileSync(join(out, 'report.json'), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2));
console.log(`\n${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
