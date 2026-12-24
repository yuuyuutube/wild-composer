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
import { CELLS, cadencePitch, contourLine, isStrong, landingRhythm, shiftLine, tileCell, toNotes, type Slot } from './phrase';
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

const BAR = 3840;
/** Where new phrases may go: around the original's own register, a little wider. */
const regOf = (g: G) => { const ps = g.src.map((n) => n.pitch); return { low: Math.max(36, Math.min(...ps) - 5), high: Math.min(96, Math.max(...ps) + 7) }; };
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
/** The opening idea: what sounds in the first bar of the phrase (2–6 notes). */
function motifOf(src: Note[]): Note[] {
  const first = src[0].startTick;
  let m = src.filter((n) => n.startTick < Math.floor(first / BAR) * BAR + BAR);
  if (m.length < 2) m = src.slice(0, Math.min(3, src.length));
  return m.slice(0, 6);
}

const restate: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (!rh.length) return { fail: '原句沒有音' };
  if (g.rng.next() < 0.55) {
    // the same rhythm and contour, said from another height (a diatonic restatement), ending open
    const k = [2, -2, 3, -1][Math.floor(g.rng.next() * 4)];
    const ps = shiftLine(g.src.map((n) => n.pitch), rh, k, g.space);
    const last = rh[rh.length - 1];
    ps[ps.length - 1] = cadencePitch(g.rng.next() < 0.5 ? 'half' : 'open', ps[ps.length - 1], g.space, last.t);
    return { notes: toNotes(rh, ps), tactic: `同樣的節奏和輪廓，從${k > 0 ? '高' : '低'} ${Math.abs(k)} 階的地方再說一次，停在還沒說完的音` };
  }
  // same pitches, a new rhythm: dotted ↔ even (lengths traded inside each pair)
  const ps = g.src.map((n) => n.pitch);
  const out = rh.map((r) => ({ ...r }));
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
  return { notes: toNotes(out, out.map((_, i) => ps[i % ps.length])), tactic: '同樣的音，換一種長短的節奏' };
};

/** 繼續說: the opening motif comes back one or two steps higher / lower each time (a sequence), then pauses on an open note. */
const cont: Grower = (g) => {
  const motif = motifOf(g.src);
  const tail = g.src.slice(-3);
  const trend = tail.length > 1 ? Math.sign(tail[tail.length - 1].pitch - tail[0].pitch) || (g.rng.next() < 0.5 ? 1 : -1) : 1;
  const k = (g.rng.next() < 0.75 ? 1 : 2) * (g.rng.next() < 0.7 ? trend : -trend);
  const bar0 = Math.floor(motif[0].startTick / BAR) * BAR;
  const span = Math.max(BAR / 2, Math.ceil((Math.max(...motif.map(noteEnd)) - bar0) / (BAR / 2)) * (BAR / 2));
  const slots: Slot[] = [], src: number[] = [];
  for (let c = 0; c * span < g.len; c++) for (const n of motif) {
    const t = g.at + c * span + (n.startTick - bar0);
    if (t >= g.at + g.len - 120) continue;
    slots.push({ t, d: Math.min(n.durationTicks, g.at + g.len - t), v: n.velocity * (1 + c * 0.04) });
    src.push(g.space.step(n.pitch, k * (c + 1), t));
  }
  if (slots.length < 2) return { fail: '這一句太長，裝不下一次模進（加長下一句試試）' };
  const ps = slots.map((s, i) => g.space.fit(src[i], s.t, isStrong(s.t, s.d), k > 0 ? 1 : -1));
  // the last note breathes on an open degree, held to the end of its bar
  const last = slots[slots.length - 1];
  last.d = Math.max(last.d, Math.min(1440, g.at + g.len - last.t - 120));
  ps[ps.length - 1] = cadencePitch('half', ps[ps.length - 1], g.space, last.t);
  return { notes: toNotes(slots, ps), tactic: `開頭的動機每次${k > 0 ? '往上' : '往下'}移 ${Math.abs(k)} 階再說（模進），最後停在還沒說完的音` };
};

