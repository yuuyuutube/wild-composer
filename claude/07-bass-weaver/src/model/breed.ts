/** BASS BREEDER: change part of a line on purpose, or let two lines have a child. Parents are never touched; when a cross cannot mean anything it says why. */
import { BAR, BEAT, mod, weight } from '@kit/theory';
import { sortNotes } from '@kit/ground';
import type { Instrument } from '@kit/instrument';
import type { Art, Ground, Note } from '@kit/types';
import { apart, bars, beats, clamp, clock, commit, compose, distinct, E8, grid, harmFor, hash, inRange, mine, S16, slotsOf, take, taste, unclock, type Draft, type Slot, type Taste } from './core';
import type { Ask, Branch, BreedLock, CrossId, Range, Take } from './types';

export const BREED_LOCKS: Array<{ id: BreedLock; name: string; how: string }> = [{ id: 'rhythm', name: '節奏', how: '每個音的時間跟長短不變。' }, { id: 'contour', name: '起伏', how: '往上往下的方向不變。' }, { id: 'accents', name: '重音', how: '最用力的幾個音留在原地。' }, { id: 'targets', name: '落點', how: '換和弦時踩的音不變。' }, { id: 'rests', name: '留白', how: '沒聲音的地方繼續沒聲音。' }];
export const CROSSES: Array<{ id: CrossId; name: string; how: string }> = [{ id: 'rhythm×contour', name: '節奏配起伏', how: 'A 的節奏，B 的起伏。' }, { id: 'start×end', name: '開頭配結尾', how: 'A 的前半，B 的後半。' }, { id: 'support×fills', name: '底子配過門', how: '大部分是 A，句尾換成 B。' }, { id: 'motif×touch', name: '音配手法', how: 'A 的音，用 B 的彈法。' }];
const FREE: Partial<Taste> = { root: 0.5, chord: 0.8, scale: 0.75, chromatic: 0.15, step: 0.65, leap: 0.55, repeat: 0.25, octave: 0.45, lead: 0.9, range: [28, 57] };
const loud = (ns: Note[]) => { const v = [...ns].map((n) => n.v).sort((a, b) => b - a); return v[Math.floor(v.length / 4)] ?? 1; };

