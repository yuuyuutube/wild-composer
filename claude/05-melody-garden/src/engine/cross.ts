/**
 * CROSSBREED (spec §7). Two parents A / B, always kept. Every child records both
 * parents and the exact rule used. Different note counts never index out of range or
 * get silently cut: the mapping strategy is explicit and stated on the candidate.
 * Both parents live in the same garden time (ticks = beats), so no seconds are kept
 * by stretching beats.
 */
import { nid, noteEnd, slice, sorted, mkNote, append, describe } from './mel';
import { validateConstraints, describeLocks } from './locks';
import { summarize, type Batch, type Candidate } from './evolve';
import type { PitchSpace } from './space';
import { ENGINE_VERSION, NO_LOCKS, type LockSpec, type Mel, type Note } from './types';

export type CrossMethod = 'rhythm' | 'headtail' | 'qa' | 'contour' | 'interleave' | 'expression' | 'wild';
export const CROSS_METHODS: Array<{ id: CrossMethod; name: string; hint: string; p0: boolean }> = [
  { id: 'rhythm', name: '借來的節奏', hint: '保留 A 的起音、長度和休止，音高來自 B', p0: true },
  { id: 'headtail', name: '頭尾交換', hint: 'A 的前半接上 B 的後半（切點可以自己指定）', p0: true },
  { id: 'qa', name: '一問一答', hint: 'A 完整保留當前句，B 當後句', p0: true },
  { id: 'contour', name: '借來的輪廓', hint: '保留 A 的節奏與起點，照 B 的上下起伏走', p0: false },
  { id: 'interleave', name: '交錯生長', hint: '一小節 A、一小節 B 交錯', p0: false },
  { id: 'expression', name: '借來的表情', hint: 'A 的音，借 B 的力度起伏', p0: false },
  { id: 'wild', name: '野生雜交', hint: '幾種方法疊在一起，每一步都寫出來', p0: false },
];
export const crossName = (m: string) => CROSS_METHODS.find((x) => x.id === m)?.name ?? m;

export type CountRule = 'cycle' | 'stretch' | 'first';
export const COUNT_RULES: Array<{ id: CountRule; name: string }> = [
  { id: 'cycle', name: 'B 的音不夠時從頭再用' },
  { id: 'stretch', name: '把 B 的音平均攤開' },
  { id: 'first', name: '只用 B 的前幾個，其餘留 A 原本的音' },
];

