// The listening pack (§42): ten sets of comparisons as WAV + instrument files + note names. Same renderer as the WAV export of the app.
// Usage: node scripts/listening-pack.mjs [set numbers…]   e.g. `node scripts/listening-pack.mjs 2 4`
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle, chromium, root } from '../../kit/scripts/_build.mjs';
const OUT = join(root, 'evaluation/06-sound-sculpture/listening'), only = process.argv.slice(2).map(Number).filter(Boolean); mkdirSync(OUT, { recursive: true });
const js = (await bundle({ contents: `
import { soundById as snd, specimenById, ENVELOPES } from '@sound/library'; import { songGround, useSounds } from '@kit/songs'; import { sliceGround, allLanes } from '@kit/ground'; import { plan, render } from '@kit/play'; import { measure } from '@kit/loud';
import { instrument, layer, makeFx, readInstrument, writeInstrument } from '@kit/instrument'; import { chordAt, noteName, inChord, inScale } from '@kit/theory'; import { withEnv } from '@sound/model/envelope'; import { SHAPES, withBars } from '@sound/model/harmonics'; import { baseFor } from '@sound/model/filter'; import { withMotion, withHuman } from '@sound/model/motion';
import { layerTogether, inherit, morph } from '@sound/model/breed'; import { evolve } from '@sound/model/evolve'; import { SEATS, placeIn, songPlan, seatLane, outside } from '@sound/app/listen'; import { encodeWav, decodeWav } from '@core/storage/wav';
useSounds(snd);
const BAR = 3840, b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const lane = (inst, notes, x = {}) => ({ id: 'x', name: inst.name, role: 'melody', inst, notes, gain: 0.8, pan: 0, ...x }), one = (inst, notes, bpm, len) => plan({ bpm, len, lanes: [lane(inst, notes)] });
const still = (i) => withHuman(i, 0), held = (p, beats = 3, n = 1, every = 4) => Array.from({ length: n }, (_, k) => ({ id: 'h' + k, t: k * every * 960, d: beats * 960, p, v: 0.7 }));
const cut = (id, a, b) => sliceGround(songGround(id), a * BAR, b * BAR);
/** Bars of note names with the chord that sounds under each. "!" marks a note outside chord and scale. */
const names = (notes, g, len) => { const out = []; for (let b = 0; b * BAR < len; b++) { const here = notes.filter((n) => n.t >= b * BAR && n.t < (b + 1) * BAR).sort((x, y) => x.t - y.t || x.p - y.p); let last = null; out.push('  第 ' + (b + 1) + ' 小節  ' + (here.length ? here.map((n) => { const c = g && g.chords.length ? chordAt(g.chords, n.t) : null, h = c && c.sym !== last ? '[' + c.sym + '] ' : ''; if (c) last = c.sym; return h + noteName(n.p) + (c && !inChord(c, n.p) ? (inScale(g.key, c, n.p) ? '·' : '!') : ''); }).join(' ') : '（休止）')); } return out.join('\\n'); };
const plainly = (x) => (Array.isArray(x) ? x.map(plainly) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, plainly(x[k])])) : x), same = (a, b) => JSON.stringify(plainly(a)) === JSON.stringify(plainly(b));
const basic = (wave) => instrument({ name: '基本波形', layers: [layer({ engine: snd('snd-pluck').layers[0].recipe.engine, layers: [wave === 'sine' ? { kind: 'partials', partials: [{ ratio: 1, amplitude: 1 }], gain: 0.8 } : { kind: 'wave', wave, gain: 0.8 }], env: { a: 0.008, d: 0.4, s: 0.8, r: 0.15 }, gain: 0.5 })], play: { human: 0, touch: 0.8 } });
/** A filter written in Hz: the engine keeps its cutoff as a multiple of the note. keytrack 0 = the same Hz for every note. */
const inHz = (hz, x, at = 60) => { const f = { base: 4, keytrack: 0, ...x }; return { ...f, base: baseFor(f, hz, at) }; };
const mainOf = (i, f) => ({ ...structuredClone(i), layers: structuredClone(i.layers).map((l, k) => (k ? l : { ...l, recipe: f(l.recipe) })) }), named = (i, name) => ({ ...i, name });
const SETS = {
  1: () => { const g = cut('song-second-cup', 0, 4), ids = ['snd-felt-piano', 'snd-nylon', 'snd-clarinet', 'snd-solo-string', 'snd-vibes', 'snd-square-lead', 'snd-glass-breath', 'snd-creature-voice']; return ids.map((id) => { const i = snd(id); return { name: i.name, inst: i, plan: one(i, g.melody.notes, g.bpm, g.len), notes: g.melody.notes, g }; }); },
  2: () => { const b = still(withBars(basic('triangle'), basic('triangle').layers[0].id, { amp: Array.from({ length: 16 }, (_, k) => 0.9 / (k + 1) ** 1.3) })); return ENVELOPES.map((e) => { const i = named(withEnv(b, e.env), e.name), ns = held(60, 2.5); return { name: e.name, how: '起音 ' + e.env.a + ' 秒・衰減 ' + e.env.d + ' 秒・持續 ' + Math.round(e.env.s * 100) + '%・放開 ' + e.env.r + ' 秒。' + e.about, inst: i, plan: one(i, ns, 60, BAR), notes: ns }; }); },
  3: () => { const b = still(basic('sine')); return SHAPES.filter((s) => s.id !== 'empty').map((s) => { const i = named(withBars(b, b.layers[0].id, s.bars), s.name), ns = held(55, 2.5); return { name: s.name, how: s.about, inst: i, plan: one(i, ns, 60, BAR), notes: ns }; }); },
  4: () => { const g = cut('song-one-lamp', 0, 4), b = still(withBars(withEnv(basic('sine'), { a: 0.01, d: 0.8, s: 0.6, r: 0.25 }), basic('sine').layers[0].id, SHAPES.find((s) => s.id === 'saw').bars)); const f = (name, how, x) => { const i = named(mainOf(b, ({ filter: _f, ...r }) => (x ? { ...r, filter: x } : r)), name); return { name, how, inst: i, plan: one(i, g.melody.notes, g.bpm, g.len), notes: g.melody.notes, g }; };
    return [f('沒有濾波', '16 根泛音全部通過', null), f('低通 900 Hz', '切點以上越高越小聲', inHz(900, { type: 'lowpass', q: 0.8 })), f('低通，每個音自己打開', '切點停在 500 Hz，每個音開頭先衝到大約六倍高再落回來', inHz(500, { type: 'lowpass', q: 3, env: 5, envDecay: 0.35 })), f('高通 1200 Hz', '切點以下越低越小聲，基音變小', inHz(1200, { type: 'highpass', q: 0.8 })), f('帶通 1000 Hz', '只留切點附近', inHz(1000, { type: 'bandpass', q: 2 }))]; },
  5: () => { const g = songGround('song-second-cup'), i = snd('snd-vibes'); return SEATS.flatMap((s) => { const l = seatLane(g, s.id), p = l && placeIn(g, s.id, i); if (!p) return []; return [{ name: '當' + s.name, how: s.about + (outside(l.notes, i).silent ? '（' + outside(l.notes, i).silent + ' 個音超出它的音域，不會響）' : ''), inst: i, plan: songPlan(p, { solo: false, mute: [], drums: 1 }), notes: l.notes, g }]; }); },
  6: () => { const g = cut('song-unsent', 0, 4), a = snd('snd-marimba'), b = snd('snd-choir'), x = (name, r) => ({ name, how: (r.how ? r.how + '。' : '') + (r.notes ?? []).join('；'), inst: named(r.inst ?? r, name), plan: one(r.inst ?? r, g.melody.notes, g.bpm, g.len), notes: g.melody.notes, g });
    return [x('親代甲：' + a.name, a), x('親代乙：' + b.name, b), x('疊在一起', layerTogether(a, b)), x('甲的起音＋乙的尾巴', inherit(a, b, 'attack-tail')), x('甲的泛音＋乙的一生', inherit(a, b, 'harmonics-life')), x('甲的一生＋乙的泛音', inherit(a, b, 'life-harmonics')), x('往乙走四分之一', morph(a, b, 0.25))]; },
  7: () => { const g = cut('song-balcony', 0, 4); let i = snd('snd-kalimba'); const row = (name, how) => ({ name, how, inst: named(i, name), plan: one(i, g.melody.notes, g.bpm, g.len), notes: g.melody.notes, g }), out = [row('起點：' + i.name, '資料庫裡的原樣')]; [['softer', '更柔和'], ['floating', '更有漂浮感'], ['singing', '更會唱歌'], ['creature', '更像生物'], ['stranger', '更陌生']].forEach(([d, n], k) => { const c = evolve(i, d, { seed: 11 + k, n: 3, strength: 0.6 })[0]; i = c.inst; out.push(row('第 ' + (k + 1) + ' 代：' + n, c.why + ' 改了 ' + c.changes.length + ' 項：' + c.changes.slice(0, 6).map((q) => q.name + ' ' + q.from + '→' + q.to).join('、') + (c.changes.length > 6 ? '…' : ''))); }); return out; },
  8: () => { const g = cut('song-corridor', 0, 4), out = []; let i = basic('sine'); const id = i.layers[0].id, step = (name, how, x) => { i = x; out.push({ name, how, inst: named(i, name), plan: one(i, g.melody.notes, g.bpm, g.len), notes: g.melody.notes, g }); };
    step('從一個正弦波開始', '只有基音', i); step('畫上泛音', '第 1、3、4、7、10 根', withBars(i, id, { amp: [1, 0.05, 0.5, 0.32, 0, 0.04, 0.24, 0, 0, 0.12, 0, 0, 0, 0, 0, 0], decay: [0, 0, 1.6, 1.1, 0, 0.8, 0.5, 0, 0, 0.25, 0, 0, 0, 0, 0, 0] })); step('捏它的一生', '起音 6 毫秒・衰減 1.6 秒・持續 22%・放開 0.9 秒', withEnv(i, { a: 0.006, d: 1.6, s: 0.22, r: 0.9 }));
    step('加上槌頭', '40 毫秒的一小撮雜訊', mainOf(i, (r) => ({ ...r, layers: [...r.layers, { kind: 'noise', gain: 0.5, filter: 'bandpass', freqRatio: 7, q: 1.4, decay: 0.04 }] }))); step('蓋上濾波', '低通，E4 附近停在 1600 Hz，跟著音高走一半，開頭亮一點', mainOf(i, (r) => ({ ...r, filter: inHz(1600, { type: 'lowpass', q: 0.8, env: 1.5, envDecay: 0.2, keytrack: 0.5 }, 64) })));
    step('讓它活著', '每秒 4.8 次的抖音（16 音分），慢 0.3 秒才開始；人味 30%', withHuman(withMotion(i, 'vibrato', { rate: 4.8, depth: 16, delay: 0.3 }), 0.3)); step('放進房間：霧面茶壺', '1.8 秒的殘響', { ...i, fx: [makeFx('reverb', { size: 1.8, tone: 3600 }, 0.24)] }); return out; },
  9: () => { const g = cut('song-overpass', 0, 4); return ['snd-finger-bass', 'snd-upright', 'snd-slap-bass', 'snd-muted-bass', 'snd-sub', 'snd-velvet-hum'].map((id) => { const i = snd(id), n = outside(g.bass.notes, i).silent; return { name: i.name, how: n ? n + ' 個音超出它的音域，不會響' : '', inst: i, plan: plan({ bpm: g.bpm, len: g.len, lanes: [{ ...g.bass, inst: i }], drums: g.drums, drumGain: 0.3 }), notes: g.bass.notes, g }; }); },
  10: () => { const g = songGround('song-stay-a-while'), casts = [['原本的編制', null], ['木頭與弦', ['snd-solo-string', 'snd-nylon', 'snd-upright']], ['玻璃與霧', ['snd-glass-bowl', 'snd-mist', 'snd-sub']], ['老機器', ['snd-square-lead', 'snd-tape-memory', 'snd-velvet-hum']]]; return casts.map(([name, c]) => { const lanes = allLanes(g).map((l) => (c ? { ...l, inst: snd(c[l.role === 'melody' ? 0 : l.role === 'bass' ? 2 : 1]) } : l)); const lost = lanes.reduce((n, l) => n + outside(l.notes, l.inst).silent, 0); return { name, how: lanes.map((l) => l.name + '：' + l.inst.name).join('、') + (lost ? '（' + lost + ' 個音超出音域，不會響）' : ''), insts: lanes.map((l) => l.inst), plan: plan({ bpm: g.bpm, len: g.len, lanes, drums: g.drums }), notes: g.melody.notes, g }; }); },
};
window.pack = async (k) => { const rows = SETS[k](), got = []; for (const r of rows) { const b = await render(r.plan, { rate: 44100 }); got.push({ r, b, m: await measure(b) }); }
  // one loudness for the whole set: −20 LUFS, or lower when a peaky sound would otherwise pass −1 dBFS; only a plain gain, no limiter
  const target = Math.min(-20, ...got.map(({ m }) => m.lufs + (-1 - m.peakDb))), out = [];
  for (const { r, b, m } of got) { const gain = 10 ** ((target - m.lufs) / 20), ch = [0, 1].map((c) => b.getChannelData(c).map((x) => x * gain)), bytes = encodeWav(ch, b.sampleRate), back = decodeWav(bytes), d = back.data ?? []; let nz = 0, bad = 0; for (const x of d[0] ?? []) { if (Math.abs(x) > 1e-4) nz++; if (!Number.isFinite(x)) bad++; }
    const ab = new AudioBuffer({ numberOfChannels: 2, length: back.frames, sampleRate: back.sampleRate }); d.slice(0, 2).forEach((x, c) => ab.copyToChannel(x, c)); const f = await measure(ab), insts = (r.insts ?? [r.inst]).map((i) => { const t = writeInstrument(i), q = readInstrument(t); return { name: i.name, text: t, ok: q.ok && ['layers', 'fx', 'play', 'trim'].every((k) => same(q.inst[k], i[k])) }; });
    out.push({ name: r.name, how: r.how ?? '', wav: b64(bytes), insts, notes: names(r.notes, r.g, r.plan.len), sour: r.g && r.g.chords.length ? r.notes.filter((n) => { const c = chordAt(r.g.chords, n.t); return c && !inChord(c, n.p) && !inScale(r.g.key, c, n.p); }).length : 0, song: r.g?.title ?? null, bpm: r.plan.bpm, count: r.notes.length, seconds: +back.seconds.toFixed(2), peakDb: +f.peakDb.toFixed(1), lufs: +f.lufs.toFixed(1), gainDb: +(20 * Math.log10(gain)).toFixed(1), nonZero: +(nz / Math.max(1, back.frames)).toFixed(3), nonFinite: bad, energy: (() => { const x = d[0], N = 1024, bands = new Array(30).fill(0), time = []; for (let a = 0; a + N < x.length; a += 9600) { let e = 0; for (let i = 0; i < N * 4 && a + i < x.length; i++) e += x[a + i] ** 2; time.push(Math.round(10 * Math.log10(e / N / 4 + 1e-7))); for (let k = 0; k < 120; k++) { const w = 2 * Math.PI * 55 * 2 ** (k / 14.5) / back.sampleRate, c = 2 * Math.cos(w); let p = 0, q = 0; for (let i = 0; i < N; i++) { const v = x[a + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)) + c * p - q; q = p; p = v; } bands[k >> 2] += p * p + q * q - c * p * q; } } return [...bands.map((v) => Math.round(10 * Math.log10(v + 1e-6))), ...time.slice(0, 60)]; })() }); }
  const twins = []; for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) { const a = got[i].b.getChannelData(0), c = got[j].b.getChannelData(0), n = Math.min(a.length, c.length); let ab = 0, aa = 0, cc = 0; for (let k = 0; k < n; k++) { ab += a[k] * c[k]; aa += a[k] * a[k]; cc += c[k] * c[k]; } const r = ab / Math.sqrt(aa * cc + 1e-12); if (r > 0.98) twins.push([i, j, +r.toFixed(4)]); }
  return { target: +target.toFixed(1), rows: out, twins }; };` }, { write: false, format: 'iife' })).outputFiles[0].text;
