/**
 * Phase 1.2 listening files (dev only): /eval.html?task=phase12 → evaluation/01-phase-1.2/
 * Rendered by the same audio code as the app. Strokes are compiled by the same
 * compiler the canvas uses, with the same guide picker.
 */
import refFixture from '../contracts/melody-reference.wild.json';
import from02 from '../../../evaluation/02-chord-palette/01-reference-clear-harmony.wild.json';
import { bufferChannels, renderProject, safetyScale } from '../audio/render';
import { compileStroke } from '../domain/compile';
import { DEFAULT_GROOVE } from '../domain/grooves';
import { newProject, updateTrack } from '../domain/project';
import { MODE_DEFAULTS } from '../domain/scales';
import { EXT, type Project, type Stroke } from '../domain/types';
import { addStroke } from '../domain/ops';
import { audioStats, decodeWav, encodeWav } from '../storage/wav';
import { exportWild, parseWild, semanticEqual } from '../storage/wmf';
import { applyBacking, backingById, backingOf } from '../harmony/backings';
import { buildGuide, makePicker, type GuideStrength } from '../harmony/guide';
import { asNewWork, suggestRoles } from '../harmony/importBacking';
import { harmonyOf, putRegion } from '../harmony/model';

const DIR = '01-phase-1.2/';
const log = (s: string) => { const el = document.getElementById('log')!; el.textContent += s + '\n'; };
async function write(path: string, data: Uint8Array | string) {
  const body = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const r = await fetch(`/__eval/write?path=${encodeURIComponent(DIR + path)}`, { method: 'POST', body: body.slice().buffer as ArrayBuffer });
  if (!r.ok) throw new Error(`write ${path}: ${r.status}`);
}
const db = (v: number) => +(20 * Math.log10(Math.max(1e-9, v))).toFixed(2);

async function wav(p: Project, opts: { portable?: boolean; drums?: boolean } = {}) {
  const buf = await renderProject(p, { portable: !!opts.portable, trackIds: new Set(p.tracks.map((t) => t.id)), groove: opts.drums ? { settings: { ...DEFAULT_GROOVE, preset: 'velvet' }, volume: 0.5 } : null });
  const chs = bufferChannels(buf);
  const st = audioStats(chs, buf.sampleRate);
  const scaled = safetyScale(chs);
  const bytes = encodeWav(chs, buf.sampleRate);
  const back = decodeWav(bytes);
  return { bytes, info: { seconds: +back.seconds.toFixed(3), peakDb: db(st.peak), rmsDb: db(st.rms), nonFinite: st.nonFinite, safetyScale: scaled } };
}

const manifest: Array<Record<string, unknown>> = [];
async function emit(name: string, p: Project, info: Record<string, unknown>, opts: { portable?: boolean; drums?: boolean; wmf?: boolean } = {}) {
  const w = await wav(p, opts);
  await write(`${name}.wav`, w.bytes);
  if (opts.wmf !== false) await write(`${name}.wild.json`, exportWild(p));
  const b = backingOf(p);
  manifest.push({
    file: name, tempoBpm: p.tempoBpm, lengthTicks: p.lengthTicks, drums: !!opts.drums, metronome: false,
    voices: p.tracks.map((t) => `${t.name}: ${p.patches.find((x) => x.id === t.patchId)?.name}`), render: opts.portable ? 'portable' : 'rich (portable where a patch has no recipe)',
    backing: b ? { card: b.card ?? null, source: b.source, title: b.title } : null, audio: w.info, ...info,
  });
  log(`${name}: ${w.info.seconds}s peak ${w.info.peakDb} dBFS rms ${w.info.rmsDb} dB`);
}

const fixture = (src: unknown): Project => { const r = parseWild(JSON.stringify(src)); if (!r.ok) throw new Error(r.errors.join()); return r.project!; };
/** Backing level under the quiet portable reference melody (same in all three). */
function quietBacking(p: Project): Project {
  const h = harmonyOf(p)!;
  return updateTrack(updateTrack(p, h.harmonyTrackId, { gain: 0.22 }), h.bassTrackId, { gain: 0.26 });
}

/** A stroke from (tick, pitch) points, in the canvas's own normalised format. */
function stroke(id: string, pts: Array<[number, number]>, brushId = 'pencil'): Stroke {
  const t0 = pts[0][0]; const t1 = pts[pts.length - 1][0]; const lo = 47.5; const hi = 76.5;
  return { id, trackId: 'lead', brushId, startTick: t0, endTick: t1, pitchLow: lo, pitchHigh: hi, points: pts.map(([t, p]) => ({ x: Math.round(((t - t0) / (t1 - t0)) * 1e5) / 1e5, y: Math.round(((hi - p) / (hi - lo)) * 1e5) / 1e5, pressure: 0.5 })) };
}
const path = (t0: number, t1: number, f: (t: number) => number, step = 20): Array<[number, number]> => { const o: Array<[number, number]> = []; for (let t = t0; t <= t1; t += step) o.push([t, f(t)]); return o; };

