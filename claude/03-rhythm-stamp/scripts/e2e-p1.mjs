/**
 * 03 RHYTHM STAMP — P1 end-to-end on the BUILT apps (deployed layout, 01 / 03 on one origin).
 *   (cd ../01-melody-paint && npm run build) && npm run build && node scripts/e2e-p1.mjs
 * Writes ../evaluation/03-rhythm-stamp/e2e-p1/{report.json, *.png, *.json}.
 * Real audio clock, real storage, real one-click hand-over to 01. MIDI and gamepads are simulated
 * by replacing navigator.requestMIDIAccess / navigator.getGamepads before the page loads (there is
 * no physical device on this machine): that tests 03's mapping, learning and recording path, not
 * any particular device's driver or latency.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const claude = resolve(root, '..');
const out = resolve(claude, 'evaluation/03-rhythm-stamp/e2e-p1');
mkdirSync(out, { recursive: true });
const SITES = [
  ['/wc/claude/03-rhythm-stamp/', join(root, 'dist')],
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
const PORT = 5216;
await new Promise((r) => server.listen(PORT, r));
const BASE = `http://localhost:${PORT}/wc/claude/`;
const A01 = BASE, A03 = `${BASE}03-rhythm-stamp/`;

const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  — ' + String(detail).slice(0, 700) : ''}`); };
const step = async (id, name, fn, ms = 120000) => {
  let t;
  try { await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error(`timed out after ${ms / 1000} s`)), ms); })]); } catch (e) { try { await globalThis.__page?.screenshot({ path: join(out, `fail-${id}.png`) }); } catch { /* none */ } check(id, name, false, `error: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { clearTimeout(t); }
};
const S = (page, fn, arg) => page.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ready03 = (page) => page.waitForFunction(() => window.__rstore?.ready === true && !location.hash.startsWith('#handoff'), null, { timeout: 15000 });
const freePitch = readFileSync(resolve(claude, '01-melody-paint/src/contracts/free-pitch.wild.json'), 'utf8');

/** Fake MIDI input + gamepad, installed before any page script runs. */
const FAKES = () => {
  window.__midiIn = { name: 'Test Pads', onmidimessage: null };
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => ({ inputs: new Map([['t', window.__midiIn]]), onstatechange: null }) });
  window.__midi = (status, note, vel) => window.__midiIn.onmidimessage?.({ data: new Uint8Array([status, note, vel]) });
  window.__pads = [];
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads });
};

const HELPERS = () => {
  const P = () => window.__rhythmTest.player;
  window.__h = {
    sig(p) { return p.hits.map((h) => `${h.voiceId}@${h.tick}:${(+h.velocity).toFixed(3)}`).join(','); },
    voice(role) { return window.__rstore.work.voices.find((v) => v.role === role); },
    lin() { const pos = P().now(); return pos && !pos.inCountIn ? pos.cycleIdx * P().cycle + pos.cycle : -1; },
    /** Wait for a linear transport position (audio clock) and press a pad there. Returns the position the store saw. */
    async pressAt(role, lin) {
      const s = window.__rstore, v = window.__h.voice(role);
      for (let i = 0; i < 40000; i++) {
        const l = window.__h.lin();
        if (l >= lin) {
          const before = s.lookback.all.length;
          s.pad(v.pad);
          // the position the store itself recorded (jam), else the one read just before the press
          return s.jam && s.lookback.all.length > before ? s.lookback.all.at(-1).lin : l;
        }
        await new Promise((ok) => setTimeout(ok, 1));
      }
      throw new Error(`never reached ${lin}`);
    },
    async waitLin(lin) { const s = window.__rstore; for (let i = 0; i < 40000 && window.__h.lin() < lin && (s.playing || s.recording); i++) await new Promise((ok) => setTimeout(ok, 2)); },
    async answer(promise, id) {
      const s = window.__rstore;
      let done = false; promise.then(() => { done = true; }, () => { done = true; });
      for (let i = 0; i < 100 && !done && !s.askReq; i++) await new Promise((ok) => setTimeout(ok, 15));
      if (s.askReq) { const a = s.askReq; a.resolve(a.options.some((o) => o.id === id) ? id : a.options[0].id); }
      await promise;
    },
    rms(d) { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, d.length)); },
    /** Store-only zip: local headers → [{ name, size }]. */
    unzip(bytes) {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), outl = [];
      let o = 0;
      while (o + 30 <= bytes.length && dv.getUint32(o, true) === 0x04034b50) {
        const size = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true), xl = dv.getUint16(o + 28, true);
        const name = new TextDecoder().decode(bytes.subarray(o + 30, o + 30 + nl));
        const data = bytes.subarray(o + 30 + nl + xl, o + 30 + nl + xl + size);
        outl.push({ name, size, riff: String.fromCharCode(...data.subarray(0, 4)) });
        o += 30 + nl + xl + size;
      }
      return outl;
    },
  };
};
const open03 = async (page, url = A03) => { await page.goto(url); await ready03(page); await S(page, HELPERS); };

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(FAKES);
  const page = await ctx.newPage();
  globalThis.__page = page;
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
  await open03(page);

  // ── P1-01: lookback window + loop phase ──
  await step('P01', 'lookback', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, h = window.__h;
      await s.startBlank(2);
      s.setTempo(120);
      s.setSettings({ metronome: 'off', lookback: 1 }); s.setPref({ latencyOn: false });
      s.setJam(true);
      await s.play(0);
      const L = 7680;
      // loop 0: a snare in bar 1, four kicks in bar 2
      const pressed = [];
      pressed.push(['snare', await h.pressAt('snare', 960)]);
      for (const t of [3840, 4800, 5760, 6720]) pressed.push(['kick', await h.pressAt('kick', t)]);
      const nowA = h.lin();
      const takes0 = s.pattern.takes.length;
      s.keepLookback(1);
      const one = s.pattern.hits.map((x) => ({ role: s.work.voices.find((v) => v.id === x.voiceId).role, tick: x.tick, raw: x.raw }));
      const take1 = s.pattern.takes.at(-1);
      s.undo();
      const afterUndo = s.pattern.hits.length;
      s.keepLookback(2);
      const two = s.pattern.hits.map((x) => ({ role: s.work.voices.find((v) => v.id === x.voiceId).role, tick: x.tick }));
      s.undo();
      // loop 1: a clap in bar 1, a hat in bar 2 → keep 2 bars after stopping (only loop 1)
      pressed.push(['clap', await h.pressAt('clap', L + 2020)]);
      pressed.push(['closed-hat', await h.pressAt('closed-hat', L + 4080)]);
      s.stop();
      s.keepLookback(2);
      const loop1 = s.pattern.hits.map((x) => ({ role: s.work.voices.find((v) => v.id === x.voiceId).role, tick: x.tick }));
      const keptA = { nowA, takes0, takesAfter: s.pattern.takes.length };
      // 1-bar pattern, 2-bar window: presses from two loops fold into one bar at their own phase
      await s.startBlank(1);
      s.setSettings({ metronome: 'off', lookback: 2 });
      s.setJam(true);
      await s.play(0);
      const f1 = await h.pressAt('kick', 480);
      const f2 = await h.pressAt('rim', 3840 + 2400);
      s.stop();
      s.keepLookback(2);
      const fold = s.pattern.hits.map((x) => ({ role: s.work.voices.find((v) => v.id === x.voiceId).role, tick: x.tick }));
      s.setJam(false);
      return { pressed, one, take1: take1 && { label: take1.label, n: take1.raw.length }, afterUndo, two, loop1, keptA, fold, f: [f1, f2] };
    });
    const L = 7680, near = (a, b) => Math.abs(a - b) <= 90;
    const kicks = r.pressed.filter((x) => x[0] === 'kick').map((x) => Math.round(x[1]) % L);
    const oneOk = r.one.length === 4 && r.one.every((x, i) => x.role === 'kick' && x.tick === kicks[i] && x.raw === x.tick) && [3840, 4800, 5760, 6720].every((t, i) => near(r.one[i].tick, t));
    const twoOk = r.two.length === 5 && r.two[0].role === 'snare' && near(r.two[0].tick, 960);
    const loop1Ok = r.loop1.length === 2 && r.loop1[0].role === 'clap' && r.loop1[0].tick === Math.round(r.pressed[5][1]) % L && r.loop1[1].role === 'closed-hat' && r.loop1[1].tick === Math.round(r.pressed[6][1]) % L && near(r.loop1[0].tick, 2020) && near(r.loop1[1].tick, 4080);
    const foldOk = r.fold.length === 2 && r.fold[0].role === 'kick' && r.fold[0].tick === Math.round(r.f[0]) % 3840 && near(r.fold[0].tick, 480) && r.fold[1].role === 'rim' && r.fold[1].tick === Math.round(r.f[1]) % 3840 && near(r.fold[1].tick, 2400);
    writeFileSync(join(out, 'lookback.json'), JSON.stringify(r, null, 2));
    check('P01', 'lookback: 1-bar window keeps only the current bar (4 kicks, not the earlier snare) at the exact transport phase they were played; 2 bars adds the snare; after stopping, the window is the last bars played (loop 1 only, loop 0 excluded); with a 1-bar pattern a 2-bar window folds two loops into one bar at each press\'s own phase; each keep is one take = one Undo', oneOk && twoOk && loop1Ok && foldOk && r.afterUndo === 0 && r.take1?.n === 4, JSON.stringify({ oneOk, twoOk, loop1Ok, foldOk, one: r.one, fold: r.fold }));
  }, 60000);
  await page.locator('[data-lookback]').count().then(async (n) => { if (!n) await S(page, () => window.__rstore.setJam(true)); });
  await sleep(150);
  await page.screenshot({ path: join(out, '01-lookback-strip.png') });
  await S(page, () => window.__rstore.setJam(false));

  // ── P1-02: latency calibration (taps simulated 45 ms after each click, on the audio clock, through the on-screen tap button) ──
  await step('P02', 'calibration', async () => {
    await S(page, () => window.__rstore.startCalibration());
    await page.waitForSelector('[data-act=calib-tap]');
    await page.screenshot({ path: join(out, '02-calibration.png') });
    const taps = await S(page, async () => {
      const s = window.__rstore, ctx = window.__rhythmTest.engine.ctx;
      const btn = document.querySelector('[data-act=calib-tap]');
      const jitter = [0.004, -0.006, 0.002, 0.008, -0.003, 0, 0.005, -0.007, 0.001, 0.006, -0.002, 0.003];
      for (const [i, c] of s.calib.clicks.entries()) {
        while (ctx.currentTime < c + 0.045 + jitter[i]) await new Promise((ok) => setTimeout(ok, 1));
        btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      }
      return s.calib.taps.length;
    });
    await page.waitForSelector('[data-calib-result]', { timeout: 10000 });
    await page.screenshot({ path: join(out, '02b-calibration-result.png') });
    const res = await S(page, () => window.__rstore.calib.result);
    await page.locator('[data-act=calib-use]').click();
    const st = await S(page, () => ({ ms: window.__rstore.settings.latencyMs, on: window.__rstore.settings.latencyOn }));
    // a sloppy run is reported as not measured and changes nothing
    await S(page, () => window.__rstore.startCalibration());
    await S(page, async () => {
      const s = window.__rstore, ctx = window.__rhythmTest.engine.ctx;
      const c = s.calib.clicks;
      for (const at of [c[2] + 0.2, c[5] - 0.25, c[9] + 0.33]) { while (ctx.currentTime < at) await new Promise((ok) => setTimeout(ok, 2)); s.calibTap(); }
    });
    await page.waitForSelector('[data-calib-result]', { timeout: 10000 });
    const bad = await S(page, () => { const s = window.__rstore; const r = s.calib.result; s.closeCalibration(true); return { r, ms: s.settings.latencyMs }; });
    check('P02', 'calibration: 12 clicks, taps 45 ms late (±8 ms jitter) on the on-screen button → measured ≈ 45 ms with a small spread; 使用 turns compensation on with that value; a sloppy run (3 random taps) says it could not measure and changes nothing', taps === 12 && res.ok && Math.abs(res.offsetMs - 45) <= 8 && st.on && st.ms === res.offsetMs && !bad.r.ok && bad.ms === res.offsetMs, JSON.stringify({ taps, res, st, bad }));
  }, 60000);

  // ── P1-03: a compensated take keeps the time as played; either can come back ──
  await step('P03', 'compensated take', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, h = window.__h;
      await s.startBlank(1);
      s.setTempo(120);
      s.setSettings({ metronome: 'off', countIn: false, loopRecord: false }); s.setPref({ latencyOn: true });
      const lat = s.latencyTicks();
      await s.startRecording(null);
      const at = [await h.pressAt('kick', 960), await h.pressAt('snare', 1920), await h.pressAt('kick', 2880)];
      await h.waitLin(3840 + 200);
      if (s.recording) await s.toggleRecord();
      const p = s.pattern, t = p.takes.at(-1);
      const comp = p.hits.map((x) => x.tick);
      const played = t.raw.map((x) => x.tick);
      return { lat, at, comp, played, latencyTicks: t.latencyTicks, takeId: t.id, raws: p.hits.map((x) => x.raw) };
    });
    // the take row's toggle (UI): back to the time as played, then compensated again
    await page.locator('[data-act=take-latency]').first().click();
    const asPlayed = await S(page, () => window.__rstore.pattern.hits.map((x) => x.tick));
    await page.screenshot({ path: join(out, '03-take-latency.png') });
    await page.locator('[data-act=take-latency]').first().click();
    const again = await S(page, () => window.__rstore.pattern.hits.map((x) => x.tick));
    const atMod = r.at.map((x) => x % 3840);
    const ok = r.latencyTicks === r.lat && r.lat > 0 && r.played.length === 3 && r.played.every((t, i) => t >= Math.round(atMod[i]) && t - atMod[i] <= 12) && r.comp.every((t, i) => t === r.played[i] - r.lat) && JSON.stringify(r.raws) === JSON.stringify(r.comp)
      && JSON.stringify(asPlayed) === JSON.stringify(r.played) && JSON.stringify(again) === JSON.stringify(r.comp);
    check('P03', 'compensated take: with compensation on, recorded hits land exactly latency-ticks earlier than played (the editing base), the take keeps the times as played and the amount; the take toggle switches the hits back to as-played and to compensated again (each one Undo)', ok, JSON.stringify({ ...r, asPlayed, again }));
  }, 60000);

  // ── P1-05a: a take becomes a private stamp (same work) ──
  await S(page, () => { const s = window.__rstore; s.setPref({ myStamps: [] }); s.stampFromTake(s.pattern.takes.at(-1).id); });

  // ── P1-04: advanced sculpt + feels (candidates; nothing changes until 採用) ──
  await step('P04', 'advanced + feels', async () => {
    await S(page, async () => { await window.__rstore.startGroove('funk').catch(() => {}); });
    let info = await S(page, () => ({ n: window.__rstore.pattern.hits.length, title: window.__rstore.work.title }));
    if (!info.n) {
      // fall back to a hand-built 2-bar backbeat if that groove id is not in the library
      await S(page, async () => {
        const s = window.__rstore, h = window.__h;
        await s.startBlank(2);
        for (let b = 0; b < 2; b++) {
          for (const t of [0, 1680, 1920 + 1920]) if (t < 3840) s.addHitAt(h.voice('kick').id, b * 3840 + t, 0.9);
          for (const t of [960, 2880]) s.addHitAt(h.voice('snare').id, b * 3840 + t, 0.85);
          for (let e = 0; e < 8; e++) s.addHitAt(h.voice('closed-hat').id, b * 3840 + e * 480, e % 2 ? 0.45 : 0.7);
        }
      });
      info = await S(page, () => ({ n: window.__rstore.pattern.hits.length, title: window.__rstore.work.title }));
    }
    await S(page, () => { const s = window.__rstore; s.select([]); s.cursorBar = 0; s.tab = 'sculpt'; s.emit(); });
    await sleep(150);
    const ids = await page.locator('[data-adv]').evaluateAll((els) => els.map((e) => e.getAttribute('data-adv')));
    const per = {};
    for (const id of ids) {
      await page.locator(`[data-adv="${id}"]`).click();
      await sleep(40);
      per[id] = await S(page, () => {
        const s = window.__rstore, h = window.__h, c = s.candidate;
        if (!c) return { none: true };
        const base = h.sig(c.base);
        return { title: c.title, n: c.options.length, changed: c.options.filter((o) => h.sig(o.pattern) !== base).length, untouched: h.sig(s.pattern) === base, lens: c.options.every((o) => o.pattern.lengthTicks === c.base.lengthTicks) };
      });
      if (id === 'laid-back') {
        per[id].shift = await S(page, () => {
          const s = window.__rstore; s.setCandParam('amount', 60);
          const c = s.candidate, b = new Map(c.base.hits.map((x) => [x.id, x.tick]));
          const d = c.options[0].pattern.hits.map((x) => x.tick - (b.get(x.id) ?? x.tick)).filter((x) => x);
          return { max: Math.max(0, ...d.map(Math.abs)), moved: d.length, allLate: d.every((x) => x > 0) };
        });
      }
      if (id === 'heart-same') {
        per[id].kicksLocked = await S(page, () => { const s = window.__rstore, k = window.__h.voice('kick').id, sig = (p) => p.hits.filter((x) => x.voiceId === k).map((x) => `${x.tick}:${x.velocity}`).join(); return s.candidate.options.every((o) => sig(o.pattern) === sig(s.candidate.base)); });
      }
      if (id === 'end-fill') await page.screenshot({ path: join(out, '04-advanced.png') });
      await S(page, () => window.__rstore.cancelCandidate());
    }
    await page.locator('[data-act=feels]').click();
    await sleep(60);
    const feels = await S(page, () => {
      const s = window.__rstore, h = window.__h, c = s.candidate, base = h.sig(c.base);
      const sigs = c.options.map((o) => h.sig(o.pattern));
      const r = { names: c.options.map((o) => o.label), n: c.options.length, distinct: new Set(sigs).size, allChanged: sigs.every((x) => x !== base), untouched: h.sig(s.pattern) === base };
      s.setCandParam('where', 'bar');
      const outside = (p) => p.hits.filter((x) => x.tick >= 3840).map((x) => `${x.voiceId}@${x.tick}:${x.velocity}`).sort().join();
      r.barOnly = c.base.lengthTicks > 3840 ? s.candidate.options.every((o) => outside(o.pattern) === outside(c.base)) : null;
      return r;
    });
    await page.screenshot({ path: join(out, '04b-feels.png') });
    const acc = await S(page, () => { const s = window.__rstore, h = window.__h; const before = h.sig(s.pattern); s.acceptCandidate(); const after = h.sig(s.pattern); s.undo(); return { changed: before !== after, undone: h.sig(s.pattern) === before }; });
    writeFileSync(join(out, 'advanced.json'), JSON.stringify({ info, per, feels, acc }, null, 2));
    const advOk = ids.length === 10 && Object.values(per).every((x) => !x.none && x.n >= 1 && x.changed >= 1 && x.untouched && x.lens);
    check('P04', 'advanced: all 10 operations open as candidates (each changes the pattern, the pattern itself is untouched until 採用, length kept); 稍微靠後 at 60 moves hits later by at most 60 ticks; 心跳不變 keeps every kick; feels: 7 distinct options, all different from the source; 只有第 1 小節 leaves bar 2 exactly as it was; 採用 is one Undo', advOk && per['laid-back']?.shift?.max <= 60 && per['laid-back']?.shift?.allLate && per['heart-same']?.kicksLocked && feels.n === 7 && feels.distinct === 7 && feels.allChanged && feels.untouched && feels.barOnly !== false && acc.changed && acc.undone, JSON.stringify({ n: info.n, ids, per, feels: { ...feels, names: feels.names.join('/') } }));
  }, 90000);

  // ── P1-05: private stamps (from a take, a selection, a bar), persisted, used, removed ──
  await step('P05', 'my stamps', async () => {
    const made = await S(page, () => {
      const s = window.__rstore, k = window.__h.voice('kick').id;
      s.select(s.pattern.hits.filter((x) => x.tick < 3840 && x.voiceId !== k).slice(0, 5).map((x) => x.id));
      s.stampFromSelection();
      s.stampFromBar(0);
      return s.myStamps.map((x) => ({ id: x.id, name: x.name, from: x.source.from, n: x.hits.length, len: x.lengthTicks }));
    });
    await page.reload();
    await ready03(page);
    await S(page, HELPERS);
    const after = await S(page, () => window.__rstore.myStamps.length);
    await S(page, () => { const s = window.__rstore; s.tab = 'stamps'; s.emit(); });
    await page.locator('[data-family=mine]').click();
    await sleep(100);
    const cards = await page.locator('.scard').count();
    await page.screenshot({ path: join(out, '05-my-stamps.png') });
    const use = await S(page, async () => {
      const s = window.__rstore;
      await s.startBlank(2);
      const st = s.myStamps.find((x) => x.source.from === 'bar');
      s.previewStamp(st, 0);
      s.acceptCandidate();
      return { want: st.hits.length, got: s.pattern.hits.length };
    });
    await S(page, () => { const s = window.__rstore; s.tab = 'stamps'; s.emit(); });
    await page.locator('[data-family=mine]').click();
    await page.locator('[data-act=my-stamp-remove]').first().click();
    const left = await S(page, () => window.__rstore.myStamps.length);
    check('P05', 'my stamps: a take, a selection (5 hits) and a whole bar become private stamps with their source recorded; they survive a reload (this device), show under 我的, stamp onto a new blank pattern hit-for-hit, and can be removed', made.length === 3 && made.some((x) => x.from === 'take') && made.some((x) => x.from === 'selection' && x.n === 5) && made.some((x) => x.from === 'bar') && after === 3 && cards === 3 && use.got === use.want && use.want > 0 && left === 2, JSON.stringify({ made, after, cards, use, left }));
  }, 60000);

  // ── P1-06: chain — every hit once per pass, no doubles, joins audible ──
  await step('P06', 'chain', async () => {
    const r = await S(page, async () => {
      const s = window.__rstore, h = window.__h, T = window.__rhythmTest;
      await s.startBlank(1);
      s.setTempo(150);
      s.setSettings({ metronome: 'off' });
      for (const t of [0, 1440, 1920]) s.addHitAt(h.voice('kick').id, t, 0.9);
      for (const t of [960, 2880]) s.addHitAt(h.voice('snare').id, t, 0.8);
      for (let e = 0; e < 8; e++) s.addHitAt(h.voice('closed-hat').id, e * 480 + (e % 2 ? 30 : 0), 0.6);
      const A = s.pattern.id;
      s.makeVersion('fill');
      const B = s.pattern.id;
      s.setActive(A);
      s.chainClear();
      s.chainAdd(A); s.chainAdd(A); s.chainAdd(B);
      const full = T.chainPattern(s.chainPatterns);
      const expectIds = full.hits.filter((x) => !x.muted && x.velocity > 0).map((x) => x.id);
      await s.playChain();
      const st = T.player['s'];
      const cycSec = (full.lengthTicks / 960) * (60 / 150);
      await new Promise((ok) => { const t = setInterval(() => { const pos = T.player.now(); if (pos && pos.cycleIdx >= 1 && pos.cycle > 400) { clearInterval(t); ok(); } }, 20); });
      const list = st.scheduledHits.slice();
      s.stop();
      const first = list.filter((x) => x.when < st.t0 + cycSec - 1e-4);
      const counts = new Map(); for (const x of first) counts.set(x.id, (counts.get(x.id) ?? 0) + 1);
      const doubled = [...counts.values()].filter((n) => n > 1).length;
      const missing = expectIds.filter((id) => !counts.has(id)).length;
      const extra = [...counts.keys()].filter((id) => !expectIds.includes(id)).length;
      const lens = s.chainPatterns.map((p) => p.lengthTicks);
      // the join between piece 2 (A) and 3 (B): last bar of A + first bar of B
      await s.playChain(1);
      const j = s.drums.kind === 'chain' ? s.drums.p : null;
      s.stop();
      const wav = await s.exportChainWav({ withMusic: false, repeats: 1, tail: 'exact' });
      return { expect: expectIds.length, scheduled: first.length, doubled, missing, extra, lens, join: j && { len: j.lengthTicks, n: j.hits.length, inRange: j.hits.every((x) => x.tick >= 0 && x.tick < j.lengthTicks) }, joinExpect: full.hits.filter((x) => x.tick >= 3840 && x.tick < 3 * 3840).length, wavSec: wav?.seconds, wantSec: cycSec };
    });
    await S(page, () => { const s = window.__rstore; s.tab = 'family'; s.emit(); });
    await sleep(100);
    await page.screenshot({ path: join(out, '06-chain.png') });
    check('P06', 'chain A → A → B (3 bars at 150 BPM, played on the real scheduler): in one pass every hit of the chain is scheduled exactly once (none doubled, none dropped, none foreign); 聽交界 plays exactly the last bar of A + the first bar of B; the chain WAV is exactly 3 bars long', r.doubled === 0 && r.missing === 0 && r.extra === 0 && r.scheduled === r.expect && r.join?.len === 7680 && r.join.n === r.joinExpect && r.join.inRange && Math.abs(r.wavSec - r.wantSec) < 0.01, JSON.stringify(r));
  }, 60000);

  // ── P1-07: RHYTHM FIRST → 01 (no music) ──
  const CLAP = [0, 470, 960, 1450, 1920, 2417, 2880, 3840, 4330, 4800, 5793, 6240, 6720];
  await step('P07', 'rhythm first → 01', async () => {
    await S(page, async (ticks) => {
      const s = window.__rstore, h = window.__h;
      await s.startBlank(2);
      s.setTempo(96);
      s.setSettings({ grid: 'free' });
      for (const t of ticks) s.addHitAt(h.voice('clap').id, t, t % 960 ? 0.6 : 0.9);
      for (const t of [0, 3840]) s.addHitAt(h.voice('kick').id, t, 0.9);
      s.setSettings({ grid: '16' });
      s.rfSet({ voiceIds: null, hitIds: [], path: 'same', edits: {} });
      s.tab = 'melody'; s.emit();
    }, CLAP);
    await sleep(100);
    await page.locator('[data-rf-voice=clap]').click();
    await S(page, () => window.__rstore.rfSet({ path: 'three', three: window.__rstore.rf.three }));
    const notes = page.locator('[data-rf-note]');
    await notes.nth(2).click();
    await page.locator('[data-act=rf-up]').click();
    await page.locator('[data-act=rf-up]').click();
    await notes.nth(5).click();
    await page.locator('[data-act=rf-tie]').click();
    await notes.nth(9).click();
    await page.locator('[data-act=rf-rest]').click();
    await page.screenshot({ path: join(out, '07-rhythm-first.png') });
    const in03 = await S(page, () => {
      const s = window.__rstore, T = window.__rhythmTest, r = s.rfResult, w = s.rfProject();
      const v = T.parseWild(JSON.stringify(w));
      return { onsets: r.onsets.map((o) => o.tick), notes: r.notes.map((n) => [n.tick, n.dur, n.pitch]), keeps: T.keepsTiming(r.notes, r.onsets), valid: v.ok, errs: v.errors?.slice(0, 3), title: w.title, drums: window.__h.sig(s.pattern) };
    });
    await Promise.all([page.waitForURL((u) => /\/wc\/claude\/(#.*)?$/.test(u.href), { timeout: 15000 }), page.locator('[data-act=rf-send01]').click()]);
    await page.waitForFunction(() => window.__studio?.ready === true && !location.hash.startsWith('#handoff'), null, { timeout: 15000 });
    await sleep(500);
    const in01 = await S(page, async () => {
      const s = window.__studio, p = s.project;
      const tr = p.tracks.find((t) => t.name === '節奏長出的旋律');
      const notes = p.notes.filter((n) => n.trackId === tr?.id).sort((a, b) => a.startTick - b.startTick).map((n) => [n.startTick, n.durationTicks, n.pitch]);
      const locked = p.extensions?.['claude.wild-composer']?.backing?.trackIds ?? [];
      const g = s.grooveCfg;
      // continue the melody in 01: one more note after the last, then export
      const last = notes.at(-1);
      s.commit({ ...p, notes: [...p.notes, { id: 'e2e-next', trackId: tr.id, startTick: Math.min(p.lengthTicks - 480, last[0] + last[1]), durationTicks: 480, pitch: last[2] + 2, velocity: 0.8 }] }, '接著畫');
      const exp = s.exportWildFile('all');
      const back = JSON.parse(await exp.blob.text());
      return { title: p.title, tempo: p.tempoBpm, tracks: p.tracks.length, notes, active: s.activeTrackId === tr?.id, locked: locked.includes(tr?.id), grooveOn: g.on, grooveHits: g.rhythm?.hits?.length ?? 0, after: back.notes.length };
    });
    await page.screenshot({ path: join(out, '07b-melody-in-01.png') });
    writeFileSync(join(out, 'rhythm-first-01.json'), JSON.stringify({ in03, in01 }, null, 2));
    const sameNotes = JSON.stringify(in01.notes) === JSON.stringify(in03.notes);
    const clapOnsets = JSON.stringify(in03.onsets) === JSON.stringify(CLAP);
    check('P07', 'RHYTHM FIRST (no music): the 13 clap onsets (off-grid ones included) become the melody\'s note starts exactly; per-note edits (↑↑, tie, rest) apply; the WMF is valid; one click opens it in 01 as a new work at 96 BPM with the same notes (start, length, pitch), the grown voice active and unlocked, the drums as its groove; adding a note in 01 and exporting works', clapOnsets && in03.keeps && in03.valid && sameNotes && in01.tempo === 96 && in01.active && !in01.locked && in01.grooveOn && in01.grooveHits === CLAP.length + 2 && in01.after === in03.notes.length + 1, JSON.stringify({ clapOnsets, keeps: in03.keeps, valid: in03.valid, errs: in03.errs, sameNotes, n03: in03.notes.length, n01: in01.notes.length, in01: { ...in01, notes: undefined } }));
  }, 60000);

  // ── P1-07b: RHYTHM FIRST with music (chord path) → 01: the music is the locked backing ──
  await step('P07b', 'rhythm first with music → 01', async () => {
    await open03(page);
    const in03 = await S(page, async (text) => {
      const s = window.__rstore, h = window.__h, T = window.__rhythmTest;
      await s.startBlank(2);
      await h.answer(s.importMusicText(text, 'free-pitch.wild.json'), 'music');
      for (const t of [0, 720, 1440, 1920, 2880, 3360, 3840, 4560, 5280, 5760, 6720]) s.addHitAt(h.voice('rim').id, t, 0.8);
      s.rfSet({ voiceIds: [h.voice('rim').id], path: 'chord', edits: {} });
      const r = s.rfResult, w = s.rfProject();
      return { notes: r.notes.map((n) => [n.tick, n.dur, n.pitch]), keeps: T.keepsTiming(r.notes, r.onsets), valid: T.parseWild(JSON.stringify(w)).ok, accNotes: s.work.accompaniment.wmf.notes.length, accTracks: s.work.accompaniment.wmf.tracks.map((t) => t.id), tempo: s.work.tempoBpm };
    }, freePitch);
    await S(page, () => { const s = window.__rstore; s.tab = 'melody'; s.emit(); });
    await sleep(100);
    await page.screenshot({ path: join(out, '07c-rhythm-first-music.png') });
    await Promise.all([page.waitForURL((u) => /\/wc\/claude\/(#.*)?$/.test(u.href), { timeout: 15000 }), page.locator('[data-act=rf-send01]').click()]);
    await page.waitForFunction(() => window.__studio?.ready === true && !location.hash.startsWith('#handoff'), null, { timeout: 15000 });
    await sleep(500);
    const in01 = await S(page, () => {
      const s = window.__studio, p = s.project;
      const tr = p.tracks.find((t) => t.name === '節奏長出的旋律');
      const locked = p.extensions?.['claude.wild-composer']?.backing?.trackIds ?? [];
      return { notes: p.notes.filter((n) => n.trackId === tr?.id).sort((a, b) => a.startTick - b.startTick).map((n) => [n.startTick, n.durationTicks, n.pitch]), backingNotes: p.notes.filter((n) => locked.includes(n.trackId)).length, locked, rfLocked: locked.includes(tr?.id), active: s.activeTrackId === tr?.id, tempo: p.tempoBpm };
    });
    await page.screenshot({ path: join(out, '07d-melody-music-in-01.png') });
    writeFileSync(join(out, 'rhythm-first-music-01.json'), JSON.stringify({ in03, in01 }, null, 2));
    check('P07b', 'RHYTHM FIRST with music (跟著和聲): the rim onsets keep their times, the WMF is valid; in 01 the music\'s voices arrive locked as the backing with every note untouched, the grown melody is the active unlocked voice with the same notes, at the music\'s tempo', in03.keeps && in03.valid && JSON.stringify(in01.notes) === JSON.stringify(in03.notes) && in01.backingNotes === in03.accNotes && in03.accTracks.every((id) => in01.locked.includes(id)) && !in01.rfLocked && in01.active && in01.tempo === in03.tempo, JSON.stringify({ in03: { ...in03, notes: in03.notes.length }, in01: { ...in01, notes: in01.notes.length } }));
  }, 60000);

  // ── P1-08: MIDI + gamepad (simulated devices) ──
  await step('P08', 'hardware', async () => {
    await open03(page);
    await S(page, async () => { const s = window.__rstore; await s.startBlank(1); s.setTempo(120); s.setSettings({ metronome: 'off', countIn: false, loopRecord: false }); s.setPref({ midiMap: undefined, latencyOn: false }); });
    await page.locator('[data-panel-toggle][title="錄音設定"]').click();
    await page.locator('[data-act=midi-connect]').click();
    await page.waitForSelector('[data-midi-devices]');
    const dev = await page.locator('[data-midi-devices]').innerText();
    const P = () => S(page, () => window.__rhythmTest.player.padHits);
    const p0 = await P();
    await S(page, () => { window.__midi(0x99, 38, 100); window.__midi(0x89, 38, 0); window.__midi(0x99, 38, 0); });
    const p1 = await P();
    const lastSnare = await S(page, () => { const s = window.__rstore; return s.lit.has(window.__h.voice('snare').id); });
    await page.locator('[data-learn="13"]').click();
    await S(page, () => window.__midi(0x90, 60, 90));
    const map = await S(page, () => window.__rstore.settings.midiMap);
    await S(page, () => window.__midi(0x90, 60, 90));
    const learnedHit = await S(page, () => window.__rstore.lit.has(window.__h.voice('woodblock').id));
    await page.screenshot({ path: join(out, '08-hardware.png') });
    await page.keyboard.press('Escape');
    // MIDI while recording becomes a recorded hit at the time it arrived
    const rec = await S(page, async () => {
      const s = window.__rstore, h = window.__h;
      await s.startRecording(null);
      await h.waitLin(960);
      const at = h.lin(); window.__midi(0x99, 36, 127);
      await h.waitLin(3840 + 200);
      if (s.recording) await s.toggleRecord();
      return { at: at % 3840, hits: s.pattern.hits.map((x) => ({ role: s.work.voices.find((v) => v.id === x.voiceId).role, tick: x.tick, vel: x.velocity })) };
    });
    // gamepad: button 1 → pad 2 (snare is pad 1, button index 1)
    const gp = await S(page, async () => {
      const before = window.__rhythmTest.player.padHits;
      window.__pads = [{ id: 'Test Gamepad', index: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }];
      window.dispatchEvent(new Event('gamepadconnected'));
      await new Promise((ok) => setTimeout(ok, 100));
      window.__pads[0].buttons[1] = { pressed: true, value: 1 };
      await new Promise((ok) => setTimeout(ok, 150));
      window.__pads[0].buttons[1] = { pressed: false, value: 0 };
      await new Promise((ok) => setTimeout(ok, 100));
      return { hits: window.__rhythmTest.player.padHits - before, names: window.__rstore.hw.status.gamepads };
    });
    const r = { dev, midiHits: p1 - p0, lastSnare, map, learnedHit, rec, gp };
    writeFileSync(join(out, 'hardware.json'), JSON.stringify(r, null, 2));
    const k = rec.hits.find((x) => x.role === 'kick');
    check('P08', 'hardware (simulated Web MIDI + Gamepad API): the device is listed after 連接 (asked only on click); GM note 38 plays the snare once (note-off and velocity-0 note-on ignored); learning maps note 60 to the woodblock pad and it persists in settings; a MIDI kick during recording becomes a hit at its arrival time with velocity 127 → 1; gamepad button 2 plays pad 2 once per press', /Test Pads/.test(dev) && r.midiHits === 1 && lastSnare && map?.['60'] === 13 && learnedHit && k && k.tick >= Math.round(rec.at) && k.tick - rec.at <= 40 && k.vel === 1 && gp.hits === 1 && gp.names.includes('Test Gamepad'), JSON.stringify(r));
  }, 60000);

  // ── P1-09: stems ──
  await step('P09', 'stems', async () => {
    const r = await S(page, async (text) => {
      const s = window.__rstore, h = window.__h, T = window.__rhythmTest;
      await s.startBlank(2);
      await h.answer(s.importMusicText(text, 'free-pitch.wild.json'), 'music');
      for (let b = 0; b < 2; b++) {
        for (const t of [0, 1920]) s.addHitAt(h.voice('kick').id, b * 3840 + t, 0.9);
        for (const t of [960, 2880]) s.addHitAt(h.voice('snare').id, b * 3840 + t, 0.8);
        for (let e = 0; e < 8; e++) s.addHitAt(h.voice('closed-hat').id, b * 3840 + e * 480, 0.55);
      }
      const f = await s.exportStems({ withMusic: true, repeats: 1, tail: 'exact' });
      const files = h.unzip(new Uint8Array(await f.blob.arrayBuffer()));
      // the stems summed vs the full mix (same renderer, deterministic)
      const o = { withMusic: true, repeats: 1, tail: 'exact', master: 0.7, sampleRate: 22050 };
      const stems = await T.renderStems(s.work.tempoBpm, s.pattern, s.work.voices, s.work.accompaniment, o);
      const full = await T.renderRhythm(s.work.tempoBpm, s.pattern, s.work.voices, s.work.accompaniment, o);
      const n = full.length, sum = new Float32Array(n), d0 = full.getChannelData(0);
      for (const st of stems) { const d = st.buf.getChannelData(0); for (let i = 0; i < n; i++) sum[i] += d[i] ?? 0; }
      const diff = new Float32Array(n); for (let i = 0; i < n; i++) diff[i] = sum[i] - d0[i];
      return { name: f.name, files, stemCount: stems.length, sameLen: stems.every((x) => x.buf.length === n), relErr: h.rms(diff) / h.rms(d0), voices: stems.map((x) => x.voice?.role ?? 'music') };
    }, freePitch);
    await page.locator('[data-act=export]').click();
    await page.waitForSelector('[data-export=stems]');
    await page.locator('[data-export=stems]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(out, '09-export-stems.png') });
    await page.keyboard.press('Escape');
    writeFileSync(join(out, 'stems.json'), JSON.stringify(r, null, 2));
    check('P09', 'stems: the .zip holds one WAV per used voice + the music (kick, snare, closed hat, music), all valid RIFF files of the same length; summed, the stems match the full mix within the limiter difference stated in the dialog', r.files.length === 4 && r.files.every((f) => f.riff === 'RIFF' && f.size === r.files[0].size) && r.stemCount === 4 && r.sameLen && r.relErr < 0.25 && ['kick', 'snare', 'closed-hat', 'music'].every((v) => r.voices.includes(v)), JSON.stringify(r));
  }, 90000);

  check('P10', 'no page errors during the whole P1 run', errors.length === 0, errors.slice(0, 4).join(' | '));
} finally {
  await browser.close();
  server.close();
}
const pass = results.filter((r) => r.ok).length;
writeFileSync(join(out, 'report.json'), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2));
console.log(`\n${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
