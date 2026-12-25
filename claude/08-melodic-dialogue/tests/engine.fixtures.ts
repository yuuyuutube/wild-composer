/** Two small original songs to talk over, and a plain player without strong habits. */
import { line, spell } from '@kit/line';
import { BAR, chordAt, degreeOf, MAJOR, MINOR, progression, type Feel, type Key } from '@kit/theory';
import { fromTimbre } from '@kit/instrument';
import { readProfile, type Profile } from '@kit/profile';
import type { Ground, LaneRole, Note } from '@kit/types';
import type { Ask, Voice } from '../src/model/types';

export const inst = () => fromTimbre('amber')!;
export const ground = (id: string, chords: string, key: Key, feel: Feel = 'straight', bpm = 92): Ground => { const cs = progression(chords); return { id, title: id, bpm, len: chords.split('|').length * BAR, feel, key, chords: cs, chordsFrom: 'written', drums: [], melody: null, backing: [], bass: null, from: { kind: 'song' } }; };
export const voice = (id: string, notes: Note[], role: LaneRole = 'melody', x: Partial<Voice> = {}): Voice => ({ id, name: id === 'you' ? '你' : id, role, inst: inst(), notes, gain: 0.8, pan: 0, player: id === 'you' ? null : 'neutral', lock: false, held: [], muted: false, solo: false, ...x });
/** Daylight: C major, a rising question of four notes, then an answer-shaped second phrase. */
export const DAY = ground('day', 'C | Am7 | F | G7 | C | Dm7 G7 | C | C', { root: 0, scale: MAJOR });
export const DAY_LINE = line('E4:1 G4:.5 A4:.5 G4:2 | -:4 | A4:1 C5:.5 A4:.5 F4:2 | -:4 | -:4 | -:4 | -:4 | -:4', { id: 'd' });
/** Night: D minor, swung, busier, with a leap and a syncopation. */
export const NIGHT = ground('night', 'Dm7 | Gm7 | A7 | Dm7 | Bbmaj7 | Gm7 A7 | Dm7 | Dm7', { root: 2, scale: MINOR }, 'swing', 112);
export const NIGHT_LINE = line('-:.5 A4:.5 D5:1 C5:.5 A4:.5 F4:.5 G4:.5 | Bb4:1.5 A4:.5 G4:2 | -:4 | -:4 | -:.5 D5:.5 F5:1 E5:.5 D5:.5 C5:1 | Bb4:1 G4:1 E4:2 | -:4 | -:4', { id: 'k', feel: 'swing' });
export const profile = (x: Record<string, unknown> = {}): Profile => { const r = readProfile({ format: 'wild-player', version: '0.1.0', id: 'neutral', name: '試奏的人', range: [48, 88], home: [57, 76], density: [1.5, 7], seats: ['melody', 'answer'], silence: 0.2, rhythm: { words: [[0, 1, 2, 3]], sync: 0.2, hold: 0.9 }, reply: { wait: [0, 0.5], overlap: 0 }, ...x }); if (!r.ok) throw new Error(r.error); return r.profile; };
export const ask = (g: Ground, l: Note[], x: Partial<Ask> = {}): Ask => ({ ground: g, voices: [voice('you', l), voice('b', [], 'answer')], who: 'b', range: { a: 0, b: g.len }, player: profile(), seed: 7, ...x });
export const read = (g: Ground, ns: Note[]) => spell(ns, (t) => { const c = chordAt(g.chords, t); return { sym: c.sym, deg: (p) => degreeOf(c, p) }; }).split('\n').join('  ');

// ── what every written line must satisfy ──
import { sour, tones, weight, mod } from '@kit/theory';
import { EXCHANGES, voicesOf } from '../src/library';
import { end, flat } from '../src/model/pen';
import type { Take } from '../src/model/types';
export const frozen = <T>(x: T): T => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(frozen); } return x; };
/** The hand-written exchanges as real test material: ground, the first melody as you, an empty second voice. */
export const SCENES = EXCHANGES.map((x) => { const z = voicesOf(x), lead = z.voices.find((v) => v.role === 'melody') ?? z.voices[0], ps = lead.notes.map((n) => n.p); return { id: x.id, ground: { ...z.ground, melody: null, bass: null, backing: [] } as Ground, line: lead.notes, home: [Math.max(40, Math.min(...ps) - 7), Math.min(96, Math.max(...ps) + 5)] as [number, number] }; }).filter((x) => x.ground.chords.length && x.line.length > 3);
export interface Audit { notes: number; strong: number; strongOk: number; long: number; longSour: number; leaps: number; leapsBack: number; triples: number; repeats: number; problems: string[] }
export const newAudit = (): Audit => ({ notes: 0, strong: 0, strongOk: 0, long: 0, longSour: 0, leaps: 0, leapsBack: 0, triples: 0, repeats: 0, problems: [] });
/** One melodic line: hard errors go to `problems`, the musical habits are counted. */
export function audit(z: Audit, g: Ground, t: Take, o: { range: { a: number; b: number }; reach?: [number, number]; where: string }): void {
  const ns = t.notes, bad = (s: string) => z.problems.push(`${o.where} ${t.id}: ${s}`); if (t.silent ? ns.length : !ns.length && !t.hits) bad('silent flag does not match'); if (new Set(ns.map((n) => n.id)).size !== ns.length) bad('ids repeat'); if (!t.name || !t.why) bad('no words');
  ns.forEach((n, i) => {
    if (![n.t, n.d, n.p, n.v].every(Number.isFinite) || n.d < 60 || n.v <= 0 || n.v > 1 || !Number.isInteger(n.t) || !Number.isInteger(n.d)) bad(`bad note ${JSON.stringify(n)}`); if (n.t < o.range.a || end(n) > o.range.b + 1) bad(`outside the range ${n.t}`); if (i && end(ns[i - 1]) > n.t) bad(`overlap at ${n.t}`); if (o.reach && (n.p < o.reach[0] || n.p > o.reach[1])) bad(`${n.p} out of reach`);
    const c = chordAt(g.chords, Math.min(g.len - 1, n.t + 30)), w = weight(Math.round(flat(n.t, g.feel) / 60) * 60), pc = mod(n.p); z.notes++; if (w >= 2) { z.strong++; if (tones(c).includes(pc)) z.strongOk++; } if (n.d >= 1.4 * 960) { z.long++; if (sour(c, pc)) z.longSour++; }
    if (i > 1) { const l1 = ns[i - 1].p - ns[i - 2].p, l2 = n.p - ns[i - 1].p; if (Math.abs(l1) > 7) { z.leaps++; if (l2 === 0 || Math.sign(l2) !== Math.sign(l1)) z.leapsBack++; } z.triples++; if (l1 === 0 && l2 === 0) z.repeats++; }
  });
}
export const share = (a: number, b: number) => Math.round((a / Math.max(1, b)) * 1000) / 10;
