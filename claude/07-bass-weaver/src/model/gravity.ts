/**
 * GRAVITY: eight directions to lean a line in. 0.5 = as written. Each one ranks the places it could change once, then changes more of
 * them the further the control goes, so moving a slider a little changes a little and moving it back undoes exactly that.
 * They are applied in a fixed order to the line as written, so any mix gives the same result however it was reached.
 */
import { BAR, BEAT, mod, weight } from '@kit/theory';
import { sortNotes } from '@kit/ground';
import type { Ground, Note } from '@kit/types';
import { bars, beats, clamp, clock, commit, E8, edges, grid, harmFor, harms, hash, inRange, kept, lerp, LEVEL, LOWEST, mine, place, pulse, release, S16, sway, taste, tune, unclock, type Draft, type Harm } from './core';
import type { Ask, Gravity, GravityDef, GravityId, Range } from './types';

export const GRAVITIES: GravityDef[] = [
  { id: 'heavy', name: '重量', lo: '輕盈', hi: '厚重', how: '往厚重：移到低一點的八度、音拉長、重複的敲擊變少。往輕盈：移高、收短。' },
  { id: 'moving', name: '走動', lo: '穩定', hi: '移動', how: '往移動：弱拍的重複音換成一步一步的音，長音的尾巴多走一步。往穩定：弱拍回到根音。' },
  { id: 'pushing', name: '推進', lo: '平靜', hi: '推進', how: '往推進：換和弦前加上靠近下一個根音的音，有些提早半拍到。往平靜：切分移回拍子上，帶路的音拿掉。' },
  { id: 'tight', name: '鬆緊', lo: '寬鬆', hi: '緊密', how: '往緊密：對準鼓和格子，音收得乾淨。往寬鬆：稍微晚一點落下，音連在一起。' },
  { id: 'dense', name: '疏密', lo: '稀疏', hi: '密集', how: '往密集：在空的位置補音，每小節補在差不多的地方。往稀疏：先拿掉最不重要的音。' },
  { id: 'singing', name: '音域', lo: '低沉', hi: '歌唱', how: '往歌唱：句子的後半移到高處，大跳折小，長音連起來。往低沉：回到低的地方，重拍踩根音。' },
  { id: 'bouncing', name: '彈跳', lo: '支撐', hi: '跳動', how: '往跳動：長音拆成短的低音加高八度。往支撐：八度跳回原位，音拉長。' },
  { id: 'tense', name: '張力', lo: '安定', hi: '緊張', how: '往緊張：重拍以外的根音換成三度、七度、九度，有些和弦改踩三音。往安定：重拍回根音，外來音回到和弦裡。' },
];
const ORDER: GravityId[] = ['dense', 'moving', 'tense', 'singing', 'heavy', 'bouncing', 'pushing', 'tight'];
type N = Draft & { id: string };
interface Ctx { g: Ground; r: Range; end: number; others: Note[]; after: number }
const h = (c: Ctx, n: Draft): Harm => harmFor(c.g, n.t, n.d), u = (c: Ctx, n: Draft) => unclock(n.t, c.g.feel), strong = (c: Ctx, n: Draft) => weight(grid(u(c, n))) >= 2;
/** First note on a chord. */
const isHead = (c: Ctx, ns: N[], i: number) => i === 0 || h(c, ns[i]) !== h(c, ns[i - 1]);
const roomOf = (c: Ctx, ns: N[], i: number) => Math.min(ns[i + 1]?.t ?? c.end, c.end, ...c.others.filter((o) => o.t > ns[i].t).map((o) => o.t)) - ns[i].t;
const free = (c: Ctx, ns: N[], t: number, w = 130) => t >= c.r.a && t < c.end - 60 && !ns.some((n) => Math.abs(n.t - t) < w) && !c.others.some((o) => t > o.t - w && t < o.t + o.d);
/** The first k of the places that can change, ranked. Same ranking at every strength, so a stronger setting contains the weaker one. */
const some = <T>(xs: T[], m: number, rank: (x: T) => number): Set<T> => new Set([...xs].map((x, i) => ({ x, r: rank(x) + i * 1e-6 })).sort((a, b) => a.r - b.r).slice(0, Math.round(xs.length * m)).map((x) => x.x));
const groups = (c: Ctx, ns: N[]): N[][] => { const out: N[][] = []; ns.forEach((n, i) => { if (isHead(c, ns, i) || Math.floor(ns[i - 1].t / BAR) !== Math.floor(n.t / BAR)) out.push([n]); else out.at(-1)!.push(n); }); return out; };
const heard = (ns: N[]) => ns.filter((n) => n.art !== 'ghost');
const solidNear = (n: Draft, pcs: number[]) => { let b = n.p, best = Infinity; for (let p = Math.max(LOWEST, Math.round(n.p) - 7); p <= n.p + 7; p++) if (pcs.includes(mod(p)) && Math.abs(p - n.p) < best) { best = Math.abs(p - n.p); b = p; } return b; };

