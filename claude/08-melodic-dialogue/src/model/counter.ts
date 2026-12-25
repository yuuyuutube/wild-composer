/**
 * A second melody with sentences of its own (§garden「旋律獨立」): a small motif that comes back and is developed, mostly steps, breaths,
 * and beginnings and high points that do not fall together with the melody it lives beside. Several plans are written out, then the real notes are compared.
 */
import { BAR, BEAT, mod, noteName, tones } from '@kit/theory';
import type { Note } from '@kit/types';
import { apart } from './listen';
import { clamp, end, flat, harmonyAt, mean, snap, wantedDensity, type Close, type Dot } from './pen';
import { dotsAt, seat, starts, write, type Along, type Line } from './relate';
import type { Take } from './types';

/** Heights of the motif, in steps from its first note. At most one small leap, answered by steps. */
const SHAPES = [[0, 1, 2, 1, 0, 1, 2], [0, -1, 0, 1, 2, 1, 0], [0, 1, 0, -1, -2, -1, 0], [0, 2, 1, 0, -1, 0, 1], [0, -1, -2, -1, 0, 1, 2], [0, 3, 2, 1, 0, -1, 0]];
/** Rhythms for players whose own vocabulary has nothing of the wanted density: onsets in beats, last note rings to the end of the cell. */
const CELLS = [[0, 2], [0, 1.5, 2], [0, 1, 2], [0, 1.5, 2, 3], [0, 1, 1.5, 2, 3], [0, 0.5, 1, 1.5, 2, 3], [0, 0.5, 1, 1.5, 2, 2.5, 3]];
/** What each sentence does with the motif: how much higher it starts, and where it is heading. */
type Act = { up: number; turn?: boolean; twice?: boolean; end: Close };
const STORY: Act[] = [{ up: 0, end: 'open' }, { up: 2, end: 'open' }, { up: 1, twice: true, end: 'chord' }, { up: 0, end: 'chord' }];

export interface Sentence { at: number; cell: number[]; notes: Note[] }
/** What can be counted about a finished line. */
export interface Portrait { sentences: Sentence[]; /** Percent of moves inside a sentence that are steps (at most 2 semitones, not repeated). */ steps: number; /** Sentences that start with the motif's rhythm and direction. */ returns: number; /** Beats between my beginnings / high points and the nearest one of the melody. */ starts: number; tops: number; /** Shortest breath between sentences, in beats. */ breath: number; top: Note }
const written = (x: Along, n: Note) => snap(flat(n.t, x.g.feel));
const topNote = (ns: Note[]) => ns.reduce((m, n) => (n.p > m.p ? n : m));
/** Groups the notes by the planned sentences and measures them. */
export function portrait(x: Along, ns: Note[], plan: Array<{ at: number; cell: number[] }>): Portrait | null {
  const g = plan.map((p, i): Sentence => ({ ...p, notes: ns.filter((n) => written(x, n) >= p.at - 60 && written(x, n) < (plan[i + 1]?.at ?? Infinity) - 60) })).filter((s) => s.notes.length > 1); if (!g.length) return null;
  // a sentence that develops only the first half is compared with that half
  const say = (s: Sentence, k: number) => s.notes.slice(0, k).map((n, i, a) => `${Math.round((written(x, n) - s.at) / 60)}${i ? Math.sign(n.p - a[i - 1].p) : ''}`).join(), same = (s: Sentence) => { const k = Math.min(s.cell.length, g[0].cell.length); return k > 1 && say(s, k) === say(g[0], k); };
  const moves = g.flatMap((s) => s.notes.slice(1).map((n, i) => Math.abs(n.p - s.notes[i].p)));
  const lead = x.phrases.map((p) => p.at), high = x.phrases.map((p) => { const d = p.dots.reduce((m, q) => (q.h > m.h ? q : m)); return { a: p.at + d.t, b: p.at + d.t + d.d }; }), near = (t: number, xs: number[]) => (xs.length ? Math.min(...xs.map((q) => Math.abs(q - t))) / BEAT : 99);
  return { sentences: g, steps: moves.length ? Math.round((moves.filter((m) => m > 0 && m <= 2).length / moves.length) * 100) : 0, returns: g.filter(same).length, starts: Math.min(...g.map((s) => near(written(x, s.notes[0]), lead))),
    tops: Math.min(...g.map((s) => { const t = written(x, topNote(s.notes)); return Math.min(...high.map((h) => (t >= h.a ? Math.abs(t - h.a) : h.a - t)), 99 * BEAT) / BEAT; })), breath: g.length > 1 ? Math.min(...g.slice(1).map((s, i) => (s.notes[0].t - end(g[i].notes.at(-1)!)) / BEAT)) : 99, top: topNote(ns) };
}

