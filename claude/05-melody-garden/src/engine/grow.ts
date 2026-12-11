/**
 * MELODIC GROWTH (spec §8): the phrase gets a NEXT phrase. Evolution works inside the
 * original time range; growth only ADDS material after it. The original phrase is a
 * protected span: every original note stays identical (checked by validateConstraints).
 *
 * The new phrase is built from the original's own material — its rhythm cells, its
 * contour, its last pitch and direction, a motif the person marked — so what grows is
 * recognisably the same plant, not a new random tune.
 */
import { makeRng, type Rng } from '@core/domain/rng';
import { describe, exactSig, mkNote, nid, noteEnd, slice, sorted } from './mel';
import { validateConstraints } from './locks';
import { summarize, type Batch } from './evolve';
import type { PitchSpace } from './space';
import { ENGINE_VERSION, NO_LOCKS, type EnvPrefs, type Mel, type Note } from './types';

export type GrowDir = 'again' | 'restate' | 'continue' | 'answer' | 'turn' | 'climb' | 'calm' | 'hesitate' | 'recall' | 'conclude';
export const GROW_DIRS: Array<{ id: GrowDir; name: string; hint: string; p0: boolean }> = [
  { id: 'again', name: '再說一次', hint: '把這句（或你標記的核心動機）原樣再說一次', p0: true },
  { id: 'restate', name: '換句話說', hint: '同樣的節奏或輪廓，說出一點不一樣的內容', p0: true },
  { id: 'continue', name: '繼續說', hint: '從最後幾個音的方向接下去，不跳到新主題', p0: true },
  { id: 'answer', name: '有人回答', hint: '用相反的方向或留白回應，最後落地', p0: true },
  { id: 'hesitate', name: '欲言又止', hint: '說一半就停，留下安靜', p0: true },
  { id: 'recall', name: '回到從前', hint: '把家族裡祖先的核心動機帶回來', p0: true },
  { id: 'conclude', name: '說完了', hint: '有結尾感的一句；也可以停在懸念或留白', p0: true },
  { id: 'turn', name: '突然轉折', hint: '換一種節奏和音域，但從剛剛的音接過去', p0: false },
  { id: 'climb', name: '越說越激動', hint: '更密、更高、更用力（不一定全部）', p0: false },
  { id: 'calm', name: '慢慢平靜', hint: '音變少、變長、往下、變輕', p0: false },
];
export const growName = (d: string) => GROW_DIRS.find((x) => x.id === d)?.name ?? d;

export interface GrowRequest {
  parent: Mel;
  parentId: string;
  dir: GrowDir;
  /** Ticks to add (1, 2, 4 bars or the phrase's own length). */
  addTicks: number;
  /** Silence at the start of the new phrase (下一句起點／留白). */
  startOffset?: number;
  /** Notes the person marked as the core motif (default: the first few). */
  coreIds?: string[];
  /** An ancestor's line for 「回到從前」. */
  ancestor?: { id: string; mel: Mel; name: string } | null;
  space: PitchSpace;
  prefs: EnvPrefs;
  seed: number;
  count?: number;
}

interface G { src: Note[]; L: number; at: number; len: number; space: PitchSpace; prefs: EnvPrefs; rng: Rng; core: Note[]; ancestor?: GrowRequest['ancestor'] }
type Grower = (g: G) => { notes: Note[]; tactic: string } | { fail: string };

const r4 = (v: number) => Math.round(v * 10000) / 10000;
const clampV = (v: number) => Math.max(0.05, Math.min(1, r4(v)));

/** The original rhythm (onset, length, velocity relative to its clip), tiled to fill `len` from `at`. */
function tileRhythm(src: Note[], L: number, at: number, len: number): Array<{ t: number; d: number; v: number }> {
  const out: Array<{ t: number; d: number; v: number }> = [];
  if (!src.length) return out;
  for (let k = 0; k * L < len; k++) for (const n of src) {
    const t = at + k * L + n.startTick;
    if (t >= at + len) continue;
    out.push({ t, d: Math.min(n.durationTicks, at + len - t), v: n.velocity });
  }
  return out.sort((a, b) => a.t - b.t);
}

const contourSteps = (src: Note[]) => src.slice(1).map((n, i) => { const d = n.pitch - src[i].pitch; return d === 0 ? 0 : Math.sign(d) * Math.max(1, Math.min(4, Math.round(Math.abs(d) / 1.8))); });