const DO: Record<GravityId, (ns: N[], a: number, c: Ctx) => N[]> = {
  dense(ns, a, c) {
    const m = Math.abs(a), kick = beats(c.g.drums).kick;
    if (a < 0) { const can = ns.filter((_, i) => i > 0 && !(isHead(c, ns, i) && strong(c, ns[i]))), out = some(can, m * 0.85, (n) => weight(grid(u(c, n))) * 2 + n.d / BEAT + (kick.some((k) => Math.abs(k - n.t) < 60) ? 1 : 0) - (n.art === 'ghost' ? 3 : 0)); return ns.filter((n) => !out.has(n)); }
    const fine = pulse(c.g) === S16, order = [2, 3.5, 1.5, 3, 1, 2.5, 0.5, ...(fine ? [3.75, 1.75, 2.75, 0.75] : [])], spots: Array<{ t: number; r: number; x: number }> = [];
    for (const b of bars(c.r)) order.forEach((x, k) => { const t = clock((b * 4 + x) * BEAT, c.g.feel); if (free(c, ns, t, x % 0.5 ? 200 : 300)) spots.push({ t, r: k * 10 + mod(b * 3, 4), x }); });
    const add = some(spots, m * 0.8, (s) => s.r), all = sortNotes([...ns] as Note[]) as N[];
    const extra = [...add].map(({ t, x }): N => { const prev = [...all].reverse().find((n) => n.t < t), next = all.find((n) => n.t > t), hh = harmFor(c.g, t, E8), base = prev && prev.art !== 'ghost' ? prev.p : place(hh.bass, 36), to = next?.p ?? c.after, lead = next && h(c, next) !== hh && next.t - t <= E8 + 40; const dead = x % 0.5 !== 0; const p = lead && !dead ? stepTo(hh, base, to) : solidNear({ t, d: E8, p: base, v: 0 }, hash(Math.round(t / S16) % 64, 3) < 0.5 ? [hh.fifth, hh.root] : [hh.root, hh.third, hh.fifth].filter((q) => q !== mod(base))); return { id: `g-${t.toString(36)}`, t: t + sway(c.g, unclock(t, c.g.feel)), d: dead ? 170 : E8 * 0.85, p: dead ? base : p, v: dead ? 0.5 : 0.62 + weight(unclock(t, c.g.feel)) * 0.03, ...(dead ? { art: 'ghost' as const } : {}) }; });
    return sortNotes([...ns, ...extra]) as N[];
  },
  moving(ns, a, c) {
    const m = Math.abs(a), hs = heard(ns), can = hs.filter((n, i) => !isHead(c, hs, i) && !strong(c, n) || (i > 0 && !isHead(c, hs, i) && hs[i - 1].p === n.p));
    if (a < 0) { const w = can.filter((n) => mod(n.p) !== h(c, n).bass), hit = some(w, m, (n) => -Math.abs(n.t % BEAT)); let base = hs[0]?.p ?? 36; return ns.map((n) => { const i = hs.indexOf(n); if (i >= 0 && isHead(c, hs, i)) base = n.p; return hit.has(n) ? { ...n, p: place(h(c, n).bass, base), keep: true } : n; }); }
    const still = can.filter((n) => { const i = hs.indexOf(n); return hs[i - 1] && (hs[i - 1].p === n.p || mod(hs[i - 1].p - n.p) === 0 || Math.abs(hs[i - 1].p - n.p) > 4); }), all = new Set(still);
    const ps = tune(hs.map((n) => ({ t: u(c, n), d: n.d, v: n.v, ...(all.has(n) ? {} : { fix: Math.round(n.p) }) })), c.g, taste({ root: 0, chord: 0.5, scale: 1, chromatic: 0.1, step: 1, leap: 0, repeat: 0, octave: 0, lead: 1.2, range: [LOWEST, 60], home: [30, 55] }), { after: c.after }), long = hs.filter((n, i) => n.d >= BEAT * 1.7 && roomOf(c, hs, i) >= BEAT * 1.7 && free(c, ns, clock(unclock(n.t + roomOf(c, hs, i), c.g.feel) - BEAT, c.g.feel), 200));
    // whole bars change together, so a half-moved bar never stops in the middle of a step
    const hit = some([...still, ...long.filter((n) => !still.includes(n))], m, (n) => hash(Math.floor(n.t / BAR), 5) * 10 + (n.t % BAR) / BAR);
    return ns.flatMap((n): N[] => { if (!hit.has(n)) return [n]; const i = hs.indexOf(n), me = all.has(n) ? { ...n, p: ps[i], c: undefined } : n; if (!long.includes(n)) return [me]; const t = clock(unclock(n.t + roomOf(c, hs, i), c.g.feel) - BEAT, c.g.feel), to = hs[i + 1]?.p ?? c.after; return [{ ...me, d: Math.min(n.d, t - n.t - 40) }, { id: `${n.id}~`, t, d: Math.round(BEAT * 0.92), p: stepTo(harmFor(c.g, t, BEAT), Math.abs(me.p - to) < 1 ? to + (hash(Math.round(t / BEAT), 7) < 0.5 ? 1 : -1) : me.p, to), v: n.v * 0.9 }]; });
  },
  tense(ns, a, c) {
    const m = Math.abs(a), hs = heard(ns);
    if (a < 0) { const can = hs.filter((n) => { const x = h(c, n), pc = mod(Math.round(n.p)); return strong(c, n) ? pc !== x.bass && pc !== x.root : !x.steady.includes(pc); }), hit = some(can, m, (n) => (strong(c, n) ? 0 : 5) + n.t / 1e6); return ns.map((n) => (hit.has(n) ? { ...n, p: solidNear(n, strong(c, n) ? [h(c, n).bass] : h(c, n).steady), keep: true, c: undefined } : n)); }
    const can = hs.filter((n, i) => { const x = h(c, n), pc = mod(Math.round(n.p)); return i > 0 && [x.root, x.fifth, x.bass].includes(pc) && !(isHead(c, hs, i) && x.over); }), hit = some(can, m, (n) => { const i = hs.indexOf(n); return (isHead(c, hs, i) ? 40 + (h(c, n).i % 2 ? 0 : 20) : 0) + mod(Math.round(n.t / E8) * 5, 8); });
    return ns.map((n) => { if (!hit.has(n)) return n; const x = h(c, n), i = hs.indexOf(n), nine = !x.solid.some((q) => mod(x.second - q) === 1), nx = hs[i + 1]?.p ?? n.p, head = isHead(c, hs, i), pcs = head ? [x.third] : [x.third, x.seventh, ...(nine ? [x.second] : [])].filter((q) => q !== x.root); let b = solidNear(n, pcs); if (!head) for (let p = Math.max(LOWEST, n.p - 6); p <= n.p + 6; p++) if (pcs.includes(mod(p)) && Math.abs(p - nx) + Math.abs(p - n.p) * 0.3 < Math.abs(b - nx) + Math.abs(b - n.p) * 0.3) b = p; return { ...n, p: b, keep: true, c: undefined }; });
  },
  singing(ns, a, c) {
    const m = Math.abs(a), gs = groups(c, ns);
    if (a > 0) {
      const can = gs.filter((q) => Math.max(...q.map((n) => n.p)) + 12 <= 64 && Math.min(...q.map((n) => n.p)) < 46), up = some(can, m, (q) => { const b = mod(Math.floor(q[0].t / BAR) - bars(c.r)[0], 4); return [3, 1, 0, 2][b]; }), moved = gs.map((q) => (up.has(q) ? q.map((n) => ({ ...n, p: n.p + 12 })) : q)); let last: number | null = null;
      return moved.flatMap((q, k) => q.map((n) => { let p = n.p; if (up.has(gs[k]) && last !== null && n.art !== 'ghost') { while (last - p > 7 && p + 12 <= 62) p += 12; while (p - last > 9 && p - 12 >= 38) p -= 12; } if (n.art !== 'ghost') last = p; return up.has(gs[k]) && n.art !== 'ghost' ? { ...n, p, ...(n.d >= BEAT * 0.9 && !n.art ? { art: 'legato' as const, d: n.d } : {}) } : n; }));
    }
    const can = gs.filter((q) => Math.min(...q.map((n) => n.p)) - 12 >= LOWEST), down = some(can, m, (q) => -Math.max(...q.map((n) => n.p))), hs = heard(ns), off = some(hs.filter((n) => strong(c, n) && mod(n.p) !== h(c, n).bass), m, (n) => n.t); return gs.flatMap((q) => q.map((n) => { const p = (off.has(n) ? place(h(c, n).bass, n.p) : n.p) - (down.has(q) ? 12 : 0); return p === n.p ? n : { ...n, p: p < LOWEST ? p + 12 : p, keep: true }; }));
  },
  heavy(ns, a, c) {
    const m = Math.abs(a), gs = groups(c, ns);
    if (a > 0) {
      const can = gs.filter((q) => Math.min(...q.map((n) => n.p)) - 12 >= LOWEST), down = some(can, m, (q) => -Math.max(...q.map((n) => n.p))); let out: N[] = gs.flatMap((q) => (down.has(q) ? q.map((n) => ({ ...n, p: n.p - 12 })) : q));
      // single notes sticking out on top come down as well
      const tall = some(out.filter((n) => n.p - 12 >= LOWEST && n.art !== 'ghost'), m * 0.6, (n) => -n.p); out = out.map((n) => (tall.has(n) ? { ...n, p: n.p - 12 } : n));
      const hs = heard(out), again = hs.filter((n, i) => i > 0 && !isHead(c, hs, i) && hs[i - 1].p === n.p && !strong(c, n)), gone = some([...again, ...out.filter((n) => n.art === 'ghost')], m, (n) => weight(grid(u(c, n))) + n.d / BAR); out = out.filter((n) => !gone.has(n));
      return out.map((n, i) => (n.art === 'ghost' ? n : { ...n, d: Math.max(n.d, Math.round(lerp(n.d, roomOf(c, out, i) * 0.97, m))), ...(n.art === 'staccato' || n.art === 'mute' ? (m > 0.4 ? { art: undefined } : {}) : {}) }));
    }
    const can = gs.filter((q) => Math.max(...q.map((n) => n.p)) + 12 <= 57), up = some(can, m, (q) => Math.min(...q.map((n) => n.p))); return gs.flatMap((q) => q.map((n) => ({ ...n, p: n.p + (up.has(q) ? 12 : 0), d: n.art === 'ghost' ? n.d : Math.max(110, Math.round(n.d * (1 - 0.55 * m))) })));
  },
  bouncing(ns, a, c) {
    const m = Math.abs(a), hs = heard(ns);
    if (a < 0) { const hit = some(hs.filter((n, i) => i > 0 && Math.abs(n.p - hs[i - 1].p) === 12 || n.art === 'staccato' || n.d < roomOf(c, ns, ns.indexOf(n)) * 0.8), m, (n) => n.t % BEAT ? 0 : 1); let last = NaN; return ns.map((n, i) => { if (n.art === 'ghost') return n; let p = n.p; if (hit.has(n) && Math.abs(p - last) === 12) p = last; last = p; return hit.has(n) ? { ...n, p, d: Math.max(n.d, Math.round(lerp(n.d, roomOf(c, ns, i) * 0.96, 0.5 + m / 2))), ...(n.art === 'staccato' ? { art: undefined } : {}) } : n; }); }
    const flip = hs.filter((n, i) => i > 0 && weight(grid(u(c, n))) === 0 && !isHead(c, hs, i) && hs[i - 1].p === n.p && n.p + 12 <= 60), long = hs.filter((n) => n.d >= E8 * 1.5 && n.p + 12 <= 60 && free(c, ns, half(c, n), 200)), hit = some([...flip, ...long.filter((n) => !flip.includes(n))], m, (n) => hash(Math.round(u(c, n) / S16) % 32, 9) + (strong(c, n) ? 0 : 0.3)), out: N[] = [];
    for (const n of ns) { if (!hit.has(n)) { out.push(n); continue; } if (flip.includes(n)) { out.push({ ...n, p: n.p + 12, art: 'staccato', d: Math.min(n.d, E8 * 0.8) }); continue; } const t = half(c, n), same = harmFor(c.g, t, E8), hi = same.solid.includes(mod(n.p)) ? n.p + 12 : place(same.bass, n.p + 10, LOWEST, 60); out.push({ ...n, d: Math.min(n.d, Math.round((t - n.t) * 0.85)) }, { id: `${n.id}^`, t, d: Math.round(E8 * 0.7), p: hi, v: n.v * 0.84, art: 'staccato' }); }
    return out;
  },
  pushing(ns, a, c) {
    const m = Math.abs(a), hs = heard(ns);
    if (a < 0) {
      const on = (n: N) => weight(grid(u(c, n))) >= 1, lead = (i: number) => { const n = hs[i]; return i + 1 < hs.length && isHead(c, hs, i + 1) && !h(c, n).solid.includes(mod(Math.round(n.p))); }, hit = some(hs.filter((n, i) => !on(n) || lead(i)), m, (n) => n.t % BAR ? n.t / 1e7 : 9), out: N[] = [];
      for (const n of ns) { if (!hit.has(n)) { if (!out.some((o) => Math.abs(o.t - n.t) < 100)) out.push(n); continue; } const i = hs.indexOf(n), x = h(c, n); let t = n.t; if (!on(n)) { const near = [Math.round(u(c, n) / BEAT), Math.floor(u(c, n) / BEAT), Math.ceil(u(c, n) / BEAT)].map((b) => clock(b * BEAT, c.g.feel)).find((q) => free(c, ns.filter((k) => k !== n), q, 200) && !out.some((o) => Math.abs(o.t - q) < 200)); if (near === undefined) continue; t = near; } out.push({ ...n, t, p: lead(i) || !harmFor(c.g, t, n.d).solid.includes(mod(Math.round(n.p))) ? solidNear(n, harmFor(c.g, t, n.d) === x ? [x.root, x.fifth, x.bass] : [harmFor(c.g, t, n.d).bass]) : n.p, keep: true }); }
      return sortNotes(out) as N[];
    }
    // each bar line and chord change inside the range is one place to lean into
    const marks = [...new Set([...harms(c.g).map((x) => x.start), ...bars(c.r).map((b) => b * BAR)])].filter((t) => t > c.r.a && t < c.end).sort((x, y) => x - y); if (c.r.b < c.g.len || bars(c.r).length > 1) marks.push(c.end);
    const hit = some(marks, m, (t) => (harms(c.g).some((x) => x.start === t) ? 0 : 4) + hash(Math.round(t / E8), 11)), early = some(marks.filter((t) => t < c.end), Math.max(0, m - 0.45), (t) => hash(Math.round(t / E8), 23)); let out = [...ns];
    for (const t of [...hit].sort((x, y) => x - y)) {
      const eighth = clock(unclock(t, c.g.feel) - E8, c.g.feel), next = out.find((n) => Math.abs(n.t - t) < 70 && n.art !== 'ghost'), push = early.has(t) && !!next && !out.some((n) => n !== next && n.t > eighth - 60 && n.t < t - 30), // nobody plays on the change itself: aim at whoever comes in within the beat, else there is nothing to lean into
        soon = next ?? out.find((n) => n.t >= t && n.t <= t + BEAT + 60 && n.art !== 'ghost'), to = soon?.p ?? c.after; if (!soon && t < c.end) continue;
      if (push) { out = sortNotes(out.map((n) => (n === next ? { ...n, t: eighth, d: n.d + (n.t - eighth), keep: true } : n))) as N[]; continue; }
      const lead = [...out].filter((n) => n.t < t - 60 && n.t >= t - BEAT - 30 && n.art !== 'ghost' && !(n.t % BAR < 30) && !isHead(c, heard(out), heard(out).indexOf(n))).at(-1), x = harmFor(c.g, eighth, 200), prev = out.filter((n) => n.t < (lead?.t ?? eighth)).at(-1), p = prev && prev.p > to ? to + (m > 0.55 || x.scale.includes(mod(to + 1)) ? 1 : 2) : to - (m > 0.55 || x.scale.includes(mod(to - 1)) ? 1 : 2);
      const q = clamp(p, LOWEST - 1, 64); if (lead) out = out.map((n) => (n === lead ? { ...n, p: q, keep: true, c: undefined } : n)); else if (free(c, out, eighth, 150)) { out.push({ id: `g>${t.toString(36)}`, t: eighth, d: Math.round((t - eighth) * 0.9), p: q, v: 0.7, keep: true }); }
      out = sortNotes(out) as N[];
    }
    return out;
  },
  tight(ns, a, c) {
    const m = Math.abs(a), { kickAll } = beats(c.g.drums);
    if (a > 0) return ns.map((n) => { const k = kickAll.find((x) => Math.abs(x - n.t) < 70), w = grid(u(c, n)), to = k ?? clock(w, c.g.feel) + sway(c.g, w), t = Math.abs(to - n.t) < 110 ? Math.round(lerp(n.t, to, m)) : n.t; return { ...n, t: Math.max(c.r.a, t), d: n.art === 'ghost' ? n.d : Math.max(100, Math.round(n.d * (1 - 0.38 * m))) }; });
    // off-beats hang back further than beats, the first note of a chord hardly at all
    return ns.map((n, i) => { const late = m * (isHead(c, ns, i) ? 14 : weight(grid(u(c, n))) ? 34 : 52); return { ...n, t: Math.round(n.t + late), d: n.art === 'ghost' ? n.d : Math.max(60, Math.round(lerp(n.d, roomOf(c, ns, i), 0.6 * m))) }; });
  },
};
/** One step towards `to`, in the scale when it can be. */
const stepTo = (x: Harm, from: number, to: number) => { const d = from <= to ? -1 : 1; return x.scale.includes(mod(to + d)) || !x.scale.includes(mod(to + 2 * d)) ? to + d : to + 2 * d; };
const half = (c: Ctx, n: Draft) => clock(unclock(n.t, c.g.feel) + E8, c.g.feel);