interface Plan { lines: Line[]; plan: Array<{ at: number; cell: number[] }> }
function compose(x: Along, cell: number[], shape: number[], from: number, gap: number, h0: number): Plan | null {
  const last = x.to - BEAT, lines: Line[] = [], plan: Plan['plan'] = [], lead = x.phrases.map((p) => p.at); let at = from;
  for (let i = 0; at < last - BEAT; i++) {
    // begin where the melody is not beginning, on the same kind of beat when that is possible
    const s = [0, 2, 1, 3, 4].map((o) => at + o * BEAT).find((t) => lead.every((q) => Math.abs(q - t) >= BEAT)); if (s === undefined || x.to - s < 3 * BEAT) break;
    const final = x.to - s < 2 * BAR + 5 * BEAT, act = final && i ? STORY[3] : STORY[i === 1 && x.to - s < 4 * BAR + 5 * BEAT ? 2 : i % 4]; // with only three sentences the middle one already develops
    let ds: Dot[] = [];
    const say = (onsets: number[], t0: number, up: number, till: number) => onsets.forEach((b, j) => ds.push({ t: s + (t0 + b) * BEAT, d: ((onsets[j + 1] ?? till) - b) * BEAT, h: h0 + act.up + up + shape[j % 7], v: 0.68 + (j ? 0 : 0.08) }));
    // the arrival: a strong place after the motif is over
    const s0 = s / BEAT, twice = act.twice && cell.filter((b) => b < 2).length >= 2, room = (x.to - s) / BEAT; let land = Math.ceil((s0 + (twice ? 5 : 4)) / 2) * 2 - s0; if (land > room - 1) land = Math.floor((s0 + room - 1) / 2) * 2 - s0; if (land < 1) break;
    // the last sentence waits for the harmony to come home, when that is near
    if (final) for (let q = land; q <= Math.min(land + 4, room - 1); q += 2) if (harmonyAt(x.g, s + q * BEAT + 1)?.root === x.g.key.root) { land = q; break; }
    if (twice) { const half = cell.filter((b) => b < 2); say(half, 0, 0, 2); say(half, 2, 1, 4); } else say(cell, 0, 0, 4);
    ds = ds.filter((d) => d.t < s + land * BEAT - 200).map((d) => ({ ...d, d: Math.min(d.d, s + land * BEAT - d.t) }));
    // walk from the motif to the arrival
    const z = ds.at(-1)!, goal = h0 + (act.end === 'open' ? act.up + 1 : final ? -2 : 0), free = s + land * BEAT - z.t, n = Math.floor(free / gap) - 1;
    if (n > 0 && free > gap) { z.d = gap; for (let j = 1; j <= n; j++) ds.push({ t: z.t + j * gap, d: j === n ? free - j * gap : gap, h: z.h + ((goal - z.h) * j) / (n + 1), v: 0.66 }); }
    const e = Math.min(x.to, s + land * BEAT + 2 * BEAT), hold = e - (s + land * BEAT); ds.push({ t: s + land * BEAT, d: Math.min(hold, (final ? 2 : 1.5) * BEAT), h: goal, v: 0.7 }); const home = harmonyAt(x.g, s + land * BEAT + 1);
    lines.push({ ...dotsAt(s, ds.map((d) => ({ ...d, h: Math.round(d.h) }))), room: { keep: 0.75, pull: 0.5, walk: 1 }, end: final ? (home && tones(home).includes(mod(x.g.key.root)) ? 'home' : 'chord') : act.end });
    plan.push({ at: s, cell: twice ? cell.filter((b) => b < 2) : cell }); if (final) break;
    const stop = s + land * BEAT + 1.5 * BEAT; at = s + 2 * BAR; while (at < stop + BEAT) at += 2 * BEAT;
  }
  return lines.length ? { lines, plan } : null;
}