/** Up to three children. Each differs from the parent in a named way; what is locked is exactly as before. */
export function mutate(a: Ask, locks: BreedLock[], seed: number): Take[] {
  const src = mine(a), on = new Set(locks), g = a.ground, s0 = seed * 31 + a.seed; if (src.filter((n) => n.art !== 'ghost').length < 2) return [];
  const base = slotsOf(a), top = loud(src), accent = (n: Note) => n.art === 'accent' || (n.v >= top - 0.001 && weight(unclock(n.t, g.feel)) >= 1), head = src.map((n, i) => n.art !== 'ghost' && (i === 0 || harmFor(g, n.t, n.d) !== harmFor(g, src[i - 1].t, src[i - 1].d))), home = homeOf(src);
  const w = (x: Partial<Taste> = {}) => taste({ ...FREE, home, ...x }), out: Take[] = [], keepName = locks.length ? `；${BREED_LOCKS.filter((l) => on.has(l.id)).map((l) => l.name).join('、')}照舊` : '';
  const push = (id: string, name: string, why: string, notes: Note[]) => out.push(take(`kid-${id}-${seed}`, name, `${why}${keepName}。`, notes));
  // ── new pitches on the same moments ──
  const repitch = (slots: Slot[], from: number[], part: (i: number) => boolean, tag: string, x: Partial<Taste>) => { const prev = (i: number) => { for (let k = i - 1; k >= 0; k--) if (!slots[k].dead) return k; return -1; };
    const sl = slots.map((s, i): Slot => { const { want: _, ...r } = s; return s.dead ? r : (on.has('targets') && head[i]) || !part(i) ? { ...r, fix: from[i], keep: true } : r; });
    return compose(a, sl, w(x), { tag, seed: s0 + tag.length, noise: 0.9, unary: (i, p) => (i < 0 || !part(i) ? 0 : p === from[i] ? 1.6 : 0), extra: (i, q, p) => { if (i < 0 || !on.has('contour')) return 0; const k = prev(i); if (k < 0) return 0; const was = from[i] - from[k], now = p - q; return Math.sign(was) === Math.sign(now) ? Math.abs(Math.abs(was) - Math.abs(now)) * 0.1 : 60; } }); };
  const P = base.map((s) => s.want!), bs = bars(a.range), half = (i: number) => bs.length < 2 ? base[i].t % BAR >= BEAT : mod(Math.floor(base[i].t / BAR) - bs[0], 2) === 1;
  push('some', '換幾個音', bs.length < 2 ? '第一拍之後的音換過' : '每兩小節有一小節換了音，另一小節照舊', repitch(base, P, half, 'kid-some', {}));
  // ── new moments for the same pitches ──
  if (!on.has('rhythm')) { const drafts = shake(a, src, on, accent, head, s0); if (drafts) push('beat', '換節奏', '有些音提早、拆開或拿掉，音高順序照舊', commit(a, drafts, 'kid-beat')); }
  else if (!on.has('contour')) push('turn', '倒過來走', '原本往上的盡量往下，原本往下的盡量往上', compose(a, base.map((s, i): Slot => { const { want: _, ...r } = s; return on.has('targets') && head[i] ? { ...r, fix: P[i], keep: true } : r; }), w({ step: 0.8 }), { tag: 'kid-turn', seed: s0 + 5, noise: 0.5, extra: (i, q, p) => { if (i < 1) return 0; const was = P[i] - P[i - 1]; return was && Math.sign(p - q) === Math.sign(was) ? 2.2 : 0; } }));
  // ── the same notes, touched differently ──
  push('touch', '換彈法', '音跟節奏不變，改變長短、力度和手法', touched(a, src, on, accent, s0));
  if (!on.has('contour') || !on.has('targets')) push('wide', '搬到別的高度', `音搬到${home[0] > 36 ? '低' : '高'}一點的地方，節奏不變`, repitch(base, P, () => true, 'kid-wide', { home: home[0] > 36 ? [29, 41] : [40, 53], octave: 0.8, leap: 0.7 }));
  const parent = take('', '', '', a.line); return distinct([parent, ...out].map((t) => t), a.range, 0.03).slice(1).filter((t) => apart(t.notes, a.line, a.range) >= 0.03 || t.id.startsWith('kid-touch')).slice(0, 3);
}
const homeOf = (ns: Note[]): [number, number] => { const p = ns.filter((n) => n.art !== 'ghost').map((n) => n.p).sort((x, y) => x - y); return [clamp(p[Math.floor(p.length * 0.15)] ?? 32, 28, 50), clamp(p[Math.floor(p.length * 0.85)] ?? 45, 33, 57)]; };
/** Pushes, splits and drops onsets, bar by bar. Accents stay put; silent beats stay silent when asked. */
function shake(a: Ask, src: Note[], on: Set<BreedLock>, accent: (n: Note) => boolean, head: boolean[], seed: number): Draft[] | null {
  const g = a.ground, end = Math.min(a.range.b, g.len), sl = slotsOf(a), quiet: Range[] = []; let e = a.range.a; for (const n of src) { if (n.t - e >= BEAT * 0.7) quiet.push({ a: e, b: n.t }); e = Math.max(e, n.t + n.d); } if (end - e >= BEAT * 0.7) quiet.push({ a: e, b: end });
  const still = (i: number) => (on.has('accents') && accent(src[i])) || (on.has('targets') && head[i]), hush = (t: number) => on.has('rests') && quiet.some((q) => clock(t, g.feel) >= q.a - 20 && clock(t, g.feel) < q.b - 20), out: Slot[] = [], harm = (t: number, d: number) => harmFor(g, clock(t, g.feel), d);
  const taken = (t: number, i: number) => sl.some((x, k) => k !== i && Math.abs(x.t - t) < S16 * 0.8) || out.some((x) => Math.abs(x.t - t) < S16 * 0.8); let did = 0, gone = 0;
  sl.forEach((s, i) => {
    const r = hash(seed, Math.round((s.t % (2 * BAR)) / S16), 17), nx = sl[i + 1], gap = (nx?.t ?? s.t + s.d) - s.t, plain: Slot = { ...s }; if (still(i) || s.dead || i === 0) { out.push(plain); return; }
    const free = (t: number) => !taken(t, i) && !hush(t) && clock(t, g.feel) > a.range.a, w = weight(s.t);
    // a note may come early into the next chord (that is a push) but never slide late into another one
    const early = grid(s.t, E8) - E8, beat = grid(s.t, BEAT), sure = harm(s.t, s.d), move = (t: number, d: number) => { did++; const x: Slot = { t, d, v: s.v, want: s.want, ...(s.art ? { art: s.art } : {}) }; out.push(x); };
    if (r < 0.36 && w >= 1 && free(early)) move(early, s.d + E8); else if (r < 0.52 && w === 0 && beat !== s.t && free(beat) && harm(beat, s.d) === sure) move(beat, s.d);
    else if (r < 0.76 && gap >= BEAT * 0.95 && s.d >= BEAT * 0.5 && free(s.t + E8)) { did++; out.push({ ...plain, d: E8 * 0.85 }, { t: s.t + E8, d: Math.min(E8 * 0.85, s.d), v: s.v * 0.86, want: s.want }); }
    else if (r < 0.84 && w === 0 && !on.has('contour') && !head[i] && gone < sl.length * 0.12) { did++; gone++; } else out.push(plain);
  });
  if (!did) return null; out.sort((x, y) => x.t - y.t); const sung = out.filter((s) => !s.dead);
  // pitches keep their order; one that lost its resolution is left open to repair
  return out.map((o, i): Draft => { const same = o.at !== undefined, t = same ? o.at! : clock(o.t, g.feel), nx = sung[sung.indexOf(o) + 1], was = src.findIndex((n) => same && n.t === o.at), next = was < 0 ? undefined : src.slice(was + 1).find((n) => n.art !== 'ghost'), room = (out[i + 1]?.t ?? Infinity) - o.t, d = Math.min(o.d, room); return { t, d: same && d === o.d ? o.d : Math.max(80, clock(o.t + d, g.feel) - t), p: o.want!, v: o.v, ...(o.dead || (next && nx && nx.want === Math.round(next.p)) ? { keep: true } : {}), ...(o.art ? { art: o.art } : {}) }; });
}
function touched(a: Ask, src: Note[], on: Set<BreedLock>, accent: (n: Note) => boolean, seed: number): Note[] {
  const g = a.ground, ns = src.filter((n) => n.art !== 'ghost'), hold = ns.reduce((x, n, i) => x + clamp(n.d / Math.max(1, (ns[i + 1]?.t ?? n.t + n.d) - n.t), 0, 1), 0) / ns.length, short = hold > 0.72, swell = hash(seed, 3) > 0.5, { kick } = beats(g.drums);
  return commit(a, src.map((n): Draft => {
    if (n.art === 'ghost') return { ...n }; const i = ns.indexOf(n), prev = ns[i - 1], next = ns[i + 1], w = weight(unclock(n.t, g.feel)), hit = kick.some((k) => Math.abs(k - n.t) < 62), gap = (next?.t ?? Math.min(a.range.b, g.len)) - n.t, fix = on.has('accents') && accent(n);
    const d = on.has('rhythm') ? n.d : short ? (w >= 2 ? n.d * 0.8 : Math.min(n.d, Math.max(S16 * 0.8, gap * 0.45))) : Math.min(gap * 0.98, on.has('rests') ? n.d : BEAT * 2), v = fix ? n.v : clamp(n.v + (short ? (hit || w >= 2 ? 0.1 : -0.12) : swell ? ((n.t - a.range.a) % (2 * BAR)) / (2 * BAR) * 0.2 - 0.1 : -0.06), 0.3, 1);
    let art: Art | undefined = fix ? n.art : undefined; if (!fix) { const up = prev ? n.p - prev.p : 0; art = short ? (w === 0 ? 'staccato' : hit && w >= 1 ? 'accent' : undefined) : up >= 3 && n.d >= E8 * 0.8 ? 'slide' : Math.abs(up) <= 2 && prev && n.d >= E8 * 0.7 ? 'legato' : undefined; } const { art: _, ...r } = n; return { ...r, d, v, keep: true, ...(art ? { art } : {}) };
  }), 'kid-touch');
}

