/**
 * What a written piece promises, and whether its notes keep it.
 * Every link names a relation (`as`); `proves` reads the notes in both places and says what is wrong, or null.
 * `lint` is the plain craft check: chord tones where it counts, leaps answered, no long clashes between voices.
 */
import { line } from '@kit/line';
import { BAR, BEAT, chordAt, inChord, inScale, mod, noteName, progression, sour, weight } from '@kit/theory';
import type { Chord } from '@kit/theory';
import type { Note } from '@kit/types';
import type { Exchange } from '../model/types';

/**
 * same: note for note (octaves allowed) · moved: same steps from another degree · turned: same steps upside down · rhythm: same onsets, other notes ·
 * long / short: same steps at twice / half the length · apart: directions opposed · thirds / sixths: a fixed distance in the scale ·
 * gap: speaks only while the other is silent · held: moves while the other holds a long note · pedal: one pitch stays, the other moves ·
 * lock: every onset lands on one of the other's · weave: never at the same moment · under: slower, on chord tones · baton: starts within a third of where the other stopped · settle: last notes together
 */
export type As = 'same' | 'moved' | 'turned' | 'rhythm' | 'long' | 'short' | 'apart' | 'thirds' | 'sixths' | 'gap' | 'held' | 'pedal' | 'lock' | 'weave' | 'under' | 'baton' | 'settle';
export type Link = Exchange['links'][number] & { as: As };
export type Comp = 'hold' | 'two' | 'off' | 'bossa' | 'none';
/** An Exchange that also says which relation each link is, and how its chords are played underneath. */
export interface Piece extends Exchange { links: Link[]; comp: Comp }
/** A note with its written letter, so F♯ and G♭ count as different steps. */
export interface Read extends Note { step: number }

