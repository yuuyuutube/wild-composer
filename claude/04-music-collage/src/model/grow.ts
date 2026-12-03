/**
 * GROW LITE: small, local variations of ONE pitched part inside one clip's window.
 * A variation never edits the block: it is a NEW block (same family, parent = source)
 * that differs only in that part, only inside that window. Everything else — other
 * parts, other clips using the same block, the seed — stays exactly as it was.
 *
 * Free pitch is respected: notes between semitones keep their fraction, curves keep
 * their shape (offsets scale with time); nothing is snapped unless the user's own
 * material was already on the scale.
 */
import type { Note, Project } from '@core/domain/types';
import { newId } from '@core/domain/ids';
import { stepPitch } from '@core/domain/scales';
import { semanticErrors } from '@core/storage/wmf';
import { roundPitch } from '@core/domain/music';
import { makeRng } from '@core/domain/rng';
import { deriveBlock } from './blocks';
import { BAR, BEAT, GROOVE_PART, type Block, type Clip } from './types';

export type GrowOp = 'again' | 'ending' | 'fewer' | 'slower' | 'octave' | 'rhythm' | 'response' | 'stranger' | 'mirror' | 'breed';

/**
 * Locks (P1): what every variation must keep exactly as it is. A candidate that cannot keep a
 * locked part is left out (and the user is told), never quietly changed.
 *   rhythm – every onset and length;  pitch – every pitch (and its curve), in order;
 *   head   – the opening motif (first notes);  tail – the last notes.
 */
export type GrowLock = 'rhythm' | 'pitch' | 'head' | 'tail';
export const GROW_LOCKS: Array<{ id: GrowLock; name: string; hint: string }> = [
  { id: 'rhythm', name: '節奏', hint: '每個音什麼時候出來、多長，都不變' },
  { id: 'pitch', name: '音高', hint: '每個音的高低和順序都不變' },
  { id: 'head', name: '開頭', hint: '開頭的動機不變' },
  { id: 'tail', name: '結尾', hint: '最後幾個音不變' },
];

/** The other parent for 育種 (a pitched part of another block, its whole length or a window). */
export interface Partner { block: Block; partId: string; offset: number; length: number }

export interface GrowDef { id: GrowOp; name: string; hint: string; tier: 'p0' | 'p1' }

export const GROWS: GrowDef[] = [
  { id: 'again', name: '原樣再說一次', hint: '把這一句在後面再放一次', tier: 'p0' },
  { id: 'ending', name: '換個結尾', hint: '前半句不變，只改最後幾個音', tier: 'p0' },
  { id: 'fewer', name: '少說一點', hint: '留下開頭的動機，中間少幾個音，長度不變', tier: 'p0' },
  { id: 'slower', name: '慢慢說', hint: '整句放慢，長度會變長', tier: 'p0' },
  { id: 'octave', name: '飛得更高／更低', hint: '整句換到更高或更低的地方，形狀不變', tier: 'p0' },
  { id: 'rhythm', name: '換一種說話方式', hint: '音的順序不變，只換節奏', tier: 'p0' },
  { id: 'response', name: '回應一句', hint: '在空檔裡放一句短短的回應，原句不動', tier: 'p1' },
  { id: 'stranger', name: '熟悉的陌生人', hint: '保留節奏或輪廓其中一個，改變另一個', tier: 'p1' },
  { id: 'mirror', name: '倒影', hint: '上下翻過來，節奏不變', tier: 'p1' },
  { id: 'breed', name: '育種', hint: '和另一句旋律生孩子：一個給節奏，一個給音', tier: 'p1' },
];

export interface GrowCandidate {
  id: string;
  label: string;
  /** The new block (not yet in the song or library). Null for 'again' (a pure repeat). */
  block: Block | null;
  /** For 'response': the part id in `block` that holds the answer (goes to a response lane). */
  responsePart?: string;
  /** Extra info shown to the user (new length …). */
  note?: string;
}