export type Crossed = { ok: true; take: Take; /** What had to be adjusted so the two could fit. */ notes: string[] } | { ok: false; why: string };
/** Repeats a line so that it fills the range from its first bar. */
function fill(ns: Note[], r: Range): { notes: Note[]; looped: boolean } {
  const s = sortNotes(ns), own = s.filter((n) => inRange(n, r)), last = own.at(-1); if (own.length && last!.t >= r.b - 2 * BAR) return { notes: own, looped: false }; const from = own.length ? own : s; if (!from.length) return { notes: [], looped: false };
  const o = Math.floor(from[0].t / BAR) * BAR, len = Math.max(BAR, Math.ceil((from.at(-1)!.t + 1 - o) / BAR) * BAR), out: Note[] = []; for (let k = 0, at = Math.floor(r.a / BAR) * BAR; at + k * len < r.b; k++) for (const n of from) { const t = n.t - o + at + k * len; if (t >= r.a && t < r.b) out.push({ ...n, t }); } return { notes: out, looped: true };
}
/**
 * One child of two lines on `ground`. `o.line` is the line the child goes into (default: A), so locked notes and everything outside `o.range` stay.
 * Different lengths: the shorter one repeats. Different registers: B moves by whole octaves. Other harmony: pitches are re-read on this ground's chords.
 */
