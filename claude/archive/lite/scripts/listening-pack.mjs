// Listening pack: rendered in a real browser with the app's own code.
// Usage: node scripts/listening-pack.mjs <app-url>   → archive/evaluation/lite/listening/
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.argv[2] ?? 'http://localhost:5230/';
const root = dirname(fileURLToPath(import.meta.url));
const out = resolve(root, '../../evaluation/lite/listening');
const notes = existsSync(join(out, 'NOTES.md')) ? readFileSync(join(out, 'NOTES.md')) : null; // hand-written, kept
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
if (notes) writeFileSync(join(out, 'NOTES.md'), notes);

const b = await chromium.launch({ channel: 'chrome' });
const page = await b.newPage();
page.on('pageerror', (e) => console.log('ERR', String(e)));
await page.goto(url);
await page.waitForFunction(() => window.__lite?.exportFile);
await page.evaluate(() => {
  const L = window.__lite;
  const STEPS = L.STEPS;
  /** A work with the given material for every step (ids like 'j-h1'), never saved. */
  window.__mk = (gid, seed, ids, name) => {
    const w = L.createWork(gid, seed, 'wizard', `pack-${name}`);
    w.name = name;
    STEPS.forEach((s, i) => {
      L.ensureDeck(w, s);
      const c = L.makeCandidate(w, s, ids[i], 0);
      w.decks[s].shown[0] = c;
      L.choose(w, s, c.id);
    });
    L.refreshScore(w);
    w.status = 'done';
    return w;
  };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const statsOf = (chs) => { let pk = 0, sum = 0, n = 0; for (const d of chs) for (const v of d) { const a = Math.abs(v); if (a > pk) pk = a; sum += v * v; n++; } return { peak: +pk.toFixed(4), rms: +Math.sqrt(sum / n).toFixed(4) }; };
  /** Raw mix and a loudness-matched copy (same rule as the card previews: RMS → 0.11, at most ±6 dB, peak ≤ 0.95). */
  window.__wav = async (score, matched) => {
    const buf = await L.renderScore(score);
    let chs = [buf.getChannelData(0), buf.getChannelData(1)];
    const raw = statsOf(chs);
    let gain = 1;
    if (matched) {
      gain = Math.min(2, Math.max(0.5, 0.11 / Math.max(1e-6, raw.rms)));
      if (raw.peak * gain > 0.95) gain = 0.95 / raw.peak;
      chs = chs.map((d) => d.map((v) => v * gain));
    }
    return { b64: b64(L.encodeWav(chs, buf.sampleRate)), seconds: +buf.duration.toFixed(2), ...statsOf(chs), gain: +gain.toFixed(3), prePeak: +L.renderInfo(buf).prePeak.toFixed(4) };
  };
  window.__file = async (w, kind) => { const f = await L.exportFile(w, kind); return { name: f.name, b64: b64(new Uint8Array(await f.blob.arrayBuffer())) }; };
  window.__names = (w) => STEPS.map((s) => { const m = L.materials(L.GENRES[w.genre], s).find((x) => x.id === w.picks[s].materialId); return `${m.id} ${m.name}`; });
});

const manifest = {};
const save = (set, name, b64) => { mkdirSync(join(out, set), { recursive: true }); writeFileSync(join(out, set, name), Buffer.from(b64, 'base64')); };
const add = (set, entry) => { (manifest[set] ??= []).push(entry); };

async function fullWork(set, gid, seed, ids, name, withFiles) {
  const info = await page.evaluate(async ({ gid, seed, ids, name, withFiles }) => {
    const w = window.__mk(gid, seed, ids, name);
    const wav = await window.__wav(w.score, false);
    const files = [];
    if (withFiles) for (const k of ['backup', 'melodyA', 'melodyB', 'harmony', 'rhythm', 'collage']) files.push(await window.__file(w, k));
    return { wav, files, picks: window.__names(w), key: w.key, tempo: w.score.tempo, sections: w.score.sections.map((s) => s.label), work: w };
  }, { gid, seed, ids, name, withFiles });
  save(set, `${name}.wav`, info.wav.b64);
  for (const f of info.files) save(set, f.name, f.b64);
  add(set, { file: `${name}.wav`, mix: 'raw (no loudness matching)', genre: gid, seed, picks: info.picks, tempo: info.tempo, sections: info.sections, seconds: info.wav.seconds, peak: info.wav.peak, rms: info.wav.rms, files: info.files.map((f) => f.name) });
  return info.work;
}

