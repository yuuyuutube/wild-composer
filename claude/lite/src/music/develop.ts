/**
 * Growing a second melody out of the first: every way below really changes notes, lengths, order or direction, and
 * starts from the ideas (rhythm + shape) of the melody you chose, so the two belong together. After that the solver
 * meets them with the second section's own harmony and the last note of the first melody.
 */
import type { Tok } from './types';

const bar = (ts: Tok[], i: number) => ts.filter((t) => t.b >= i * 4 - 1e-6 && t.b < i * 4 + 4 - 1e-6).map((t) => ({ ...t, b: t.b - i * 4 }));
const at = (ts: Tok[], i: number, dh = 0) => ts.map((t) => ({ ...t, b: t.b + i * 4, h: t.h + dh }));
const T = (b: number, d: number, h: number, k: Tok['k'] = ''): Tok => ({ b, d, h, k });
const plain = (ts: Tok[]) => ts.map((t) => (t.k === 'x' ? { ...t, k: '' as const } : t));
/** Triplet pickups become plain eighths where a new rhythm is being built. */
const eighths = (ts: Tok[]) => { const out: Tok[] = []; for (const t of ts) if (t.k !== 't') out.push(t); return out.length >= 2 ? out : ts; };
const first = (ts: Tok[]) => { const m = eighths(plain(bar(ts, 0))); return m.length >= 2 ? m : [...m, ...at(eighths(plain(bar(ts, 1))), 0).slice(0, 2)]; };
/** Three or four notes that carry the tune's opening. */
const seed = (ts: Tok[]) => first(ts).slice(0, 4);
const rest = (h: number, b = 12): Tok => T(b, 3, h, 'c');

/** Sorted, no overlaps, heights in a singable range, and the last note long enough to end on. */
export function tidy(ts: Tok[], keepEnd = false): Tok[] {
  const s = ts.filter((t) => t.b >= 0 && t.b < 15.9).sort((a, b) => a.b - b.b);
  const out: Tok[] = [];
  for (const t of s) {
    const p = out[out.length - 1];
    if (p && t.b - p.b < 0.2) continue;
    if (p && p.b + p.d > t.b) p.d = t.b - p.b;
    let h = t.h; while (h > 11) h -= 7; while (h < -3) h += 7;
    out.push({ ...t, h });
  }
  const l = out[out.length - 1];
  if (l && !keepEnd) { l.d = Math.min(3.5, Math.max(l.d, 1.5, Math.min(2.5, 15.5 - l.b))); if (l.b + l.d > 16) l.d = 16 - l.b; l.k = 'c'; }
  return out;
}