export function cross(A: Note[], B: Note[], how: CrossId, ground: Ground, o: { range?: Range; line?: Note[]; seed?: number } = {}): Crossed {
  const range = o.range ?? { a: 0, b: ground.len }, a = { ground, line: o.line ?? A, range }, no = (why: string): Crossed => ({ ok: false, why }), live = (ns: Note[]) => ns.filter((n) => n.art !== 'ghost'), end = Math.min(range.b, ground.len);
  if (!live(A).length || !live(B).length) return no(`${!live(A).length ? 'A' : 'B'} 裡面還沒有音，先寫幾個再來。`); const x = fill(A, range), y = fill(B, range), X = x.notes, Y = y.notes, notes: string[] = []; if (!live(X).length || !live(Y).length) return no('這段範圍裡，其中一條沒有音。');
  if (apart(X, Y, range) < 0.02 && !X.some((n) => { const m = Y.find((q) => Math.abs(q.t - n.t) < 40); return m && (m.art !== n.art || Math.abs(m.v - n.v) > 0.05); })) return no('兩條幾乎一樣，生不出新的東西。'); if (x.looped) notes.push('A 比較短，重複到填滿。'); if (y.looped) notes.push('B 比較短，重複到填滿。');
  const mid = (ns: Note[]) => live(ns).reduce((s, n) => s + n.p, 0) / live(ns).length, oct = Math.round((mid(X) - mid(Y)) / 12) * 12, w = (h: [number, number]) => taste({ ...FREE, home: h }), seed = (o.seed ?? 1) * 7 + how.length; if (oct && how !== 'motif×touch') notes.push(`B 移了 ${Math.abs(oct / 12)} 個八度，跟 A 接得上。`);
  const finish = (ns: Note[], name: string, why: string): Crossed => { const t = take(`cross-${how}-${o.seed ?? 1}`, name, why, ns), own = ns.filter((n) => inRange(n, range)); if (!own.length) return no('鎖住的音佔滿了這一段，沒有地方放新的音。'); return { ok: true, take: t, notes }; };
  // pitches of the other line may come from other chords: keep them where they fit, else the nearest that does
  const settle = (ns: Note[], by: number): Slot[] => ns.map((n) => ({ t: unclock(n.t, ground.feel), at: n.t, d: Math.min(n.d, end - n.t), v: n.v, ...(n.art ? { art: n.art } : {}), dead: n.art === 'ghost', want: Math.round(n.p) + by, pull: 4, keep: true })), alien = (sl: Slot[], out: Note[]) => sl.filter((s) => !s.dead && !out.some((n) => Math.abs(n.t - s.at!) < 4 && Math.round(n.p) === s.want)).length;
  switch (how) {
    case 'rhythm×contour': {
      const la = live(X), lb = live(Y); if (lb.length < 3 || new Set(lb.map((n) => n.p)).size < 2) return no('B 的音高幾乎沒有起伏，配上去只會變成同一個音。');
      const inBar = (ns: Note[], b: number) => ns.filter((n) => Math.floor((n.t + 60) / BAR) === b), want = new Map<Note, number>(); for (const b of bars(range)) { const p = inBar(la, b), q = inBar(lb, b), from = q.length ? q : lb; p.forEach((n, i) => want.set(n, Math.round(from[p.length < 2 ? 0 : Math.round((i / (p.length - 1)) * (from.length - 1))].p) + oct)); }
      if (la.length > lb.length * 2) notes.push('A 的音比較多，B 的起伏被拉長了。'); if (lb.length > la.length * 2) notes.push('A 的音比較少，B 的起伏只留下重點。');
      const sl = X.map((n): Slot => ({ t: unclock(n.t, ground.feel), at: n.t, d: n.d, v: n.v, ...(n.art ? { art: n.art } : {}), dead: n.art === 'ghost', want: want.get(n), pull: 0.8 })), lv = sl.map((s, i) => (s.dead ? -1 : i)).filter((i) => i >= 0);
      return finish(compose(a, sl, w(homeOf(X)), { tag: 'x-rc', seed, noise: 0.2, extra: (i, q, p) => { const k = lv.indexOf(i); if (k < 1) return 0; const was = sl[i].want! - sl[lv[k - 1]].want!; return Math.sign(p - q) === Math.sign(was) ? 0 : was === 0 ? 1 : 2.4; } }), 'A 的節奏，B 的起伏', '每個音的時間跟 A 一樣，往上往下跟著 B。');
    }
    case 'start×end': {
      const nb = (end - range.a) / BAR, cut = nb >= 2 ? (Math.floor(range.a / BAR) + Math.ceil(nb / 2)) * BAR : range.a + Math.round((end - range.a) / 2 / BEAT) * BEAT, p = X.filter((n) => n.t < cut - 60), q = Y.filter((n) => n.t >= cut - 60); if (!live(p).length) return no('A 的前半段沒有音。'); if (!live(q).length) return no('B 的後半段沒有音。');
      const last = live(p).at(-1)!.p, best = [-24, -12, 0, 12, 24].filter((d) => live(q).every((n) => n.p + d >= 28 && n.p + d <= 60)).sort((m, n) => Math.abs(live(q)[0].p + m - last) - Math.abs(live(q)[0].p + n - last))[0] ?? 0, sl = [...settle(p, 0), ...settle(q, best)].map((s, i, l) => ({ ...s, d: Math.min(s.d, (l[i + 1]?.at ?? end) - s.at!) })), out = compose(a, sl, w(homeOf([...p, ...q])), { tag: 'x-se', seed }), k = alien(sl, out); if (k) notes.push(`有 ${k} 個音換到現在的和弦上。`);
      const at = Math.floor(cut / BAR) + 1; return finish(out, 'A 開頭，B 結尾', nb >= 2 ? `第 ${at} 小節之前是 A，之後是 B。` : '前一半是 A，後一半是 B。');
    }
    case 'support×fills': {
      const bs = bars(range), step = bs.length >= 4 ? 4 : 2, spots = bs.length === 1 ? [bs[0]] : bs.filter((_, i) => (i + 1) % step === 0 || (bs.length < 4 && i === bs.length - 1)), zone = (t: number) => spots.some((b) => t >= b * BAR + 2 * BEAT - 60 && t < (b + 1) * BAR - 60);
      // B's busiest half bar serves as the fill when B is silent there
      const half = (b: number, h: number) => live(Y).filter((n) => n.t >= b * BAR + h * 2 * BEAT - 60 && n.t < b * BAR + (h + 1) * 2 * BEAT - 60), all = bs.flatMap((b) => [0, 1].map((h) => ({ b, h, ns: half(b, h) }))).sort((m, n) => n.ns.length - m.ns.length); if (all[0].ns.length < 2) return no('B 的音太少，沒有可以拿來當過門的地方。');
      const best = all[0], add = spots.flatMap((b) => { const own = half(b, 1); if (own.length >= 2) return own; const s = best; return s.ns.map((n) => ({ ...n, t: n.t - (s.b * BAR + s.h * 2 * BEAT) + b * BAR + 2 * BEAT })); }), body = X.filter((n) => !zone(n.t)), sl = [...settle(body, 0), ...settle(add, oct)].sort((m, n) => m.at! - n.at!).map((s, i, l) => ({ ...s, d: Math.min(s.d, (l[i + 1]?.at ?? end) - s.at!) })), out = compose(a, sl, w(homeOf(X)), { tag: 'x-sf', seed }), k = alien(sl, out); if (k) notes.push(`有 ${k} 個音換到現在的和弦上。`);
      return finish(out, 'A 當底，B 做過門', `第 ${spots.slice(0, 4).map((b) => b + 1).join('、')} 小節的後兩拍是 B，其他是 A。`);
    }
    case 'motif×touch': {
      const lb = live(Y); if (!lb.some((n) => n.art) && Math.max(...lb.map((n) => n.v)) - Math.min(...lb.map((n) => n.v)) < 0.04) return no('B 沒有表情也沒有強弱，沒有彈法可以借。'); const at = (n: Note) => { const p = mod(n.t, BAR); return lb.reduce((m, q) => { const c = (z: Note) => Math.abs(mod(z.t, BAR) - p) + Math.abs(z.t - n.t) / BAR * 30; return c(q) < c(m) ? q : m; }); }, room = (ns: Note[], n: Note) => Math.max(60, (ns.find((q) => q.t > n.t + 20)?.t ?? end) - n.t);
      return finish(commit(a, X.map((n): Draft => { if (n.art === 'ghost') return { ...n }; const m = at(n), { art: _, ...r } = n; return { ...r, v: m.v, d: Math.max(60, Math.round(room(X, n) * clamp(m.d / room(Y, m), 0.15, 1))), keep: true, ...(m.art ? { art: m.art } : {}) }; }), 'x-mt'), 'A 的音，B 的彈法', '音高跟時間都是 A，長短、力度和手法跟 B 學。');
    }
  }
}

