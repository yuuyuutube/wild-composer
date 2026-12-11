/**
 * MUSICAL GENES — locks (spec §5.1). One exact meaning per lock, recorded with every
 * candidate. Locks are checked AFTER generation by `validateConstraints`; a candidate
 * that breaks one is dropped (never "fixed" by quietly loosening a lock).
 */
import { effRange, noteEnd, sorted } from './mel';
import { NO_LOCKS, type LockSpec, type Mel, type Note } from './types';

export const isFree = (l: LockSpec) => l.pitch === 'free' && l.rhythm === 'free' && l.duration === 'free' && l.expression === 'free' && !l.range && !l.protect.length && !l.protectIds.length;

/** The exact meaning of each lock in force, in plain words (stored with the batch). */
export function describeLocks(l: LockSpec): string[] {
  const out: string[] = [];
  if (l.pitch === 'exact') out.push('音高：每個音的高度（含滑音曲線）和音的數量照舊');
  if (l.pitch === 'relative') out.push('音高：音和音之間的距離照舊，整段可以一起移高移低');
  if (l.rhythm === 'exact') out.push('節奏：每個音出現的時間和音的數量照舊');
  if (l.rhythm === 'ratio') out.push('節奏：起音之間的比例照舊，整段可以一起拉長縮短');
  if (l.duration === 'exact') out.push('時值與呼吸：每個音的長度照舊（所以休止也照舊）');
  if (l.expression === 'exact') out.push('表情：每個音的力度照舊');
  if (l.range) out.push(`音域：新的或改過的音都在 ${l.range.low}–${l.range.high} 之間`);
  if (l.protect.length) out.push(`保護區段：${l.protect.length} 段時間裡的音完全不動，也不會有新的音落進去`);
  if (l.protectIds.length) out.push(`保護核心：選定的 ${l.protectIds.length} 個音完全不動`);
  return out;
}

/** What a direction may still change under these locks. */
export interface Freedom {
  pitch: boolean;
  onset: boolean;
  duration: boolean;
  count: boolean;
  velocity: boolean;
}

export function freedomOf(l: LockSpec): Freedom {
  return {
    pitch: l.pitch !== 'exact',
    onset: l.rhythm === 'free' || l.rhythm === 'ratio',
    duration: l.duration === 'free',
    count: l.pitch !== 'exact' && l.pitch !== 'relative' && l.rhythm !== 'exact' && l.rhythm !== 'ratio' && l.duration !== 'exact' && l.expression !== 'exact',
    velocity: l.expression === 'free',
  };
}

/** Notes (of the parent) that must stay exactly as they are. */
export function protectedIds(parent: Mel, l: LockSpec): Set<string> {
  const ids = new Set(l.protectIds.filter((id) => parent.notes.some((n) => n.id === id)));
  for (const r of l.protect) for (const n of parent.notes) if (n.startTick < r.endTick && noteEnd(n) > r.startTick) ids.add(n.id);
  return ids;
}

const curveKey = (n: Note) => JSON.stringify(n.pitchCurve ?? []);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

export interface Validation { ok: boolean; violations: string[] }

/**
 * validateConstraints(parent, candidate, locks): legality + every lock. Ordered-sequence
 * semantics: the k-th note (by time) of the candidate is compared with the k-th of the parent.
 * Length-changing tools (augmentation) are validated with `allowLength`.
 */
