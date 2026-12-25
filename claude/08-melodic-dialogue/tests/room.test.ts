import { describe, expect, it } from 'vitest';
import { BAR, BEAT } from '@kit/theory';
import type { Voice } from '../src/model/types';
import { demos } from '../src/ui/room/demo';
import { between, boxed, carry, cutAt, erase, fixed, lay, patch, pitchAt, plainSnap, put, rough, roughPhrases, spaceOf, stretch, touch, turnAt, leads, voiceAt } from '../src/ui/room/layout';
import { LOOKS, looksFor } from '../src/ui/room/looks';
import { PEOPLE, figure, still, toolFor, type Mood } from '../src/ui/room/people';
import { runs, strokes } from '../src/ui/room/strand';

const D = demos(), ask = (d = D[0], o = {}) => ({ w: 1000, h: 620, len: d.ground.len, voices: d.voices, focus: d.voices[0].id, mode: 'stacked' as const, ...o });
const frozen = <T>(x: T): T => { const walk = (y: unknown): void => { if (y && typeof y === 'object') { Object.freeze(y); Object.values(y).forEach(walk); } }; walk(x); return x; };
const voice = (o: Partial<Voice> = {}): Voice => frozen({ ...structuredClone(D[0].voices[0]), ...o });

describe('space', () => {
  it('gives every voice its own height, the written one the most, all inside the room', () => {
    for (const d of D) for (const [w, h] of [[1000, 620], [1400, 800], [366, 420], [320, 380]]) { const s = spaceOf(ask(d, { w, h })); expect(s.bands).toHaveLength(d.voices.length); const f = s.band(d.voices[0].id)!; for (const b of s.bands) { expect(b.h).toBeLessThanOrEqual(f.h + 0.01); expect(b.top).toBeGreaterThanOrEqual(s.ruler - 0.01); expect(b.top + b.h).toBeLessThanOrEqual(s.bottom + 0.01); for (const n of d.voices.find((v) => v.id === b.id)!.notes) { expect(b.y(n.p)).toBeGreaterThan(b.top); expect(b.y(n.p)).toBeLessThan(b.top + b.h); } } }
  });
  it('stacks high voices above low ones', () => { const s = spaceOf(ask()); expect(s.bands.map((b) => b.id).at(-1)).toBe('low'); });
  it('shares one ruler for pitch in shared mode, and everything still fits', () => { for (const d of D) { const s = spaceOf(ask(d, { mode: 'shared' })); expect(new Set(s.bands.map((b) => b.y(60).toFixed(3))).size).toBe(1); for (const v of d.voices) for (const n of v.notes) { const y = s.band(v.id)!.y(n.p); expect(y).toBeGreaterThan(s.ruler); expect(y).toBeLessThan(s.bottom); } } });
  it('scrolls on a phone instead of shrinking bars', () => { const s = spaceOf(ask(D[0], { w: 366, h: 420 })); expect(s.bar).toBeGreaterThanOrEqual(138); expect(s.width).toBeGreaterThan(366); expect(spaceOf(ask()).width).toBe(1000); });
  it('time and pitch go there and back', () => { const s = spaceOf(ask()), b = s.bands[0]; expect(s.t(s.x(5000))).toBeCloseTo(5000, 3); expect(pitchAt(b, b.y(67))).toBeCloseTo(67, 6); });
  it('walks between two arrangements and ends exactly there', () => { const a = spaceOf(ask()), z = spaceOf(ask(D[0], { focus: 'low' })); expect(between(a, z, 1)).toBe(z); const m = between(a, z, 0.5).band('low')!; expect(m.y(40)).toBeCloseTo((a.band('low')!.y(40) + z.band('low')!.y(40)) / 2, 5); });
});
describe('touching', () => {
  const s = spaceOf(ask()), v = D[0].voices, b = s.band('me')!, n = v[0].notes[2], mid = s.x(n.t + n.d * 0.4);
  it('finds the note, its end, and nothing in a silence', () => { expect(touch(s, v, mid, b.y(n.p), false)).toEqual({ voice: 'me', i: 2, edge: false }); expect(touch(s, v, s.x(n.t + n.d) - 2, b.y(n.p), false)?.edge).toBe(true); expect(touch(s, v, s.x(BAR * 2.5), b.y(70), true)).toBeNull(); });
  it('a finger gets more room than a mouse', () => { const y = b.y(n.p) - 21; expect(touch(s, v, mid, y, false)).toBeNull(); expect(touch(s, v, mid, y, true)?.i).toBe(2); });
  it('empty paper belongs to the voice of that layer, or to the written one when shared', () => { expect(voiceAt(s, s.band('low')!.top + 9, 'stacked', 'me')).toBe('low'); expect(voiceAt(s, 500, 'shared', 'me')).toBe('me'); });
  it('a box takes what it crosses', () => { expect(boxed(s, v[0], s.x(0) - 4, b.top, s.x(BAR) - 3, b.top + b.h)).toEqual(['me1', 'me2', 'me3', 'me4', 'me5']); });
});
describe('gestures', () => {
  it('carries a phrase with its shape, never out of the song', () => { const v = voice(), ids = ['me1', 'me2', 'me3'], r = carry(v, ids, 'me1', 1000, 2.2, BAR * 8, plainSnap)!; for (const k of [0, 1, 2]) { expect(r[k].t - v.notes[k].t).toBe(960); expect(r[k].p - v.notes[k].p).toBe(2); } expect(r.slice(3)).toEqual(v.notes.slice(3)); expect(carry(v, ids, 'me1', -99999, 0, BAR * 8, plainSnap)![0].t).toBe(0); });
  it('refuses fixed notes instead of loosening them', () => { for (const v of [voice({ lock: true }), voice({ held: [{ a: 0, b: BAR }] })]) { expect(carry(v, ['me1'], 'me1', 500, 1, BAR * 8, plainSnap)).toBeNull(); expect(stretch(v, 'me1', 2000, BAR * 8, plainSnap)).toBeNull(); expect(erase(v, ['me1'])).toEqual(v.notes); expect(put(v, 100, 60, BAR * 8, 'x')).toBeNull(); } });
  it('drawing over a held phrase leaves every tick of it', () => { const v = voice({ held: [{ a: BAR, b: 2 * BAR }] }), kept = v.notes.filter((n) => fixed(v, n)), r = lay(v, rough([{ t: 0, p: 60 }, { t: 4 * BAR, p: 72 }], 'me', plainSnap, (i) => `s${i}`)); for (const k of kept) expect(r).toContainEqual(k); for (const n of r) if (!kept.includes(n)) expect(n.t >= 2 * BAR || n.t + n.d <= BAR).toBe(true); });
  it('stretches from the end only and keeps a minimum', () => { const v = voice(), r = stretch(v, 'me3', v.notes[2].t + 10, BAR * 8, plainSnap)!; expect(r[2].t).toBe(v.notes[2].t); expect(r[2].d).toBe(120); });
  it('a new note takes only the free place', () => { const v = voice(), r = put(v, 2 * BAR, 65, BAR * 8, 'x')!; expect(r.find((n) => n.id === 'x')).toMatchObject({ t: 2 * BAR, p: 65 }); expect(r).toHaveLength(v.notes.length + 1); expect(put(v, BAR * 8, 65, BAR * 8, 'x')).toBeNull(); });
  it('a drawn line keeps its direction', () => { const r = rough(Array.from({ length: 40 }, (_, i) => ({ t: i * 96, p: 60 + i / 4 })), 'me', plainSnap, (i) => `s${i}`); expect(r.length).toBeGreaterThan(4); for (let i = 1; i < r.length; i++) expect(r[i].p).toBeGreaterThan(r[i - 1].p); });
});
describe('phrases and strokes', () => {
  it('silence breaks the line, a normal gap does not', () => { const ns = D[0].voices[0].notes; expect(roughPhrases(ns).map((p) => p.notes.length)).toEqual([9, 9, 2]); expect(strokes(ns).map((r) => r.length)).toEqual([9, 9, 2]); expect(strokes(ns, [ns[5].t])[0]).toHaveLength(5); });
  it('chords become parallel strokes, short notes stand alone', () => { const c = [0, 4, 7].flatMap((p) => [0, 1].map((k) => ({ id: `${p}-${k}`, t: k * BEAT, d: 900, p: 60 + p, v: 0.7 }))); expect(strokes(c)).toHaveLength(3); expect(strokes(D[3].voices[0].notes).some((r) => r.length === 1)).toBe(true); });
  it('draws nothing where nothing sounds, and each note at its height', () => { for (const d of D) { const s = spaceOf(ask(d)); for (const v of d.voices) { const b = s.band(v.id)!, ns = v.notes; for (const r of runs(ns, b)) { for (const q of r.dots) { const t = s.t(q.x); expect(ns.some((n) => t >= n.t - 30 && t <= n.t + n.d + BEAT * 0.3)).toBe(true); if (q.n >= 0 && !ns[q.n].art) expect(Math.abs(q.y - b.y(ns[q.n].p))).toBeLessThan(1.6); } for (const m of r.marks) expect(m.x).toBeCloseTo(s.x(ns[m.i].t), 6); } } } });
  it('a moved boundary always falls between two notes and leaves both sides something', () => { const ns = D[0].voices[0].notes, [a, b] = roughPhrases(ns); for (const t of [-5, 0, 5000, 99999]) { const c = cutAt(ns, a, b, t); expect(ns.some((n) => n.t === c)).toBe(true); expect(c).toBeGreaterThan(a.a); } });
});
describe('turns, looks and people', () => {
  it('knows who leads', () => { const t = D[3].turns; expect(leads(turnAt(t, 0), 'trick')).toBe(true); expect(leads(turnAt(t, 0), 'walk')).toBe(false); expect(leads(turnAt(t, 7 * BAR), 'walk')).toBe(true); expect(leads(undefined, 'x')).toBe(true); });
  it('the patch of light holds every note of its turn', () => { const d = D[0], s = spaceOf(ask(d)), b = s.band('me')!, p = patch(b, d.voices[0].notes, d.turns[0], 20), ys = p.map((q) => q[1]); for (const n of d.voices[0].notes.filter((q) => q.t < 2 * BAR)) { expect(b.y(n.p)).toBeGreaterThan(Math.min(...ys)); expect(b.y(n.p)).toBeLessThan(Math.max(...ys)); } });
  it('nobody in one room shares a way of drawing', () => { expect(new Set(looksFor(PEOPLE.slice(0, 10))).size).toBe(10); expect(LOOKS.length).toBeGreaterThanOrEqual(6); const l = looksFor(['you', 'romantic', 'storyteller', 'guardian']); expect(new Set(l).size).toBe(4); });
  it('everybody can sit anywhere, in every state, without a broken shape', () => { for (const id of PEOPLE) for (const seat of ['melody', 'answer', 'keys', 'guitar', 'bass', 'drums', 'extra'] as const) for (const m of ['listen', 'play', 'silent', 'offer'] as Mood[]) for (const hit of [0, 1]) { const f = figure(id, toolFor(id, seat), still(m, { hit, turn: hit, toward: hit ? -1 : 1 })); expect(f.shapes.length).toBeGreaterThan(8); expect(f.shapes.some((x) => /NaN|Infinity/.test(x.d))).toBe(false); expect(f.out.every(Number.isFinite)).toBe(true); } });
  it('ten people are ten outlines, and every state looks different', () => { const d = (id: (typeof PEOPLE)[number], m: Mood) => figure(id, 'wind', still(m)).shapes.map((s) => s.d).join(); expect(new Set(PEOPLE.map((p) => d(p, 'play'))).size).toBe(11); for (const p of PEOPLE) expect(new Set((['listen', 'play', 'silent', 'offer'] as Mood[]).map((m) => d(p, m))).size).toBe(4); });
});