/** Notes of the part inside the clip's source window, in source time, sorted. */
export function windowNotes(b: Block, c: Clip): Note[] {
  return b.snapshot.notes
    .filter((n) => n.trackId === c.partId && n.startTick >= c.offset && n.startTick < c.offset + c.length && n.velocity > 0)
    .sort((x, y) => x.startTick - y.startTick || x.pitch - y.pitch);
}

export function canGrow(b: Block, c: Clip): string | null {
  if (c.partId === GROOVE_PART) return '鼓點不能用旋律變化';
  const part = b.parts.find((p) => p.id === c.partId);
  if (!part) return '找不到這個聲部';
  const ns = windowNotes(b, c);
  if (ns.length < 2) return '這一段音太少，沒辦法變化';
  // a chord part: most onsets have several notes → not a melody
  const onsets = new Map<number, number>();
  for (const n of ns) onsets.set(n.startTick, (onsets.get(n.startTick) ?? 0) + 1);
  const stacked = [...onsets.values()].filter((v) => v > 1).length;
  if (stacked > onsets.size / 2) return '這是和弦，不是一條旋律。可以帶去 02 改和聲，或帶去 01 加一條旋律';
  return null;
}

const scaleOf = (p: Project) => ({ pitchSnap: 'scale' as const, rootPitchClass: p.assistance.rootPitchClass, scaleIntervals: p.assistance.scaleIntervals });
const clampPitch = (x: number) => Math.max(0, Math.min(127, x));
const isFree = (n: Note) => !Number.isInteger(n.pitch);
const step = (p: Project, n: Note, dir: 1 | -1, k = 1) => {
  if (isFree(n)) return roundPitch(clampPitch(n.pitch + dir * 2 * k));
  let x = n.pitch;
  for (let i = 0; i < k; i++) x = stepPitch(x, dir, scaleOf(p));
  return clampPitch(x);
};

/** Locks in force while candidates are made (growCandidates is synchronous). */
let LOCKS: GrowLock[] = [];

const headCount = (ns: Note[]) => Math.min(3, Math.max(1, ns.length - 1));
const sameNotes = (a: Note[], b: Note[]) => a.length === b.length && a.every((n, i) => n.startTick === b[i].startTick && n.durationTicks === b[i].durationTicks && n.pitch === b[i].pitch && JSON.stringify(n.pitchCurve ?? null) === JSON.stringify(b[i].pitchCurve ?? null));
const byTime = (x: Note, y: Note) => x.startTick - y.startTick || x.pitch - y.pitch;

/** Put the locked parts of `old` back into `fresh`. Null = this variation cannot keep them. */
export function enforceLocks(old: Note[], fresh: Note[], locks: GrowLock[]): Note[] | null {
  if (!locks.length) return fresh;
  const o = [...old].sort(byTime);
  let out = [...fresh].sort(byTime);
  const rhythm = locks.includes('rhythm');
  const pitch = locks.includes('pitch');
  if (rhythm || pitch) {
    if (out.length !== o.length) return null;
    out = out.map((n, i) => ({
      ...n,
      ...(rhythm ? { startTick: o[i].startTick, durationTicks: o[i].durationTicks } : {}),
      ...(pitch ? { pitch: o[i].pitch, pitchCurve: o[i].pitchCurve } : {}),
    }));
  }
  if (locks.includes('head') && o.length > 1) {
    const k = headCount(o);
    const edge = o[k]?.startTick ?? Number.POSITIVE_INFINITY;
    out = [...o.slice(0, k).map((n) => ({ ...n })), ...out.filter((n) => n.startTick >= edge)];
  }
  if (locks.includes('tail') && o.length > 1) {
    const k = tailCount(o);
    const edge = o[o.length - k].startTick;
    out = [...out.filter((n) => n.startTick < edge), ...o.slice(-k).map((n) => ({ ...n }))];
  }
  out.sort(byTime);
  return sameNotes(o, out) ? null : out;
}