function place(rh: Array<{ t: number; d: number; v: number }>, pitches: number[], _g: G): Note[] {
  return rh.map((r, i) => mkNote(r.t, Math.max(30, r.d), Math.max(0, Math.min(127, pitches[i])), clampV(r.v)));
}

const again: Grower = (g) => {
  const useCore = g.core.length && g.core.length < g.src.length && g.rng.next() < 0.5;
  const base = useCore ? g.core : g.src;
  const L = useCore ? Math.max(...base.map(noteEnd)) - Math.min(...base.map((n) => n.startTick)) + 240 : g.L;
  const off = useCore ? Math.min(...base.map((n) => n.startTick)) : 0;
  const notes: Note[] = [];
  for (let k = 0; k * L < g.len; k++) for (const n of base) {
    const t = g.at + k * L + n.startTick - off;
    if (t >= g.at + g.len) continue;
    const x: Note = { ...n, id: nid(), startTick: t, durationTicks: Math.min(n.durationTicks, g.at + g.len - t) };
    if (x.durationTicks !== n.durationTicks && x.pitchCurve) x.pitchCurve = x.pitchCurve.filter((c) => c.tickOffset <= x.durationTicks);
    notes.push(x);
  }
  return { notes, tactic: useCore ? '只重複核心動機' : '整句原樣再說一次' };
};

const restate: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (!rh.length) return { fail: '原句沒有音' };
  if (g.rng.next() < 0.5) {
    // same rhythm, the contour moved: start a step or two away and keep the motif's steps
    const steps = contourSteps(g.src);
    let p = g.space.step(g.src[0].pitch, g.rng.next() < 0.5 ? 2 : -1, g.at);
    const ps = rh.map((r, i) => { if (i) p = g.space.step(p, steps[(i - 1) % Math.max(1, steps.length)] ?? 0, r.t); return p; });
    return { notes: place(rh, ps, g), tactic: '同樣的節奏，從別的高度照著輪廓說' };
  }
  // same pitches, a new rhythm: dotted ↔ even (lengths traded inside each pair)
  const ps = g.src.map((n) => n.pitch);
  const rr = rh.slice(0, ps.length * Math.ceil(rh.length / Math.max(1, ps.length)));
  const out = rr.map((r) => ({ ...r }));
  for (let i = 0; i + 1 < out.length; i += 2) {
    const a = out[i], b = out[i + 1];
    const span = b.t - a.t;
    if (span < 240) continue;
    const nb = a.t + Math.round(span * (g.rng.next() < 0.5 ? 0.75 : 0.5) / 120) * 120;
    if (nb <= a.t || nb >= g.at + g.len) continue;
    a.d = Math.max(60, nb - a.t - 20);
    b.d = Math.max(60, b.d + (b.t - nb)); b.t = nb;
    if (b.t + b.d > g.at + g.len) b.d = g.at + g.len - b.t;
  }
  return { notes: place(out, out.map((_, i) => ps[i % ps.length]), g), tactic: '同樣的音，換一種長短的節奏' };
};

const cont: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (!rh.length) return { fail: '原句沒有音' };
  const tail = g.src.slice(-3);
  const trend = tail.length > 1 ? Math.sign(tail[tail.length - 1].pitch - tail[0].pitch) || (g.rng.next() < 0.5 ? 1 : -1) : 1;
  let p = tail[tail.length - 1].pitch;
  const turnAt = Math.max(2, Math.floor(rh.length * (0.4 + g.rng.next() * 0.3)));
  const ps = rh.map((r, i) => {
    const dir = i < turnAt ? trend : -trend;
    const big = g.rng.next() < 0.2 * (1 - g.prefs.smooth);
    p = g.space.step(p, dir * (big ? 2 : 1) * (g.rng.next() < 0.15 ? 0 : 1), r.t);
    return p;
  });
  return { notes: place(rh, ps, g), tactic: `順著最後幾個音的方向（${trend > 0 ? '往上' : '往下'}）走，再轉回來` };
};