const LETTERS = 'CDEFGAB';
/** Notes on the written grid (no swing), so places and rhythms can be compared exactly. */
export function read(text: string): Read[] {
  const steps: number[] = []; let tied = '';
  for (const w of text.split(/[\s|]+/)) { const m = /^([A-G])([#b♯♭]?)(-?\d)/.exec(w); if (!m) { tied = ''; continue; } if (tied !== m[0]) steps.push(LETTERS.indexOf(m[1]) + 7 * Number(m[3])); tied = w.includes('~') ? m[0] : ''; }
  return line(text).map((n, i) => ({ ...n, step: steps[i] }));
}
const TOL = 12;
const near = (a: number, b: number) => Math.abs(a - b) <= TOL;
export const inside = <T extends Note>(ns: T[], at: number, len: number) => ns.filter((n) => n.t >= at * BEAT - TOL && n.t < (at + len) * BEAT - TOL);
const over = (a: Note, b: Note) => Math.min(a.t + a.d, b.t + b.d) - Math.max(a.t, b.t);
const place = (n: Note) => `${Math.floor(n.t / BAR) + 1}.${((n.t % BAR) / BEAT + 1).toFixed(2)} ${noteName(n.p)}`;

export function proves(x: Piece, l: Link): string | null {
  const text = (id: string) => { const v = x.voices.find((q) => q.id === id); if (!v) throw new Error(`${x.id}: no voice ${id}`); return v.text; };
  const A = read(text(l.from.voice)), B = read(text(l.to.voice)), a = inside(A, l.from.at, l.from.len), b = inside(B, l.to.at, l.to.len), a0 = l.from.at * BEAT, b0 = l.to.at * BEAT;
  if (!a.length || !b.length) return 'empty place';
  const pace = l.as === 'long' ? 2 : l.as === 'short' ? 0.5 : 1;
  const times = () => (a.length !== b.length ? `${a.length} notes against ${b.length}` : a.some((n, i) => !near((n.t - a0) * pace, b[i].t - b0)) ? 'onsets differ' : null);
  const steps = (k: 1 | -1) => a.some((n, i) => i > 0 && k * (n.step - a[i - 1].step) !== b[i].step - b[i - 1].step);
  switch (l.as) {
    case 'same': return times() ?? (a.some((n, i) => mod(n.p - b[i].p) !== 0 || n.p - b[i].p !== a[0].p - b[0].p) ? 'pitches differ' : null);
    case 'moved': case 'long': case 'short': return times() ?? (a.length < 3 ? 'too short to hear' : steps(1) ? 'steps differ' : l.as === 'moved' && mod(a[0].p - b[0].p) === 0 ? 'not moved' : null);
    case 'turned': return times() ?? (a.length < 3 ? 'too short to hear' : steps(-1) ? 'steps are not mirrored' : null);
    case 'rhythm': return times() ?? (a.length < 3 ? 'too short to hear' : a.every((n, i) => mod(n.p - b[i].p) === 0) ? 'same pitches: say same' : null);
    case 'apart': case 'thirds': case 'sixths': {
      const pairs = a.flatMap((n) => { const m = b.find((q) => near(q.t, n.t)); return m ? [[n, m] as const] : []; });
      if (l.as !== 'apart') { const want = l.as === 'thirds' ? 2 : 5, bad = pairs.find(([n, m]) => mod(Math.abs(n.step - m.step), 7) !== want); return pairs.length < a.length || pairs.length < b.length ? 'not together' : pairs.length < 3 ? 'too short to hear' : bad ? `not ${l.as} at ${place(bad[0])}/${noteName(bad[1].p)}` : null; }
      let opposed = 0;
      for (let i = 1; i < pairs.length; i++) { const p = Math.sign(pairs[i][0].p - pairs[i - 1][0].p), q = Math.sign(pairs[i][1].p - pairs[i - 1][1].p); if (p * q > 0) return `same direction into ${place(pairs[i][0])}`; if (p * q < 0) opposed++; }
      return opposed < 3 ? `only ${opposed} opposed moves` : null;
    }
    case 'gap': { const hit = b.find((n) => A.some((m) => over(m, n) > TOL)); return hit ? `talks over ${l.from.voice} at ${place(hit)}` : null; }
    case 'held': { const h = a.find((n) => n.d >= 1.3 * BEAT && b.every((m) => m.t > n.t + TOL && m.t < n.t + n.d + BEAT / 2)); return !h ? 'no long note under it' : A.some((n) => n.t > h.t + TOL && b.some((m) => near(m.t, n.t))) ? 'both move' : null; }
    case 'pedal': return new Set(a.map((n) => mod(n.p))).size > 1 ? 'the still voice moves' : new Set(b.map((n) => n.p)).size < 4 ? 'the other hardly moves' : null;
    case 'lock': { const lost = b.find((n) => !a.some((m) => near(m.t, n.t))); return lost ? `alone at ${place(lost)}` : null; }
    case 'weave': { const both = b.find((n) => a.some((m) => near(m.t, n.t))); return both ? `together at ${place(both)}` : a.length < 3 || b.length < 3 ? 'too short to hear' : null; }
    case 'under': { const cs = progression(x.chords), off = b.find((n) => !inChord(chordAt(cs, n.t), n.p) && weight(n.t) >= 2); return b.length * 1.5 > a.length ? 'not calmer' : off ? `off the chord at ${place(off)}` : null; }
    case 'baton': { const p = a[a.length - 1], q = b[0]; return q.t < p.t ? 'starts before the other stops' : Math.abs(mod(q.step - p.step + 3, 7) - 3) > 2 ? 'starts far away' : null; }
    case 'settle': { const p = A[A.length - 1], q = B[B.length - 1], c = progression(x.chords).at(-1)!; return !near(p.t, q.t) ? 'last notes at different times' : !near(p.t + p.d, q.t + q.d) ? 'let go at different times' : !inChord(c, p.p) || !inChord(c, q.p) ? 'not in the last chord' : null; }
  }
}

/** Voices whose repeated or leaping notes are the idea, not an accident. */
const FIGURE = new Set(['bass']);
export function lint(x: Piece): string[] {
  const out: string[] = [], cs = progression(x.chords), len = cs.length && cs[cs.length - 1].start + cs[cs.length - 1].dur, vs = x.voices.map((v) => ({ v, ns: read(v.text), bars: v.text.split('|').filter((b) => b.trim()).length }));
  for (const { v, ns, bars } of vs) {
    if (bars * BAR !== len) out.push(`${v.id}: ${bars} bars, chords have ${len / BAR}`);
    ns.forEach((n, i) => {
      const c = chordAt(cs, n.t), inC = (d: Chord) => inChord(d, n.p) || (v.role === 'bass' && mod(n.p) === d.bass), say = (s: string) => out.push(`${v.id} ${place(n)} (${c.sym}): ${s}`), b = n.d / BEAT / 0.92, next = ns[i + 1], prev = ns[i - 1];
      const leans = next && next.t - n.t <= 2 * BEAT + TOL && Math.abs(next.p - n.p) <= 2 && next.p !== n.p && inChord(chordAt(cs, next.t), next.p);
      const chromatic = next && Math.abs(next.p - n.p) === 1 && b <= (v.role === 'bass' ? 1.05 : 0.55);
      if (!inScale(x.key, c, n.p) && !chromatic) say('outside the scale');
      if (!inC(c)) { if (b >= 1.4 && !(leans && b <= 2.1)) say('long and off the chord'); else if (weight(n.t) >= 2 && !leans) say('strong and off the chord, never resolves'); else if (b >= 1.4 && sour(c, mod(n.p)) && !leans) say('sour'); }
      // a held note is judged again by the chord that arrives under it
      for (const d of cs) if (d.start > n.t + TOL && d.start < n.t + n.d - BEAT * 0.4 && !inC(d) && !leans) say(`stays into ${d.sym}`);
      if (!FIGURE.has(v.role)) {
        if (prev && Math.abs(n.p - prev.p) >= 8 && n.t - prev.t - prev.d < BEAT && next && next.t - n.t - n.d < BEAT) { const up = Math.sign(n.p - prev.p), on = Math.sign(next.p - n.p); const seventh = [10, 11].includes(mod(n.p - c.root)) && Math.abs(next.p - n.p) <= 2; if (on === up && !seventh) say('leap keeps going'); }
        if (prev && Math.abs(n.p - prev.p) > 12 && n.t - prev.t - prev.d < BEAT) say('leap over an octave');
        if (i > 1 && prev.p === n.p && ns[i - 2].p === n.p && x.kind !== 'riff' && x.kind !== 'rhythm' && v.role !== 'harmony') say('third time the same note');
      }
    });
  }
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) for (const n of vs[i].ns) for (const m of vs[j].ns) {
    const lo = n.p < m.p ? n : m, hi = lo === n ? m : n, o = over(n, m), at = Math.max(n.t, m.t), gap = hi.p - lo.p, k = mod(gap), c: Chord = chordAt(cs, at);
    if (o <= TOL) continue;
    const seventh = k === 11 && inChord(c, n.p) && inChord(c, m.p), named = vs[lo === n ? i : j].v.role === 'bass' && inChord(c, n.p) && inChord(c, m.p), rub = (k === 1 && !named) || (k === 11 && !seventh);
    if (rub && (o >= 0.7 * BEAT || (weight(at) >= 2 && o >= 0.4 * BEAT))) out.push(`${vs[i].v.id}/${vs[j].v.id} ${place(n)} against ${noteName(m.p)} (${c.sym}) for ${(o / BEAT).toFixed(2)} beats`);
  }
  return out;
}
/** Places where the lower voice (as listed) sings above the upper one. */
export function crossings(x: Piece): string[] {
  const out: string[] = [], vs = x.voices.map((v) => ({ v, ns: read(v.text) }));
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) { const a = vs[i], b = vs[j], up = (s: Read[]) => s.reduce((k, n) => k + n.p * n.d, 0) / s.reduce((k, n) => k + n.d, 0), [hi, lo] = up(a.ns) >= up(b.ns) ? [a, b] : [b, a]; for (const n of hi.ns) for (const m of lo.ns) if (over(n, m) > BEAT / 4 && n.p < m.p) out.push(`${hi.v.id}/${lo.v.id} ${place(n)} under ${noteName(m.p)}`); }
  return out;
}
/** Parallel fifths and octaves between two voices that move together: fine in a riff, a loss of independence in counterpoint. */
export function hollow(x: Piece): string[] {
  const out: string[] = [], vs = x.voices.map((v) => ({ v, ns: read(v.text) }));
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) { const ps = vs[i].ns.flatMap((n) => { const m = vs[j].ns.find((q) => near(q.t, n.t)); return m ? [[n, m] as const] : []; });
    for (let k = 1; k < ps.length; k++) { const [a, b] = ps[k - 1], [c, d] = ps[k], g = mod(Math.abs(a.p - b.p)), h = mod(Math.abs(c.p - d.p)); if (g === h && (g === 0 || g === 7) && c.p !== a.p && Math.sign(c.p - a.p) === Math.sign(d.p - b.p) && c.t - a.t <= 2 * BEAT) out.push(`${vs[i].v.id}/${vs[j].v.id} ${g ? 'fifths' : 'octaves'} into ${place(c)}/${noteName(d.p)}`); } }
  return out;
}