export const WAYS: Record<string, (a: Tok[]) => Tok[]> = {
  /** The same opening answered from higher up. */
  higher: (a) => { const m = first(a), n = eighths(plain(bar(a, 1))); const up = (ts: Tok[], i: number, by: number) => at(ts, i, Math.max(1, Math.min(by, 11 - Math.max(0, ...ts.map((t) => t.h))))); return [...up(m, 0, 2), ...up(n, 1, 2), ...up(m, 2, 4), rest(5)]; },
  /** Every step turned the other way round. */
  mirror: (a) => { const p = plain(a), h0 = p[0].h + 2; return p.map((t) => ({ ...t, h: h0 * 2 - t.h - 2 })); },
  /** Half the tune at half the speed. */
  broad: (a) => plain(a).filter((t) => t.b < 8 && t.k !== 't').map((t) => ({ ...t, b: t.b * 2, d: t.d * 2, h: t.h + 2 })),
  /** The opening squeezed into two beats and passed down. */
  tight: (a) => { const s = seed(a).slice(0, 3), top = Math.max(...s.map((t) => t.h)), out: Tok[] = []; for (let i = 0; i < 6; i++) s.forEach((t, k) => out.push(T(i * 2 + k * 0.5, k === 2 ? 1 : 0.5, t.h - top + 10 - i, k === 0 ? 'c' : ''))); return [...out, rest(4)]; },
  /** Waits a beat and a half before speaking. */
  late: (a) => { const m = first(a).filter((t) => t.b < 2.5), n = eighths(plain(bar(a, 2))).filter((t) => t.b < 2.5); return [...m.map((t) => ({ ...t, b: t.b + 1.5, h: t.h + 1 })), ...at(n, 1).map((t) => ({ ...t, b: t.b + 1.5 })), ...at(m, 2, 3).map((t) => ({ ...t, b: t.b + 1.5 })), T(13.5, 2.5, 2, 'c')]; },
  /** Three notes, then room for the band. */
  split: (a) => { const s = seed(a).slice(0, 3); const say = (i: number, dh: number) => s.map((t, k) => T(i * 4 + k * 0.5, k === 2 ? 1 : 0.45, t.h + dh, k === 2 ? 'c' : '')); return [...say(0, 2), ...say(1, 1), ...say(2, 3), ...say(2.5, 4), rest(3)]; },
  /** One step up each bar until it breaks through. */
  rise: (a) => { const m = first(a).filter((t) => t.b < 3.6); const lo = Math.min(...m.map((t) => t.h)); const n = m.map((t) => ({ ...t, h: t.h - lo })); return [...at(n, 0, 1), ...at(n, 1, 3), ...at(n, 2, 5), T(12, 1.5, 9, 'c'), T(13.5, 0.5, 8), T(14, 1.8, 7, 'c')]; },
  /** Starts at the top and comes down bar by bar. */
  fall: (a) => { const m = first(a).filter((t) => t.b < 3.6); const hi = Math.max(...m.map((t) => t.h)); const n = m.map((t) => ({ ...t, h: t.h - hi })); return [...at(n, 0, 9), ...at(n, 1, 7), ...at(n, 2, 5), rest(2)]; },
  /** Two long notes a bar, high. */
  long: (a) => { const h = seed(a)[0].h; const up = h > 5 ? 0 : 3; return [T(0, 2.8, h + up, 'c'), T(3, 1, h + up - 1), T(4, 3.6, h + up + 1, 'c'), T(8, 2.8, h + up + 3, 'c'), T(11, 1, h + up + 2), T(12, 3.4, h + up, 'c')]; },
  /** Begins with how the first one ended. */
  tail: (a) => { const x = eighths(plain(bar(a, 2))), y = eighths(plain(bar(a, 3))), m = first(a); return [...at(x, 0, 1), ...at(y, 1, 1).map((t) => ({ ...t, d: Math.min(t.d, 1.5) })), ...at(m, 2, 2), rest(4)]; },
  /** One pitch keeps returning between moves. */
  pedal: (a) => { const s = seed(a), p = s[0].h > 5 ? s[0].h - 2 : s[0].h + 1; const out: Tok[] = []; [2, 3, 4].forEach((up, i) => { out.push(T(i * 4, 0.5, p, 'c'), T(i * 4 + 0.5, 0.5, p), T(i * 4 + 1, 1, p + up, 'c'), T(i * 4 + 2, 0.5, p, 'c'), T(i * 4 + 2.5, 0.5, p), T(i * 4 + 3, 1, p + up - 1)); }); return [...out, rest(p + 2)]; },
  /** Speaks only where the first melody was silent. */
  gaps: (a) => { const p = plain(a), out: Tok[] = []; for (let i = 0; i < 3; i++) { const on = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].filter((b) => !p.some((t) => Math.abs(t.b - i * 4 - b) < 0.3)); const use = on.slice(0, 4); use.forEach((b, k) => out.push(T(i * 4 + b, 0.5, 5 - k + (i === 1 ? -1 : i === 2 ? 2 : 0), k === 0 || k === use.length - 1 ? 'c' : ''))); if (use.length) out[out.length - 1].d = 1.2; } return [...out, rest(4)]; },
  /** The same notes with steps filled in between; a tune that already runs is turned back to front instead. */
  run: (a) => { const busy = plain(a).filter((t) => t.b < 12); if (busy.length >= 20) return [...[0, 1, 2].flatMap((i) => { const x = bar(busy, i), hs = x.map((t) => t.h).reverse(); return at(x.map((t, k) => ({ ...t, h: hs[k] })), i, 2); }), rest(5)]; const p = plain(a).filter((t) => t.b < 12 && t.k !== 't'), out: Tok[] = []; p.forEach((t, i) => { const n = p[i + 1]; const len = (n ? n.b : 12) - t.b; out.push({ ...t, h: t.h + 1, d: 0.5 }); for (let k = 1; k < Math.min(4, Math.round(len * 2)); k++) { const to = n ? n.h + 1 : t.h; const dir = Math.sign(to - t.h) || (k % 2 ? 1 : -1); out.push(T(t.b + k * 0.5, 0.5, t.h + 1 + dir * (k % 2 ? 1 : 2))); } }); return [...out, rest(5)]; },
  /** A long high call, then the first melody's rhythm. */
  call: (a) => { const m = first(a); return [T(0, 3, 8, 'c'), T(3, 0.5, 7), T(3.5, 0.5, 6), ...at(m, 1, 1), T(8, 3, 9, 'c'), T(11, 0.5, 8), T(11.5, 0.5, 7), T(12, 3, 7, 'c')]; },
};

export function develop(a: Tok[], way: string): Tok[] {
  const f = WAYS[way];
  if (!f) throw new Error(`no way ${way}`);
  return tidy(f(a.map((t) => ({ ...t }))));
}

// ── versions of a melody inside the arrangement ──────────────────────────────

/** Same tune, new last bar that climbs and settles. */
export const again = (a: Tok[]): Tok[] => { const keep = a.filter((t) => t.b < 12), l = keep[keep.length - 1]; const h = l ? l.h : 4; return tidy([...keep, T(12, 0.5, h > 5 ? h - 2 : h + 1), T(12.5, 0.5, h > 5 ? h - 1 : h + 2), T(13, 2.5, h > 5 ? 7 : 4, 'c')]); };
/** Only the notes that carry the tune, held longer. */
export const sparse = (a: Tok[]): Tok[] => {
  const out: Tok[] = [];
  for (let hb = 0; hb < 8; hb++) { const w = plain(a).filter((t) => t.b >= hb * 2 && t.b < hb * 2 + 2); const b = w.sort((x, y) => (y.k === 'c' ? 1 : 0) + y.d - (x.k === 'c' ? 1 : 0) - x.d)[0]; if (b && (hb % 2 === 0 || b.d >= 1)) out.push({ ...b, b: hb * 2, d: 1.9, k: 'c' }); }
  out.forEach((t, i) => { t.d = Math.min(3.6, (out[i + 1]?.b ?? 16) - t.b - 0.1); });
  return tidy(out);
};
export const head = (a: Tok[]): Tok[] => tidy([...a.filter((t) => t.b < 4), ...a.filter((t) => t.b >= 4 && t.b < 8).slice(0, 3)], true);
export const tailOf = (a: Tok[]): Tok[] => a.filter((t) => t.b >= 8);