/** 有人回答: starts like the question (parallel period) or mirrors it, and LANDS home on a strong beat. */
const answer: Grower = (g) => {
  const rh0 = tileRhythm(g.src, g.L, g.at, g.len);
  if (!rh0.length) return { fail: '原句沒有音' };
  const { low, high } = regOf(g);
  const pick = g.rng.next();
  const late = pick > 0.75;
  const mid = g.rng.next() < 0.35;
  let rh = landingRhythm(late ? rh0.filter((s) => s.t >= g.at + 960) : rh0, g.at, g.len, mid);
  if (rh.length < 2) rh = landingRhythm(rh0, g.at, g.len, mid);
  const land = rh[rh.length - 1];
  const src = g.src.map((n) => n.pitch);
  const target = cadencePitch('full', mean(src) - 1, g.space, land.t);
  if (pick < 0.45 && rh.length >= 3) {
    // parallel period: the answer begins exactly as the question began, then turns home
    const keep = Math.max(1, Math.min(rh.length - 2, rh.filter((s) => s.t < g.at + Math.min(g.len, g.L) / 2).length));
    const head = rh.slice(0, keep).map((_, i) => src[i % src.length]);
    const tail = contourLine(rh.slice(keep - 1), head[keep - 1], target, g.rng.next() < 0.5 ? 2 : -1, g.space, low, high);
    return { notes: toNotes(rh, [...head, ...tail.slice(1)]), tactic: '開頭和問句一樣，後半轉向，落在主音上（平行樂段）' };
  }
  // mirror: the question's steps upside down, landing home
  const steps = contourSteps(g.src).map((s) => -s);
  // the mirrored answer starts around the middle of the question's register (not under it)
  let p = g.space.fit(mean(src) + (steps[0] ? -Math.sign(steps[0]) * 2 : 0), rh[0].t, true);
  const body = rh.slice(0, -1).map((s, i) => {
    if (i) p = g.space.fit(g.space.step(p, steps[(i - 1) % Math.max(1, steps.length)] ?? 0, s.t), s.t, isStrong(s.t, s.d));
    p = Math.max(low, Math.min(high, p));
    return p;
  });
  const ps = [...body, target];
  if (ps.length >= 3 && Math.abs(ps[ps.length - 2] - target) > 4) ps[ps.length - 2] = g.space.step(target, ps[ps.length - 2] > target ? 1 : -1, rh[rh.length - 2].t);
  return { notes: toNotes(rh, ps), tactic: late ? '先空一拍，再用相反的方向回答，落在主音上' : '同樣的步伐、相反的方向，落在主音上' };
};

const hesitate: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (rh.length < 2) return { fail: '原句太短' };
  const half = rh.slice(0, Math.max(2, Math.ceil(rh.length / (g.rng.next() < 0.5 ? 2 : 3))));
  const ps = half.map((s, i) => g.space.fit(g.src[i % g.src.length].pitch, s.t, isStrong(s.t, s.d)));
  // the last word hangs on the second or the fifth, a little longer, never home
  const lastS = half[half.length - 1];
  ps[ps.length - 1] = cadencePitch('half', ps[ps.length - 1] + 1, g.space, lastS.t);
  lastS.d = Math.min(Math.max(lastS.d, 720), g.at + g.len - lastS.t);
  const notes = toNotes(half, ps);
  if (g.rng.next() < 0.5 && g.len >= BAR) {
    // after the silence, two soft notes that still don't finish the sentence
    const at = g.at + Math.round(g.len * 0.62 / 480) * 480;
    if (at + 960 <= g.at + g.len) {
      const a1 = g.space.step(ps[ps.length - 1], 1, at);
      notes.push(mkNote(at, 400, a1, 0.42), mkNote(at + 480, Math.min(960, g.at + g.len - at - 480), g.space.step(a1, -1, at + 480), 0.38));
      return { notes, tactic: '說一半就停在懸著的音，安靜之後小聲補兩個音' };
    }
  }
  return { notes, tactic: '說一半就停在懸著的音，留下安靜' };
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