export interface CrossRequest {
  a: { id: string; mel: Mel; name: string };
  b: { id: string; mel: Mel; name: string };
  method: CrossMethod;
  /** For 'rhythm': how to map different counts. */
  countRule?: CountRule;
  /** Move B by octaves so it sits around A (stated). */
  alignOctave?: boolean;
  /** For 'headtail': A is cut at `cutA`, B enters from `entryB` (ticks); crossing notes are cut or kept whole. */
  cutA?: number;
  entryB?: number;
  crossing?: 'cut' | 'whole';
  locks?: LockSpec;
  space: PitchSpace;
  seed: number;
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;

function octaveShift(a: Note[], b: Note[]): number {
  if (!a.length || !b.length) return 0;
  const ca = describe({ notes: a, lengthTicks: 1 }).center, cb = describe({ notes: b, lengthTicks: 1 }).center;
  return Math.round((ca - cb) / 12) * 12;
}

/** B's ordered pitches mapped onto `n` notes by the stated rule; `null` = keep A's own pitch there. */
export function mapCount(bp: number[], n: number, rule: CountRule): Array<number | null> {
  if (!bp.length) return Array(n).fill(null);
  return Array.from({ length: n }, (_, i) => {
    if (rule === 'cycle') return bp[i % bp.length];
    if (rule === 'stretch') return bp[n === 1 ? 0 : Math.round((i * (bp.length - 1)) / (n - 1))];
    return i < bp.length ? bp[i] : null;
  });
}

function borrowRhythm(req: CrossRequest, rule: CountRule): { mel: Mel; rule: string } {
  const A = sorted(req.a.mel), B = sorted(req.b.mel);
  const sh = req.alignOctave !== false ? octaveShift(A, B) : 0;
  const mapped = mapCount(B.map((n) => n.pitch + sh), A.length, rule);
  const kept = mapped.filter((x) => x === null).length;
  const notes = A.map((n, i) => {
    const p = mapped[i];
    if (p === null) return { ...n };
    const x: Note = { ...n, pitch: r4(p) };
    delete x.pitchCurve;
    const bn = B[i % B.length];
    if (bn?.pitchCurve && bn.pitchCurve[bn.pitchCurve.length - 1].tickOffset <= n.durationTicks) x.pitchCurve = bn.pitchCurve;
    return x;
  });
  const parts = [`A 的 ${A.length} 個起音與長度`, `B 的 ${B.length} 個音高（${COUNT_RULES.find((r) => r.id === rule)!.name}）`];
  if (A.length !== B.length) parts.push(A.length > B.length ? (rule === 'first' ? `後面 ${kept} 個音留 A 原本的高度` : `B 的音重複使用了 ${A.length - B.length} 次`) : `B 有 ${B.length - A.length} 個音沒用到`);
  if (sh) parts.push(`B 移了 ${Math.abs(sh / 12)} 個八度${sh > 0 ? '往上' : '往下'}，和 A 在同一個音域`);
  return { mel: { notes, lengthTicks: req.a.mel.lengthTicks }, rule: parts.join('；') };
}

function headTail(req: CrossRequest, cutA: number, entryB: number, crossing: 'cut' | 'whole'): { mel: Mel; rule: string } | null {
  const ha = slice(req.a.mel, 0, cutA, crossing);
  const tb = slice(req.b.mel, entryB, req.b.mel.lengthTicks, crossing);
  if (!ha.mel.notes.length && !tb.mel.notes.length) return null;
  const sh = req.alignOctave !== false ? octaveShift(ha.mel.notes, tb.mel.notes) : 0;
  const tail: Mel = { ...tb.mel, notes: tb.mel.notes.map((n) => ({ ...n, pitch: r4(n.pitch + sh) })) };
  const r = append(ha.mel, tail, 0);
  if (!r.ok) return null;
  const bars = (t: number) => (t / 3840).toFixed(2).replace(/\.?0+$/, '');
  const cuts = ha.cut + tb.cut;
  return { mel: r.mel, rule: `A 的第 0–${bars(ha.b)} 小節，接 B 從第 ${bars(tb.a)} 小節開始的部分（接點在 ${bars(ha.mel.lengthTicks)} 小節）${cuts ? `；跨過切點的 ${cuts} 個音${crossing === 'cut' ? '在切點切開' : '整顆保留'}` : ''}${sh ? `；B 移了 ${Math.abs(sh / 12)} 個八度` : ''}` };
}

function qa(req: CrossRequest, variant: 'plain' | 'near'): { mel: Mel; rule: string } | null {
  const A = sorted(req.a.mel), B = sorted(req.b.mel);
  let b = req.b.mel;
  let rule = 'A 完整當前句，B 完整當後句';
  if (variant === 'near' && A.length && B.length) {
    const target = req.space.step(A[A.length - 1].pitch, 1, req.a.mel.lengthTicks);
    const sh = Math.round(target - B[0].pitch);
    if (sh) { b = { ...b, notes: b.notes.map((n) => ({ ...n, pitch: r4(n.pitch + sh) })) }; rule = `A 完整當前句；B 整段移 ${sh} 個半音，讓後句從前句最後一個音旁邊開始`; }
  }
  const r = append(req.a.mel, b, 0);
  return r.ok ? { mel: r.mel, rule } : null;
}

function borrowContour(req: CrossRequest): { mel: Mel; rule: string } | null {
  const A = sorted(req.a.mel), B = sorted(req.b.mel);
  if (A.length < 2 || B.length < 2) return null;
  const steps = B.slice(1).map((n, i) => n.pitch - B[i].pitch);
  let p = A[0].pitch;
  const notes = A.map((n, i) => {
    if (i) { const d = steps[Math.round(((i - 1) * (steps.length - 1)) / Math.max(1, A.length - 2))] ?? 0; p = req.space.snap(p + d, n.startTick); }
    const x: Note = { ...n, pitch: r4(p) };
    delete x.pitchCurve;
    return x;
  });
  return { mel: { notes, lengthTicks: req.a.mel.lengthTicks }, rule: `A 的節奏與第一個音；之後照 B 的 ${steps.length} 個上下起伏（平均攤開）走，落在目前的音階上` };
}

function interleave(req: CrossRequest): { mel: Mel; rule: string } | null {
  const L = Math.max(req.a.mel.lengthTicks, req.b.mel.lengthTicks);
  const bars = Math.ceil(L / 3840);
  const notes: Note[] = [];
  for (let k = 0; k < bars; k++) {
    const src = k % 2 === 0 ? req.a.mel : req.b.mel;
    for (const n of src.notes) if (n.startTick >= k * 3840 && n.startTick < (k + 1) * 3840) notes.push({ ...n, id: nid(), durationTicks: Math.min(n.durationTicks, L - n.startTick) });
  }
  return { mel: { notes: notes.map((n) => { if (n.pitchCurve && n.pitchCurve[n.pitchCurve.length - 1].tickOffset > n.durationTicks) delete n.pitchCurve; return n; }), lengthTicks: L }, rule: `第 1、3…小節來自 A，第 2、4…小節來自 B（各自原本的位置）` };
}

function borrowExpression(req: CrossRequest): { mel: Mel; rule: string } | null {
  const A = sorted(req.a.mel), B = sorted(req.b.mel);
  if (!A.length || !B.length) return null;
  const vs = mapCount(B.map((n) => n.velocity), A.length, 'stretch');
  return { mel: { ...req.a.mel, notes: A.map((n, i) => ({ ...n, velocity: r4(vs[i] ?? n.velocity) })) }, rule: 'A 的音高、節奏與滑音；B 的力度起伏（平均攤開對應，原本的力度留在 A 的版本裡）' };
}

export function crossbreed(req: CrossRequest): Batch {
  const locks = req.locks ?? NO_LOCKS;
  const batch: Batch = { id: nid(), parentIds: [req.a.id, req.b.id], kind: 'cross', candidates: [], skipped: [], locks: describeLocks(locks), seed: req.seed, createdAt: Date.now() };
  const A = sorted(req.a.mel), B = sorted(req.b.mel);
  if (!A.length || !B.length) { batch.skipped.push({ label: crossName(req.method), reason: '兩顆種子都要有音才能雜交' }); return batch; }
  const outs: Array<{ mel: Mel; rule: string } | null> = [];
  switch (req.method) {
    case 'rhythm': {
      const rules: CountRule[] = req.countRule ? [req.countRule] : A.length === B.length ? ['cycle'] : ['cycle', 'stretch', 'first'];
      for (const r of rules) outs.push(borrowRhythm(req, r));
      // the reverse (B's rhythm, A's pitches) is offered too: still two parents, a different child
      outs.push((() => { const x = borrowRhythm({ ...req, a: req.b, b: req.a }, req.countRule ?? 'cycle'); return { mel: x.mel, rule: `反過來：${x.rule.replace(/A /g, '＃').replace(/B /g, 'A ').replace(/＃/g, 'B ')}` }; })());
      break;
    }
    case 'headtail': {
      const crossing = req.crossing ?? 'cut';
      const half = (m: Mel) => Math.round(m.lengthTicks / 2 / 960) * 960;
      if (req.cutA !== undefined) outs.push(headTail(req, req.cutA, req.entryB ?? half(req.b.mel), crossing));
      else {
        outs.push(headTail(req, half(req.a.mel), half(req.b.mel), crossing));
        outs.push(headTail(req, Math.min(3840, req.a.mel.lengthTicks), Math.min(3840, Math.max(0, req.b.mel.lengthTicks - 3840)), crossing));
        const x = headTail({ ...req, a: req.b, b: req.a }, half(req.b.mel), half(req.a.mel), crossing);
        if (x) outs.push({ mel: x.mel, rule: `反過來：B 的前半接 A 的後半` });
      }
      break;
    }
    case 'qa': outs.push(qa(req, 'plain'), qa(req, 'near')); break;
    case 'contour': outs.push(borrowContour(req), borrowContour({ ...req, a: req.b, b: req.a })); break;
    case 'interleave': outs.push(interleave(req), interleave({ ...req, a: req.b, b: req.a })); break;
    case 'expression': outs.push(borrowExpression(req), borrowExpression({ ...req, a: req.b, b: req.a })); break;
    case 'wild': {
      const r1 = borrowRhythm(req, 'stretch');
      const r2 = borrowContour({ ...req, a: { ...req.a, mel: r1.mel } });
      if (r2) outs.push({ mel: r2.mel, rule: `先「借來的節奏」（${r1.rule}），再「借來的輪廓」` });
      const h = headTail(req, Math.round(req.a.mel.lengthTicks / 2 / 960) * 960, 0, 'cut');
      if (h) { const e = borrowExpression({ ...req, a: { ...req.a, mel: h.mel } }); if (e) outs.push({ mel: e.mel, rule: `先「頭尾交換」（${h.rule}），再借 B 的表情` }); }
      break;
    }
  }
  const seen = new Set<string>();
  for (const o of outs) {
    if (!o) continue;
    const base = req.a.mel;
    const v = validateConstraints(base, o.mel, locks, { allowLength: true });
    if (!v.ok) { batch.skipped.push({ label: crossName(req.method), reason: `有一個結果違反鎖定（${v.violations[0]}），沒有放進來` }); continue; }
    const key = JSON.stringify(sorted(o.mel).map((n) => [n.startTick, n.durationTicks, n.pitch]));
    if (seen.has(key)) continue;
    seen.add(key);
    const s = summarize(base, o.mel);
    const c: Candidate = {
      id: nid(), mel: o.mel, seed: req.seed, algorithmVersion: ENGINE_VERSION, lockSpec: locks, parentIds: [req.a.id, req.b.id], span: [0, o.mel.lengthTicks], changedIds: s.changedIds,
      op: { kind: 'cross', label: crossName(req.method), params: { method: req.method, rule: o.rule, a: req.a.id, b: req.b.id, countRule: req.countRule ?? null, cutA: req.cutA ?? null, entryB: req.entryB ?? null } },
      summary: { changed: [o.rule], kept: [`A「${req.a.name}」與 B「${req.b.name}」都原封不動地留在花園裡`] },
    };
    batch.candidates.push(c);
  }
  if (!batch.candidates.length && !batch.skipped.length) batch.skipped.push({ label: crossName(req.method), reason: '這兩顆用這個方法沒有可用的結果' });
  return batch;
}

/** For the UI: first / last note times, to offer sensible cut points. */
export function cutPoints(m: Mel): number[] {
  const out = new Set<number>();
  for (let t = 960; t < m.lengthTicks; t += 960) out.add(t);
  for (const n of m.notes) if (n.startTick > 0) out.add(n.startTick);
  return [...out].sort((a, b) => a - b).filter((t) => t < m.lengthTicks && t > 0 && !m.notes.some((n) => n.startTick < t && noteEnd(n) > t && t - n.startTick < 60));
}

export { mkNote };