/** Add strokes the way the canvas does (compile with the work's guide at that strength, then addStroke). */
function paint(p: Project, strokes: Stroke[], strength: GuideStrength | null): Project {
  let q = p;
  for (const st of strokes) {
    const guide = strength ? makePicker(buildGuide(q), strength) : undefined;
    const r = compileStroke(st, { assistance: q.assistance, lengthTicks: q.lengthTicks, params: st.brushId === 'ink' ? { glide: 0.45, force: 0.72 } : { force: 0.72, artic: 0.94, smooth: 0.15 }, seed: 1, idPrefix: st.id, guide });
    q = addStroke(q, { ...st, extensions: { [EXT]: { brushVersion: 1 } } }, r.notes, r.regions, true);
  }
  return q;
}

/** The common guide test: 4 bars, 84 BPM, Fmaj7–E7–Am7–C7, one fixed gesture. */
function guideBase(mode: 'greenhouse' | 'zero-gravity' = 'greenhouse'): Project {
  const p0 = newProject('導引比較');
  const d = MODE_DEFAULTS[mode];
  const p = { ...p0, tempoBpm: 84, assistance: { ...p0.assistance, mode, pitchSnap: d.pitchSnap, timeSnapTicks: d.timeSnapTicks, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] } };
  return applyBacking(p, backingById('city-night')!);
}
/**
 * The gesture: bar 1 a rising curve; bar 2 hovers near G♯ (68.2); a held height
 * 64.1 crossing the bar 2→3 line; a gap (bar 3 second half = silence); bar 4 leans on B♭ (70.2).
 */
function gesture(brush = 'pencil'): Stroke[] {
  return [
    stroke('g1', path(0, 3600, (t) => 60 + (t / 3600) * 6 + 0.8 * Math.sin(t / 300)), brush),
    stroke('g2', path(3840, 6600, (t) => 68.2 + 0.6 * Math.sin(t / 500)), brush),
    stroke('g3', path(6720, 9300, () => 64.1), brush),
    stroke('g4', path(11520, 15000, (t) => 70.2 - (t - 11520) / 1400 + 0.5 * Math.sin(t / 260)), brush),
  ];
}
const noteList = (p: Project) => p.notes.filter((n) => n.trackId === 'lead').map((n) => [n.startTick, n.durationTicks, n.pitch, ...(n.pitchCurve ? ['curve'] : [])]);