const answer: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (!rh.length) return { fail: '原句沒有音' };
  const steps = contourSteps(g.src).map((s) => -s);
  const last = g.src[g.src.length - 1].pitch;
  let p = g.space.step(last, steps[0] ? -Math.sign(steps[0]) : 1, rh[0].t);
  const ps = rh.map((r, i) => { if (i) p = g.space.step(p, steps[(i - 1) % Math.max(1, steps.length)] ?? 0, r.t); return p; });
  // land: the last answer note goes home (the chord root when the harmony is known there)
  const lastR = rh[rh.length - 1];
  const core = g.space.coreAt(lastR.t);
  const want = core ? core[0] : ((g.space.root % 12) + 12) % 12;
  let home = ps[ps.length - 1];
  for (let q = Math.floor(home) - 6; q <= Math.ceil(home) + 6; q++) if (((q % 12) + 12) % 12 === want && Math.abs(q - ps[ps.length - 1]) < Math.abs(home - ps[ps.length - 1]) + (((Math.round(home) % 12) + 12) % 12 === want ? 0 : 99)) home = q;
  ps[ps.length - 1] = home;
  const tactic = g.rng.next() < 0.4 ? '先留一拍空白再回答，方向相反，最後落地' : '同樣的步伐、相反的方向，最後落地';
  let rr = rh;
  if (tactic.startsWith('先留') && rh.length > 2) rr = rh.filter((r) => r.t >= g.at + 960).length ? rh.filter((r) => r.t >= g.at + 960) : rh;
  return { notes: place(rr, ps.slice(ps.length - rr.length), g), tactic };
};

const hesitate: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (rh.length < 2) return { fail: '原句太短' };
  const half = rh.slice(0, Math.max(1, Math.ceil(rh.length / (g.rng.next() < 0.5 ? 2 : 3))));
  let p = g.src[0].pitch;
  const steps = contourSteps(g.src);
  const ps = half.map((r, i) => { if (i) p = g.space.step(p, steps[(i - 1) % Math.max(1, steps.length)] ?? 1, r.t); return p; });
  // leave the last word hanging: a step above, never home
  const lastP = g.space.step(ps[ps.length - 1], 1, half[half.length - 1].t);
  ps[ps.length - 1] = lastP;
  const notes = place(half, ps, g);
  if (g.rng.next() < 0.5 && half.length >= 2 && g.len >= 3840) {
    // a second fragment after the silence, softer, still unfinished
    const at = g.at + Math.round(g.len * 0.6 / 240) * 240;
    if (at + 480 <= g.at + g.len) { notes.push(mkNote(at, 360, g.space.step(lastP, 1, at), 0.45)); notes.push(mkNote(at + 480, Math.min(720, g.at + g.len - at - 480), g.space.step(lastP, 2, at + 480), 0.4)); }
    return { notes, tactic: '說一半就停，再小聲補兩個音' };
  }
  return { notes, tactic: '說一半就停，留下安靜' };
};

const recall: Grower = (g) => {
  // a first-generation line has no ancestor: the return is to its own opening (the motif it began with)
  const own = !g.ancestor || !g.ancestor.mel.notes.length;
  if (own && !g.src.length) return { fail: '還沒有可以回去的動機' };
  const an = own ? [...g.src] : sorted(g.ancestor!.mel);
  const first = an[0].startTick;
  // the ancestor's core motif: what fits in its first bar (at least three notes)
  let motif = an.filter((n) => n.startTick < first + 3840);
  if (motif.length < 3) motif = an.slice(0, Math.min(4, an.length));
  const span = Math.max(...motif.map(noteEnd)) - first;
  const notes: Note[] = [];
  const reps = g.len >= span * 2 + 960 && g.rng.next() < 0.5 ? 2 : 1;
  for (let k = 0; k < reps; k++) for (const n of motif) {
    const t = g.at + k * (span + 480) + n.startTick - first;
    if (t >= g.at + g.len) continue;
    notes.push({ ...n, id: nid(), startTick: t, durationTicks: Math.min(n.durationTicks, g.at + g.len - t), pitchCurve: n.pitchCurve && n.durationTicks <= g.at + g.len - t ? n.pitchCurve : undefined });
  }
  return { notes: notes.map((n) => { if (!n.pitchCurve) delete n.pitchCurve; return n; }), tactic: own ? '它是第一代：把這一句自己開頭的動機原樣帶回來' : `帶回祖先「${g.ancestor!.name}」的核心動機（原本的高度與時間）` };
};

