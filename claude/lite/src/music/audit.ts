/** Reads finished music the way a teacher would: names every note with its chord and lists what breaks the rules. */
import { BAR, BEAT, chordAt, mod, noteName, scaleOver, sour, tones, type Key } from './theory';
import type { N, SectionMusic } from './types';

export interface Flaw { kind: string; at: string }
const pos = (t: number) => `${Math.floor(t / BAR) + 1}:${((t % BAR) / BEAT + 1).toFixed(2)}`;
export const lead = (s: SectionMusic) => s.parts.find((p) => p.role === 'melody') ?? s.parts.find((p) => p.role === 'response');

export function readMelody(ns: N[], s: SectionMusic, key: Key): { text: string; flaws: Flaw[] } {
  const flaws: Flaw[] = [], out: string[] = [];
  let bar = -1;
  const bed = s.parts.filter((p) => p.role === 'harmony').flatMap((p) => p.notes);
  ns.forEach((n, i) => {
    const c = chordAt(s.chords, n.t + 1), pc = mod(n.p), inT = tones(c).includes(pc), nx = ns[i + 1];
    const b = Math.floor(n.t / BAR); if (b !== bar) { out.push(` | ${s.chords.filter((x) => Math.floor(x.start / BAR) === b).map((x) => x.sym).join(' ')}:`); bar = b; }
    out.push(`${noteName(n.p)}${inT ? '' : '·'}`);
    const strong = n.t % (2 * BEAT) < 20 || n.d >= BEAT * 0.94;
    if (strong && n.d >= BEAT * 0.9 && !inT) flaws.push({ kind: 'long note off the chord', at: `${pos(n.t)} ${noteName(n.p)} on ${c.sym}` });
    if (n.d >= BEAT && sour(c, pc)) flaws.push({ kind: 'sour long note', at: `${pos(n.t)} ${noteName(n.p)} on ${c.sym}` });
    const over = n.t + n.d - c.start - c.dur;
    if (over > 260) { const c2 = chordAt(s.chords, c.start + c.dur + 1); if (sour(c2, pc) || !scaleOver(key, c2).includes(pc)) flaws.push({ kind: 'held into a clash', at: `${pos(n.t)} ${noteName(n.p)} ${c.sym}→${c2.sym}` }); }
    if (nx) { const g = Math.abs(nx.p - n.p); if (g > 12) flaws.push({ kind: 'leap over an octave', at: `${pos(n.t)} ${noteName(n.p)}→${noteName(nx.p)}` }); if (g === 11 || g === 10) flaws.push({ kind: 'seventh leap', at: `${pos(n.t)} ${noteName(n.p)}→${noteName(nx.p)}` }); if (nx.t < n.t + n.d - 1) flaws.push({ kind: 'overlap', at: pos(n.t) }); if (!inT && g > 2 && nx.t - n.t - n.d < 400) flaws.push({ kind: 'passing note leaps away', at: `${pos(n.t)} ${noteName(n.p)}→${noteName(nx.p)} on ${c.sym}` }); }
    for (const u of bed) { const ov = Math.min(n.t + n.d, u.t + u.d) - Math.max(n.t, u.t), g = Math.abs(u.p - n.p); if (g === 1 && ov >= 700) flaws.push({ kind: 'half-step rub', at: `${pos(n.t)} ${noteName(n.p)} against ${noteName(u.p)} on ${c.sym}` }); }
  });
  return { text: out.join(' '), flaws };
}
/** Low notes too close together, or accompaniment half steps down low. */
export function readBed(s: SectionMusic): Flaw[] {
  const flaws: Flaw[] = [], b = s.parts.filter((p) => p.role === 'harmony' || p.role === 'bass').flatMap((p) => p.notes.map((n) => ({ ...n, r: p.role })));
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    const x = b[i], y = b[j], ov = Math.min(x.t + x.d, y.t + y.d) - Math.max(x.t, y.t); if (ov < 400) continue;
    const g = Math.abs(x.p - y.p), lo = Math.min(x.p, y.p);
    if (lo < 52 && g > 0 && g < 3) flaws.push({ kind: 'low cluster', at: `${pos(x.t)} ${noteName(x.p)}/${noteName(y.p)}` });
    if (g === 1 && lo < 72) flaws.push({ kind: 'half step inside the band', at: `${pos(x.t)} ${noteName(x.p)}/${noteName(y.p)} ${chordAt(s.chords, x.t + 1).sym}` });
  }
  return flaws;
}