/** The line as written, leaned. Locked notes and everything outside the range never move; 0.5 everywhere returns the same notes. */
export function applyGravity(ask: Omit<Ask, 'line'> & { line?: Note[] }, base: Note[]): Note[] {
  const a = { ground: ask.ground, line: base, range: ask.range }, act = ORDER.filter((id) => Math.abs((ask.gravity[id] ?? 0.5) - 0.5) > 0.005), own = mine(a); if (!act.length || !own.length) return [...base];
  const e = edges(a), c: Ctx = { g: ask.ground, r: ask.range, end: Math.min(ask.range.b, ask.ground.len), others: kept(a), after: e.after }; let ns: N[] = own.map((n) => ({ ...n }));
  for (const id of act) ns = DO[id](ns, (ask.gravity[id] - 0.5) * 2, c);
  const old = new Map(own.map((n) => [n.id, n])); return commit(a, release(own, ns.map((n) => { const o = old.get(n.id); return { ...n, p: Math.round(n.p * 100) / 100, ...(o && o.p === n.p && o.t === n.t ? { keep: true } : {}) }; }), ask.ground), 'g');
}

/** Where a line already is on the eight controls (0…1), for showing. A description of the notes, not a judgement. */
export function gravityOf(line: Note[], g: Ground, r: Range = { a: 0, b: g.len }): Gravity {
  const all = sortNotes(line.filter((n) => inRange(n, r))) as N[], ns = heard(all); if (!ns.length) return { ...LEVEL };
  const c: Ctx = { g, r, end: Math.min(r.b, g.len), others: [], after: ns[0].p }, n = ns.length, nb = Math.max(1, (c.end - r.a) / BAR), sum = ns.reduce((x, k) => x + k.d, 0), mean = ns.reduce((x, k) => x + k.p * k.d, 0) / sum, avg = (f: (k: N, i: number) => number) => ns.reduce((x, k, i) => x + f(k, i), 0) / n;
  const hold = avg((k, i) => clamp(k.d / Math.max(1, (ns[i + 1]?.t ?? c.end) - k.t), 0, 1)), step = (i: number) => { const d = Math.abs(ns[i].p - ns[i - 1].p); return d === 0 || d === 12 ? 0 : d <= 2 ? 1 : d <= 4 ? 0.7 : 0.4; }, dev = avg((k) => { const w = grid(u(c, k)), kick = beats(g.drums).kickAll; return Math.min(...[clock(w, g.feel) + sway(g, w), ...kick].map((x) => Math.abs(k.t - x))); });
  const heads = ns.map((_, i) => i).filter((i) => i > 0 && (isHead(c, ns, i) || Math.floor(ns[i].t / BAR) !== Math.floor(ns[i - 1].t / BAR))), lead = heads.length ? heads.reduce((x, i) => { const d = Math.abs(ns[i].p - ns[i - 1].p), near = ns[i].t - ns[i - 1].t <= BEAT * 1.1; return x + (h(c, ns[i]).start - ns[i].t > 120 ? 1 : near ? (d === 1 ? 1 : d === 2 ? 0.7 : 0.25) : 0); }, 0) / heads.length : 0, off = avg((k) => (weight(grid(u(c, k))) === 0 ? 1 : 0));
  const oct = n > 1 ? ns.slice(1).filter((k, i) => Math.abs(k.p - ns[i].p) === 12).length / (n - 1) : 0, short = avg((k) => (k.art === 'staccato' || k.d < E8 * 0.75 ? 1 : 0));
  const tense = avg((k, i) => { const x = h(c, k), pc = mod(Math.round(k.p)), w = isHead(c, ns, i) ? 1.4 : strong(c, k) ? 1.2 : 0.9; return w * (pc === x.root || pc === x.bass ? 0 : pc === x.fifth ? 0.15 : x.solid.includes(pc) ? 0.6 : x.scale.includes(pc) ? 0.8 : 1); });
  const z = (x: number) => Math.round(clamp(x, 0, 1) * 1000) / 1000;
  return { heavy: z(0.6 * clamp((54 - mean) / 24, 0, 1) + 0.25 * hold + 0.15 * (1 - clamp(n / nb / 9, 0, 1))), moving: z(n > 1 ? ns.slice(1).reduce((x, _, i) => x + step(i + 1), 0) / (n - 1) : 0), pushing: z(0.6 * lead + 0.55 * off), tight: z(0.6 * (1 - clamp(dev / 45, 0, 1)) + 0.4 * (1 - hold) * 1.4), dense: z((n + 0.5 * (all.length - n)) / nb / 9), singing: z((mean - 32) / 24), bouncing: z(0.65 * oct * 1.4 + 0.35 * short + 0.1 * (1 - hold)), tense: z(tense * 1.2) };
}