export async function phase12() {
  log('rendering… → evaluation/01-phase-1.2');
  // 1. the reference as it is (portable patches)
  const ref = fixture(refFixture);
  await emit('reference-plain', ref, { how: 'fixtures/melody-reference.wild.json, unchanged' }, { portable: true });

  // 2. the same reference over three backings (cut to its 2 bars, said so)
  for (const [name, id] of [['reference-pop', 'pop-loop'], ['reference-royal', 'royal'], ['reference-city', 'city-night']] as const) {
    const p = quietBacking(applyBacking({ ...ref, title: `參考旋律 · ${backingById(id)!.name}` }, backingById(id)!));
    const melSame = semanticEqual(JSON.parse(JSON.stringify(p.notes.filter((n) => n.trackId === 'lead' || n.trackId === 'reply'))), JSON.parse(JSON.stringify(ref.notes)));
    await emit(name, p, { how: `reference + backing card ${id}; the 4-bar card is cut to the fixture's 2 bars (first two chords), the melody is not touched`, melodyUnchanged: melSame, fixed: 'backing 氈毯琴 + 圓木低音, held, same gains (0.22 / 0.26) in all three' });
  }
  // a backing-only WMF for 02 ↔ 01 tests
  const city = applyBacking({ ...newProject('伴奏：深夜散步'), tempoBpm: 84 }, backingById('city-night')!);
  const cityOnly = { ...city, tracks: city.tracks.filter((t) => t.id !== 'lead'), patches: city.patches.filter((x) => city.tracks.some((t) => t.id !== 'lead' && t.patchId === x.id)), notes: city.notes.filter((n) => n.trackId !== 'lead') };
  const ext = { ...(cityOnly.extensions?.[EXT] as Record<string, unknown>) };
  delete ext.backing;
  await write('backing-city-night.wild.json', exportWild({ ...cityOnly, extensions: { [EXT]: ext } }));
  manifest.push({ file: 'backing-city-night.wild.json', note: 'backing only (harmony + bass voices with 02 strips), 84 BPM, 4 bars — open in 02 or in 01 as a backing' });

  // 3. four guide strengths, one fixed gesture
  const results: Record<string, unknown> = {};
  for (const s of ['strong', 'flow', 'wild', 'free'] as const) {
    const p = paint({ ...guideBase(), title: `導引：${s}` }, gesture(), s);
    results[s] = noteList(p);
    await emit(`guide-${s}`, p, { gesture: 'g1 rising curve (bar 1) · g2 hovering near G♯ 68.2 (E7) · g3 held 64.1 across bar 2→3 · gap (bar 3, 2nd half) · g4 falling from B♭ 70.2 (C7)', strength: s, notes: noteList(p) });
  }
  const raw = paint({ ...guideBase(), title: '導引：沒有導引（基準）' }, gesture(), null);
  await emit('guide-raw-baseline', raw, { strength: 'none (1.1 compiler, palette snapping only)', notes: noteList(raw) });
  const zg = paint({ ...guideBase('zero-gravity'), title: '導引：無重力' }, gesture('ink'), 'strong');
  await emit('guide-zero-gravity', zg, { strength: 'strong requested, but zero gravity never snaps: continuous pitch and curves are kept', fractional: zg.notes.filter((n) => n.trackId === 'lead' && (n.pitchCurve || !Number.isInteger(n.pitch))).length, notes: noteList(zg) });

  // 4. the same ensemble with and without drums
  const ens = paint({ ...guideBase(), title: '合奏' }, gesture(), 'flow');
  await emit('groove-off', ens, { how: 'guide-flow piece, backing only' }, { wmf: false });
  await emit('groove-on', ens, { how: 'guide-flow piece + Velvet Groove at volume 0.5 (metronome never included)' }, { drums: true, wmf: false });

  // 5. round trip: a file 02 actually exported → 01 as a backing → draw → export
  const src = fixture(from02);
  const w = asNewWork(src, suggestRoles(src));
  const drawn = paint({ ...w, title: '從 02 帶來，再畫上旋律', tracks: [{ id: 'lead', name: '主旋律', patchId: w.patches[0].id, gain: 0.8 }, ...w.tracks.filter((t) => t.id !== 'lead')] }, [stroke('r1', path(240, 7400, (t) => 72 + 3 * Math.sin(t / 700)))], 'flow');
  const keptAll = src.notes.every((n) => JSON.stringify(drawn.notes.find((x) => x.id === n.id)) === JSON.stringify(n));
  await write('roundtrip/02-harmony-only.wild.json', exportWild(src));
  await write('roundtrip/01-with-melody.wild.json', exportWild(drawn));
  const back = parseWild(exportWild(drawn));
  const diff = {
    source: 'claude/evaluation/02-chord-palette/01-reference-clear-harmony.wild.json (exported by 02)',
    sourceNotes: src.notes.length, everySourceNoteUnchanged: keptAll, addedMelodyNotes: drawn.notes.length - src.notes.length,
    exportValidAndReadable: back.ok, stripsKept: harmonyOf(back.project!)?.regions.length === harmonyOf(src)?.regions.length,
    crossTrack: 'not tested (the other track was not read)',
  };
  await write('roundtrip/semantic-diff.json', JSON.stringify(diff, null, 2));
  manifest.push({ file: 'roundtrip/', ...diff });
  log(`roundtrip: ${JSON.stringify(diff)}`);

  // 6. originals
  let a = applyBacking({ ...newProject('空房間的回家路'), tempoBpm: 76 }, backingById('return-home')!);
  const h = harmonyOf(a)!;
  for (const r of h.regions) a = putRegion(a, harmonyOf(a)!, { ...r, perf: 'breath' });
  a = paint(a, [stroke('o1', path(0, 1700, (t) => 67 - t / 900)), stroke('o2', path(3840, 5200, (t) => 71 - t / 2600)), stroke('o3', path(7680, 9000, () => 64.2)), stroke('o4', path(11520, 13000, (t) => 67 + Math.sin(t / 400)))], 'flow');
  await emit('originals/sparse-return-home', a, { how: '回家的路 backing played 呼吸 (breath); four short strokes with long silences between them, 自由穿梭' });
  let b = guideBase('zero-gravity');
  b = { ...b, title: '玻璃上的城市' };
  b = paint(b, [stroke('z1', path(0, 7400, (t) => 63.3 + 5.2 * Math.sin(t / 1500) + 0.4 * Math.sin(t / 210)), 'ink'), stroke('z2', path(7900, 15000, (t) => 69.6 - (t - 7900) / 1900), 'ink')], 'free');
  await emit('originals/glide-city-night', b, { how: '深夜散步 backing (E7 with G♯, C7 with B♭); two zero-gravity ink glides crossing chord changes, kept continuous (no snapping)', fractional: b.notes.filter((n) => n.trackId === 'lead' && (n.pitchCurve || !Number.isInteger(n.pitch))).length });

  await write('manifest.json', JSON.stringify({ generatedAt: new Date().toISOString(), browser: navigator.userAgent, format: 'WAV PCM 16-bit 44.1 kHz stereo', strengthsDiffer: new Set(Object.values(results).map((x) => JSON.stringify(x))).size, files: manifest }, null, 2));
  log('done');
}
