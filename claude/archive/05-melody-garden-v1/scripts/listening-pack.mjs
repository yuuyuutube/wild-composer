/**
 * §18.2 listening pack for 05 MELODY GARDEN (Claude track). Runs in a real browser against the app
 * (dev server on :5220, or GARDEN_URL) through the same store calls the UI uses, and writes
 * ../evaluation/05-melody-garden-v1/listening/<set>/… with a manifest per set and an index.
 *
 *   npm run dev   (in another terminal)   then   node scripts/listening-pack.mjs
 *
 * Honest limits: nothing here was LISTENED to. Every number is an objective render / data check
 * (duration, peak, RMS, note counts). Files are not loudness-normalised; each WAV's RMS / peak is
 * recorded so a listener can compensate. Gym examples are programmatic demonstrations (seeded), not
 * anyone's own creative work.
 */
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/05-melody-garden-v1/listening');
const URL = process.env.GARDEN_URL ?? 'http://localhost:5220/';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const wavStats = (buf) => {
  const sr = buf.readUInt32LE(24); const data = buf.readUInt32LE(40); const n = data / 2;
  let peak = 0; let sum = 0;
  for (let i = 0; i < n; i++) { const v = Math.abs(buf.readInt16LE(44 + i * 2)) / 32768; if (v > peak) peak = v; sum += v * v; }
  return { seconds: +(n / 2 / sr).toFixed(3), peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(2), rmsDb: +(20 * Math.log10(Math.sqrt(sum / n) || 1e-9)).toFixed(2) };
};

const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(URL);
await p.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase('wild-composer-claude-05'); q.onsuccess = q.onerror = q.onblocked = () => r(0); }));
await p.reload();
await p.waitForFunction(() => window.__gardenTest?.garden?.ready);
const refText = readFileSync(join(root, 'fixtures/garden-seed-reference.wild.json'), 'utf8');
const wrfText = readFileSync(join(root, 'fixtures/rhythm-reference.wild-rhythm.json'), 'utf8');

