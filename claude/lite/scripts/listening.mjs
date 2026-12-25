// Writes the fixed listening pack to ../evaluation/lite/listening: same choices every time, rendered by the real engine in Chrome.
// --new writes only the cards added after the first nine, to ../evaluation/lite/listening-new.
// Whole pieces are the original mix. Short comparisons are matched in loudness by gain alone. node scripts/listening.mjs
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), NEW = process.argv.includes('--new'), OUT = resolve(root, `../evaluation/lite/listening${NEW ? '-new' : ''}`), alias = { '@core': `${root}../01-melody-paint/src`, '@song': `${root}../04-music-collage/src` };
const t0 = Date.now(), tmp = mkdtempSync(join(tmpdir(), 'lite-listening-')), base = { bundle: true, alias, nodePaths: [join(root, 'node_modules')], logLevel: 'error' };
await esbuild.build({ ...base, stdin: { contents: `export * from './src/export/exports'; export { newPiece, choose, choiceOf, keyOf, pool, preview, songOf, ENGINE } from './src/state/piece'; export { basic } from './src/music/render'; export { LIB, SCENES, SCENE_NAMES, matOf } from './src/music/lib'; export { NAMES } from './src/music/theory'; export { STEPS } from './src/music/types'; export { decodeWav } from '@core/storage/wav';`, resolveDir: root, loader: 'ts' }, format: 'esm', platform: 'node', outfile: join(tmp, 'lite.mjs') });
const L = await import(pathToFileURL(join(tmp, 'lite.mjs')).href);
const page = (await esbuild.build({ ...base, write: false, format: 'iife', stdin: { resolveDir: root, loader: 'ts', contents: `
import { renderPlan } from '@song/audio/player'; import { materialize } from '@song/model/materialize'; import { encodeWav } from '@core/storage/wav';
// integrated loudness after ITU-R BS.1770: K-weighting, 400 ms blocks, −70 and −10 gates
async function lufs(b) { const c = new OfflineAudioContext(2, b.length, b.sampleRate), s = c.createBufferSource(), a = c.createBiquadFilter(), h = c.createBiquadFilter(); s.buffer = b; a.type = 'highshelf'; a.frequency.value = 1682; a.gain.value = 4; h.type = 'highpass'; h.frequency.value = 38; h.Q.value = -6; s.connect(a).connect(h).connect(c.destination); s.start(); const o = await c.startRendering(), x = [o.getChannelData(0), o.getChannelData(1)], n = Math.round(b.sampleRate * 0.4), e = [];
  for (let i = 0; i + n <= b.length; i += n >> 2) { let q = 0; for (const d of x) for (let k = i; k < i + n; k++) q += d[k] * d[k]; e.push(q / n); } const db = (v) => -0.691 + 10 * Math.log10(v), mean = (v) => v.reduce((p, q) => p + q, 0) / v.length, one = e.filter((v) => db(v) > -70); if (!one.length) return -99; const gate = db(mean(one)) - 10; return db(mean(one.filter((v) => db(v) > gate))); }
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
window.one = async (s) => { const b = await renderPlan(materialize(s, { forExport: true })), ch = [b.getChannelData(0), b.getChannelData(1)]; let peak = 0; for (const c of ch) for (const v of c) peak = Math.max(peak, Math.abs(v)); (window.done ??= []).push({ ch, peak, l: await lufs(b), sr: b.sampleRate }); };
window.finish = (match) => { const r = window.done; window.done = [];
  const target = Math.min(-17, ...r.map((x) => x.l + 20 * Math.log10(0.89 / x.peak)));
  return r.map((x) => { const g = match ? 10 ** ((target - x.l) / 20) : 1; if (match) { for (const c of x.ch) for (let i = 0; i < c.length; i++) c[i] *= g; let end = x.ch[0].length; while (end > 0 && x.ch.every((c) => Math.abs(c[end - 1]) < 5e-4)) end--; x.ch = x.ch.map((c) => c.subarray(0, end)); } return { wav: b64(encodeWav(x.ch, x.sr)), gainDb: +(20 * Math.log10(g)).toFixed(2), lufs: +(x.l + 20 * Math.log10(g)).toFixed(1) }; }); };` } })).outputFiles[0].text;