const conclude: Grower = (g) => {
  const last = g.src[g.src.length - 1].pitch;
  const kind = g.rng.next();
  const home = g.space.home(last);
  const notes: Note[] = [];
  const beats = Math.max(2, Math.min(4, Math.floor(g.len / 960) - 1));
  const dir = home <= last ? -1 : 1;
  const tones: number[] = [];
  let p = last;
  for (let i = 0; i < beats - 1; i++) { p = g.space.step(p, dir, g.at + i * 960); tones.push(p); }
  if (kind < 0.55) {
    tones.push(home);
    tones.forEach((tp, i) => { const t = g.at + i * 960; const final = i === tones.length - 1; notes.push(mkNote(t, final ? Math.min(g.len - i * 960 - 240, 1920) : 900, tp, final ? 0.66 : 0.6 - i * 0.03)); });
    return { notes, tactic: '一步一步走回家，最後一個音拉長' };
  }
  if (kind < 0.8) {
    const t = g.at;
    notes.push(mkNote(t, 900, tones[0] ?? last, 0.6), mkNote(t + 960, 960, home, 0.55));
    return { notes, tactic: '很快回家，後面留下安靜' };
  }
  // suspended: end on the fifth above home, held
  const fifth = g.space.step(home, 4, g.at);
  notes.push(mkNote(g.at, 900, tones[0] ?? last, 0.58), mkNote(g.at + 960, Math.min(g.len - 1200, 2400), fifth, 0.6));
  return { notes, tactic: '停在懸著的音上，不完全結束' };
};

const turn: Grower = (g) => {
  const d = describe({ notes: g.src, lengthTicks: g.L });
  const dense = d.density > 5;
  const notes: Note[] = [];
  const last = g.src[g.src.length - 1].pitch;
  let p = g.space.step(last, g.rng.next() < 0.5 ? 3 : -3, g.at);
  const step = dense ? 960 : 240;
  const dur = dense ? 900 : 200;
  const n = Math.max(2, Math.min(16, Math.floor(g.len * 0.75 / step)));
  for (let i = 0; i < n; i++) { const t = g.at + i * step; if (t + 60 > g.at + g.len) break; notes.push(mkNote(t, dur, p, dense ? 0.6 : 0.68 - (i % 4 === 0 ? 0 : 0.08))); p = g.space.step(p, dense ? (g.rng.next() < 0.5 ? -1 : 2) : [1, 1, -2, 1][i % 4], t); }
  return { notes, tactic: dense ? '突然變成長長的音，換一個高度' : '突然跑起來，換一個高度' };
};

const climb: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (!rh.length) return { fail: '原句沒有音' };
  const extra: typeof rh = [];
  for (const r of rh) if (r.d >= 480 && g.rng.next() < 0.6) { extra.push({ t: r.t + Math.round(r.d / 2 / 120) * 120, d: Math.round(r.d / 2) - 20, v: r.v }); r.d = Math.round(r.d / 2) - 20; }
  const all = [...rh, ...extra].sort((a, b) => a.t - b.t);
  const steps = contourSteps(g.src);
  let p = g.src[0].pitch;
  const ps = all.map((r, i) => { const lift = Math.floor((i / all.length) * 4); if (i) p = g.space.step(p, (steps[(i - 1) % Math.max(1, steps.length)] ?? 1), r.t); return g.space.step(p, lift, r.t); });
  return { notes: place(all.map((r, i) => ({ ...r, v: Math.min(1, r.v + 0.05 + i * 0.01) })), ps, g), tactic: '更密、越來越高、越來越用力' };
};

const calm: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len).filter((_r, i) => i % 2 === 0);
  if (!rh.length) return { fail: '原句沒有音' };
  let p = g.src[g.src.length - 1].pitch;
  const ps = rh.map((r) => { p = g.space.step(p, -1, r.t); return p; });
  const out = rh.map((r, i) => ({ ...r, d: Math.min((rh[i + 1]?.t ?? g.at + g.len) - r.t - 40, r.d * 2), v: Math.max(0.2, r.v * (0.85 - i * 0.04)) }));
  return { notes: place(out, ps, g), tactic: '音變少、變長、往下、變輕' };
};

/**
 * The world's conditions on the NEW phrase only (§9: an environment really changes what grows):
 * density thins or splits notes, rests open breaths, lengthen stretches / shortens notes,
 * syncopation pulls some on-beat onsets a sixteenth early, crossGroup leans onsets onto a
 * 3+3+2 grouping, spread widens the dynamics, glide slides into notes in zero gravity.
 * 「再說一次」 is exempt (it repeats exactly). Pitches stay in the space (snap is the space's own).
 */
