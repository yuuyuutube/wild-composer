/**
 * Phase 1.1 evaluation assets (dev only): /eval.html?task=phase11
 * Everything is rendered by the same audio code the app uses.
 */
import refFixture from '../contracts/melody-reference.wild.json';
import freeFixture from '../contracts/free-pitch.wild.json';
import { patchFromTimbre, timbreById } from '../audio/patches';
import { bufferChannels, renderProject, safetyScale } from '../audio/render';
import { expandGroove, GROOVES, type GrooveSettings } from '../domain/grooves';
import { applyCandidate, buildCandidate, type Built, type CandidateSpec } from '../domain/inspire';
import { DEFAULT_MAGNET } from '../domain/magnet';
import { DEFAULT_PHRASE_OPTIONS } from '../domain/phrase';
import { newProject } from '../domain/project';
import { MODE_DEFAULTS } from '../domain/scales';
import { STAMPS } from '../domain/stamps';
import { EXT, type Project } from '../domain/types';
import { audioStats, decodeWav, encodeWav } from '../storage/wav';
import { exportWild, parseWild, semanticEqual } from '../storage/wmf';

const log = (s: string) => { const el = document.getElementById('log')!; el.textContent += s + '\n'; };
async function write(path: string, data: Uint8Array | string) {
  const body = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const r = await fetch(`/__eval/write?path=${encodeURIComponent('phase-1.1/' + path)}`, { method: 'POST', body: body.slice().buffer as ArrayBuffer });
  if (!r.ok) throw new Error(`write ${path}: ${r.status}`);
}
const GV = 0.55; // default groove volume in the app
const gs = (preset: string): GrooveSettings => ({ preset, variant: 0, swing: null, density: 1, dynamics: 0.5 });

async function wav(p: Project, opts: { groove?: string | null; grooveOnly?: boolean } = {}) {
  const buf = await renderProject(p, { trackIds: new Set(p.tracks.map((t) => t.id)), groove: opts.groove ? { settings: gs(opts.groove), volume: GV } : null, grooveOnly: opts.grooveOnly });
  const chs = bufferChannels(buf);
  const st = audioStats(chs, buf.sampleRate);
  const scaled = safetyScale(chs);
  const bytes = encodeWav(chs, buf.sampleRate);
  const back = decodeWav(bytes);
  return { bytes, info: { seconds: +back.seconds.toFixed(3), sampleRate: back.sampleRate, channels: back.channels, peak: +st.peak.toFixed(4), rmsDb: +(20 * Math.log10(st.rms || 1e-9)).toFixed(2), nonFinite: st.nonFinite, safetyScale: scaled } };
}

const ctx = (p: Project) => ({ view: { low: 48, high: 76 }, magnet: { ...DEFAULT_MAGNET, ...((p.extensions?.[EXT] as { magnet?: object })?.magnet ?? {}) }, activeTrackId: 'lead', cursorTick: 0 });
let g = 0;
function accept(p: Project, spec: Omit<CandidateSpec, 'group'>, steps: string[], why: string): Project {
  const full = { ...spec, group: `eval${(g++).toString(36)}` } as CandidateSpec;
  const b = buildCandidate(p, full, ctx(p)) as Built | { error: string };
  if ('error' in b) throw new Error(b.error);
  steps.push(`${why} → ${b.notes.length} 個音，聲部 ${b.targetTrackId}${b.newTracks.length ? '（新建）' : ''}`);
  return applyCandidate(p, b, spec.overlap);
}
const dice = (use: 'inspire' | 'continue' | 'answer' | 'ornament', seed: number, o: Partial<typeof DEFAULT_PHRASE_OPTIONS>, refIds: string[] = [], start?: number): Omit<CandidateSpec, 'group'> =>
  ({ kind: 'dice', use, seed, options: { ...DEFAULT_PHRASE_OPTIONS, ...o }, refIds, steps: 0, overlap: 'layer', start } as Omit<CandidateSpec, 'group'>);
const stamp = (id: string, anchorTick?: number, extra: Record<string, unknown> = {}): Omit<CandidateSpec, 'group'> =>
  ({ kind: 'stamp', stamp: STAMPS.find((s) => s.id === id)!, adapt: 'context', explicitHeight: false, stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, refIds: [], overlap: 'layer', anchorTick, ...extra } as Omit<CandidateSpec, 'group'>);
/** Note ids of the most recently accepted candidate. */
const lastGroup = (p: Project) => p.notes.filter((n) => n.id.startsWith(`eval${(g - 1).toString(36)}.`)).map((n) => n.id);
const withGroove = (p: Project, preset: string): Project => ({ ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...((p.extensions?.[EXT] as object) ?? {}), groove: { ...gs(preset), on: true, volume: GV, version: 1 } } } });