const SET = [
  [1, 'same-melody', '同一段旋律，八種音色', '只換聲音，音符完全一樣。', '先選兩個差最多的來回聽，再聽中間的。哪一個讓這句話換了意思？'],
  [2, 'envelopes', '同一個音，八種一生', '同一個 C4、同一組泛音，只換起音、衰減、持續、放開。', '注意開頭有沒有「碰」一下，以及放開之後還剩什麼。'],
  [3, 'harmonics', '同一個音，不同的泛音', '同一個 G3、同一個一生，只換 16 根泛音的長短。', '音高沒有變。聽它變亮、變鼻音、變空的地方。'],
  [4, 'filter', '濾波前後', '同一段旋律、同一個聲源，只換濾波。', '每一個都先回去聽第 1 個（沒有濾波），再聽少了哪一段。'],
  [5, 'seats', '同一個音色坐在不同位置', '顫音鐵琴在同一首歌裡輪流當主奏、回應、和聲、鋪底、節奏、低音。', '找它在哪裡。哪個位置太擠，哪個位置剛好？'],
  [6, 'breeding', '雜交：親代與子代', '木琴與無字合唱，五種混法。', '先聽兩個親代，再聽子代：聽得出來自哪一邊嗎？'],
  [7, 'evolution', '一個音色慢慢變成別的', '從拇指琴出發，每一代都從上一代再走一步。', '照順序聽。到第幾代你不再覺得它是同一個東西？'],
  [8, 'handmade', '從一個正弦波捏出來的樂器', '沒有用資料庫裡的任何聲音，一次加一件事。', '照順序聽，每一步問：這一步讓什麼變清楚了？'],
  [9, 'basses', '六種低音', '同一條低音、同一套小聲的鼓。', '注意每個音聽不聽得出是哪一個音，還有它和大鼓誰在前面。用小喇叭再聽一次。'],
  [10, 'casts', '同一首歌，四種編制', '音符、速度、鼓都一樣，只換每個聲部的聲音。', '從頭到尾聽完一種再換下一種。哪一種讓旋律最容易跟？'],
].filter((s) => !only.length || only.includes(s[0]));
const b = await chromium.launch({ channel: 'chrome' }), got = {}, q = [...SET].sort((x, y) => (y[0] === 10 || y[0] === 5) - (x[0] === 10 || x[0] === 5)), errs = [];
const work = async () => { const p = await b.newPage(); p.setDefaultTimeout(0); p.on('pageerror', (e) => errs.push(e.message)); await p.setContent('<!doctype html><meta charset=utf-8>'); await p.addScriptTag({ content: js }); for (let s; (s = q.shift());) { const t = Date.now(); try { got[s[0]] = await p.evaluate((k) => window.pack(k), s[0]); } catch (e) { errs.push(`set ${s[0]}: ${e.message.split('\n').slice(0, 3).join(' ')}`); } console.log(`set ${s[0]} ${((Date.now() - t) / 1000).toFixed(0)}s`); } };
await Promise.all([work(), work(), work(), work(), work()]); await b.close(); if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
const safe = (s) => s.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+$/, ''), pad = (n) => String(n).padStart(2, '0'), man = [], fails = [];
for (const [k, slug, title, what, how] of SET) { const { target, rows, twins } = got[k], dir = `${pad(k)}-${slug}`; mkdirSync(join(OUT, dir, 'instruments'), { recursive: true });
  const items = rows.map(({ wav, insts, ...r }, n) => { const file = `${dir}/${pad(n + 1)}-${safe(r.name)}.wav`, sounds = insts.map((i, m) => { const f = `${dir}/instruments/${pad(n + 1)}${insts.length > 1 ? `-${m + 1}` : ''}-${safe(i.name)}.wild-instrument.json`; writeFileSync(join(OUT, f), i.text); return f; }); writeFileSync(join(OUT, file), Buffer.from(wav, 'base64'));
    const bad = [r.nonFinite && '有壞掉的數值', r.nonZero < 0.05 && '幾乎沒有聲音', r.peakDb > -0.9 && '峰值超過 −1 dBFS', Math.abs(r.lufs - target) > 0.3 && `音量差 ${(r.lufs - target).toFixed(1)}`, insts.some((i) => !i.ok) && '音色檔讀回來不一樣'].filter(Boolean); if (bad.length) fails.push(`${file}: ${bad.join('、')}`); return { file, sounds, ...r, checks: bad.length ? `FAIL ${bad.join('、')}` : 'PASS' }; });
  writeFileSync(join(OUT, dir, '音符.txt'), `${title}\n${items[0].song ? `樂曲：${items[0].song}，每分鐘 ${items[0].bpm} 拍\n` : ''}[ ] 裡是當下的和弦；· 是調內的經過音，! 是和弦與音階以外的音。\n\n${new Set(items.map((i) => i.notes)).size === 1 ? `全部相同\n${items[0].notes}\n` : items.map((i) => `${i.name}\n${i.notes}`).join('\n\n')}`); man.push({ set: k, dir, title, what, how, targetLufs: target, items, twins }); }
