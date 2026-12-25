/**
 * Getting from one place to another. Two different things live here:
 *   paths()    any moving bass between two notes: eight characters, always there on time.
 *   walking()  jazz walking, one particular language: a quarter note on every beat, the chord's bass (or another chord tone when the
 *              chord stays) on its first beat, and a last beat that leans into the next chord. The line keeps one direction for a while,
 *              then turns; skips and triplets are ornaments, never the main thing.
 * A bass that moves in half notes or steps through a scale is not walking, so the texts here never call it that.
 */
import { BAR, BEAT, mod, weight } from '@kit/theory';
import type { Note } from '@kit/types';
import { bars, clamp, clock, commit, compose, distinct, E8, edges, feet, grid, harmAt, harmFor, harms, hash, place, take, taste, tune, unclock, type Draft, type Harm, type Slot, type Taste } from './core';
import type { Ask, PathAsk, PathId, Take } from './types';

/** The seven quarter-note habits as costs for `tune`. */
const WALK: Taste = taste({ root: 0.25, chord: 0.75, scale: 0.85, chromatic: 0.45, step: 0.9, leap: 0.35, repeat: 0, octave: 0.15, lead: 1.5, invert: 0.12, home: [31, 48], range: [28, 55] });
export function walking(a: Ask): Take[] {
  const { ground: g, range: r } = a, bs = bars(r), out: Take[] = [], end = Math.min(r.b, g.len);
  const quarters = (from = 0, to = Infinity) => { const ts: number[] = []; for (let t = Math.ceil(r.a / BEAT) * BEAT; t < end - E8 / 2; t += BEAT) if (t >= from && t < to) ts.push(t); return ts; };
  // two and four are felt a little more than one and three
  const vel = (t: number, k: number) => 0.7 + (mod(t / BEAT, 2) === 1 ? 0.05 : 0) + 0.04 * Math.sin((k / 8) * Math.PI) + (hash(a.seed, t) - 0.5) * 0.04;
  const line = (ts: number[]): Slot[] => ts.map((t, k) => ({ t, d: BEAT * 0.95, v: vel(t, k) }));
  // a direction is kept for a bar or more, so the line draws long arcs instead of circling
  const arc = (k: number) => (ts: Slot[]) => (i: number, q: number, p: number) => { const t = ts[i]?.t; if (t === undefined) return 0; if (p === q) return 0.9; const b = Math.floor(t / BAR), up = mod(Math.floor((b + k) / (k === 2 ? 2 : 1)), 2) === 0; return (p > q) === up ? 0 : 0.42; };
  const make = (id: string, name: string, why: string, w: Partial<Taste>, k: number, seed: number, extra: (s: Slot[], ps: Note[]) => Note[] = (_, n) => n) => { const sl = line(quarters()), ns = compose(a, sl, { ...WALK, ...w }, { tag: `walk-${id}`, seed, noise: 0.35, extra: arc(k)(sl) }); out.push(take(id, name, why, extra(sl, ns), 'snd-upright')); };
  make('walk-long', '長長地走', '每拍一個音，順著音階走成長弧線，每個和弦的最後一拍靠進下一個。', { step: 1, leap: 0.2 }, 2, a.seed * 7 + 1);
  make('walk-chord', '踩著和弦走', '每拍一個音，中間多用和弦音，偶爾跳一步再折回來', { chord: 1, scale: 0.5, step: 0.55, leap: 0.75, chromatic: 0.3 }, 1, a.seed * 7 + 2, (_, ns) => skips(a, ns)); { const t = out.at(-1)!, own = t.notes.filter((n) => n.t >= r.a && n.t < r.b), three = own.some((n) => n.art !== 'ghost' && Math.abs(mod(n.t, BEAT) - 320) < 12), dull = own.some((n) => n.art === 'ghost' && !n.lock); t.why += three && dull ? '，加幾個三連音和悶音。' : three ? '，加幾個帶過去的三連音。' : dull ? '，拍子中間點幾下悶音。' : '。'; }
  // in two, then in four: the usual way a rhythm section lifts a chorus
  const half = r.a + Math.floor(bs.length / 2) * BAR; if (bs.length >= 2) {
    const sl: Slot[] = []; for (const b of bs) for (let k = 0; k < 4; k++) { const t = b * BAR + k * BEAT; if (t < r.a || t >= end) continue; if (b * BAR < half) { if (k % 2 === 0) sl.push({ t, d: BEAT * (b * BAR + BAR >= half && k === 2 ? 0.95 : 1.9), v: k ? 0.7 : 0.76 }); else if (k === 3 && b * BAR + BAR >= half - 1) sl.push({ t, d: BEAT * 0.95, v: 0.74 }); } else sl.push({ t, d: BEAT * 0.95, v: vel(t, k) }); }
    out.push(take('walk-two', '先走兩步再走四步', `前 ${Math.round((half - r.a) / BAR)} 小節一次踩兩拍，之後每拍都走，像樂團把一段推高。`, compose(a, sl, { ...WALK, root: 0.5 }, { tag: 'walk-two', seed: a.seed * 7 + 3, noise: 0.7, extra: arc(0)(sl) }), 'snd-upright'));
  }
  return distinct(out, r, 0.1);
}
/** Ornaments: a soft dead note on the way to a beat, now and then a triplet through the chord. Beats themselves never move. */
function skips(a: Ask, ns: Note[]): Note[] {
  const { ground: g, range: r } = a, add: Draft[] = [];
  const own = ns.filter((n) => n.t >= r.a && n.t < r.b && !n.lock); let since = 3;
  own.forEach((n, i) => {
    const nx = own[i + 1], b = Math.round(unclock(n.t, g.feel) / BEAT), roll = hash(a.seed, b, 77); since++; if (!nx || nx.t - n.t > BEAT * 1.1 || since < 5) return;
    const h = harmFor(g, n.t, n.d);
    if (roll < 0.3 && mod(b, 4) !== 3 && g.feel === 'swing') { const up = nx.p > n.p ? 1 : -1, tones: number[] = []; for (let p = n.p + up; tones.length < 2 && Math.abs(p - n.p) <= 12; p += up) if (h.solid.includes(mod(p))) tones.push(p); if (tones.length === 2 && tones[1] !== nx.p && Math.abs(tones[1] - nx.p) <= 9 && tones[1] <= 57 && tones[1] >= 28) { add.push({ t: n.t + 320, d: 290, p: tones[0], v: n.v * 0.8 }, { t: n.t + 640, d: 290, p: tones[1], v: n.v * 0.85, keep: true }); since = 0; return; } }
    if (roll < 0.62) { add.push({ t: clock(b * BEAT + E8, g.feel), d: 200, p: n.p, v: 0.5, art: 'ghost' }); since = 1; }
  });
  if (!add.length) return ns; const cut = ns.map((n) => { const x = add.find((d) => d.t > n.t && d.t < n.t + n.d); return x && !n.lock && own.includes(n) ? { ...n, d: x.t - n.t } : n; });
  return commit({ ...a, line: cut, range: r }, [...cut.filter((n) => own.some((o) => o.id === n.id)).map(({ id: _, ...n }) => n), ...add], 'walk-skip');
}