// ── what goes in ──
/** Choices by place in the library; the ids and names are written to the manifest. */
const ROUTES = {
  bistro: [{ name: '兩拍與刷子', at: [0, 1, 0, 0, 0, 0] }, { name: '直拍 Bossa', at: [2, 0, 5, 4, 4, 3] }],
  fest: [{ name: '第一條路', at: [0, 0, 0, 0, 0, 0] }, { name: '第二條路', at: [3, 2, 4, 3, 3, 1] }, { name: '第三條路', at: [6, 4, 7, 6, 6, 6] }],
  isekai: [{ name: '出發', at: [0, 0, 0, 0, 0, 0] }, { name: '夜裡', at: [4, 3, 5, 4, 4, 1] }],
};
const STEP = { comp: '伴奏', rhythm: '節奏', melody: '主旋律', second: '第二段旋律', form: '整首安排', ending: '結尾' }, WHEN = Date.UTC(2026, 11, 25);
const build = (scene, r, i) => { let p = { ...L.newPiece(scene, 1000 + i), id: `listen-${scene}-${i + 1}`, title: `${L.SCENE_NAMES[scene]}・${r.name}`, createdAt: WHEN, updatedAt: WHEN, shift: 0 }; L.STEPS.forEach((s, k) => { const all = L.pool(p, s); p = L.choose(p, s, all[r.at[k] % all.length].id, 'keep'); }); return { ...p, updatedAt: WHEN }; };
const choices = (p, x = {}) => Object.fromEntries(L.STEPS.map((s) => { const id = x[s] ?? p.picks[s], m = L.matOf(p.scene, s, id); return [s, { id, name: m.name, desc: m.desc }]; }));
const keyName = (k) => `${L.NAMES[k.root]} ${k.scale.includes(3) ? '小調' : '大調'}`;
const jobs = [];
const facts = (p, v, x) => ({ scene: p.scene, sceneName: L.SCENE_NAMES[p.scene], pieceId: p.id, engine: p.engine, seed: p.seed, tempoBpm: v.bpm, key: keyName(v.key), bars: v.music.length ? L.songOf({ ...p, ...v }, v.music).sections.reduce((m, s) => m + s.lengthTicks, 0) / 3840 : 0, choices: choices(p, x) });
const pieces = [];
for (const scene of NEW ? [] : L.SCENES) {
  const ps = ROUTES[scene].map((r, i) => build(scene, r, i)), p = ps[0], n = (s) => L.pool(p, s), song = (v, t) => L.songOf({ ...p, ...v, title: t }, v.music);
  ps.forEach((q, i) => { const v = { music: q.music, bpm: q.bpm, key: q.key }, others = ps.length > 2 ? '三條路從伴奏到結尾都不同。' : ''; pieces.push(q); jobs.push({ set: scene === 'fest' ? '音樂祭的三條路' : '完整作品', match: false, items: [{ file: `${scene}/full-${i + 1}`, title: q.title, song: L.projectSong(q), facts: facts(q, v), listen: `${others}聽開場、主題、變化和結尾分不分得清楚；主旋律有沒有被伴奏蓋住；有沒有刺耳或打架的音。`, piece: q }] }); });
  const compare = (set, dir, step, at, listen) => jobs.push({ set, match: true, items: at.map((k, i) => { const m = n(step)[k % n(step).length], v = L.preview(p, step, m.id); return { file: `${scene}/${dir}-${i + 1}`, title: m.name, song: song(v, m.name), facts: facts(p, v, { [step]: m.id }), changed: step, listen: `${m.desc}。${listen}` }; }) });
  compare('同一伴奏，不同主旋律', 'melody', 'melody', [0, 2, 4], '伴奏和鼓完全相同，只比旋律：哪一句記得住，長音穩不穩。');
  const v = L.preview(p, 'melody', p.picks.melody), s2 = n('second');
  jobs.push({ set: '主旋律與第二段旋律', match: true, items: [{ file: `${scene}/ab-1-first`, title: '主旋律', song: song(v, '主旋律'), facts: facts(p, v), listen: '先聽這一段，再聽第二段。' }, ...[0].map((k, i) => { const m = s2[k], w = L.preview(p, 'second', m.id); return { file: `${scene}/ab-${i + 2}-second`, title: `第二段旋律：${m.name}`, song: song(w, m.name), facts: facts(p, w, { second: m.id }), changed: 'second', listen: `第 1 小節是主旋律的最後一小節，之後是第二段。${m.desc}。聽兩段接得順不順，像不像同一首。` }; })] });
  compare('同一作品，不同安排', 'form', 'form', [0, 3, 6], '每個檔案是四個代表位置各兩小節：開頭、最滿、最空、結尾前。聽編制的差別。');
  compare('同一作品，不同結尾', 'ending', 'ending', scene === 'fest' ? [0, 4, 6] : [0, 3, 5], '前兩小節相同，之後是結尾。聽有沒有結束的感覺，尾音會不會太長或太短。');
}