for (const s of man) for (let i = 0; i < s.items.length; i++) for (let j = i + 1; j < s.items.length; j++) { const a = s.items[i], c = s.items[j], d = Math.sqrt(a.energy.reduce((t, x, k) => t + (Math.max(x, -50) - Math.max(c.energy[k] ?? -50, -50)) ** 2, 0) / a.energy.length); if (d < 1 && s.twins.some(([x, y]) => x === i && y === j) && Math.abs(a.seconds - c.seconds) < 0.05) { c.checks = `FAIL 和「${a.name}」量起來幾乎一樣`; fails.push(`${c.file}: 和 ${a.name} 幾乎一樣（${d.toFixed(2)} dB）`); } }
const old = only.length ? (() => { try { return JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8')).sets.filter((s) => !only.includes(s.set)); } catch { return []; } })() : [], sets = [...old, ...man].sort((x, y) => x.set - y.set), all = sets.flatMap((s) => s.items);
sets.forEach((s) => s.items.forEach((i) => delete i.energy)); sets.forEach((s) => delete s.twins);
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ tool: '06 SOUND SCULPTURE', made: new Date().toISOString(), how: 'scripts/listening-pack.mjs', listened: false, sets }, null, 1));
writeFileSync(join(OUT, 'README.md'), `# 06 聽測包

十組比較，${all.length} 個 WAV（44.1 kHz、16 bit、立體聲）。同一組裡的音量已經對齊，差異不是來自誰比較大聲。每組資料夾裡有音色檔（可以直接匯入 06）和音符.txt。

## 目前的狀態

| 項目 | 狀態 |
| --- | --- |
| 實際渲染 | 已完成，${all.length} 個檔案 |
| 程式化的訊號檢查（長度、峰值、LUFS、非零、沒有壞數值、寫出後讀回） | ${all.filter((i) => i.checks === 'PASS').length} PASS / ${all.filter((i) => i.checks !== 'PASS').length} FAIL |
| 音符與參數資料（音名對照和弦、音色檔讀回一致） | 已由程式比對；和弦與音階以外的音共 ${sets.reduce((n, s) => n + Math.max(...s.items.map((i) => i.sour)), 0)} 個，標在音符.txt |
| 真人聽測 | 尚未進行（NOT TESTED） |
| 主觀的音樂美學 | 尚未確認（NOT TESTED） |

檔案成功產生只代表有聲音、音量安全、資料正確，不代表它好聽。

## 怎麼聽

用同一副耳機或喇叭，音量固定。先不看檔名聽一輪，再看說明。
${sets.map((s) => `
### ${s.set}　${s.title}

${s.what}${s.how}

| 檔案 | 說明 | 長度 | 峰值 | 音量 | 非零 | 檢查 |
| --- | --- | --- | --- | --- | --- | --- |
${s.items.map((i) => `| [${i.name}](<${i.file}>) | ${(i.how || '').replace(/\|/g, '/')} | ${i.seconds} 秒 | ${i.peakDb} dBFS | ${i.lufs} LUFS | ${Math.round(i.nonZero * 100)}% | ${i.checks} |`).join('\n')}
`).join('')}
## 數字怎麼來

- 音量用 BS.1770 的加權量測；每組取 −20 LUFS，若某個聲音的峰值會超過 −1 dBFS，整組一起降低。只有整體增減，沒有壓縮或限幅。
- 「非零」是左聲道大於 −80 dBFS 的取樣比例，短促的聲音本來就低。
- 重新產生：\`node scripts/listening-pack.mjs\`（可加組號，例如 \`2 4\`）。
`);
console.log(`${all.length} files, ${fails.length} FAIL\n${fails.join('\n')}`); for (const s of man) console.log(s.set, s.targetLufs, s.items.map((i) => `${i.name} ${i.seconds}s ${i.peakDb}dB ${i.gainDb >= 0 ? '+' : ''}${i.gainDb}`).join(' | ')); process.exit(fails.length ? 1 : 0);