const result = await p.evaluate(async ({ refText, wrfText }) => {
  const T = window.__gardenTest;
  const s = T.garden;
  const files = [];
  const sets = {};
  const b64 = async (blob) => { const a = new Uint8Array(await blob.arrayBuffer()); let x = ''; for (let i = 0; i < a.length; i += 0x8000) x += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(x); };
  const add = async (set, name, blob, info = {}) => { files.push({ path: `${set}/${name}`, data: await b64(blob) }); (sets[set] ??= []).push({ file: name, ...info }); };
  const describe = (r) => ({ notes: r.mel.notes.length, bars: r.mel.lengthTicks / 3840, op: r.op.label, origin: r.origin, changed: r.summary?.changed ?? [] });
  const both = async (set, base, rev, withWorld, info = {}) => {
    const w = await s.exportWav({ kind: 'rev', id: rev.id }, withWorld);
    const m = s.exportRevisionWmf(rev.id, withWorld);
    if (w) await add(set, `${base}.wav`, w.blob, { ...describe(rev), world: withWorld ? s.env?.name ?? null : null, ...info });
    if (m) await add(set, `${base}.wild.json`, m.blob, { ...describe(rev), world: withWorld ? s.env?.name ?? null : null });
  };
  s.setSetting({ portable: true, withWorld: true });
  const keepFirst = (batch, name) => { const c = batch?.candidates?.[0]; return c ? s.keep(c.id, name) : null; };

  // the fixture as the reference seed
  const ref = T.parseWild(refText).project;
  s.pendingImport = { project: ref, kind: 'wmf', fileName: 'garden-seed-reference.wild.json' };
  s.confirmImport({ melodyTrack: ref.tracks[0].id, useWorld: false });
  const seed = s.current;
  s.setTempo(100);

  // 01 reference
  await both('01-reference', 'reference', seed, false, { note: '§18.1 garden-seed-reference, portable patch, 100 BPM' });

  // 02 variants: six directions, same timbre, no backing
  const DIRS = ['sing', 'dance', 'higher', 'suspense', 'retell', 'ending'];
  await both('02-variants', '00-parent', seed, false);
  let k = 1;
  for (const d of DIRS) {
    s.select(seed.id); s.dirs = [d]; s.amp = 'cousin';
    const r = keepFirst(s.evolve(1000 + k), `變奏-${d}`);
    if (r) await both('02-variants', `${String(k).padStart(2, '0')}-${d}`, r, false, { direction: d });
    k++;
  }
  s.dirs = [];

  // 03 growth: 2 → 4 → 6 → 8 bars (answer, restate, conclude), then a 16-bar journey draft
  s.select(seed.id);
  const g4 = keepFirst(s.grow('answer', 7680, { seed: 21 }), '生長-回答');
  s.select(g4.id);
  const g6 = keepFirst(s.grow('restate', 7680, { seed: 22 }), '生長-換句話說');
  s.select(g6.id);
  const g8 = keepFirst(s.grow('conclude', 7680, { seed: 23 }), '生長-說完了');
  await both('03-growth', '00-seed-2bars', seed, false);
  await both('03-growth', '01-4bars-answer', g4, false);
  await both('03-growth', '02-6bars-restate', g6, false);
  await both('03-growth', '03-8bars-conclude', g8, false);
  // 8 → 16: a contrasting B (突然轉折, 4 bars), the opening motif comes back (回到從前, 2 bars), and it ends (說完了, 2 bars)
  s.select(g8.id);
  const g12 = keepFirst(s.grow('turn', 15360, { seed: 24 }), '生長-轉折');
  s.select(g12.id);
  const g14 = keepFirst(s.grow('recall', 7680, { seed: 25 }), '生長-回到從前');
  s.select(g14.id);
  const g16 = keepFirst(s.grow('conclude', 7680, { seed: 26 }), '生長-16 小節');
  s.draft(16, { statement: g16.id, answer: null, contrast: null, close: null });
  const j16 = s.journeyToRevision();
  if (j16) await both('03-growth', '04-16bars-journey', j16, false, { note: '16 小節：8 小節（問、答、換句話說、說完了）+ 突然轉折 4 小節 + 回到開頭的動機 2 小節 + 說完了 2 小節（A A′ B A″）' });

  // 04 crossbreed
  const A = s.plantSeed(T.SEEDS.find((x) => x.id === 's-lantern-walk'));
  const B = s.plantSeed(T.SEEDS.find((x) => x.id === 's-doorway'));
  await both('04-crossbreed', 'A-lantern-walk', A, false);
  await both('04-crossbreed', 'B-doorway', B, false);
  for (const [i, m] of ['rhythm', 'headtail', 'qa'].entries()) {
    s.select(A.id);
    const r = keepFirst(s.cross(B.id, m), `雜交-${m}`);
    if (r) await both('04-crossbreed', `${i + 1}-${m}`, r, false, { method: m, keepsRhythmOf: m === 'rhythm' ? 'A' : null });
  }

  // 05 environment: background only, then actual growth under each world
  for (const env of ['bright', 'sea', 'city']) {
    s.select(seed.id);
    s.useWorld(env);
    s.setTempo(100);
    await both('05-environment', `${env}-background-only`, seed, true, { note: '同一顆種子，只換背景（音符不變）' });
    const r = keepFirst(s.grow('answer', 7680, { seed: 31 }), `環境-${env}`);
    if (r) await both('05-environment', `${env}-grown`, r, true, { note: '在這個世界裡實際生長的下一句' });
  }
  s.useWorld(null);

  // 06 wild gym (programmatic demonstrations, seeded)
  const sp = s.space(null);
  const three = T.gym.threeNotes(sp, 7);
  const rhythmSrc = T.seedMel(T.SEEDS.find((x) => x.id === 's-hopscotch'));
  const threeMel = T.gym.rhythmKeepPitchesNew({ ...rhythmSrc, lengthTicks: 7680, notes: [...rhythmSrc.notes, ...rhythmSrc.notes.map((n) => ({ ...n, id: n.id + 'b', startTick: n.startTick + 3840 }))] }, three, 7);
  const g1 = s.keepGameResult(threeMel, '三個音的宇宙（程式示範）', '三個音的宇宙');
  if (g1) await both('06-wild-gym', '1-three-note-universe', g1, false, { source: 'programmatic', pitches: three });
  const gap = T.gym.seedGap(T.SEEDS.find((x) => x.id === 's-letter'), 3);
  const fill = { ...gap.given, notes: [...gap.given.notes, T.mel.mkNote(gap.a, Math.max(120, gap.b - gap.a), 69, 0.7)] };
  const g2 = s.keepGameResult(fill, '半成品花園（程式示範：缺口放一個長音）', '半成品花園');
  if (g2) await both('06-wild-gym', '2-unfinished-garden', g2, false, { source: 'programmatic', gap: [gap.a, gap.b] });
  const chain = T.gym.chainAnswers(seed.mel, s.space(seed.mel, 11520), 5, { bars: 1 });
  const g3 = chain[0] ? s.keepGameResult(chain[0], '旋律接龍（程式示範）', '旋律接龍', [seed.id]) : null;
  if (g3) await both('06-wild-gym', '3-melody-chain', g3, false, { source: 'programmatic' });

  // 07 integration: 05 melody + 02-style harmony world + 03 drums (shared WRF fixture)
  s.select(g8.id);
  s.useWorld('bright');
  const wrf = T.parseWrf(wrfText);
  if (wrf.ok) s.addWorldFromWrf(wrf.doc, 'rhythm-reference.wild-rhythm.json');
  s.setTempo(100);
  await both('07-integration', 'melody-harmony-drums', g8, true, { note: '05 的 8 小節旋律 + 明亮溫室（02 和聲卡）+ 03 共同節奏 fixture' });
  const rf = s.exportRhythm(g8.id);
  if (rf) await add('07-integration', 'melody-rhythm.wild-rhythm.json', rf.blob, { note: '旋律的起音給 03' });
  const wf = s.exportWorldRhythm();
  if (wf) await add('07-integration', 'world-drums.wild-rhythm.json', wf.blob, { note: '世界裡的鼓（原 WRF，原樣）' });

  // 08 artistic: three developments with the rich timbres
  s.setSetting({ portable: false });
  const art = [['s-long-breath', 'sea', 'calm'], ['s-street-corner', 'forest', 'answer'], ['s-glide', 'zerog', 'continue']];
  for (const [i, [id, env, dir]] of art.entries()) {
    s.useWorld(env);
    const r0 = s.plantSeed(T.SEEDS.find((x) => x.id === id));
    s.select(r0.id);
    s.dirs = ['sing']; s.amp = 'sister';
    const v = keepFirst(s.evolve(400 + i), '藝術-變奏') ?? r0;
    s.dirs = [];
    s.select(v.id);
    const gr = keepFirst(s.grow(dir, v.mel.lengthTicks, { seed: 500 + i }), '藝術-生長') ?? v;
    s.select(gr.id);
    const end = keepFirst(s.grow('conclude', 7680, { seed: 600 + i }), `藝術-${id}`) ?? gr;
    await both('08-artistic', `${i + 1}-${id}-${env}`, end, true, { seed: id, world: env, path: `sing 變奏 → ${dir} → conclude` });
  }
  s.useWorld(null);

  const bk = s.backup();
  await add('07-integration', 'garden-backup.wild-garden.json', bk.blob, { note: '整座花園的備份（含全部 lineage 與世界）' });
  return { files, sets };
}, { refText, wrfText });

const index = [];
for (const f of result.files) {
  const buf = Buffer.from(f.data, 'base64');
  const pth = join(out, f.path);
  mkdirSync(dirname(pth), { recursive: true });
  writeFileSync(pth, buf);
  if (f.path.endsWith('.wav')) {
    const [set, name] = f.path.split('/');
    const e = result.sets[set].find((x) => x.file === name);
    Object.assign(e, wavStats(buf));
  }
}
for (const [set, list] of Object.entries(result.sets)) {
  writeFileSync(join(out, set, 'manifest.json'), JSON.stringify(list, null, 2));
  index.push({ set, files: list.length, wav: list.filter((x) => x.file.endsWith('.wav')).length });
}
writeFileSync(join(out, 'index.json'), JSON.stringify({ made: new Date().toISOString(), track: 'claude', tool: '05 MELODY GARDEN', listened: false, note: '未經人耳聽測；數值為客觀渲染檢查。未做響度正規化，請參考各 manifest 的 rmsDb。06 為程式化示範。', sets: index, pageErrors: errs }, null, 2));
console.log(JSON.stringify(index), errs.length ? `errors: ${errs.join(' | ')}` : 'no page errors');
await b.close();
