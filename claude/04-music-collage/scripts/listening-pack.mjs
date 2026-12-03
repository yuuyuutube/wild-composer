/**
 * §17.2 listening pack for 04 MUSIC COLLAGE (Claude track), made on the BUILT apps (01, 02, 04 on one
 * origin, as deployed) through the same store / UI calls a person uses. Writes
 * ../evaluation/04-music-collage/listening/<set>/… plus manifest.json per set and an index.
 *   (build 01, 02, 04) && node scripts/listening-pack.mjs
 *
 * Honest limits: nothing here is LISTENED to. Every number is an objective render / data check
 * (duration, peak, RMS, note counts, diffs). Comparison sets are loudness-matched (same RMS where the
 * −1 dBFS peak ceiling allows) so "louder" does not read as "better"; each gain is recorded.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/04-music-collage/listening');
// a full run starts clean; `--only=a,b` clears just those sets
const ONLY_ARG = process.argv.find((x) => x.startsWith('--only='))?.slice(7).split(',') ?? null;
if (ONLY_ARG) for (const set of ONLY_ARG) rmSync(join(out, set), { recursive: true, force: true });
else rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const SITES = [
  ['/wc/claude/04-music-collage/', join(root, 'dist')],
  ['/wc/claude/02-chord-palette/', resolve(root, '../02-chord-palette/dist')],
  ['/wc/claude/', resolve(root, '../01-melody-paint/dist')],
];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const hit = SITES.find(([b]) => url.pathname.startsWith(b));
  const file = hit && join(hit[1], url.pathname.slice(hit[0].length) || 'index.html');
  if (!file || !file.startsWith(hit[1]) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5205, r));
const A04 = 'http://localhost:5205/wc/claude/04-music-collage/';
const A02 = 'http://localhost:5205/wc/claude/02-chord-palette/';
const A01 = 'http://localhost:5205/wc/claude/';

// ── files ──
const write = (rel, data) => { const p = join(out, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); return rel; };
const wavStats = (buf) => {
  const sr = buf.readUInt32LE(24); const data = buf.readUInt32LE(40); const n = data / 2;
  let peak = 0; let sum = 0; let silentRun = 0; let longestSilence = 0;
  const win = Math.round(sr * 0.05) * 2; let acc = 0; let k = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.abs(buf.readInt16LE(44 + i * 2)) / 32768;
    if (v > peak) peak = v; sum += v * v; acc += v * v; k++;
    if (k === win) { if (Math.sqrt(acc / k) < 0.0005) { silentRun += 0.05; longestSilence = Math.max(longestSilence, silentRun); } else silentRun = 0; acc = 0; k = 0; }
  }
  return { sampleRate: sr, seconds: +(n / 2 / sr).toFixed(3), peak: +peak.toFixed(4), rms: +Math.sqrt(sum / n).toFixed(5), peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(2), rmsDb: +(20 * Math.log10(Math.sqrt(sum / n) || 1e-9)).toFixed(2), longestSilenceS: +longestSilence.toFixed(2) };
};
const scaleWav = (buf, gain) => {
  const o = Buffer.from(buf);
  const n = o.readUInt32LE(40) / 2;
  for (let i = 0; i < n; i++) { const v = Math.max(-32768, Math.min(32767, Math.round(o.readInt16LE(44 + i * 2) * gain))); o.writeInt16LE(v, 44 + i * 2); }
  return o;
};
/** Same RMS for every file of a comparison set (target −20 dBFS, lowered for the whole set if a peak would pass −1 dBFS). */
const matchSet = (items) => {
  const ceil = 0.891; let target = 0.1;
  for (const it of items) { const s = wavStats(it.wav); target = Math.min(target, s.rms * (ceil / s.peak)); }
  return items.map((it) => { const s = wavStats(it.wav); const g = target / s.rms; return { ...it, wav: scaleWav(it.wav, g), gainDb: +(20 * Math.log10(g)).toFixed(2), raw: s }; });
};