// ── the family ──
/** A new member of the family. `at` and `id` come from the caller, so this stays pure. */
export const branch = (t: Pick<Take, 'name' | 'notes'>, inst: Instrument, x: { id: string; at: number; parents?: string[]; how?: string }): Branch => ({ id: x.id, name: t.name, notes: structuredClone(t.notes), inst: structuredClone(inst), parents: [...(x.parents ?? [])], how: x.how ?? '', at: x.at, fav: false });
export interface Kin { branch: Branch; /** 0 = no known parent. */ gen: number; parents: string[]; kids: string[] }
/** Who came from whom, oldest generation first. Lost parents and circles in a damaged file do no harm. */
export function family(bs: Branch[]): Kin[] {
  const by = new Map(bs.map((b) => [b.id, b])), known = (b: Branch) => [...new Set(b.parents)].filter((p) => by.has(p) && p !== b.id), memo = new Map<string, number>(); const gen = (id: string, seen: Set<string>): number => { const m = memo.get(id); if (m !== undefined) return m; if (seen.has(id)) return -1; const ps = known(by.get(id)!), g = ps.length ? Math.max(...ps.map((p) => gen(p, new Set([...seen, id])))) + 1 : 0; if (!seen.size) memo.set(id, g); return g; };
  return bs.map((b) => ({ branch: b, gen: gen(b.id, new Set()), parents: known(b), kids: bs.filter((k) => known(k).includes(b.id)).map((k) => k.id) })).sort((x, y) => x.gen - y.gen || x.branch.at - y.branch.at);
}
/** Every ancestor of one member, nearest first: the way back. */
export function ancestors(bs: Branch[], id: string): Branch[] { const by = new Map(bs.map((b) => [b.id, b])), out: Branch[] = [], seen = new Set([id]); let row = by.get(id)?.parents ?? []; while (row.length) { const next: string[] = []; for (const p of row) { const b = by.get(p); if (!b || seen.has(p)) continue; seen.add(p); out.push(b); next.push(...b.parents); } row = next; } return out; }
/** What changed between two lines, in words, for a family tree. */
export function differs(from: Note[], to: Note[], r: Range): string { const k = (ns: Note[]) => ns.filter((n) => inRange(n, r)), x = k(from), y = k(to), same = y.filter((n) => x.some((m) => Math.abs(m.t - n.t) < 40)), pitch = same.filter((n) => !x.some((m) => Math.abs(m.t - n.t) < 40 && Math.round(m.p) === Math.round(n.p))).length, more = y.length - x.length, parts = [pitch ? `${pitch} 個音換了音高` : '', y.length - same.length ? `${y.length - same.length} 個音換了時間` : '', more > 0 ? `多 ${more} 個音` : more < 0 ? `少 ${-more} 個音` : ''].filter(Boolean); return parts.length ? `${parts.join('，')}。` : '音跟時間一樣，彈法不同。'; }