function shapeByWorld(notes: Note[], g: G, dir: GrowDir): { notes: Note[]; said: string[] } {
  const p = g.prefs;
  if (dir === 'again' || !notes.length) return { notes, said: [] };
  const rng = g.rng;
  const end = g.at + g.len;
  const said = new Set<string>();
  let out = [...notes].sort((a, b) => a.startTick - b.startTick).map((n) => ({ ...n }));
  const metricW = (t: number) => { const m = t % 3840; return m === 0 ? 1 : m % 1920 === 0 ? 0.8 : m % 960 === 0 ? 0.7 : m % 480 === 0 ? 0.45 : 0.25; };
  // density
  if (p.density < -0.05 && out.length > 2) {
    const keep = out.filter((n, i) => i === 0 || i === out.length - 1 || metricW(n.startTick) >= 0.7 || rng.next() > -p.density * 0.7);
    if (keep.length < out.length) { out = keep; said.add('音更少'); }
  } else if (p.density > 0.05) {
    const next: Note[] = [];
    for (const n of out) {
      if (n.durationTicks >= 720 && rng.next() < p.density * 0.7) {
        const h = Math.round(n.durationTicks / 2 / 120) * 120;
        next.push({ ...n, durationTicks: h }, { ...n, id: nid(), startTick: n.startTick + h, durationTicks: n.durationTicks - h, pitch: g.space.step(n.pitch, rng.next() < 0.5 ? 1 : -1, n.startTick + h), velocity: clampV(n.velocity * 0.9), pitchCurve: undefined });
        said.add('音更密');
      } else next.push(n);
    }
    out = next.map((n) => { if (n.pitchCurve === undefined) { const { pitchCurve: _c, ...r } = n; return r as Note; } return n; });
  }
  // syncopation / 3+3+2
  if (p.syncopation > 0.3 || p.crossGroup) {
    const grid = [0, 3, 6, 8, 11, 14].map((x) => x * 240);
    for (let i = 0; i < out.length; i++) {
      const n = out[i];
      const prevStart = i ? out[i - 1].startTick : g.at - 1;
      let t = n.startTick;
      if (p.crossGroup && rng.next() < 0.6) { const bar = Math.floor(t / 3840) * 3840; const near = grid.map((x) => bar + x).reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), bar); t = near; }
      else if (p.syncopation > 0.3 && metricW(t) >= 0.7 && rng.next() < p.syncopation * 0.6) t = t - 240;
      if (t !== n.startTick && t > prevStart && t >= g.at && t < end) { n.durationTicks += n.startTick - t; n.startTick = t; said.add(p.crossGroup ? '三三二的分組' : '搶拍'); }
    }
  }
  // lengths: lengthen / shorten, then breaths
  for (let i = 0; i < out.length; i++) {
    const n = out[i];
    const nextStart = i + 1 < out.length ? out[i + 1].startTick : end;
    const room = Math.max(1, nextStart - n.startTick);
    let d = n.durationTicks;
    if (Math.abs(p.lengthen - 1) > 0.05) { d = Math.round(d * p.lengthen); said.add(p.lengthen > 1 ? '音更長' : '音更短'); }
    if (p.rests > 0.5 && i + 1 < out.length && rng.next() < (p.rests - 0.4)) { d = Math.min(d, room - 240); said.add('多一點呼吸'); }
    n.durationTicks = Math.max(60, Math.min(room - (i + 1 < out.length ? 20 : 0), d));
    if (n.pitchCurve) { n.pitchCurve = n.pitchCurve.filter((c) => c.tickOffset <= n.durationTicks); if (!n.pitchCurve.length || n.pitchCurve[0].tickOffset !== 0) delete n.pitchCurve; }
  }
  // dynamics spread
  if (p.spread > 0.3) { for (const n of out) n.velocity = clampV(n.velocity + (rng.next() - 0.5) * p.spread * 0.5); said.add('力度起伏更大'); }
  // glide (zero gravity only)
  if (p.glide && g.space.freedom === 'zero-gravity') {
    for (let i = 1; i < out.length; i++) {
      const n = out[i], d = out[i - 1].pitch - n.pitch;
      if (!n.pitchCurve && Math.abs(d) >= 1.5 && Math.abs(d) <= 7 && n.durationTicks >= 240 && rng.next() < 0.5) { n.pitchCurve = [{ tickOffset: 0, semitones: r4(d) }, { tickOffset: Math.min(n.durationTicks, 180), semitones: 0 }]; said.add('滑進音裡'); }
    }
  }
  return { notes: out, said: [...said] };
}