/** `--only=bridge` (comma list) makes just those sets and merges them into the existing index. */
const ONLY = ONLY_ARG;
const want = (set) => !ONLY || ONLY.includes(set);
const manifests = {};
const addEntry = (set, e) => { (manifests[set] ??= { set, entries: [] }).entries.push(e); };
const decisions = [];
const decide = (step, choice, why, state) => { decisions.push({ step, choice, why, state }); console.log(`  decision ${step}: ${choice}`); };

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
// keep a copy of whatever one-click hand-off 04 left for 01/02, before that page takes it (real "sent" file)
await ctx.addInitScript(() => { try { const v = localStorage.getItem('wild-composer-claude:handoff'); if (v) sessionStorage.setItem('__sentCopy', v); } catch { /* none */ } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const S = (fn, arg) => page.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HELP = () => {
  const b64 = (blob) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
  window.__pack = {
    async wav(scope = 'song', tail) { const c = window.__collage; const r = await c.renderWav(scope, tail ?? c.song.tail ?? 'natural'); return r ? { b64: await b64(r.blob), seconds: r.seconds, peak: r.peak } : null; },
    async wmf(scope = 'song') { const r = window.__collage.exportWmfFiles(scope); return { files: await Promise.all(r.files.map(async (f) => ({ name: f.name, text: await f.blob.text() }))), notes: r.notes }; },
    async midi(scope = 'song') { const r = window.__collage.exportMidiFile(scope, true); return { b64: await b64(r.blob), notes: r.notes }; },
    async backup() { const f = await window.__collage.exportBackupFile(); return { name: f.name, text: await f.blob.text() }; },
    info() {
      const c = window.__collage; const T = window.__collageTest; const s = c.song; const plan = T.materialize(s);
      const used = new Set(s.clips.map((k) => k.laneId));
      return { title: s.title, bpm: s.tempoBpm, meter: '4/4', ppq: 960, bars: T.songLength(s) / 3840, seconds: +(T.songLength(s) / 960 * 60 / s.tempoBpm).toFixed(2), sections: s.sections.map((x) => `${x.title}（${x.lengthTicks / 3840} 小節）`), voices: s.lanes.filter((l) => used.has(l.id)).map((l) => l.role), drums: plan.drums.length > 0, transitions: s.transitions.map((t) => `${t.kind}/${t.beats} 拍`), tail: s.tail ?? 'natural', timbre: c.settings.portable ? 'portable（可攜音色，跨軌比較基準）' : 'rich（本軌音色）', pitchedNotes: plan.notes.length, drumHits: plan.drums.length };
    },
  };
};
const go04 = async () => {
  await page.goto(A04);
  await page.waitForFunction(() => window.__collage?.ready === true);
  await page.keyboard.press('Escape');
  await S(HELP);
};
const answerIfAsked = async (id) => { if (await page.locator('[data-ask]').count()) await page.locator(`[data-ask="${id}"]`).click(); };
/** Render + export the current 04 song into a set; returns the entry (wav kept for loudness matching). */
const capture = async (set, name, opts = {}) => {
  const info = await S(() => window.__pack.info());
  const t0 = Date.now();
  const w = await S((a) => window.__pack.wav(a.scope, a.tail), { scope: opts.scope ?? 'song', tail: opts.tail });
  const renderMs = Date.now() - t0;
  const e = { name, info, operations: opts.ops ?? [], files: {}, renderMs, wav: Buffer.from(w.b64, 'base64') };
  if (opts.wmf !== false) {
    const m = await S((sc) => window.__pack.wmf(sc), opts.scope ?? 'song');
    e.files.wmf = m.files.map((f, i) => write(`${set}/${name}${m.files.length > 1 ? `-${i + 1}` : ''}.wild.json`, f.text));
    if (m.notes.length) e.wmfNotes = m.notes;
  }
  if (opts.midi) { const m = await S(() => window.__pack.midi('song')); e.files.midi = write(`${set}/${name}.mid`, Buffer.from(m.b64, 'base64')); if (m.notes.length) e.midiNotes = m.notes; }
  if (opts.backup) { const b = await S(() => window.__pack.backup()); e.files.backup = write(`${set}/${name}.collage.json`, b.text); }
  return e;
};
const flush = (set, items, { match = true, note } = {}) => {
  const done = match ? matchSet(items) : items.map((it) => ({ ...it, gainDb: 0, raw: wavStats(it.wav) }));
  for (const it of done) {
    it.files.wav = write(`${set}/${it.name}.wav`, it.wav);
    const { wav, raw, ...rest } = it;
    addEntry(set, { ...rest, render: raw, delivered: wavStats(it.wav), loudnessMatched: match });
  }
  if (note) manifests[set].note = note;
};

try {
  await go04();
  await S(() => window.__collage.setSetting({ portable: true }));
  const refs = await S(async () => (await window.__collage.ensureReference()).map((b) => b.id));

  // ── reference-A / A1 / A2 ──
  if (want('reference')) {
    const items = [];
    for (const [i, nm] of [['0', 'reference-A'], ['1', 'reference-A1'], ['2', 'reference-A2']]) {
      await S(async (a) => { const c = window.__collage; await c.newSongNow(a.nm); await c.useBlock(c.library.find((b) => b.id === a.id), 'section'); }, { nm, id: refs[+i] });
      items.push(await capture('reference', nm, { ops: ['§17.1 共同素材（自製測試素材，不是使用者作品）', '放進新作品的第一段', '可攜音色、100 BPM、自然尾音'] }));
    }
    flush('reference', items, { note: '§17.1 規格逐音建立：4/4、100 BPM、960 PPQ、各 15360 ticks；主旋律／和聲／低音分軌，velocity 0.65／0.42／0.50。' });
  }

  // ── layouts ──
  const keys = {};
  if (want('layout')) {
    const items = [];
    for (const id of ['journey', 'awakening', 'dialogue']) {
      await S(async (a) => { const c = window.__collage; await c.newSongNow(`layout-${a.id}`); c.layoutCandidate(c.library.filter((b) => a.refs.includes(b.id)).sort((x, y) => a.refs.indexOf(x.id) - a.refs.indexOf(y.id)), 'all', [a.id]); c.pickOption(0); await c.acceptCandidate(); }, { id, refs });
      keys[id] = await S(() => window.__collage.key);
      items.push(await capture('layout', `layout-${id}`, { ops: [`三段共同素材 A／A′／A″ → 構圖「${id}」候選 → 採用`, '未手動修改'] }));
    }
    flush('layout', items, { note: '同三素材、同速度與音色，只差構圖（段落順序、誰出場、接縫）。每首 16 小節音樂（接縫若有「留一口氣」會多出休止）。' });
  }

  // ── sculpt-before / after ──
  if (want('sculpt')) {
    await S(async () => { const c = window.__collage; const T = window.__collageTest; await c.newSongNow('sculpt'); c.layoutCandidate(c.library.filter((b) => b.source.tool === 'reference').slice(0, 3), 'all', ['journey']); c.pickOption(0); await c.acceptCandidate(); c.commit({ ...c.song, transitions: [] }, '拿掉接縫'); c.restoreRange(0, T.songLength(c.song)); });
    const before = await capture('sculpt', 'sculpt-before', { ops: ['構圖 journey', '拿掉接縫效果、擦掉的地方全部補回：所有樂手全程出聲'] });
    await S(async () => { const c = window.__collage; c.arrangeCandidate(); const i = c.candidate.options.findIndex((o) => o.id === 'awake'); c.pickOption(i); await c.acceptCandidate(); });
    const after = await capture('sculpt', 'sculpt-after', { ops: ['同一份排列', '平行編曲「逐漸甦醒」：第一段只剩和聲、中段所有人、最後一段逐漸退場', '音符、段落、速度都不變，只差誰出聲'] });
    flush('sculpt', [before, after], { note: '唯一主要差異：聲部出場與密度（減法編曲）。' });
  }

  // ── grow ──
  if (want('grow')) {
    await S(async (id) => { const c = window.__collage; await c.newSongNow('grow'); await c.useBlock(c.library.find((b) => b.id === id), 'section'); }, refs[0]);
    const melId = await S(() => { const c = window.__collage; return c.song.clips.find((k) => c.song.lanes.find((l) => l.id === k.laneId)?.role === 'melody').id; });
    const items = [await capture('grow', 'grow-original', { ops: ['共同素材 A 原樣（旋律＋和聲＋低音）'] })];
    for (const op of ['ending', 'rhythm']) {
      const label = await S(async (a) => { const c = window.__collage; c.selectClips([a.melId]); c.growCandidate(a.op); c.pickOption(0); const l = c.candidate.options[0].label; await c.acceptCandidate(); return l; }, { melId, op });
      items.push(await capture('grow', `grow-${op}`, { ops: [`只對主旋律做「${op === 'ending' ? '換個結尾' : '換個節奏'}」→ 第一個候選「${label}」→ 採用`, '和聲、低音不變；衍生片段保留原片段為來源'] }));
      await S(() => window.__collage.undo());
    }
    flush('grow', items, { note: '同一句旋律：原樣／換結尾／換節奏。伴奏不變。' });
  }

  // ── transitions ──
  if (want('transition')) {
    await S(async (a) => { const c = window.__collage; await c.newSongNow('transition'); await c.useBlock(c.library.find((b) => b.id === a[0]), 'section'); await c.useBlock(c.library.find((b) => b.id === a[1]), 'section'); }, refs);
    const items = [];
    for (const [kind, nm, desc] of [['direct', 'transition-direct', '直接接上'], ['breath', 'transition-breath', '留一口氣（2 拍休止）'], ['fadeout', 'transition-fade', '前段淡出（2 拍）']]) {
      await S((k) => { const c = window.__collage; c.commit(c.withTransition(c.song, c.song.sections[0].id, k, 2), '接縫'); }, kind);
      items.push(await capture('transition', nm, { ops: ['共同素材 A → A′ 兩段', `第 1、2 段的接縫：${desc}`] }));
      await S(() => window.__collage.undo());
    }
    flush('transition', items, { note: '同一個接縫的三種接法（整段 8 小節對比，接縫在 0:09.6）。' });
  }

  // ── round trips (real one-click hand-off on this site) ──
  const roundtrip = async (tool, secIndex) => {
    const set = `roundtrip-${tool}-04`;
    await S((k) => window.__collage.openSong(k), keys.journey);
    await sleep(200);
    const before = await S((i) => { const c = window.__collage; c.selectSection(c.song.sections[i].id); c.setScope('section'); return JSON.parse(JSON.stringify(c.song)); }, secIndex);
    const wb = await S(() => window.__pack.wav('section'));
    write(`${set}/section-before.wav`, Buffer.from(wb.b64, 'base64'));
    write(`${set}/song-before.json`, JSON.stringify(before, null, 2));
    const target = tool === '01' ? /\/wc\/claude\/(#.*)?$/ : /02-chord-palette/;
    const sent = await S((a) => { const c = window.__collage; const sec = c.song.sections[a.i]; const sp = window.__collageTest.layout(c.song)[a.i]; const lanes = c.defaultSendLanes(a.tool, sec.id); return { lanes: lanes.map((id) => c.song.lanes.find((l) => l.id === id).role), sec: sec.id, title: sec.title, range: [sp.start, sp.end] }; }, { i: secIndex, tool });
    await Promise.all([
      page.waitForURL(target, { timeout: 15000 }),
      S((a) => { const c = window.__collage; const sp = window.__collageTest.layout(c.song)[a.i]; void c.sendTo(a.tool, c.song.sections[a.i].id, c.defaultSendLanes(a.tool, c.song.sections[a.i].id), { a: sp.start, b: sp.end }); }, { i: secIndex, tool }).catch(() => {}),
    ]);
    let returned;
    if (tool === '01') {
      await page.waitForFunction(() => window.__studio?.ready === true && !location.hash.startsWith('#handoff'));
      await sleep(500);
      const copy = await S(() => sessionStorage.getItem('__sentCopy'));
      if (copy) write(`${set}/sent-by-04.wild.json`, JSON.stringify(JSON.parse(JSON.parse(copy).wmf ?? 'null') ?? JSON.parse(copy), null, 2));
      // an answering line over 走遠 (C – Am – F – G), half notes on chord tones
      returned = await S(async () => {
        const s = window.__studio;
        const notes = [[64, 0], [67, 1920], [69, 3840], [72, 5760], [69, 7680], [65, 9600], [67, 11520], [62, 13440]].map(([p, t], i) => ({ id: `ans${i}`, trackId: s.activeTrackId, startTick: t, durationTicks: 1700, pitch: p, velocity: 0.62 }));
        s.commit({ ...s.project, notes: [...s.project.notes, ...notes] }, '畫旋律');
        await s.saveNow();
        return s.exportWildFile('all').blob.text();
      });
    } else {
      await page.waitForFunction(() => window.__palette?.ready === true && !location.hash.startsWith('#handoff'));
      await sleep(500);
      const copy = await S(() => sessionStorage.getItem('__sentCopy'));
      if (copy) write(`${set}/sent-by-04.wild.json`, JSON.stringify(JSON.parse(JSON.parse(copy).wmf ?? 'null') ?? JSON.parse(copy), null, 2));
      returned = await S(async () => { const p = window.__palette; await p.bp.useRecipe('P21'); if (p.candidate) p.acceptCandidate(); p.stop(); await p.saveNow(); return p.exportMerged().blob.text(); });
    }
    write(`${set}/returned-from-${tool}.wild.json`, JSON.stringify(JSON.parse(returned), null, 2));
    await Promise.all([page.waitForURL(/04-music-collage/, { timeout: 15000 }), page.locator('[data-return04]').click()]);
    await page.waitForFunction(() => window.__collage?.ready === true && window.__collage.candidate?.kind === 'return', null, { timeout: 15000 });
    await S(HELP);
    const how = tool === '01' ? 'newlane' : 'harmony';
    await page.locator(`[data-opt="${how}"]`).click();
    await page.locator('[data-act=cand-accept]').click();
    const after = await S(() => JSON.parse(JSON.stringify(window.__collage.song)));
    await S((i) => { const c = window.__collage; c.selectSection(c.song.sections[i].id); c.setScope('section'); }, secIndex);
    const wa = await S(() => window.__pack.wav('section'));
    write(`${set}/section-after.wav`, Buffer.from(wa.b64, 'base64'));
    write(`${set}/song-after.json`, JSON.stringify(after, null, 2));
    // semantic diff
    const key = (k) => JSON.stringify(k);
    const bset = new Set(before.clips.map(key));
    const aset = new Set(after.clips.map(key));
    const role = (s, k) => s.lanes.find((l) => l.id === k.laneId)?.role;
    const unchanged = before.clips.filter((k) => aset.has(key(k)));
    const changed = before.clips.filter((k) => !aset.has(key(k))).map((k) => { const n = after.clips.find((x) => x.id === k.id); return { id: k.id, role: role(before, k), section: before.sections.findIndex((x) => x.id === k.sectionId) + 1, change: n ? (key({ ...n, erased: k.erased }) === key(k) ? `erased ${JSON.stringify(k.erased)} → ${JSON.stringify(n.erased)}` : 'other') : 'removed' }; });
    const added = after.clips.filter((k) => !bset.has(key(k)) && !before.clips.some((x) => x.id === k.id)).map((k) => ({ id: k.id, role: role(after, k), section: after.sections.findIndex((x) => x.id === k.sectionId) + 1, notes: after.blocks.find((b) => b.id === k.blockId)?.snapshot.notes.filter((n) => n.trackId === k.partId).length }));
    const blocksSame = before.blocks.every((b) => after.blocks.some((x) => x.id === b.id && key(x.snapshot) === key(b.snapshot)));
    const otherSections = before.clips.filter((k) => k.sectionId !== sent.sec);
    const otherSame = otherSections.every((k) => aset.has(key(k)));
    const melodySame = before.clips.filter((k) => role(before, k) === 'melody').every((k) => aset.has(key(k)));
    const diff = { tool, section: `${secIndex + 1}. ${sent.title}`, sentVoices: sent.lanes, returnChoice: how, clipsBefore: before.clips.length, clipsAfter: after.clips.length, unchanged: unchanged.length, changed, added, originalBlocksUnchanged: blocksSame, otherSectionsUnchanged: otherSame, melodyUnchanged: melodySame, sameSongId: before.id === after.id, tempo: [before.tempoBpm, after.tempoBpm] };
    write(`${set}/semantic-diff.json`, JSON.stringify(diff, null, 2));
    addEntry(set, { name: set, operations: tool === '01'
      ? [`04「layout-journey」第 ${secIndex + 1} 段，只帶伴奏（${sent.lanes.join('、')}）去 01（一鍵）`, '01 收到鎖住的伴奏＋一個空白聲部，在上面畫 8 個音的回應旋律', '01「帶回 04」→ 04 問放法 → 選「新增成一位樂手」']
      : [`04「layout-journey」第 ${secIndex + 1} 段，帶主旋律去 02（一鍵）`, '02 用配方「轉個彎」配上和聲並採用', '02「帶回 04（只換和聲）」→ 04 選「只換掉這一段的和聲」'],
      files: { sent: `${set}/sent-by-04.wild.json`, returned: `${set}/returned-from-${tool}.wild.json`, before: [`${set}/song-before.json`, `${set}/section-before.wav`], after: [`${set}/song-after.json`, `${set}/section-after.wav`], diff: `${set}/semantic-diff.json` }, diff, before: wavStats(Buffer.from(wb.b64, 'base64')), after: wavStats(Buffer.from(wa.b64, 'base64')) });
    return diff;
  };
  if (want('roundtrip-01-04')) console.log('roundtrip 01', JSON.stringify(await roundtrip('01', 1)).slice(0, 300));
  if (want('roundtrip-02-04')) console.log('roundtrip 02', JSON.stringify(await roundtrip('02', 2)).slice(0, 300));

  // ── my-first-composition: an original 4-bar line, drawn in 01, harmonised in 02, grown in 04's wizard ──
  if (want('my-first-composition')) {
    const set = 'my-first-composition';
    await page.goto(A01);
    await page.waitForFunction(() => window.__studio?.ready === true);
    const seed01 = await S(async () => {
      const s = window.__studio;
      await s.newWork();
      s.setTempo(92, true);
      // 紙飛機 — original: a rising question (bars 1–2), a step-wise answer that lands on the 2nd degree (open end)
      const q = 960; const line = [[64, 0, q], [67, q, q], [69, 2 * q, 2 * q], [72, 4 * q, q * 1.5], [71, 5.5 * q, q / 2], [69, 6 * q, q], [67, 7 * q, q], [65, 8 * q, q], [64, 9 * q, q], [62, 10 * q, q], [64, 11 * q, q], [67, 12 * q, q * 1.5], [65, 13.5 * q, q / 2], [62, 14 * q, 2 * q]];
      const notes = line.map(([p, t, d], i) => ({ id: `pf${i}`, trackId: s.activeTrackId, startTick: t, durationTicks: Math.round(d * 0.92), pitch: p, velocity: 0.66 }));
      s.commit({ ...s.project, title: '紙飛機', notes }, '畫旋律');
      await s.saveNow();
      return s.exportWildFile('all').blob.text();
    });
    write(`${set}/seed-01-melody.wild.json`, JSON.stringify(JSON.parse(seed01), null, 2));
    decide('01 畫旋律', '自己寫 4 小節「紙飛機」，92 BPM', '前兩小節往上問、後兩小節一步步走回來但停在 D（不回主音），留一個問號，讓 04 有理由接下一段。', { notes: 14, bars: 4 });
    await page.goto(A02);
    await page.waitForFunction(() => window.__palette?.ready === true);
    const seed02 = await S(async (text) => {
      const p = window.__palette;
      await p.newWork();
      const r = p.inspectImport(text);
      await p.openImported(r.project);
      await p.bp.useRecipe('P04');
      if (p.candidate) p.acceptCandidate();
      p.stop();
      await p.saveNow();
      return { text: await p.exportMerged().blob.text(), notes: p.project.notes.length, tracks: p.project.tracks.length };
    }, seed01);
    write(`${set}/seed-02-with-harmony.wild.json`, JSON.stringify(JSON.parse(seed02.text), null, 2));
    decide('02 配和聲', '配方「歸途」（C 大調流行）', '旋律都在 C 大調音裡；「歸途」的描述是溫暖、往家走，跟「問號」的旋律對比剛好。依描述挑選，沒有實際聽。', { notes: seed02.notes, tracks: seed02.tracks });

    await go04();
    await S(() => window.__collage.setSetting({ portable: false }));
    await S(async () => { const c = window.__collage; await c.newSongNow('紙飛機'); });
    await S((t) => window.__collage.importText(t, '紙飛機.wild.json'), seed02.text);
    await sleep(300);
    const seedId = await S(() => window.__collage.library.filter((b) => b.source.tool === '02').at(-1).id);
    await page.locator('[data-act=wizard]').click();
    await page.locator('[data-wiz-entry=grow]').click();
    await page.waitForSelector('.wiz');
    await page.locator(`[data-wiz-seed="${seedId}"]`).click();
    decide('1 哪段最讓你心動', '只用一段：紙飛機（01 旋律＋02 和聲）', '只有一段種子，看 Wizard 能不能從一段長成一首（C03）。', {});
    await page.locator('[data-wiz=next]').click();
    await page.waitForSelector('[data-opt]');
    const opts = await S(() => window.__collage.candidate.options.map((o) => o.id));
    await page.locator('[data-opt=journey]').click();
    await page.locator('[data-act=cand-accept]').click();
    decide('2 想讓它怎麼長大', '構圖「出發・走遠・轉彎・回家」(journey)', `三個候選 ${opts.join('／')}；選有「回家」的，因為種子停在問號，最後一段需要一個回答。`, await S(() => window.__pack.info()));
    await page.locator('[data-wiz=next]').click();
    // step 3: the third section grows a new ending, and the opening comes back at the end
    await page.locator('[data-wiz-sec="2"]').click();
    await page.locator('[data-grow=ending]').click();
    const endOpts = await S(() => window.__collage.candidate.options.map((o) => `${o.id}:${o.label}`));
    const homeIdx = await S(() => Math.max(0, window.__collage.candidate.options.findIndex((o) => /回到家/.test(o.label))));
    await page.locator('[data-opt]').nth(homeIdx).click();
    await page.locator('[data-act=cand-accept]').click();
    decide('3 哪裡想再聽一次', '第 3 段旋律「換個結尾」→「回到家」', `候選 ${endOpts.join('、')}。第 3 段原本也停在問號；讓它落回主音，第 4 段再回到原樣的問號，結尾就有「答了又再問一次」的感覺。前半句不變。`, {});
    await page.locator('[data-wiz=next]').click();
    // step 4: who plays — the first section starts thin, a gentle groove under the middle
    await page.locator('[data-wiz-sec="0"]').click();
    await page.locator('[data-wiz=sculpt]').click();
    await page.locator('[data-opt=bass-late]').click();
    await page.locator('[data-act=cand-accept]').click();
    decide('4 哪些樂手要出場', '第 1 段「低音晚點來」', '開頭先輕一點，前兩小節沒有低音，第 3 小節低音進來時像門被打開。', {});
    const g = await S(() => window.__collage.song.lanes.length);
    await page.locator('[data-wiz-groove]').first().click();
    await sleep(200);
    const grooveName = await page.locator('[data-wiz-groove]').first().innerText();
    await page.locator('[data-wiz-sec="0"]').click();
    await page.locator('[data-wiz=sculpt]').click();
    await page.locator('[data-opt=drums-rest]').click();
    await page.locator('[data-act=cand-accept]').click();
    decide('4b 鼓手', `請鼓手「${grooveName.trim()}」加入，但第 1 段鼓手休息`, '第一段保持安靜，鼓從第 2 段「走遠」才開始，讓第二段真的有往前走的感覺。', { lanesBefore: g });
    await page.locator('[data-wiz=next]').click();
    await page.locator('[data-wiz=skip]').click();
    decide('5 自己的旋律', '跳過', '旋律已經是自己在 01 寫的；04 → 01 的往返另外在 roundtrip-01-04 實測。', {});
    // step 6: one seam
    await page.locator('[data-wiz-seam="2"]').click();
    await page.waitForSelector('[data-opt=breath]');
    await page.locator('[data-opt=breath]').click();
    await page.locator('[data-act=cand-accept]').click();
    await S(() => window.__collage.stop());
    decide('6 接縫', '第 3→4 段「留一口氣」', '第 3 段剛落回家，停兩拍再讓開頭的問號回來，第 4 段才聽得出是「再一次」。其他接縫維持構圖原樣。', {});
    await page.locator('[data-wiz=next]').click();
    await page.locator('[data-wiz=ending]').click();
    await page.locator('[data-opt=fade-away]').click();
    await page.locator('[data-act=cand-accept]').click();
    decide('7 結尾', '最後一段「逐漸退場」＋讓聲音自然消失', '鼓先走、低音再走、最後剩旋律停在問號上，結束但沒有關門。', await S(() => window.__pack.info()));
    await page.locator('[data-wiz=next]').click();
    await page.locator('.wiz-title').fill('紙飛機的午後');
    await page.locator('.wiz-title').press('Enter');
    decide('8 名字', '紙飛機的午後', '', {});
    await page.locator('[data-wiz=finish]').click();
    await S(() => window.__collage.saveNow());
    const piece = await capture(set, 'my-first-composition', { midi: true, backup: true, ops: decisions.map((d) => `${d.step}：${d.choice}`) });
    await S(() => window.__collage.setSetting({ portable: true }));
    const piecePortable = await capture(set, 'my-first-composition-portable', { wmf: false, ops: ['同一首，可攜音色（跨軌比較用）'] });
    await S(() => window.__collage.setSetting({ portable: false }));
    flush(set, [piece], { match: false });
    flush(set, [piecePortable], { match: false });
    const secs = piece.info.seconds;
    const md = [`# 紙飛機的午後 — 創作決策紀錄`, '', `${piece.info.bars} 小節・${secs} 秒・${piece.info.bpm} BPM・${piece.info.sections.join('／')}`, '', '這些決定由 Agent 依描述、結構與客觀檢查做出；Agent 無法聆聽，沒有主觀聽感判斷。', '', ...decisions.map((d, i) => `${i + 1}. **${d.step}** — ${d.choice}${d.why ? `\n   ${d.why}` : ''}`), ''].join('\n');
    write(`${set}/decisions.md`, md);
    manifests[set].decisions = decisions;
    manifests[set].durationOk = secs >= 30 && secs <= 90;
  }

  // ── P1 和聲橋梁: one seam, played straight and with each of the three leans ──
  if (want('bridge')) {
    await S(async (a) => {
      const c = window.__collage;
      await c.newSongNow('bridge');
      await c.useBlock(c.library.find((b) => b.id === a[0]), 'section');
      await c.useBlock(c.library.find((b) => b.id === a[2]), 'section');
      await c.resizeSection(c.song.sections[0].id, 3); // the first part now ends on Fmaj7, the second starts on Cmaj7
    }, refs);
    const items = [];
    for (const style of ['direct', 'dominant', 'chromatic', 'sus']) {
      const chord = await S((st) => {
        const c = window.__collage;
        c.transitionCandidate(c.song.sections[0].id, 2);
        const i = c.candidate.options.findIndex((o) => o.id === (st === 'direct' ? 'direct' : `bridge-${st}`));
        c.pickOption(i);
        const label = c.candidate.options[i].label;
        return c.acceptCandidate().then(() => label);
      }, style);
      items.push(await capture('bridge', `bridge-${style}`, { ops: ['共同素材 A（縮成 3 小節，停在 Fmaj7）→ 共同素材 A″（從 Cmaj7 開始）', style === 'direct' ? '接縫：直接接上（原本的樣子）' : `接縫：${chord}，接縫前 2 拍；和聲與低音只在這 2 拍換成橋梁和弦，旋律與兩段原本的片段不變`] }));
      await S(() => window.__collage.undo());
    }
    flush('bridge', items, { note: '同一個接縫：直接接上，以及三種和聲橋梁（屬七、高半音滑入、掛留）。只是建議，沒有「最好」的分數。' });
  }

  // ── P2 構圖觀察簿: a structure tapped by hand, and a collected structure, put on the shared A / A′ / A″ ──
  if (want('blueprint')) {
    const set = 'blueprint';
    const items = [];
    // 1. taps as a person would make them while listening (100 BPM: one bar = 2.4 s)
    const tapped = await S(async (ids) => {
      const c = window.__collage; const T = window.__collageTest;
      await c.newSongNow('構圖觀察：聽到的樣子');
      const m = (at, kind) => ({ id: `m${at}${kind}`, at, kind });
      const marks = [
        m(0.4, 'melody-in'),
        m(9.7, 'section'), m(10.0, 'drums-in'),
        m(19.3, 'section'), m(19.6, 'response'), m(28.4, 'quiet'),
        m(29.0, 'section'), m(29.4, 'climax'),
        m(38.5, 'section'), m(38.8, 'theme'), m(42.5, 'drums-out'),
      ];
      const bp = T.fromMarks(marks, 48.2, 100, '聽到的樣子');
      c.bpSeeds = ids;
      await c.saveBlueprint(bp);
      c.blueprintCandidate(bp);
      const note = c.candidate.options[0].note;
      await c.acceptCandidate();
      return { bp: T.writeBlueprint(bp), note, cards: bp.sections.map((x) => `${x.name} ${x.bars} 小節 ${x.letter === null ? '留白' : ['A', 'A′', 'A″'][x.letter]} 鼓:${x.who.drums} 主旋律:${x.who.melody} 能量:${x.energy} 接縫:${x.seam}`) };
    }, refs);
    const e1 = await capture(set, 'tapped', { ops: ['構圖觀察簿：在 48 秒裡按了 11 個記號（100 BPM）', ...tapped.cards, `排到共同素材 A / A′ / A″ 時的說明：${tapped.note}`] });
    e1.files.blueprint = write(`${set}/tapped.blueprint.json`, tapped.bp);
    items.push(e1);
    // 2. 收藏這首的構圖: the structure of a built-in layout, collected, then used again on the same seeds
    const collected = await S(async (ids) => {
      const c = window.__collage; const T = window.__collageTest;
      await c.newSongNow('構圖收藏：小小旅程');
      c.layoutCandidate(ids.map((id) => c.library.find((b) => b.id === id)), 'all', ['journey']); c.pickOption(0); await c.acceptCandidate();
      const bp = { ...T.fromSong(c.song), name: '小小旅程的構圖' };
      const original = T.materialize(c.song).notes.length;
      await c.saveBlueprint(bp);
      await c.newSongNow('構圖收藏：再用一次');
      c.bpSeeds = ids;
      c.blueprintCandidate(bp);
      await c.acceptCandidate();
      return { bp: T.writeBlueprint(bp), original, again: T.materialize(c.song).notes.length, cards: bp.sections.map((x) => `${x.name} ${x.bars} 小節 ${x.letter === null ? '留白' : ['A', 'A′', 'A″'][x.letter]}`) };
    }, refs);
    const e2 = await capture(set, 'collected', { ops: ['「小小旅程」構圖 → 收藏這首的構圖 → 新作品裡用它排同樣三段素材', ...collected.cards, `音符數：原本 ${collected.original}，再用一次 ${collected.again}${collected.original === collected.again ? '（這個構圖的擦除都落在半段邊界上，所以完全重現）' : '（構圖只記到「前半／後半」，比這更細的擦除位置不會被重現）'}`] });
    e2.files.blueprint = write(`${set}/collected.blueprint.json`, collected.bp);
    items.push(e2);
    flush(set, items, { note: '構圖觀察簿（P2）。只保存抽象結構（段落長度、用哪段素材、誰在演奏、活躍程度、接縫），沒有任何外部歌曲的音訊、旋律或歌詞。第一首是手按記號做出的構圖；第二首是把一個構圖收藏後再用一次。' });
  }

  // ── long-form 64 / 75 bars (objective stress test, not art) ──
  if (want('long-form')) {
    const set = 'long-form';
    await S(() => window.__collage.setSetting({ portable: true }));
    const items = [];
    for (const target of [64, 75]) {
      const built = await S(async (target) => {
        const c = window.__collage; const T = window.__collageTest;
        await c.newSongNow(`long-form-${target}`);
        c.layoutCandidate(c.library.filter((b) => b.source.tool === 'reference').slice(0, 3), 'all', ['journey']); c.pickOption(0); await c.acceptCandidate();
        c.commit({ ...c.song, transitions: [] }, '拿掉接縫');
        let i = 0;
        const bars = () => c.song.sections.reduce((n, x) => n + x.lengthTicks, 0) / 3840;
        while (bars() + 4 <= target) { c.duplicateSection(c.song.sections[i % 4].id); i++; }
        if (bars() < target) { c.selectSection(c.song.sections[5].id); c.addRest(target - bars()); }
        await c.layerGroove('velvet');
        return { bars: bars(), total: T.songLength(c.song) / 3840 };
      }, target);
      // playback stress: seek late, loop the last section, seek back, stop — no stuck voices
      const play = await S(async () => {
        const c = window.__collage; const P = window.__player; const T = window.__collageTest;
        await c.ensureAudio();
        const total = T.songLength(c.song);
        await c.playSong(total - 3840 * 4);
        await new Promise((r) => setTimeout(r, 1200));
        const late = P.position();
        c.seek(3840 * 10);
        await new Promise((r) => setTimeout(r, 600));
        const back = P.position();
        c.selectSection(c.song.sections.at(-1).id); c.setScope('section'); c.setLoop(true);
        await c.playSong(total - 600);
        await new Promise((r) => setTimeout(r, 900));
        const wrapped = P.position() < total - 600;
        c.stop(); c.setLoop(false); c.setScope('song');
        await new Promise((r) => setTimeout(r, 400));
        return { lateBar: +(late / 3840).toFixed(2), afterSeekBar: +(back / 3840).toFixed(2), loopWrapped: wrapped, voicesAfterStop: P.s ? P.s.voices.length : 0 };
      });
      const e = await capture(set, `long-form-${target}`, { midi: true, ops: [`journey 構圖反覆複製段落到 ${target} 小節${target === 75 ? '（含 3 小節留白，故意非 4 的倍數）' : ''}`, '整首鋪上鼓點 velvet', '播放壓力：從倒數 4 小節播、播放中跳到第 10 小節、最後一段循環過界、停止'] });
      e.built = built; e.playback = play;
      e.expectSeconds = +(built.total * 4 * 60 / e.info.bpm).toFixed(2);
      items.push(e);
    }
    flush(set, items, { match: false, note: '客觀壓力測試，不是藝術成品。檢查：WAV 時長＝全曲＋自然尾音、無削波、無異常長靜音（留白除外）、輸出時間、播放 seek/loop/stop 無殘留聲音。' });
  }
} finally {
  await browser.close();
  server.close();
}

// ── manifests + index ──
const made = Object.values(manifests);
for (const m of made) write(`${m.set}/manifest.json`, JSON.stringify(m, null, 2));
// a partial run keeps the other sets in the index (their files are untouched)
const all = ONLY && existsSync(join(out, 'manifest.json'))
  ? [...JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8')).sets.filter((x) => !manifests[x.set]).map((x) => ({ set: x.set, entries: x.files.map((files) => ({ files })) })), ...made]
  : made;
write('manifest.json', JSON.stringify({ track: 'claude', tool: '04 MUSIC COLLAGE LITE', made: new Date().toISOString(), how: 'scripts/listening-pack.mjs on the built 01 / 02 / 04 (one origin, as deployed)', listened: false, note: 'Objective render and data checks only. Comparison sets are loudness-matched (equal RMS, −1 dBFS peak ceiling); the gain for each file is recorded.', errors, sets: all.map((m) => ({ set: m.set, files: m.entries.map((e) => e.files) })) }, null, 2));
console.log(`\nwrote ${all.length} sets to ${out}; page errors: ${errors.length}`);
for (const m of made) for (const e of m.entries) console.log(`  ${e.name}: ${e.delivered ? `${e.delivered.seconds}s peak ${e.delivered.peakDb} dB rms ${e.delivered.rmsDb} dB gain ${e.gainDb} dB` : ''} ${e.info ? `${e.info.bars} bars` : ''}`);
if (manifests['my-first-composition']) console.log('  first piece duration ok:', manifests['my-first-composition'].durationOk);