async function clip(set, gid, seed, ids, step, overrideId, name) {
  for (const matched of [false, true]) {
    const r = await page.evaluate(async ({ gid, seed, ids, step, overrideId, matched }) => {
      const L = window.__lite;
      const w = window.__mk(gid, seed, ids, 'clip');
      L.ensureDeck(w, step);
      const c = L.makeCandidate(w, step, overrideId, 0);
      const pv = L.previewScore(w, step, c);
      const wav = await window.__wav(pv.score, matched);
      const m = L.materials(L.GENRES[gid], step).find((x) => x.id === overrideId);
      return { wav, label: `${m.id} ${m.name}`, desc: m.desc, context: window.__names(w) };
    }, { gid, seed, ids, step, overrideId, matched });
    const file = `${name}${matched ? '.matched' : '.raw'}.wav`;
    save(set, file, r.wav.b64);
    add(set, { file, mix: matched ? `loudness-matched (gain ×${r.wav.gain})` : 'raw (no loudness matching)', step, material: r.label, desc: r.desc, fixedContext: r.context, seconds: r.wav.seconds, peak: r.wav.peak, rms: r.wav.rms });
  }
}

const J = ['j-h1', 'j-r1', 'j-m1', 'j-d1', 'j-a1', 'j-e1'];
const F = ['f-h1', 'f-r1', 'f-m1', 'f-d1', 'f-a1', 'f-e1'];
const I = ['i-h1', 'i-r1', 'i-m1', 'i-d1', 'i-a1', 'i-e1'];

// 1. whole pieces, one per scene + three different 音樂祭 paths (with every export file)
const packWorks = { jazz: [], fest: [], isekai: [] };
packWorks.jazz.push(await fullWork('01-paths', 'jazz', 11, J, 'jazz-path', true));
packWorks.isekai.push(await fullWork('01-paths', 'isekai', 13, I, 'isekai-path', true));
packWorks.fest.push(await fullWork('01-paths', 'fest', 21, F, 'fest-path-1', true));
packWorks.fest.push(await fullWork('01-paths', 'fest', 22, ['f-h5', 'f-r4', 'f-m5', 'f-d3', 'f-a3', 'f-e5'], 'fest-path-2', true));
packWorks.fest.push(await fullWork('01-paths', 'fest', 23, ['f-h8', 'f-r3', 'f-m8', 'f-d7', 'f-a7', 'f-e8'], 'fest-path-3', true));
console.log('paths done');

// 2. one accompaniment, several main melodies (4-bar loops)
for (const m of ['f-m1', 'f-m4', 'f-m7']) await clip('02-one-accompaniment-melodies', 'fest', 21, F, 'melodyA', m, `fest-h1-${m}`);
for (const m of ['j-m2', 'j-m5', 'j-m8']) await clip('02-one-accompaniment-melodies', 'jazz', 11, J, 'melodyA', m, `jazz-h1-${m}`);
console.log('melodies done');

// 3. the main melody alone vs. different second melodies (A's last bar + B)
await clip('03-original-vs-B', 'isekai', 13, I, 'melodyA', 'i-m1', 'isekai-A-only');
for (const d of ['i-d1', 'i-d4', 'i-d7']) await clip('03-original-vs-B', 'isekai', 13, I, 'melodyB', d, `isekai-B-${d}`);
console.log('B done');

// 4. different arrangements of the same material (whole pieces)
for (const a of ['i-a1', 'i-a4', 'i-a7']) packWorks.isekai.push(await fullWork('04-arrangements', 'isekai', 13, [...I.slice(0, 4), a, 'i-e1'], `isekai-${a}`, false));
// 5. all nine endings of one piece (the last six bars)
for (let k = 1; k <= 9; k++) await clip('05-endings', 'jazz', 11, J, 'ending', `j-e${k}`, `jazz-j-e${k}`);
console.log('arrangements and endings done');

// per-scene backups (open them in CLAUDE LITE → 我的作品 → 匯入備份)
for (const [gid, ws] of Object.entries(packWorks)) {
  const text = await page.evaluate((ws) => window.__lite.makeLiteBackup(ws, 'CLAUDE LITE listening pack'), ws);
  mkdirSync(join(out, '00-backups'), { recursive: true });
  writeFileSync(join(out, '00-backups', `${gid}.lite-backup.json`), text);
  add('00-backups', { file: `${gid}.lite-backup.json`, works: ws.map((w) => w.name) });
}
const build = await page.evaluate(() => window.__lite.build);
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ build, createdAt: new Date().toISOString(), note: 'Rendered by the app in Chrome. No human listening test has been done.', sets: manifest }, null, 2));
await b.close();
console.log('wrote', out);