/** Make a snapshot where the part's notes inside [lo, hi) are replaced. */
function rebuild(b: Block, c: Clip, replace: (ns: Note[]) => Note[], opts: { length?: number } = {}): Project | null {
  const lo = c.offset;
  const hi = c.offset + c.length;
  const inWin = (n: Note) => n.trackId === c.partId && n.startTick >= lo && n.startTick < hi;
  const old = b.snapshot.notes.filter(inWin).sort((x, y) => x.startTick - y.startTick);
  const made = enforceLocks(old, replace(old.map((n) => ({ ...n }))), LOCKS);
  if (!made) return null;
  const fresh = made.map((n) => ({ ...n, id: newId('n'), trackId: c.partId }));
  const lengthTicks = Math.max(b.lengthTicks, opts.length ?? 0, ...fresh.map((n) => n.startTick + n.durationTicks));
  const p: Project = { ...b.snapshot, id: newId('var'), lengthTicks: Math.ceil(lengthTicks / BEAT) * BEAT, notes: [...b.snapshot.notes.filter((n) => !inWin(n)), ...fresh] };
  // keep curves legal after any duration change
  p.notes = p.notes.map((n) => (n.pitchCurve ? { ...n, pitchCurve: n.pitchCurve.filter((x) => x.tickOffset <= n.durationTicks) } : n));
  return semanticErrors(p).length ? null : p;
}

const derive = (b: Block, c: Clip, p: Project | null, op: GrowOp, label: string, params?: Record<string, unknown>) =>
  p ? deriveBlock(b, p, { op, label, partId: c.partId, params }) : null;

// ── the operations ────────────────────────────────────────────────────────

/** The last few notes (about the last bar, at least one, at most four). */
function tailCount(ns: Note[]): number {
  if (!ns.length) return 0;
  const end = ns[ns.length - 1].startTick;
  const k = ns.filter((n) => n.startTick >= end - BAR + 1).length;
  return Math.max(1, Math.min(4, k, Math.ceil(ns.length / 3)));
}

function endings(b: Block, c: Clip): GrowCandidate[] {
  const p = b.snapshot;
  const out: GrowCandidate[] = [];
  const root = p.assistance.rootPitchClass;
  // 1. land home: the last note goes to the nearest tonic, the one before steps toward it
  out.push({ id: 'ending-home', label: '回到家', block: derive(b, c, rebuild(b, c, (ns) => {
    const last = ns[ns.length - 1];
    if (!last) return ns;
    if (isFree(last)) { last.pitch = roundPitch(Math.round(last.pitch)); last.pitchCurve = undefined; }
    const base = Math.round(last.pitch);
    const d = ((root - (base % 12)) % 12 + 12) % 12;
    last.pitch = clampPitch(d <= 6 ? base + d : base + d - 12);
    last.durationTicks = Math.max(last.durationTicks, BEAT * 2);
    return ns;
  }), 'ending', '回到家', { kind: 'home' }) });
  // 2. leave it open: the last note rises a step or two (a question)
  out.push({ id: 'ending-open', label: '留個問號', block: derive(b, c, rebuild(b, c, (ns) => {
    const last = ns[ns.length - 1];
    const prev = ns[ns.length - 2];
    if (!last) return ns;
    last.pitch = step(p, last, 1, 2);
    if (prev) prev.pitch = step(p, prev, 1, 1);
    return ns;
  }), 'ending', '留個問號', { kind: 'open' }) });
  // 3. hold it: the last two notes become one long note (the earlier pitch), the rest untouched
  out.push({ id: 'ending-hold', label: '拉長收尾', block: derive(b, c, rebuild(b, c, (ns) => {
    if (ns.length < 2) return ns;
    const a = ns[ns.length - 2];
    const z = ns[ns.length - 1];
    const end = Math.min(c.offset + c.length, Math.max(z.startTick + z.durationTicks, z.startTick + BEAT * 2));
    a.durationTicks = Math.max(1, end - a.startTick);
    a.pitchCurve = a.pitchCurve?.filter((x) => x.tickOffset <= a.durationTicks);
    return ns.slice(0, -1);
  }), 'ending', '拉長收尾', { kind: 'hold' }) });
  // 4. a turn: the last notes step down and back up (ornament), same rhythm
  const k = tailCount(windowNotes(b, c));
  out.push({ id: 'ending-turn', label: '繞一下再落地', block: derive(b, c, rebuild(b, c, (ns) => {
    const t = ns.slice(-k);
    t.forEach((n, i) => { if (i < t.length - 1) n.pitch = step(p, n, i % 2 ? 1 : -1, 1); });
    return ns;
  }), 'ending', '繞一下再落地', { kind: 'turn' }) });
  return out.filter((x) => x.block);
}

