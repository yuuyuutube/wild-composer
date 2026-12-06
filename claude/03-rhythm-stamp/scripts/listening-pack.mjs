/**
 * 03 RHYTHM STAMP — the shared A/B listening pack (spec §18), rendered by the BUILT 03 itself
 * (same plan + same offline scheduler as the app's WAV export).
 *   npm run build && node scripts/listening-pack.mjs
 * Writes ../evaluation/03-rhythm-stamp/listening/{01..04}/ + manifest.json.
 * Set 05 (first-rhythm-song) is made by scripts/e2e.mjs (R29: 02 → 03 → 04) into the same folder.
 *
 * Nothing here was listened to by the agent: these are objective renders + data. Comparison sets are
 * loudness-matched (equal RMS, peak ≤ −1 dBFS); each file's gain is in the manifest.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const claude = resolve(root, '..');
const out = resolve(claude, 'evaluation/03-rhythm-stamp/listening');
mkdirSync(out, { recursive: true });
const dist = join(root, 'dist');
const base = '/wc/claude/03-rhythm-stamp/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const file = url.pathname.startsWith(base) && join(dist, url.pathname.slice(base.length) || 'index.html');
  if (!file || !file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5215, r));

const fixture = readFileSync(join(root, 'fixtures/rhythm-reference.wild-rhythm.json'), 'utf8');
const refA = readFileSync(resolve(claude, 'evaluation/04-music-collage/listening/reference/reference-A.wild.json'), 'utf8');

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const manifest = { track: 'claude', tool: '03 RHYTHM STAMP', made: new Date().toISOString(), how: 'scripts/listening-pack.mjs on the built 03 (offline render = the app\'s WAV export path); set 05 by scripts/e2e.mjs', listened: false, note: '只做客觀的渲染與資料檢查，Agent 沒有聽過、也不保證好聽。比較組做了響度對齊（同 RMS、峰值 ≤ −1 dBFS），每個檔案的增益記在下面。', sets: [] };
try {
  const page = await browser.newPage();
  page.on('crash', () => console.error('renderer crashed'));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://localhost:5215${base}`);
  await page.waitForFunction(() => window.__rstore?.ready === true);

  const res = await page.evaluate(async ({ fixture, refA }) => {
    const s = window.__rstore, T = window.__rhythmTest;
    const SR = 44100;
    const rmsOf = (b) => { let x = 0, n = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { x += d[i] * d[i]; n++; } } return Math.sqrt(x / n); };
    const peakOf = (b) => { let m = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); } return m; };
    const scale = (b, g) => { if (g === 1) return b; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; } return b; };
    const render = (p, voices, acc, o = {}) => T.renderRhythm(s.work.tempoBpm, p, voices ?? s.work.voices, acc ?? null, { withMusic: !!acc, repeats: 2, tail: 'natural', sampleRate: SR, ...o });
    /** Loudness-match a set: same RMS (the quietest's), then a common gain so every peak ≤ −1 dBFS. */
    const matchSet = (bufs) => {
      const r = bufs.map(rmsOf);
      const target = Math.min(...r);
      let g = r.map((x) => target / x);
      const pk = bufs.map((b, i) => peakOf(b) * g[i]);
      const k = Math.min(1, 0.891 / Math.max(...pk));
      g = g.map((x) => x * k);
      bufs.forEach((b, i) => scale(b, g[i]));
      return g.map((x) => +x.toFixed(4));
    };
    window.__lpWavs = [];
    const enc = (b) => window.__lpWavs.push(T.bufferToWav(b)) - 1; // kept in the page, pulled one by one
    const wrf = (p) => T.serializeWrf(T.toWrf(s.work, p));
    const info = (b) => ({ seconds: +b.duration.toFixed(3), rmsDb: +(20 * Math.log10(rmsOf(b))).toFixed(1), peakDb: +(20 * Math.log10(peakOf(b))).toFixed(1) });
    const sets = [];

    // 1 reference-groove: the shared fixture, 100 BPM, 2 bars, role fallbacks (no matching: the raw render)
    {
      await s.importText(fixture, 'rhythm-reference.wild-rhythm.json');
      const p = s.pattern;
      const b1 = await render(p, null, null, { repeats: 1, tail: 'exact' });
      const b2 = await render(p, null, null, { repeats: 4, tail: 'natural' });
      sets.push({ set: '01-reference-groove', note: '共通 fixture（13 下、3 聲部、尾端留白），100 BPM、2 小節，紙鼓組的角色 fallback。只測事件與 fallback，不評藝術價值。', files: [
        { name: 'reference-groove.wild-rhythm.json', text: wrf(p) },
        { name: 'reference-groove-exact-1loop.wav', wav: enc(b1), ...info(b1), what: '剛好一圈（4.8 秒，可循環）' },
        { name: 'reference-groove-4loops.wav', wav: enc(b2), ...info(b2), what: '四圈 + 自然尾音' },
      ] });
    }

    // a 4-bar original made with stamps in 03 (the same recipe the e2e uses), 96 BPM
    const original = async () => {
      await s.startBlank(2);
      s.setTempo(96);
      const st = (id) => T.allStamps().find((x) => x.id === id);
      const put = (bar, id, mode = 'overlay') => { s.cursorBar = bar; s.previewStamp(st(id)); const i = s.candidate.options.findIndex((o) => o.id === mode); if (i >= 0) s.pickOption(i); s.acceptCandidate(); };
      put(0, 'step-walk', 'replace'); put(1, 'step-push', 'replace');
      put(0, 'tiny-eights'); put(1, 'tiny-eights'); put(1, 'hand-answer'); put(0, 'tiny-ghost');
      s.setBars(4);
      s.renamePattern(s.pattern.id, '原版');
      s.amend({ ...s.work, title: '紙上腳步' });
      s.stop();
      return s.pattern;
    };

    // 2 groove-family
    {
      const root = await original();
      const fam = [root];
      for (const role of ['quiet', 'peak', 'fill']) { s.setActive(root.id); s.makeVersion(role); if (s.candidate) s.acceptCandidate(); fam.push(s.pattern); }
      s.setActive(root.id);
      const bufs = [];
      for (const p of fam) bufs.push(await render(p));
      const gains = matchSet(bufs);
      sets.push({ set: '02-groove-family', note: '同一個 4 小節原版（03 的印章組成，96 BPM）和它的安靜版、高潮版、過門。響度對齊後比較功能差異。', files: fam.flatMap((p, i) => [
        { name: `${String(i + 1).padStart(2, '0')}-${p.familyRole}.wild-rhythm.json`, text: wrf(p) },
        { name: `${String(i + 1).padStart(2, '0')}-${p.familyRole}.wav`, wav: enc(bufs[i]), gain: gains[i], ...info(bufs[i]), hits: p.hits.length, what: p.name, lineage: p.lineage?.label ?? null },
      ]) });
    }

    // 3 timing-study: one simulated hand-played take (fixed seed), raw / light / tidy / swing
    {
      await s.startBlank(2);
      s.setTempo(92);
      let seed = 20261206;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      const V = (role) => s.work.voices.find((v) => v.role === role).id;
      const grid = [];
      for (let b = 0; b < 2; b++) {
        for (const t of [0, 1440, 1920 + 960]) grid.push([V('kick'), b * 3840 + t, 0.85]);
        for (const t of [960, 2880]) grid.push([V('snare'), b * 3840 + t, 0.8]);
        for (let i = 0; i < 8; i++) grid.push([V('closed-hat'), b * 3840 + i * 480, i % 2 ? 0.38 : 0.55]);
        grid.push([V('snare'), b * 3840 + 2880 + 720, 0.2]);
      }
      // a human-ish hand: late-ish backbeat, rushing hats, velocity spread (simulated, not a real recording)
      const hits = grid.map(([v, t, vel], i) => ({ id: `t${i}`, voiceId: v, tick: Math.max(0, Math.min(7679, Math.round(t + (rnd() - 0.45) * 70 + (v === V('snare') ? 18 : 0)))), velocity: Math.max(0.1, Math.min(1, vel + (rnd() - 0.5) * 0.22)) }));
      const pass = { key: '0:0', index: 0, voiceIds: [...new Set(hits.map((h) => h.voiceId))], hits };
      const p0 = s.pattern;
      const raw = { ...p0, hits: pass.hits.map((h) => ({ ...h, raw: h.tick })) };
      s.setPattern(raw, '模擬錄音');
      const light = T.quantize(s.pattern, 240, 0.4).p;
      const tidy = T.quantize(s.pattern, 240, 1).p;
      const swing = T.applySwing(tidy, 480, 0.62);
      const vers = [['raw', '原始（模擬的人手演奏，沒有對齊）', s.pattern], ['light', '輕微整理（往 1/16 靠 40%）', light], ['tidy', '整齊（100% 對齊 1/16）', tidy], ['swing', '整齊後加搖擺 62%', swing]];
      const bufs = [];
      for (const [, , p] of vers) bufs.push(await render(p));
      const gains = matchSet(bufs);
      const offGrid = (p) => p.hits.filter((h) => h.tick % 240 !== 0).length;
      sets.push({ set: '03-timing-study', note: '同一份「演奏」的四種時間處理。注意：原始版是程式以固定亂數種子模擬的人手時間（不是真人錄音）；在 app 裡用鼓墊錄的 take 走的是同一條整理流程。', files: vers.flatMap(([id, what, p], i) => [
        { name: `${String(i + 1).padStart(2, '0')}-${id}.wild-rhythm.json`, text: wrf(p) },
        { name: `${String(i + 1).padStart(2, '0')}-${id}.wav`, wav: enc(bufs[i]), gain: gains[i], ...info(bufs[i]), what, offGridHits: offGrid(p) },
      ]) });
    }

    // 4 same-music-different-drums: 04's reference-A (fixed tempo / harmony / sounds), three drum choices
    {
      const ref = T.parseWild(refA).project;
      const acc = T.accompanimentFrom(ref, { tool: 'file', fileName: 'reference-A.wild.json' });
      const root = await original();
      s.setTempo(ref.tempoBpm);
      const lib = T.workFromGroove('velvet').work;
      const velvet = lib.patterns[0];
      // heartbeat: a sparse pattern made with the stamp on every bar
      s.addEmptyPattern();
      const hb = s.pattern;
      for (let b = 0; b < hb.lengthTicks / 3840; b++) { s.cursorBar = b; s.previewStamp(T.allStamps().find((x) => x.id === 'heart-lubdub')); s.acceptCandidate(); }
      const sparse = s.pattern;
      const drums = [['paper-steps', '03 原創：紙上腳步（印章組成）', root, s.work.voices], ['velvet', '素材庫 Velvet（01／02 共用鼓點）', velvet, lib.voices], ['heartbeat', '只有心跳（大量留白）', sparse, s.work.voices]];
      const bars = Math.round(Math.max(...ref.notes.map((n) => n.startTick + n.durationTicks)) / 3840) || 4;
      const bufs = [];
      for (const [, , p, v] of drums) {
        // loop the drums under the whole 4-bar reference (one pass of the music)
        const reps = Math.max(1, Math.round((bars * 3840) / p.lengthTicks));
        const long = { ...p, lengthTicks: p.lengthTicks * reps, hits: Array.from({ length: reps }, (_, k) => p.hits.map((h) => ({ ...h, id: `${h.id}-${k}`, tick: h.tick + k * p.lengthTicks }))).flat() };
        bufs.push(await T.renderRhythm(ref.tempoBpm, long, v, acc, { withMusic: true, repeats: 1, tail: 'natural', sampleRate: SR }));
      }
      const gains = matchSet(bufs);
      sets.push({ set: '04-same-music-different-drums', note: `04 規格的共同素材 reference-A（${ref.tempoBpm} BPM，和聲、旋律與音色固定），三種明顯不同的鼓。兩軌是否用同一份 reference-A 需要對照另一軌的檔案（這裡無法讀取），因此不聲稱是公平盲聽。`, files: drums.flatMap(([id, what, p], i) => [
        { name: `${String(i + 1).padStart(2, '0')}-${id}.wild-rhythm.json`, text: T.serializeWrf(T.toWrf({ ...s.work, voices: drums[i][3] }, p)) },
        { name: `${String(i + 1).padStart(2, '0')}-${id}.wav`, wav: enc(bufs[i]), gain: gains[i], ...info(bufs[i]), what },
      ]).concat([{ name: 'reference-A.wild.json', text: refA }]) });
    }
    // 6 rhythm-to-melody (P1 RHYTHM FIRST): one original 2-bar rhythm; its woodblock line becomes melodies
    {
      const ref6 = JSON.parse(refA);
      await s.startBlank(2);
      s.setTempo(ref6.tempoBpm);
      s.setSettings({ grid: 'free' });
      const V = (r) => s.work.voices.find((v) => v.role === r).id;
      const line = [0, 480, 960, 1440, 1680, 2400, 2880, 3840, 4320, 4800, 5280, 5520, 6240, 6720, 7200];
      for (const t of line) s.addHitAt(V('woodblock'), t, t % 960 ? 0.62 : 0.88);
      for (const t of [0, 1680, 3840, 5520]) s.addHitAt(V('kick'), t, 0.9);
      for (const t of [960, 2880, 4800, 6720]) s.addHitAt(V('snare'), t, 0.78);
      for (let e = 0; e < 16; e++) s.addHitAt(V('shaker'), e * 480, e % 2 ? 0.32 : 0.5);
      s.setSettings({ grid: '16' });
      const p = s.pattern;
      const wb = [V('woodblock')];
      const variants = [
        ['same', '同一個音（只有節奏的形狀）', { path: 'same' }],
        ['three', '三個音 Do Mi Sol', { path: 'three', three: 'dms' }],
        ['contour', '起伏（先上後下）', { path: 'contour', contour: 'arc' }],
      ];
      const drumsBuf = await render(p, null, null, { repeats: 2, tail: 'natural' });
      const mel = [];
      for (const [id, what, cfg] of variants) {
        s.rfSet({ voiceIds: wb, hitIds: [], edits: {}, gate: 'legato', ...cfg });
        const w = s.rfProject();
        const acc = T.accompanimentFrom(w, { tool: 'file', fileName: `${id}.wild.json` });
        mel.push({ id, what, w, notes: s.rfResult.notes.length, keeps: T.keepsTiming(s.rfResult.notes, s.rfResult.onsets), buf: await render(p, null, acc, { repeats: 2, tail: 'natural' }) });
      }
      // with the reference music: the same line follows its chords
      await s.setAccompaniment(ref6, 'file', 'reference-A.wild.json');
      s.rfSet({ voiceIds: wb, hitIds: [], edits: {}, gate: 'legato', path: 'chord' });
      const wc = s.rfProject();
      const accC = T.accompanimentFrom(wc, { tool: 'file', fileName: 'chord.wild.json' });
      const chordBuf = await render(p, null, accC, { repeats: 2, tail: 'natural' });
      const gains = matchSet(mel.map((m) => m.buf));
      sets.push({ set: '06-rhythm-to-melody', note: `同一段 2 小節原創節奏（${ref6.tempoBpm} BPM；木魚那一條 15 下，含切分）原樣和轉成旋律的版本：旋律的每個音都從木魚那一下開始（不對齊格子），鼓不變。02–04 做了響度對齊；05 是跟著 reference-A 和聲的版本（含伴奏，未對齊）。每個 .wild.json 都能在 01 匯入繼續畫。`, files: [
        { name: '01-rhythm.wild-rhythm.json', text: wrf(p) },
        { name: '01-rhythm-only.wav', wav: enc(drumsBuf), gain: 1, ...info(drumsBuf), what: '原本的節奏（只有鼓）' },
        ...mel.flatMap((m, i) => [
          { name: `${String(i + 2).padStart(2, '0')}-melody-${m.id}.wild.json`, text: JSON.stringify(m.w, null, 2), notes: m.notes, keepsTiming: m.keeps },
          { name: `${String(i + 2).padStart(2, '0')}-melody-${m.id}.wav`, wav: enc(m.buf), gain: gains[i], ...info(m.buf), what: m.what },
        ]),
        { name: '05-melody-chord.wild.json', text: JSON.stringify(wc, null, 2), notes: s.rfResult.notes.length, keepsTiming: T.keepsTiming(s.rfResult.notes, s.rfResult.onsets) },
        { name: '05-melody-chord.wav', wav: enc(chordBuf), gain: 1, ...info(chordBuf), what: '跟著 reference-A 的和聲（含伴奏）' },
      ] });
    }
    s.stop();
    return sets;
  }, { fixture, refA });

  for (const set of res) {
    const dir = join(out, set.set);
    mkdirSync(dir, { recursive: true });
    const files = [];
    for (const f of set.files) {
      if (f.wav !== undefined) {
        const b64 = await page.evaluate((i) => { const u = window.__lpWavs[i]; let s = ''; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode(...u.subarray(k, k + 0x8000)); window.__lpWavs[i] = null; return btoa(s); }, f.wav);
        writeFileSync(join(dir, f.name), Buffer.from(b64, 'base64'));
      }
      else writeFileSync(join(dir, f.name), f.text);
      const { wav, text, ...meta } = f;
      files.push(meta);
    }
    manifest.sets.push({ set: set.set, note: set.note, files });
  }
  // set 05 comes from the e2e (R29)
  const songDir = join(out, '05-first-rhythm-song');
  if (existsSync(songDir)) {
    const summary = existsSync(join(songDir, 'song-summary.json')) ? JSON.parse(readFileSync(join(songDir, 'song-summary.json'), 'utf8')) : null;
    manifest.sets.push({ set: '05-first-rhythm-song', note: '02 的四小節作品 + 在 03 用印章做的原創 4 小節鼓（原版、安靜版、高潮版、過門）→ 04 排成短曲：前奏（安靜版）· A · B（高潮版，最後一小節換成過門）· A′ · 一小節留白。由 scripts/e2e.mjs（R29）產生。', files: readdirSync(songDir).sort().map((name) => ({ name })), summary });
  }
  manifest.errors = errors;
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(manifest.sets.map((s) => ({ set: s.set, files: s.files.length, wav: s.files.filter((f) => f.name.endsWith('.wav')).map((f) => `${f.name} ${f.seconds ?? ''}s ${f.rmsDb ?? ''}dB pk ${f.peakDb ?? ''}`) })), null, 1));
  if (errors.length) { console.error(errors); process.exitCode = 1; }
} finally {
  await browser.close();
  server.close();
}
