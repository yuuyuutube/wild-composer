/** A quiet chordal bed for an example: played from its written chords, below the tune, and only when the piece wants one. */
import { note } from '@kit/ground';
import { BAR, BEAT, chordAt, core, mod, swing, type Chord } from '@kit/theory';
import type { Note } from '@kit/types';
import type { Comp, Piece } from './check';

/** [beat, length] inside a bar; bossa needs two bars to breathe. */
const HITS: Record<Exclude<Comp, 'none'>, Array<Array<[number, number]>>> = {
  hold: [[[0, 4]]], two: [[[0, 1.8], [2, 1.8]]], off: [[[0, 1.3], [2.5, 0.6]]], bossa: [[[0, 1], [1.5, 1], [3, 0.6]], [[1, 1], [2.5, 1]]],
};
const near = (pc: number, mid: number) => { const d = mod(pc - mid); return mid + (d > 6 ? d - 12 : d); };
/** Close to the same place every time, so the hands hardly move. With a bass around, a four-note chord leaves the root to it. */
export function voicing(c: Chord, bass: boolean): number[] {
  const pcs = core(c), up = (bass && pcs.length > 3 ? pcs.filter((p) => p !== c.root) : pcs).map((p) => near(p, 57));
  return [...new Set([...(bass ? [] : [near(c.bass, 43)]), ...up])].sort((a, b) => a - b);
}
/** `until`: where the voices let go, so the bed never outlasts the ending. */
export function compNotes(x: Piece, cs: Chord[], until: number): Note[] {
  if (x.comp === 'none') return [];
  const out: Note[] = [], bass = x.voices.some((v) => v.role === 'bass'), bars = HITS[x.comp], last = cs[cs.length - 1], len = last.start + last.dur, end = len - BAR;
  const put = (t: number, d: number, v: number) => { const c = chordAt(cs, t), stop = Math.min(t + d, c.start + c.dur, until), a = swing(t, x.feel); if (stop > t) voicing(c, bass).forEach((p) => out.push(note(a, swing(stop, x.feel) - a, p, v, { id: `${x.id}-bed-${out.length + 1}` }))); };
  for (let b = 0; b * BAR < end; b++) {
    const base = b * BAR, hits = bars[b % bars.length], starts = cs.filter((c) => c.start >= base && c.start < base + BAR).map((c) => c.start);
    // a chord that arrives mid-bar is always heard arriving
    const ts = [...hits.map(([t, d]) => [base + t * BEAT, d * BEAT]), ...(x.comp === 'hold' || x.comp === 'two' ? starts.filter((s) => !hits.some(([t]) => base + t * BEAT === s)).map((s) => [s, BAR]) : [])];
    for (const [t, d] of ts) put(t, d, t === base ? 0.42 : 0.36);
  }
  // the last bar rests with the voices instead of keeping time
  for (const c of cs.filter((q) => q.start >= end)) put(c.start, c.dur, 0.38);
  return out;
}