/** 說完了: the opening cell once more (so you know whose ending it is), then a line that lands. */
const conclude: Grower = (g) => {
  const { low, high } = regOf(g);
  const kind = g.rng.next();
  const bar0 = Math.floor(g.src[0].startTick / BAR) * BAR;
  const cell = g.src.filter((n) => n.startTick < g.src[0].startTick + 1920).slice(0, 4);
  const lift = g.rng.next() < 0.5 ? 0 : (g.rng.next() < 0.5 ? 1 : -1);
  const headS: Slot[] = cell.map((n) => ({ t: g.at + n.startTick - bar0, d: n.durationTicks, v: n.velocity })).filter((s) => s.t < g.at + g.len - 960);
  const headP = cell.slice(0, headS.length).map((n, i) => g.space.fit(g.space.step(n.pitch, lift, headS[i].t), headS[i].t, isStrong(headS[i].t, headS[i].d)));
  const after = headS.length ? Math.ceil((headS[headS.length - 1].t + 240) / 960) * 960 : g.at;
  const fill: Slot[] = [];
  for (let t = after; t < g.at + g.len - 240; t += 960) fill.push({ t, d: 900, v: 0.6 });
  const quick = kind > 0.55 && kind < 0.8;
  const hang = kind >= 0.8;
  const rh = landingRhythm([...headS, ...fill], g.at, quick ? Math.min(g.len, BAR) : g.len, quick);
  const land = rh[rh.length - 1];
  const target = cadencePitch(hang ? 'half' : 'full', mean(g.src.map((n) => n.pitch)) - 2, g.space, land.t);
  const k = Math.min(headP.length, rh.length - 1);
  const from = k ? headP[k - 1] : g.src[g.src.length - 1].pitch;
  const tail = contourLine(rh.slice(Math.max(0, k - 1)), from, target, g.rng.next() < 0.4 ? 2 : 0, g.space, low, high);
  const ps = [...headP.slice(0, k), ...tail.slice(k ? 1 : 0)];
  if (land.t + land.d < g.at + g.len - 240 && !quick) land.d = Math.min(2880, g.at + g.len - 240 - land.t);
  const what = hang ? '最後停在懸著的五度，不完全結束' : quick ? '很快落地，後面留下安靜' : '一步一步走回家，最後一個音落在強拍上拉長';
  return { notes: toNotes(rh, ps), tactic: `開頭的動機${lift ? (lift > 0 ? '高一階' : '低一階') : ''}再出現，${what}` };
};

/**
 * 突然轉折: a NEW one-bar idea (spacious ↔ running, another register, its own arc), then that idea
 * said again a step lower each bar (a sequence), and a last bar that pauses on an open degree —
 * the way a B section contrasts and still leads back.
 */