const done = new WeakMap<Along, Array<{ t: Take; m: number; steps: number }>>();
/** The best line and the best clearly different one. */
export function ownLine(x: Along, k: number): Take | null {
  let all = done.get(x); if (!all) {
    const st = seat(x), p = x.a.player, [lo, hi] = wantedDensity(x.a), want = lo + (hi - lo) * 0.35, long = clamp(2 * want - (want < 2.2 ? 1 : 2), 2, 7) /* a sentence fills two bars: the motif, the way on and the arrival */, size = (c: number[]) => Math.abs(c.length - long);
    const words = p.rhythm.words.map((w) => w.map((b) => b - w[0])).filter((w) => w.length > 1), cells = [...words.filter((w) => size(w) <= 1.2), ...CELLS].map((c, i) => ({ c, s: size(c) + (i < words.length ? 0 : 0.6) })).sort((a, b) => a.s - b.s).filter((q, i, a) => i < 2 && q.s < a[0].s + 0.95).map((q) => q.c), a0 = Math.floor(x.from / BAR) * BAR;
    // places to come in: far from the melody's own beginnings, and not on top of its notes
    const lead = x.phrases.map((q) => q.at), ins = [2, 4, 1, 3, 5, 6, 1.5, 2.5].map((b) => a0 + b * BEAT).filter((t) => t >= x.from && t < x.to - 3 * BEAT).map((t) => { const each = [0, 1, 2, 3].map((i) => t + i * 2 * BAR).filter((q) => q < x.to), far = mean(each.map((q) => Math.min(3, ...lead.map((l) => Math.abs(l - q) / BEAT)))), hit = mean(each.map((q) => Number(starts(x, q)))); return { t, s: far - hit * 0.6 - ((t - a0) / BEAT) * 0.12 }; }).sort((a, b) => b.s - a.s).slice(0, 2).map((q) => q.t);
    all = []; for (const t of ins.length ? ins : [Math.ceil(x.from / BEAT) * BEAT]) for (const cell of cells) for (const [i, shape] of SHAPES.entries()) {
      const plan = compose(x, cell, shape, t, want >= 4.5 ? BEAT / 2 : want < 2.2 ? 2 * BEAT : BEAT, st.h - Math.round(mean(shape.slice(0, cell.length)))); if (!plan) continue; let m: Portrait | null = null;
      const take = write(x, 'independent', k, plan.lines, { name: '走自己的', keepAll: true, place: st, why: (z) => { m = portrait(x, z.ns, plan.plan); return m ? words2(m) : '用自己的句子走，和你錯開'; } }); m = m as Portrait | null; if (!take || !m) continue; const q = m as Portrait, n = q.sentences.length;
      const span = Math.max(...take.notes.map((b) => b.p)) - Math.min(...take.notes.map((b) => b.p)), again = take.notes.filter((b, j) => j && b.p === take.notes[j - 1].p).length / take.notes.length, once = take.notes.filter((b) => b.p === q.top.p).length;
      all.push({ t: take, steps: q.steps, m: q.steps / 25 + (n > 1 ? (q.returns / n) * 2.4 : 0) + Math.min(1, q.starts) * 1.2 + Math.min(1, q.tops) * 1.6 - again * 6 - (cell.length > 2 && cell.every((b, j) => !j || b - cell[j - 1] === cell[1]) ? 0.9 : 0) - (span < 5 ? 1 : span > 15 ? 1 : 0) + (once === 1 ? 0.6 : 0) + Math.min(1, q.breath) - i * 0.01 });
    }
    all.sort((a, b) => b.m - a.m); const one = all[0], two = one && all.find((q) => q.m > one.m - 2.2 && q.steps >= Math.min(75, one.steps) && apart(q.t.notes, one.t.notes, x.g) >= 0.3); all = one ? [one, ...(two ? [two] : [])] : []; done.set(x, all);
  }
  const q = all[k]; if (!q) return null; if (!k) return q.t; const id = q.t.id.replace(/^independent-\d+/, `independent-${k}`); return { ...q.t, id, name: '另一條路', notes: q.t.notes.map((n, i) => ({ ...n, id: `${id}.${i + 1}` })) };
}
function words2(m: Portrait): string {
  const n = m.sentences.length, far = (b: number) => (b >= 1 ? '和你錯開' : '離你很近');
  return `${n > 1 ? `自己的 ${n} 句` : '自己的一句'}，句頭${far(m.starts)}；${n > 1 && m.returns > 1 ? `開頭的動機出現 ${m.returns} 次${m.sentences.some((s, i) => i && s.cell.length < m.sentences[0].cell.length) ? '，中間有一句只拿它的前半來發展' : ''}；` : ''}${m.steps}% 的移動是級進${m.tops >= 1 ? `；最高的 ${noteName(m.top.p)} 不和你的高點同時` : `，最高到 ${noteName(m.top.p)}`}`;
}