// ── paths between two notes ──
export const PATHS: Array<{ id: PathId; name: string; how: string }> = [
  { id: 'short', name: '最短', how: '在原地等，最後一刻才走過去。' }, { id: 'smooth', name: '平順', how: '一步一步沿著音階走。' }, { id: 'chromatic', name: '半音靠近', how: '最後幾步用半音擠進目標。' }, { id: 'chord', name: '踩和弦', how: '踏著和弦音跳過去。' },
  { id: 'away', name: '先離開', how: '先往反方向走，再轉回來。' }, { id: 'octaves', name: '換個高度', how: '中途跳到另一個八度，從那邊回來。' }, { id: 'pause', name: '停一下', how: '走幾步，停住，再趕上目標。' }, { id: 'motif', name: '重複的腳步', how: '同一個短節奏一直重複，每次換個高度。' },
];
/** Eight ways from one note to another. Each result holds the starting note, the way, and the target exactly at its time. */
export function paths(q: PathAsk): Array<Take & { path: PathId }> {
  const { ground: g, from, to } = q, room = to.t - from.t; if (room < E8) return [];
  const u0 = unclock(from.t, g.feel), u1 = unclock(to.t, g.feel), lo = Math.min(q.range[0], from.p, to.p), hi = Math.max(q.range[1], from.p, to.p), per = clamp(q.density, 0.25, 4), step = per > 2 ? BEAT / 4 : per > 1 ? BEAT / 2 : per >= 0.75 ? BEAT : BEAT * 2, diff = to.p - from.p, sgn = q.dir === 'up' ? 1 : q.dir === 'down' ? -1 : Math.sign(diff) || (from.p > (lo + hi) / 2 ? -1 : 1);
  const steps = (st: number, from0 = u0 + st) => { const ts: number[] = []; for (let t = grid(from0, Math.min(st, E8)); t < u1 - Math.min(st, E8) / 2; t += st) if (t > u0 + 30) ts.push(t); return ts; };
  const pcs = (h: Harm): number[] | undefined => (q.guide === 'root' ? [h.root, h.bass, h.fifth] : q.guide === 'chord' ? h.solid : q.guide === 'scale' ? h.scale : undefined);
  const W = (x: Partial<Taste>): Taste => taste({ root: 0.3, chord: 0.6, scale: 0.9, chromatic: q.guide === 'free' ? 0.9 : q.guide === 'chromatic' ? 0.6 : 0, step: 0.9, leap: 0.3, repeat: 0, octave: 0.2, lead: 1, home: [lo, hi], range: [lo, hi], ...x });
  const go = (path: PathId, ts: Array<number | Partial<Slot> & { t: number }>, w: Partial<Taste>, o: { extra?: (i: number, q: number, p: number) => number; unary?: (i: number, p: number) => number; hold0?: number; loose?: boolean; /** Not drawn along the straight way to the target. */ free?: boolean; why?: string } = {}) => {
    const sl: Slot[] = ts.map((x): Slot => { const s = typeof x === 'number' ? { t: x } : x, h = harmAt(g, clock(s.t, g.feel)), only = o.loose ? undefined : pcs(h); return { d: 0, v: 0.68 + 0.05 * weight(s.t), ...(only ? { only } : {}), ...s }; });
    const ps = tune(sl, g, W(w), { before: from.p, after: to.p, seed: q.seed, noise: 0.25, extra: (i, a, b) => (o.extra?.(i, a, b) ?? 0) + (a === b ? 0.7 : 0), unary: (i, p) => { const d = Math.abs(p - to.p), x = clamp((sl[i].t - u0) / (u1 - u0), 0, 1); return (i === sl.length - 1 ? (d === 0 ? 1.6 : d <= 2 ? 0 : d <= 5 || d === 7 ? 0.7 : 1.8) : 0) + (o.free ? 0 : 0.07 * Math.abs(p - (from.p + diff * x))) + (o.unary?.(i, p) ?? 0); } });
    const all = [{ t: u0, p: from.p, v: 0.8, d: 0, art: undefined }, ...sl.map((s, i) => ({ ...s, p: ps[i] }))], notes: Note[] = all.map((s, i) => { const t = i ? clock(s.t, g.feel) : from.t, n = all[i + 1], e = n ? clock(n.t, g.feel) : to.t, full = s.d ? Math.min(e - t, s.d) : (i || o.hold0 === undefined ? (e - t) * 0.94 : Math.min(e - t, o.hold0)); return { id: `path-${path}-${i}`, t, d: Math.max(60, Math.round(full)), p: s.p, v: s.v, ...(s.art ? { art: s.art } : {}) }; });
    notes.push({ id: `path-${path}-to`, t: to.t, d: Math.min(BEAT, Math.max(120, g.len - to.t)), p: to.p, v: 0.84 }); const def = PATHS.find((x) => x.id === path)!;
    return { ...take(`path-${path}`, def.name, o.why ?? def.how, notes), path };
  };
  const all = steps(step), fine = steps(Math.min(step, E8)), n = all.length, last = u1 - (step > BEAT ? BEAT : step), dirCost = (i: number, a: number, b: number) => (i >= 0 && i < n && b !== a && Math.sign(b - a) !== sgn ? 0.7 : 0);
  const out: Array<Take & { path: PathId }> = [];
  out.push(go('short', last > u0 + 60 ? [last] : [], { lead: 1.6 }));
  out.push(go('smooth', all, { step: 1, leap: 0, lead: 1.4 }, { extra: (i, a, b) => dirCost(i, a, b) + (Math.abs(b - a) > 2 ? 1.8 : 0) }));
  { // as many half steps as there is room for, at most three, all from the side the line comes from
    const k = Math.min(3, Math.max(1, Math.floor((u1 - u0) / Math.min(step, BEAT)) - 1)), st = Math.min(step, BEAT), side = q.dir === 'down' ? 1 : q.dir === 'up' ? -1 : diff < 0 ? 1 : -1, tail = Array.from({ length: k }, (_, i) => ({ t: u1 - (k - i) * st, fix: to.p + side * (k - i) })).filter((x) => x.t > u0 + 60 && x.fix >= lo - 1 && x.fix <= hi + 1);
    out.push(go('chromatic', [...all.filter((t) => !tail.length || t < tail[0].t - 60), ...tail], { step: 0.8 }, { loose: false }));
  }
  out.push(go('chord', all, { chord: 1, scale: 0, chromatic: 0, step: 0.1, leap: 1, octave: 0.6 }, { extra: dirCost, unary: (i, p) => { const h = harmAt(g, clock(all[i], g.feel)); return h.solid.includes(mod(p)) ? 0 : 4; } }));
  { const m = Math.max(1, Math.round(n * 0.45)), away = diff ? -Math.sign(diff) : -sgn; out.push(go('away', all, { leap: 0.4 }, { free: true, extra: (i, a, b) => { const want = i < m ? away : -away; return i < 0 ? 0 : b === a ? 0.6 : Math.sign(b - a) === want ? 0 : 1.5; } })); }
  { // the octave of the start or of the target, whichever fits the range
    const o8 = [from.p + 12 * sgn, from.p - 12 * sgn, to.p + 12, to.p - 12].find((p) => p >= q.range[0] - 1 && p <= q.range[1] + 1 && p !== to.p && Math.abs(p - to.p) <= 14), ts = all.length ? all : fine;
    if (o8 !== undefined && ts.length) { const k = Math.min(ts.length - 1, Math.max(0, Math.floor(ts.length / 3))), h = harmAt(g, clock(ts[k], g.feel)), fit = h.scale.includes(mod(o8)) ? o8 : place(h.bass, o8, Math.max(28, lo - 12), hi + 12); out.push(go('octaves', ts.map((t, i) => (i === k ? { t, fix: fit } : t)), { octave: 1, leap: 0.5 }, { free: true, why: '中途跳到另一個八度，從那邊走到目標。' })); }
    else out.push(go('octaves', all, { octave: 1, leap: 0.6 }, { why: '音域裡放不下另一個八度，所以改用大一點的跳進。' }));
  }
  { const pick = [u1 - E8 * 1, u1 - E8 * 2].filter((t) => t > u0 + E8), head = all.filter((t) => t < u0 + (u1 - u0) * 0.4), quiet = Math.min(BEAT, (u1 - u0) * 0.25), first = pick.at(-1); const ts: Array<Partial<Slot> & { t: number }> = [...head.map((t, i) => ({ t, ...(i === head.length - 1 ? { d: Math.max(E8 / 2, Math.min(step, (first ?? u1) - t - quiet)) * 0.8 } : {}) })), ...pick.sort((a, b) => a - b).filter((t) => !head.includes(t)).map((t) => ({ t }))]; out.push(go('pause', ts, {}, { hold0: head.length ? undefined : Math.max(E8, (u1 - u0) * 0.4) })); }
  { // long–short–short, moved step by step
    const unit = u1 - u0 >= 3 * BEAT ? BEAT * 2 : BEAT, ts: number[] = []; for (let t = u0; t < u1 - 30; t += unit) ts.push(t, t + unit / 2, t + unit * 0.75); const us = ts.filter((t) => t > u0 + 30 && t < u1 - 30);
    // each repeat keeps the shape of the first: up a step, back
    out.push(go('motif', us, { step: 0.9, repeat: 0.5 }, { unary: (i, p) => (us[i] !== undefined && Math.round(mod(us[i] - u0, unit) / (unit / 4)) === 0 ? 0.35 * Math.abs(p - (from.p + (diff * (us[i] - u0)) / (u1 - u0))) : 0), extra: (i, a, b) => { const t = us[i]; if (t === undefined) return 0; const pos = Math.round(mod(t - u0, unit) / (unit / 4)); return pos === 0 ? (Math.sign(b - a) === (Math.sign(diff) || sgn) ? 0 : 0.5) : pos === 2 ? (b > a && b - a <= 4 ? 0 : 1) : b < a ? 0 : 1; } }));
  }
  return out;
}
/** Puts a path into a line. Locked notes on the way stay; the way then goes around them. */
export function layPath(a: Ask, t: Take): Note[] { const first = t.notes[0], last = t.notes.at(-1)!; return commit({ ...a, range: { a: first.t, b: last.t + last.d } }, t.notes.map(({ id: _, ...n }) => ({ ...n, keep: true })), t.id); }
/** Two neighbouring chord feet as a ready-made question for `paths`: from the chord at `t` to the next one. */
export function pathToNext(a: Ask, t: number): PathAsk | null {
  const { ground: g } = a, h = harmAt(g, t), n = harms(g)[h.i + 1]; if (!n) return null; const f = feet(g, [30, 45]), s = [...a.line].filter((x) => x.t <= t + 20 && x.t >= h.start - 20).sort((x, y) => y.t - x.t)[0], e = edges({ ...a, range: { a: h.start, b: n.start } });
  return { ground: g, from: { t: s?.t ?? h.start, p: Math.round(s?.p ?? f[h.i]) }, to: { t: n.start, p: e.after ?? f[n.i] }, dir: 'any', density: 1, range: [28, 55], guide: a.magnet.harmony, seed: a.seed };
}