function fewer(b: Block, c: Clip): GrowCandidate[] {
  const keepMotif = 3;
  const make = (keepEvery: number, label: string) => derive(b, c, rebuild(b, c, (ns) => {
    if (ns.length <= keepMotif + 1) return ns;
    const kept = ns.filter((n, i) => i < keepMotif || i === ns.length - 1 || (i - keepMotif) % keepEvery === 0 || n.durationTicks >= BEAT * 2);
    // let the kept notes ring into the space (never past the next kept note)
    return kept.map((n, i) => {
      const next = kept[i + 1];
      if (!next || i < keepMotif - 1) return n;
      const room = next.startTick - n.startTick;
      return { ...n, durationTicks: Math.max(n.durationTicks, Math.min(room, n.durationTicks * 2)) };
    });
  }), 'fewer', label);
  return [
    { id: 'fewer-half', label: '少一半', block: make(2, '少一半') },
    { id: 'fewer-most', label: '只剩骨架', block: make(3, '只剩骨架') },
  ].filter((x) => x.block);
}

function slower(b: Block, c: Clip): GrowCandidate[] {
  const make = (f: number, label: string) => {
    const lo = c.offset;
    const newLen = c.length * f;
    const blk = derive(b, c, rebuild(b, c, (ns) => ns.map((n) => ({
      ...n,
      startTick: Math.round(lo + (n.startTick - lo) * f),
      durationTicks: Math.max(1, Math.round(n.durationTicks * f)),
      pitchCurve: n.pitchCurve?.map((x) => ({ ...x, tickOffset: Math.round(x.tickOffset * f) })).filter((x, i, arr) => i === 0 || x.tickOffset > arr[i - 1].tickOffset),
    })), { length: lo + newLen }), 'slower', label, { factor: f });
    return { id: `slower-${f}`, label, block: blk, note: `會變成 ${Math.round((newLen / BAR) * 10) / 10} 小節（原本 ${Math.round((c.length / BAR) * 10) / 10}）` };
  };
  return [make(1.5, '慢一點'), make(2, '慢一倍')].filter((x) => x.block);
}

function octave(b: Block, c: Clip): GrowCandidate[] {
  const make = (d: number, label: string) => derive(b, c, rebuild(b, c, (ns) => {
    const lo = Math.min(...ns.map((n) => n.pitch + Math.min(0, ...(n.pitchCurve ?? []).map((x) => x.semitones))));
    const hi = Math.max(...ns.map((n) => n.pitch + Math.max(0, ...(n.pitchCurve ?? []).map((x) => x.semitones))));
    if (lo + d < 0 || hi + d > 127) return ns;
    return ns.map((n) => ({ ...n, pitch: roundPitch(n.pitch + d) }));
  }), 'octave', label, { semitones: d });
  return [
    { id: 'octave-up', label: '高八度', block: make(12, '高八度') },
    { id: 'octave-down', label: '低八度', block: make(-12, '低八度') },
    { id: 'fifth-up', label: '往上五度', block: make(7, '往上五度') },
  ].filter((x) => x.block);
}