/** Three original pieces, built only with the dice / stamp builder + small edits, documented step by step. */
function pieces(): Array<{ id: string; groove: string; project: Project; steps: string[] }> {
  const out: Array<{ id: string; groove: string; project: Project; steps: string[] }> = [];
  { // 窗邊 — sighing lead, horizon under it, stars on top; last note lengthened by hand
    const steps: string[] = [];
    let p: Project = { ...newProject('靈感示例：窗邊'), id: 'insp-window', tempoBpm: 86, assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 2, scaleIntervals: [0, 2, 3, 5, 7, 9, 10] } };
    p = accept(p, dice('inspire', 20261129, { personality: 'sigh', bars: 2 }), steps, '骰子「嘆息」2 小節');
    const first = lastGroup(p);
    p = accept(p, dice('continue', 77, {}, first), steps, '選取第一句 →「接下一句」');
    p = accept(p, stamp('horizon', 0), steps, '印章「地平線」小節 1');
    p = accept(p, stamp('horizon', 7680, { steps: -2 }), steps, '印章「地平線」小節 3（低兩級）');
    p = accept(p, stamp('stars', 3840), steps, '印章「星空」小節 2–3');
    const last = [...p.notes].filter((n) => n.trackId === 'lead').sort((a, b) => b.startTick - a.startTick)[0];
    p = { ...p, notes: p.notes.map((n) => (n.id === last.id ? { ...n, durationTicks: Math.min(p.lengthTicks - n.startTick, n.durationTicks + 960) } : n)) };
    steps.push('手動：把最後一個音拉長一拍');
    out.push({ id: 'window', groove: 'velvet', project: withGroove(p, 'velvet'), steps });
  }
  { // 腳步 — hopping lead answered by another voice, heartbeat below, a flash
    const steps: string[] = [];
    let p: Project = { ...newProject('靈感示例：腳步'), id: 'insp-steps', tempoBpm: 102, assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 9, scaleIntervals: [0, 3, 5, 7, 10] } };
    p = accept(p, dice('inspire', 404, { personality: 'hop', bars: 1 }), steps, '骰子「小跳步」1 小節');
    const q = lastGroup(p);
    p = accept(p, dice('answer', 909, {}, q), steps, '選取 →「回應我」');
    p = accept(p, dice('inspire', 5150, { personality: 'run', bars: 1 }, [], 7680), steps, '骰子「奔跑」放在小節 3');
    p = accept(p, stamp('period', 11520), steps, '印章「句點」小節 4');
    p = accept(p, stamp('heartbeat', 0), steps, '印章「心跳」小節 1');
    p = accept(p, stamp('heartbeat', 3840), steps, '印章「心跳」小節 2');
    p = accept(p, stamp('heartbeat', 7680), steps, '印章「心跳」小節 3');
    p = accept(p, stamp('flash', 9600), steps, '印章「閃光」');
    out.push({ id: 'steps', groove: 'funk', project: withGroove(p, 'funk'), steps });
  }
  { // 漂流的島 — zero gravity: free wave, tide underneath, ripples; one note bent by hand
    const steps: string[] = [];
    const zg = { mode: 'zero-gravity' as const, ...MODE_DEFAULTS['zero-gravity'], rootPitchClass: 4, scaleIntervals: [0, 2, 4, 6, 7, 9, 11] };
    let p: Project = { ...newProject('靈感示例：漂流的島'), id: 'insp-island', tempoBpm: 74, assistance: zg };
    p = { ...p, tracks: p.tracks.map((t) => ({ ...t, patchId: 'cw-reed' })), patches: [patchFromTimbre(timbreById('reed')!)] };
    p = accept(p, dice('inspire', 3141, { personality: 'wave', bars: 2, surprise: 0.7 }), steps, '無重力：骰子「水波」驚喜 0.7');
    p = accept(p, dice('inspire', 2718, { personality: 'breathe', bars: 1, surprise: 0.6 }, [], 9600), steps, '骰子「呼吸」放在小節 3 後半');
    p = accept(p, stamp('tide', 0), steps, '印章「潮汐」小節 1–2');
    const lead = p.notes.filter((n) => n.trackId === 'lead').sort((a, b) => b.durationTicks - a.durationTicks)[0];
    p = accept(p, stamp('ripple', undefined, { refIds: [lead.id] }), steps, '選最長的音 → 印章「漣漪」');
    p = { ...p, notes: p.notes.map((n) => (n.id === lead.id ? { ...n, pitchCurve: [{ tickOffset: 0, semitones: 0 }, { tickOffset: Math.round(n.durationTicks * 0.6), semitones: -0.6 }, { tickOffset: n.durationTicks, semitones: -0.6 }] } : n)) };
    steps.push('手動：把最長的音尾端往下彎 0.6 個半音（刻意保留的特殊音）');
    out.push({ id: 'island', groove: 'floating', project: withGroove(p, 'floating'), steps });
  }
  return out;
}