/** Each new accompaniment with a fitting rhythm and the scene's first melody; each new melody over the usual and over a new accompaniment; one whole song a scene. */
const FIT = { bistro: { rhythm: ['samba', 'bolero', 'straightbrush', 'quiet', 'conga'], full: 1 }, fest: { rhythm: ['eight', 'half', 'push'], full: 0 }, isekai: { rhythm: ['half', 'march', 'folk'], full: 1 } };
if (NEW) for (const scene of L.SCENES) {
  const lib = L.LIB[scene], pre = lib.rhythm[0].id.slice(0, 5), comps = lib.comp.slice(9), tunes = lib.melody.slice(9), usual = build(scene, { name: '', at: [0, 0, 0, 0, 0, 0] }, 0);
  const with_ = (x, title) => ['comp', 'rhythm', 'melody'].reduce((p, s) => (x[s] ? L.choose(p, s, x[s], 'keep') : p), { ...usual, title });
  const one = (p, on) => { const c = L.choiceOf(p), v = { music: on.map((o) => L.basic(c, o, o)), bpm: c.comp.bpm, key: L.keyOf(c) }; return { v, song: L.songOf({ ...p, ...v }, v.music) }; };
  const k = FIT[scene].full, q = { ...with_({ comp: comps[k].id, rhythm: pre + FIT[scene].rhythm[k], melody: tunes[k].id }, `${L.SCENE_NAMES[scene]}・${comps[k].name}`), updatedAt: WHEN };
  jobs.push({ set: '新素材的整首', match: false, items: [{ file: `${scene}/full-1`, title: q.title, song: L.projectSong(q), facts: facts(q, { music: q.music, bpm: q.bpm, key: q.key }), listen: '整首會不會太慢或太空；段落分不分得清楚；主旋律有沒有被蓋住。', piece: q }] });
  jobs.push({ set: '新伴奏', match: true, items: comps.map((m, i) => { const p = with_({ comp: m.id, rhythm: pre + FIT[scene].rhythm[i] }, m.name), { v, song } = one(p, ['A', 'B']); return { file: `${scene}/comp-${i + 1}-${m.id.slice(5)}`, title: m.name, song, facts: facts(p, v), changed: 'comp', listen: `${m.desc}。前四小節配主旋律，後四小節配第二段。聽律動穩不穩、和弦順不順。` }; }) });
  jobs.push({ set: '新主旋律', match: true, items: tunes.flatMap((m, i) => [[null, 'a'], [i, 'b']].map(([n, x]) => { const p = with_({ ...(n === null ? {} : { comp: comps[n].id, rhythm: pre + FIT[scene].rhythm[n] }), melody: m.id }, m.name), { v, song } = one(p, ['A']); return { file: `${scene}/melody-${i + 1}${x}-${m.id.slice(5)}`, title: `${m.name}（配「${L.matOf(scene, 'comp', p.picks.comp).name}」）`, song, facts: facts(p, v), changed: 'melody', listen: `${m.desc}。聽這一句記不記得住，和伴奏合不合。` }; })) });
}