/** Keep the pitch order; new onsets / lengths. */
function rhythm(b: Block, c: Clip): GrowCandidate[] {
  const lo = c.offset;
  const hi = c.offset + c.length;
  const retime = (ns: Note[], onsets: number[]): Note[] => ns.map((n, i) => {
    const start = onsets[i];
    const next = onsets[i + 1] ?? hi;
    const dur = Math.max(30, Math.min(next - start, hi - start));
    const f = dur / n.durationTicks;
    return { ...n, startTick: start, durationTicks: dur, pitchCurve: n.pitchCurve?.map((x) => ({ ...x, tickOffset: Math.round(x.tickOffset * f) })).filter((x, i2, arr) => i2 === 0 || x.tickOffset > arr[i2 - 1].tickOffset) };
  });
  const even = derive(b, c, rebuild(b, c, (ns) => {
    const span = Math.max(BEAT, Math.round(((ns[ns.length - 1].startTick - ns[0].startTick) / Math.max(1, ns.length - 1)) / 240) * 240);
    return retime(ns, ns.map((_, i) => Math.min(hi - 30, ns[0].startTick + i * span)));
  }), 'rhythm', '平均地說');
  const swing = derive(b, c, rebuild(b, c, (ns) => {
    // long–short pairs inside each pair of original onsets
    const on = ns.map((n) => n.startTick);
    return retime(ns, on.map((t, i) => (i % 2 === 1 && i + 1 < on.length ? Math.round((on[i - 1] + (on[i + 1] - on[i - 1]) * 0.66) / 240) * 240 : t)).map((t, i, arr) => (i > 0 && t <= arr[i - 1] ? arr[i - 1] + 120 : t)));
  }), 'rhythm', '長短長短');
  const sync = derive(b, c, rebuild(b, c, (ns) => {
    // every other note arrives an eighth early (anticipation), never before the previous one
    const on = ns.map((n, i) => (i % 2 === 1 ? n.startTick - 480 : n.startTick));
    const fixed = on.map((t, i, arr) => Math.max(lo, i > 0 ? Math.max(t, arr[i - 1] + 120) : t));
    return retime(ns, fixed);
  }), 'rhythm', '搶拍子');
  return [
    { id: 'rhythm-even', label: '平均地說', block: even },
    { id: 'rhythm-swing', label: '長短長短', block: swing },
    { id: 'rhythm-sync', label: '搶拍子', block: sync },
  ].filter((x) => x.block);
}

/** P1: an answer in the longest rests, on its own part (goes to a 回應 lane). */
function response(b: Block, c: Clip): GrowCandidate[] {
  const ns = windowNotes(b, c);
  const p = b.snapshot;
  const hi = c.offset + c.length;
  const gaps: Array<{ a: number; b: number; after: Note[] }> = [];
  for (let i = 0; i < ns.length; i++) {
    const end = ns[i].startTick + ns[i].durationTicks;
    const next = ns[i + 1]?.startTick ?? hi;
    if (next - end >= BEAT) gaps.push({ a: end, b: next, after: ns.slice(Math.max(0, i - 2), i + 1) });
  }
  // a held long note is also room for an answer: its second half
  for (const n of ns) if (n.durationTicks >= BEAT * 2) gaps.push({ a: n.startTick + BEAT, b: n.startTick + n.durationTicks, after: [n] });
  gaps.sort((x, y) => y.b - y.a - (x.b - x.a));
  const make = (kind: 'echo' | 'below', label: string): GrowCandidate | null => {
    const use = gaps.slice(0, 2);
    if (!use.length) return null;
    const partId = `resp-${newId('t').slice(-6)}`;
    const answer: Note[] = [];
    for (const g of use) {
      const room = Math.min(g.b - g.a, BAR) / 2; // never more than half the gap
      const src = g.after.slice(-3);
      const each = Math.max(240, Math.floor(room / Math.max(1, src.length) / 240) * 240);
      src.forEach((n, i) => {
        const at = g.a + i * each;
        if (at + each > g.a + room + 1) return;
        const pitch = kind === 'echo' ? roundPitch(n.pitch + 12 > 96 ? n.pitch : n.pitch + 12) : step(p, n, -1, 2);
        answer.push({ id: newId('n'), trackId: partId, startTick: at, durationTicks: each - 20, pitch, velocity: Math.max(0.2, n.velocity * 0.7) });
      });
    }
    if (!answer.length) return null;
    const src = p.tracks.find((t) => t.id === c.partId)!;
    const snap: Project = { ...p, id: newId('var'), tracks: [...p.tracks, { id: partId, name: '回應', patchId: src.patchId, gain: src.gain * 0.75 }], notes: [...p.notes, ...answer] };
    if (semanticErrors(snap).length) return null;
    const blk = deriveBlock(b, snap, { op: 'response', label, partId: c.partId, params: { kind } });
    blk.parts = blk.parts.map((x) => (x.id === partId ? { ...x, role: 'response', name: '回應' } : x));
    return { id: `response-${kind}`, label, block: blk, responsePart: partId };
  };
  return [make('echo', '高處的回聲'), make('below', '低聲回答')].filter((x): x is GrowCandidate => !!x);
}