export function validateConstraints(parent: Mel, cand: Mel, l: LockSpec = NO_LOCKS, opts: { allowLength?: boolean } = {}): Validation {
  const v: string[] = [];
  if (!opts.allowLength && cand.lengthTicks !== parent.lengthTicks) v.push('片段長度被改了');
  for (const n of cand.notes) {
    if (!Number.isInteger(n.startTick) || n.startTick < 0 || !Number.isInteger(n.durationTicks) || n.durationTicks < 1 || noteEnd(n) > cand.lengthTicks) { v.push(`音符「${n.id}」時間不合法`); break; }
    const [lo, hi] = effRange(n);
    if (lo < 0 || hi > 127) { v.push(`音符「${n.id}」超出 0–127`); break; }
    if (n.pitchCurve && (n.pitchCurve[0]?.tickOffset !== 0 || n.pitchCurve[n.pitchCurve.length - 1].tickOffset > n.durationTicks)) { v.push(`音符「${n.id}」曲線不合法`); break; }
  }
  const ps = sorted(parent), cs = sorted(cand);
  const sameCount = ps.length === cs.length;
  const needCount = l.pitch !== 'free' || l.rhythm !== 'free' || l.duration === 'exact' || l.expression === 'exact';
  if (needCount && !sameCount) v.push('鎖定要求音的數量不變');
  if (sameCount) {
    if (l.pitch === 'exact' && ps.some((p, i) => !near(p.pitch, cs[i].pitch) || curveKey(p) !== curveKey(cs[i]))) v.push('音高被鎖住了，卻有音改了高度');
    if (l.pitch === 'relative' && ps.length > 1) {
      const d = cs[0].pitch - ps[0].pitch;
      if (ps.some((p, i) => !near(p.pitch + d, cs[i].pitch) || curveKey(p) !== curveKey(cs[i]))) v.push('音和音的距離被鎖住了，卻有距離改變');
    }
    if (l.rhythm === 'exact' && ps.some((p, i) => p.startTick !== cs[i].startTick)) v.push('節奏被鎖住了，卻有音的起點移動');
    if (l.rhythm === 'ratio' && ps.length > 1) {
      const fp = parent.lengthTicks, fc = cand.lengthTicks;
      if (ps.some((p, i) => Math.abs(p.startTick / fp - cs[i].startTick / fc) > 2 / fc)) v.push('節奏比例被鎖住了，卻有起點比例改變');
    }
    if (l.duration === 'exact' && ps.some((p, i) => p.durationTicks !== cs[i].durationTicks)) v.push('時值被鎖住了，卻有音長改變');
    if (l.expression === 'exact' && ps.some((p, i) => !near(p.velocity, cs[i].velocity))) v.push('力度被鎖住了，卻有力度改變');
  }
  // protected notes / spans
  const prot = protectedIds(parent, l);
  if (prot.size || l.protect.length) {
    const cm = new Map(cand.notes.map((n) => [n.id, n]));
    for (const id of prot) {
      const p = parent.notes.find((n) => n.id === id)!;
      const c = cm.get(id);
      if (!c || c.startTick !== p.startTick || c.durationTicks !== p.durationTicks || !near(c.pitch, p.pitch) || !near(c.velocity, p.velocity) || curveKey(c) !== curveKey(p)) { v.push('被保護的音被改動了'); break; }
    }
    for (const r of l.protect) {
      if (cand.notes.some((n) => !prot.has(n.id) && n.startTick < r.endTick && noteEnd(n) > r.startTick)) { v.push('有新的音落進了保護區段'); break; }
    }
  }
  if (l.range) {
    const pm = new Map(parent.notes.map((n) => [n.id, n]));
    for (const n of cand.notes) {
      const p = pm.get(n.id);
      const unchanged = p && near(p.pitch, n.pitch) && curveKey(p) === curveKey(n);
      if (unchanged) continue;
      const [lo, hi] = effRange(n);
      if (lo < l.range.low - 1e-6 || hi > l.range.high + 1e-6) { v.push('有音超出了指定的音域'); break; }
    }
  }
  return { ok: v.length === 0, violations: v };
}

/**
 * Put locked attributes back onto a candidate built by a direction that only works on
 * some dimensions (e.g. a rhythm idea under a velocity lock). Only possible when the
 * note count matches; protected notes are restored by id. Returns null when it cannot.
 * This ENFORCES the locks — it never loosens one; the result is still validated.
 */
export function imposeLocks(parent: Mel, cand: Mel, l: LockSpec): Mel | null {
  const ps = sorted(parent);
  let cs = sorted(cand);
  if (l.pitch !== 'free' || l.rhythm !== 'free' || l.duration === 'exact' || l.expression === 'exact') {
    if (ps.length !== cs.length) return null;
    cs = cs.map((c, i) => {
      const p = ps[i];
      const x: Note = { ...c };
      if (l.pitch === 'exact') { x.pitch = p.pitch; if (p.pitchCurve) x.pitchCurve = p.pitchCurve; else delete x.pitchCurve; }
      if (l.rhythm === 'exact') x.startTick = p.startTick;
      if (l.duration === 'exact') x.durationTicks = p.durationTicks;
      if (l.expression === 'exact') x.velocity = p.velocity;
      if (x.pitchCurve && x.pitchCurve[x.pitchCurve.length - 1].tickOffset > x.durationTicks) return null as unknown as Note;
      return x;
    });
    if (cs.some((x) => !x)) return null;
  }
  const prot = protectedIds(parent, l);
  if (prot.size) {
    const keep = parent.notes.filter((n) => prot.has(n.id));
    cs = [...cs.filter((n) => !prot.has(n.id)), ...keep];
  }
  return { ...cand, notes: cs };
}