// ── render, write, read back ──
const old = join(OUT, 'manifest.json');
if (existsSync(old)) try { for (const f of JSON.parse(readFileSync(old, 'utf8')).files) for (const x of [f.file, ...Object.values(f.also ?? {})]) if (/^[a-z]+\/[\w.-]+$/.test(x)) rmSync(join(OUT, x), { force: true }); } catch { /* an unreadable old list: files are written over */ }
for (const s of L.SCENES) mkdirSync(join(OUT, s), { recursive: true });
const srv = createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html>')); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ channel: 'chrome' }), files = new Map(), queue = jobs.map((j, i) => [i, j]).sort((x, y) => Number(x[1].match) - Number(y[1].match)); let bad = 0, bytes = 0;
const put = (f, d) => { writeFileSync(join(OUT, f), d); bytes += statSync(join(OUT, f)).size; };
const work = async () => {
  const p = await (await b.newContext()).newPage(); p.on('pageerror', (e) => { bad++; console.error('FAIL page', e.message); }); await p.goto(`http://127.0.0.1:${srv.address().port}/`); 
  for (let q; (q = queue.shift()); ) {
    const [i, j] = q, got = [];
    // a fresh copy of the engine for every file: its drum noise runs on a page-wide counter, and a comparison must share the same drums
    for (const x of j.items) { await p.addScriptTag({ content: page }); await p.evaluate((s) => window.one(s), x.song); }
    got.push(...await p.evaluate((m) => window.finish(m), j.match));
    files.set(i, j.items.map((x, k) => {
      const name = `${x.file}.wav`; put(name, Buffer.from(got[k].wav, 'base64'));
      const back = L.decodeWav(new Uint8Array(readFileSync(join(OUT, name)))), want = (x.facts.bars * 240) / x.facts.tempoBpm, also = {};
      if (x.piece) for (const [kind, f, ext] of [['backup', L.exportBackup(x.piece), '.claude-lite.json'], ['cover', L.exportCover(x.piece), '.cover.svg'], ['melody', L.exportMelody(x.piece), '.melody.wild.json'], ['second', L.exportSecond(x.piece), '.second.wild.json'], ['harmony', L.exportHarmony(x.piece), '.harmony.wild.json'], ['rhythm', L.exportRhythm(x.piece), '.wild-rhythm.json'], ['project04', L.exportCollage(x.piece), '.collage.json']]) { also[kind] = `${x.file}${ext}`; put(also[kind], f.text); }
      const ok = back.sampleRate === 44100 && back.channels === 2 && back.peak > 0.05 && back.peak < 0.999 && back.seconds >= want - (j.match ? 1 : 0.01) && back.seconds <= want + 6.1 && got[k].lufs > -40 && (!x.piece || L.readLiteBackup(readFileSync(join(OUT, also.backup), 'utf8')).ok);
      if (!ok) { bad++; console.log('FAIL', name, JSON.stringify({ want, seconds: back.seconds, peak: back.peak, lufs: got[k].lufs })); }
      return { file: name, set: j.set, title: x.title, mix: j.match ? 'matched' : 'original', mixNote: j.match ? '試聽版：同一組調到相近響度，只調增益，沒有限幅；結尾低於 −66 dB 的靜音已剪掉' : '原始混音，和下載的音檔相同；鼓聲裡的雜訊每次輸出不會完全一樣', gainDb: got[k].gainDb, ...x.facts, ...(x.changed ? { changed: x.changed } : {}), seconds: +back.seconds.toFixed(2), musicSeconds: +want.toFixed(2), peak: +back.peak.toFixed(3), loudnessLufs: got[k].lufs, listenFor: x.listen, ...(x.piece ? { also } : {}) };
    }));
  }
};
await Promise.all([1, 2, 3, 4, 5, 6].map(work)); await b.close(); srv.close(); rmSync(tmp, { recursive: true, force: true });
const list = [...files].sort(([x], [y]) => x - y).flatMap(([, f]) => f);
writeFileSync(old, `${JSON.stringify({ app: 'WILD COMPOSER CLAUDE LITE', engine: L.ENGINE, made: new Date().toISOString().slice(0, 10), listened: false, note: '長度、峰值和響度都是從寫出的檔案量的。還沒有人聽過，沒有任何好不好聽的結論。', files: list }, null, 1)}\n`);
const mm = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
writeFileSync(join(OUT, 'README.md'), `# CLAUDE LITE 聽測包${NEW ? '：新素材' : ''}

**這些檔案還沒有人聽過。** 目前只檢查過長度、峰值、響度和檔案能不能打開，沒有任何關於好不好聽的結論。

- 引擎：${L.ENGINE}
- 檔案：${list.length} 個 WAV，44.1 kHz、16-bit、立體聲
- \`manifest.json\` 有每個檔案的選擇、素材代號、速度、調、長度、峰值和聆聽重點
- 音色都是合成的，不是樂器錄音

## 兩種混音

- **原始混音**：\`full-*\`。和在 LITE 下載的音檔是同一個混音，沒有調過音量。鼓聲裡的雜訊每次輸出不會完全一樣，拍點和力度相同。
- **響度相近的試聽版**：其他檔案。同一組調到相近的響度，避免比較大聲的聽起來比較好。只調增益，沒有限幅或壓縮。結尾低於 −66 dB 的靜音已剪掉。調了多少寫在 \`gainDb\`。

## 怎麼聽

${NEW ? '1. 先聽 \`comp-*\`：每種新伴奏八小節，配合適的節奏和該場景的第一種主旋律。\n2. 再聽 \`melody-*\`：a 配平常的伴奏，b 配新伴奏。最後聽 \`full-1\`。' : '1. 先聽每個場景的完整作品。\n2. 再聽比較組。同一組只有一個步驟不同，其他選擇都一樣。'}
3. 用同一副耳機或喇叭，音量固定。記下檔名、時間和聽到的問題。

## 完整作品附的檔案

同檔名：\`.claude-lite.json\` 是 LITE 備份，\`.cover.svg\` 是封面，\`.melody.wild.json\`、\`.second.wild.json\` 給 01 和 05，\`.harmony.wild.json\` 給 02，\`.wild-rhythm.json\` 給 03，\`.collage.json\` 給 04。

## 檔案

${L.SCENES.map((s) => `### ${L.SCENE_NAMES[s]}\n\n| 檔案 | 內容 | 混音 | 速度 | 調 | 長度 |\n|---|---|---|---|---|---|\n${list.filter((f) => f.scene === s).map((f) => `| \`${f.file}\` | ${f.set}：${f.title} | ${f.mix === 'matched' ? '試聽版' : '原始'} | ${f.tempoBpm} | ${f.key} | ${mm(f.seconds)} |`).join('\n')}`).join('\n\n')}

## 重做

在 \`lite\` 資料夾執行 \`node scripts/listening.mjs${NEW ? ' --new' : ''}\`。選擇是固定的；素材或引擎改過之後，聲音會跟著改。
`);
console.log(`${list.length - bad} PASS, ${bad} FAIL, ${(bytes / 1048576).toFixed(0)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s → ${OUT}`);
process.exit(bad ? 1 : 0);