function stranger(b: Block, c: Clip, seed: number): GrowCandidate[] {
  const p = b.snapshot;
  const keepRhythm = derive(b, c, rebuild(b, c, (ns) => {
    const rng = makeRng(seed);
    return ns.map((n, i) => (i === 0 ? n : { ...n, pitch: step(p, n, rng.next() < 0.5 ? 1 : -1, rng.next() < 0.7 ? 1 : 2) }));
  }), 'stranger', '節奏一樣，音不一樣', { keep: 'rhythm', seed });
  const keepContour = derive(b, c, rebuild(b, c, (ns) => {
    // same pitch steps (contour), a calmer rhythm: durations evened out to the beat grid
    const lo = ns[0].startTick;
    return ns.map((n, i) => ({ ...n, startTick: lo + i * BEAT, durationTicks: BEAT - 30, pitchCurve: undefined }));
  }, { length: c.offset + Math.max(c.length, windowNotes(b, c).length * BEAT) }), 'stranger', '輪廓一樣，節奏不一樣', { keep: 'contour' });
  return [
    { id: 'stranger-rhythm', label: '節奏一樣，音不一樣', block: keepRhythm },
    { id: 'stranger-contour', label: '輪廓一樣，節奏不一樣', block: keepContour },
  ].filter((x) => x.block);
}

function mirror(b: Block, c: Clip): GrowCandidate[] {
  const blk = derive(b, c, rebuild(b, c, (ns) => {
    const lo = Math.min(...ns.map((n) => n.pitch));
    const hi = Math.max(...ns.map((n) => n.pitch));
    const axis = (lo + hi) / 2;
    return ns.map((n) => ({ ...n, pitch: isFree(n) ? roundPitch(clampPitch(2 * axis - n.pitch)) : clampPitch(Math.round(2 * axis - n.pitch)), pitchCurve: n.pitchCurve?.map((x) => ({ ...x, semitones: -x.semitones })) }));
  }), 'mirror', '倒影');
  return blk ? [{ id: 'mirror', label: '倒影', block: blk }] : [];
}

// ── 育種: two parents, one child line in the first parent's window ──

/** Pitched lines another block can give (for the partner list). */
export function partnerParts(b: Block): Array<{ partId: string; name: string }> {
  return b.parts.filter((p) => p.id !== GROOVE_PART && !canGrow(b, { partId: p.id, offset: 0, length: b.lengthTicks } as Clip)).map((p) => ({ partId: p.id, name: p.name }));
}