const GROWERS: Record<GrowDir, Grower> = { again, restate, continue: cont, answer, hesitate, recall, conclude, turn, climb, calm };

/**
 * extend(parent, range, direction, …): 3–6 candidates of 「原句＋下一句」. The original
 * is never changed (a protected span over [0, L) is validated on every candidate).
 */
export function extend(req: GrowRequest): Batch {
  const count = Math.max(1, Math.min(6, req.count ?? 4));
  const src = sorted(req.parent);
  const L = req.parent.lengthTicks;
  const off = Math.max(0, Math.min(req.addTicks - 240, req.startOffset ?? 0));
  const batch: Batch = { id: nid(), parentIds: [req.parentId, ...(req.ancestor ? [req.ancestor.id] : [])], kind: 'grow', candidates: [], skipped: [], locks: ['原句（前 ' + (L / 3840).toFixed(2).replace(/\.?0+$/, '') + ' 小節）完全不動'], seed: req.seed, createdAt: Date.now() };
  if (!src.length) { batch.skipped.push({ label: growName(req.dir), reason: '原句還沒有音：先畫幾個音再生長' }); return batch; }
  const core = req.coreIds?.length ? src.filter((n) => req.coreIds!.includes(n.id)) : src.slice(0, Math.min(3, src.length));
  const lock = { ...NO_LOCKS, protect: [{ startTick: 0, endTick: L }] };
  const rng0 = makeRng(req.seed);
  const seen = new Set<string>();
  let lastFail = '';
  for (let a = 0; a < count * 6 && batch.candidates.length < count; a++) {
    const seed = (rng0.next() * 4294967295) >>> 0;
    const res = GROWERS[req.dir]({ src, L, at: L + off, len: req.addTicks - off, space: req.space, prefs: req.prefs, rng: makeRng(seed), core, ancestor: req.ancestor });
    if ('fail' in res) { lastFail = res.fail; break; }
    const shaped = shapeByWorld(res.notes.filter((n) => n.startTick >= L), { src, L, at: L + off, len: req.addTicks - off, space: req.space, prefs: req.prefs, rng: makeRng(seed ^ 0x5bd1e995), core }, req.dir);
    const added = shaped.notes.filter((n) => n.startTick >= L && n.startTick < L + req.addTicks).map((n) => {
      const x = { ...n, durationTicks: Math.max(1, Math.min(n.durationTicks, L + req.addTicks - n.startTick)) };
      if (x.pitchCurve) { x.pitchCurve = x.pitchCurve.filter((c) => c.tickOffset <= x.durationTicks); if (!x.pitchCurve.length) delete x.pitchCurve; }
      return x;
    });
    const mel: Mel = { notes: [...req.parent.notes, ...added], lengthTicks: L + req.addTicks };
    const v = validateConstraints(req.parent, mel, lock, { allowLength: true });
    if (!v.ok) continue;
    const sig = exactSig({ notes: added.map((n) => ({ ...n, startTick: n.startTick - L })), lengthTicks: req.addTicks });
    if (seen.has(sig)) continue;
    seen.add(sig);
    const s = summarize(req.parent, mel, ['原句完全不動']);
    batch.candidates.push({
      id: nid(), mel, seed, algorithmVersion: ENGINE_VERSION, lockSpec: lock, parentIds: batch.parentIds, span: [L, L + req.addTicks], changedIds: added.map((n) => n.id),
      op: { kind: 'grow', label: growName(req.dir), params: { direction: req.dir, addTicks: req.addTicks, startOffset: off, tactic: res.tactic, world: shaped.said } },
      summary: { changed: [res.tactic, `加了 ${added.length} 個音`, ...(shaped.said.length ? [`環境：${shaped.said.join('、')}`] : []), ...s.changed.filter((c) => c.startsWith('長度'))], kept: s.kept.filter((k) => k !== '長度一樣') },
    });
  }
  if (!batch.candidates.length) batch.skipped.push({ label: growName(req.dir), reason: lastFail || '這次沒有可用的下一句（換個方向或長度試試）' });
  return batch;
}

/** The new phrase only (for the phrase journey), as its own clip. */
export function nextPhraseOnly(grown: Mel, originalLength: number): Mel {
  return slice(grown, originalLength, grown.lengthTicks, 'cut').mel;
}