export async function phase11() {
  const report: Record<string, unknown> = { generatedAt: new Date().toISOString(), userAgent: navigator.userAgent, grooveVolume: GV, masterGain: 0.8 };
  // 1. grooves: 96 BPM, 4 bars, same gain
  const grooves: Record<string, unknown> = {};
  const silent: Project = { ...newProject('groove'), tempoBpm: 96 };
  for (const gr of GROOVES) {
    const w = await wav(silent, { groove: gr.id, grooveOnly: true });
    await write(`grooves/${gr.id}-96bpm.wav`, w.bytes);
    const exp = expandGroove(gr, gs(gr.id));
    grooves[gr.id] = { name: gr.name, bars: gr.bars, swing: gr.swing, voices: [...new Set(exp.hits.map((h) => h.voice))], hitsPerCycle: exp.hits.length, suggestedBpm: gr.suggestedBpm, ...w.info };
    log(`groove ${gr.id}: ${w.info.rmsDb} dB peak ${w.info.peak}`);
  }
  report.grooves = grooves;
  // 2. same melody: reference lead, house timbre 琥珀琴, unchanged events
  const src = structuredClone(refFixture) as unknown as Project;
  const patch = patchFromTimbre(timbreById('amber')!);
  const lead: Project = { ...src, id: 'same-melody', title: '參考旋律（主旋律）', tracks: [{ ...src.tracks[0], patchId: patch.id }], patches: [patch], notes: src.notes.filter((n) => n.trackId === 'lead').map(({ sourceStrokeId: _s, ...n }) => n), strokes: [] };
  const same: Record<string, unknown> = {};
  for (const [name, gr] of [['melody-only', null], ['with-velvet-groove', 'velvet'], ['with-midnight-jazz', 'jazz']] as const) {
    const w = await wav(lead, { groove: gr });
    await write(`same-melody/${name}.wav`, w.bytes);
    same[name] = { groove: gr, ...w.info };
    log(`same melody ${name}: peak ${w.info.peak}`);
  }
  same.note = '同一段 reference lead（時間、音高、時值、力度未改），用 App 內「包含目前鼓點」的同一個離線渲染路徑輸出。';
  report.sameMelody = same;
  // 3. inspiration pieces
  const insp: Record<string, unknown> = {};
  for (const pc of pieces()) {
    const text = exportWild(pc.project);
    const ok = parseWild(text);
    if (!ok.ok) throw new Error(`${pc.id}: ${ok.errors.join(' ')}`);
    await write(`inspiration/${pc.id}.wild.json`, text);
    const m = await wav(pc.project);
    await write(`inspiration/${pc.id}.wav`, m.bytes);
    const d = await wav(pc.project, { groove: pc.groove });
    await write(`inspiration/${pc.id}-with-${pc.groove}.wav`, d.bytes);
    insp[pc.id] = { title: pc.project.title, tempo: pc.project.tempoBpm, mode: pc.project.assistance.mode, tracks: pc.project.tracks.map((t) => t.name), notes: pc.project.notes.length, fractional: pc.project.notes.filter((n) => !Number.isInteger(n.pitch)).length, curves: pc.project.notes.filter((n) => n.pitchCurve).length, steps: pc.steps, melodyWav: m.info, withGrooveWav: { groove: pc.groove, ...d.info } };
    log(`piece ${pc.id}: ${pc.project.notes.length} notes; ${m.info.seconds}s peak ${m.info.peak}`);
  }
  report.inspiration = insp;
  // 4. fixture regression after 1.1
  const reg: Record<string, unknown> = {};
  for (const [name, fx] of [['melody-reference', refFixture], ['free-pitch', freeFixture]] as const) {
    const out = exportWild(parseWild(JSON.stringify(fx)).project!);
    await write(`roundtrip/${name}.roundtrip.wild.json`, out);
    reg[name] = { semanticEqual: semanticEqual(fx, JSON.parse(out)) };
  }
  report.fixtureRegression = reg;
  await write('report.json', JSON.stringify(report, null, 2));
  log('done');
}