function breed(b: Block, c: Clip, mate: Partner): GrowCandidate[] {
  const a = windowNotes(b, c);
  const m = windowNotes(mate.block, { partId: mate.partId, offset: mate.offset, length: mate.length } as Clip);
  if (a.length < 2 || m.length < 2) return [];
  const lo = c.offset;
  const hi = c.offset + c.length;
  // the mate's time mapped into this window (same proportions)
  const k = c.length / mate.length;
  const mt = m.map((n) => ({ ...n, startTick: Math.round(lo + (n.startTick - mate.offset) * k), durationTicks: Math.max(30, Math.round(n.durationTicks * k)), pitchCurve: n.pitchCurve?.map((x) => ({ ...x, tickOffset: Math.round(x.tickOffset * k) })).filter((x, i, arr) => i === 0 || x.tickOffset > arr[i - 1].tickOffset) }));
  // the mate's pitches moved by whole octaves to sit near this line (its own key is kept)
  const octaveNear = (from: number, to: number) => Math.round((to - from) / 12) * 12;
  const shift = octaveNear(m[0].pitch, a[0].pitch);
  const mp = (n: Note) => clampPitch(n.pitch + shift);
  const fit = (ns: Note[]) => ns.filter((n) => n.startTick >= lo && n.startTick < hi).map((n) => ({ ...n, durationTicks: Math.max(30, Math.min(n.durationTicks, hi - n.startTick)) }));
  const parents = [b.id, mate.block.id];
  const make = (id: string, label: string, notes: () => Note[]): GrowCandidate | null => {
    const short = id === 'breed-halves' ? '育種（前後半）' : id === 'breed-rhythm-a' ? '育種（這句的節奏）' : '育種（那句的節奏）';
    const blk = derive(b, c, rebuild(b, c, () => fit(notes())), 'breed', short, { partner: mate.block.id, partnerPart: mate.partId, partnerName: mate.block.name });
    if (!blk) return null;
    blk.parentIds = parents;
    return { id, label, block: blk };
  };
  return [
    make('breed-rhythm-a', '這句的節奏・那句的音', () => a.map((n, i) => ({ ...n, pitch: mp(m[i % m.length]), pitchCurve: undefined }))),
    make('breed-rhythm-b', '那句的節奏・這句的音', () => mt.map((n, i) => ({ ...n, pitch: a[i % a.length].pitch, pitchCurve: a[i % a.length].pitchCurve?.filter((x) => x.tickOffset <= n.durationTicks) }))),
    make('breed-halves', '前半這句・後半那句', () => {
      const mid = lo + Math.round(c.length / 2 / BEAT) * BEAT;
      const first = a.filter((n) => n.startTick < mid).map((n) => ({ ...n, durationTicks: Math.min(n.durationTicks, mid - n.startTick) }));
      const second = mt.filter((n) => n.startTick >= mid);
      if (!first.length || !second.length) return a;
      const sh = octaveNear(second[0].pitch, first[first.length - 1].pitch);
      return [...first, ...second.map((n) => ({ ...n, pitch: clampPitch(n.pitch + sh) }))];
    }),
  ].filter((x): x is GrowCandidate => !!x);
}

export function growCandidates(b: Block, c: Clip, op: GrowOp, seed = 1, locks: GrowLock[] = [], partner?: Partner): GrowCandidate[] {
  if (op === 'again') return [{ id: 'again', label: '原樣再說一次', block: null }];
  if (canGrow(b, c)) return [];
  LOCKS = op === 'response' ? [] : locks; // an answer never changes the original line
  try {
    return pick(b, c, op, seed, partner);
  } finally {
    LOCKS = [];
  }
}

function pick(b: Block, c: Clip, op: Exclude<GrowOp, 'again'>, seed: number, partner?: Partner): GrowCandidate[] {
  switch (op) {
    case 'breed': return partner ? breed(b, c, partner) : [];
    case 'ending': return endings(b, c);
    case 'fewer': return fewer(b, c);
    case 'slower': return slower(b, c);
    case 'octave': return octave(b, c);
    case 'rhythm': return rhythm(b, c);
    case 'response': return response(b, c);
    case 'stranger': return stranger(b, c, seed);
    case 'mirror': return mirror(b, c);
  }
}