const turn: Grower = (g) => {
  const d = describe({ notes: g.src, lengthTicks: g.L });
  const dense = d.density > 4;
  const cells = dense ? CELLS.long : CELLS.run;
  const cell = cells[Math.floor(g.rng.next() * cells.length)];
  const barLen = Math.min(BAR, g.len);
  const idea = tileCell(cell, 0, barLen, dense ? 0.62 : 0.7);
  if (idea.length < 2) return { fail: '下一句太短' };
  const last = g.src[g.src.length - 1].pitch;
  const jump = (g.rng.next() < 0.5 ? 1 : -1) * (5 + Math.floor(g.rng.next() * 3));
  const from = g.space.fit(last + jump, g.at, true);
  const rise = (g.rng.next() < 0.5 ? 1 : -1) * (4 + Math.floor(g.rng.next() * 4));
  const ideaP = contourLine(idea.map((x) => ({ ...x, t: x.t + g.at })), from, g.space.snap(from + rise, g.at + barLen - 1), -Math.sign(rise) * 2, g.space, 45, 90);
  const bars = Math.max(1, Math.floor(g.len / BAR));
  const seq = g.rng.next() < 0.7 ? -1 : 1;
  const slots: Slot[] = [], ps: number[] = [];
  for (let k = 0; k < bars; k++) {
    const sl = idea.map((x) => ({ ...x, t: x.t + g.at + k * BAR }));
    const pk = k === 0 ? ideaP : shiftLine(ideaP, sl, seq * k, g.space);
    sl.forEach((x, i) => { if (x.t < g.at + g.len - 120) { slots.push(x); ps.push(pk[i]); } });
  }
  // the last bar pauses: its final note is held on an open degree (half cadence)
  if (bars > 1) {
    const lastBar = g.at + (bars - 1) * BAR;
    const keep = slots.filter((x) => x.t < lastBar + 1920);
    const n = keep.length;
    keep[n - 1] = { ...keep[n - 1], d: Math.max(keep[n - 1].d, Math.min(1920, g.at + g.len - keep[n - 1].t - 240)) };
    ps.length = n;
    ps[n - 1] = cadencePitch('half', ps[n - 1], g.space, keep[n - 1].t);
    return { notes: toNotes(keep, ps), tactic: `新的${dense ? '長音' : '跑動'}動機從${jump > 0 ? '高' : '低'}處進來，每小節${seq < 0 ? '往下' : '往上'}移一階（模進），最後停在懸著的音` };
  }
  ps[ps.length - 1] = cadencePitch('half', ps[ps.length - 1], g.space, slots[slots.length - 1].t);
  return { notes: toNotes(slots, ps), tactic: dense ? `突然變成長長的音，從${jump > 0 ? '高' : '低'}處接過來` : `突然跑起來，從${jump > 0 ? '高' : '低'}處接過來` };
};

const climb: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len);
  if (!rh.length) return { fail: '原句沒有音' };
  const extra: typeof rh = [];
  for (const r of rh) if (r.d >= 480 && g.rng.next() < 0.6) { extra.push({ t: r.t + Math.round(r.d / 2 / 120) * 120, d: Math.round(r.d / 2) - 20, v: r.v }); r.d = Math.round(r.d / 2) - 20; }
  const all = [...rh, ...extra].sort((a, b) => a.t - b.t).map((r, i, arr) => ({ ...r, v: Math.min(1, r.v + 0.05 + (i / arr.length) * 0.2) }));
  const top = Math.max(...g.src.map((n) => n.pitch));
  const from = g.space.fit(g.src[0].pitch, all[0].t, true);
  const to = cadencePitch('open', top + 4, g.space, all[all.length - 1].t);
  const ps = contourLine(all, from, to, 2, g.space, 45, Math.min(96, top + 9));
  return { notes: toNotes(all, ps), tactic: '更密、越來越高、越來越用力，停在最高的地方' };
};

const calm: Grower = (g) => {
  const rh = tileRhythm(g.src, g.L, g.at, g.len).filter((_r, i) => i % 2 === 0);
  if (!rh.length) return { fail: '原句沒有音' };
  const out = rh.map((r, i) => ({ ...r, d: Math.min((rh[i + 1]?.t ?? g.at + g.len) - r.t - 40, r.d * 2), v: Math.max(0.2, r.v * (0.85 - i * 0.04)) }));
  const last = g.src[g.src.length - 1].pitch;
  const to = cadencePitch(g.rng.next() < 0.6 ? 'full' : 'open', last - 5, g.space, out[out.length - 1].t);
  const ps = contourLine(out, g.space.fit(last, out[0].t, true), to, 0, g.space, 40, last + 2);
  return { notes: toNotes(out, ps), tactic: '音變少、變長、往下、變輕' };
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
