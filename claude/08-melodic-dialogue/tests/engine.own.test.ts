import { describe, expect, it, vi } from 'vitest';
import { songGround, useSounds } from '@kit/songs';
import { line } from '@kit/line';
import type { Ground, Note } from '@kit/types';
import { BAR, BEAT, chordAt, mod, tones } from '@kit/theory';
import { soundById } from '@sound/library';
import { phrasesOf } from '../src/model/listen';
import { growths } from '../src/model/garden';
import { end, flat, snap } from '../src/model/pen';
import { PLAYERS } from '../src/model/players';
import { MAGNET } from '../src/model/magnet';
import { ask, audit, DAY, newAudit, NIGHT, NIGHT_LINE, profile, SCENES, share, voice } from './engine.fixtures';

vi.setConfig({ testTimeout: 180_000 }); useSounds(soundById);
const L = line('E4:1 G4:.5 A4:.5 G4:1.5 E4:.5 | C5:1 B4:.5 A4:.5 E4:2 | F4:.5 A4:.5 C5:1 A4:1 G4:.5 F4:.5 | D5:1.5 B4:.5 G4:2 | -:1 C5:.5 D5:.5 E5:1.5 C5:.5 | A4:1 F4:1 D5:.5 B4:.5 G4:1 | E4:1 G4:1 C5:2 | -:4', { id: 'z' });
const FIVE = [{ id: 'day', ground: DAY, line: L }, { id: 'night', ground: NIGHT, line: NIGHT_LINE }, ...['song-overpass', 'song-one-lamp', 'song-two-corners'].map((id) => { const g = songGround(id); return { id, ground: { ...g, melody: null, backing: [], bass: null } as Ground, line: [...g.melody!.notes] }; })];
const player = (l: Note[]) => { const ps = l.map((n) => n.p); return profile({ range: [43, 88], home: [Math.min(...ps) - 7, Math.max(...ps) - 7] }); };
const write = (s: { ground: Ground; line: Note[] }) => growths({ ...ask(s.ground, s.line), garden: 'independent', player: player(s.line) }).takes;
/** Measured only from the finished notes: sentences are what lies between breaths of about a beat. */
function look(ns: Note[], lead: Note[], g: Ground) {
  const at = (n: Note) => snap(flat(n.t, g.feel)), ss: Note[][] = []; ns.forEach((n, i) => { if (!i || n.t - end(ns[i - 1]) >= BEAT * 0.9) ss.push([]); ss.at(-1)!.push(n); });
  const moves = ss.flatMap((s) => s.slice(1).map((n, i) => Math.abs(n.p - s[i].p))), key = (s: Note[]) => s.slice(0, 3).map((n, i) => `${at(n) - at(s[0])}${i ? Math.sign(n.p - s[i - 1].p) : ''}`).join(), keys = ss.filter((s) => s.length > 2).map(key);
  const top = (s: Note[]) => at(s.reduce((m, n) => (n.p > m.p ? n : m))), ps = phrasesOf(voice('you', lead), g).map((p) => lead.filter((n) => p.notes.includes(n.id))), near = (t: number, xs: number[]) => Math.min(...xs.map((x) => Math.abs(x - t))) / BEAT;
  return { n: ss.length, steps: moves.filter((m) => m > 0 && m <= 2).length / moves.length, motif: Math.max(...keys.map((k) => keys.filter((q) => q === k).length)), starts: Math.min(...ss.map((s) => near(at(s[0]), ps.map((p) => at(p[0]))))), tops: ss.map((s) => near(top(s), ps.map(top))), ends: ss.map((s) => s.at(-1)!) };
}
describe('an independent line has sentences of its own', () => {
  it('two demo melodies and three songs: steps, a motif that returns, other beginnings, other high points, real endings', () => {
    for (const s of FIVE) for (const t of write(s)) { const z = look(t.notes, s.line, s.ground); console.log(`${s.id} ${t.name}: ${z.n} sentences, steps ${share(z.steps, 1)}%, motif ${z.motif}, begins ${z.starts} beats away, tops ${z.tops.join(' ')}`);
      expect(z.n, s.id).toBeGreaterThanOrEqual(3); expect(z.steps, s.id).toBeGreaterThanOrEqual(0.75); expect(z.motif, s.id).toBeGreaterThanOrEqual(2); expect(z.starts, s.id).toBeGreaterThanOrEqual(1); for (const q of z.tops) expect(q, s.id).toBeGreaterThanOrEqual(0.9);
      for (const n of z.ends) { expect(n.d, s.id).toBeGreaterThanOrEqual(BEAT * 1.2); expect(tones(chordAt(s.ground.chords, n.t + 40)), s.id).toContain(mod(n.p)); } if (chordAt(s.ground.chords, t.notes.at(-1)!.t + 40).root === s.ground.key.root) expect(mod(t.notes.at(-1)!.p), s.id).toBe(s.ground.key.root); }
  });
  it('every scene: walks much more than before, and strong and long notes keep their rule', () => { const z = newAudit(), steps: number[] = [], motif: number[] = [], starts: number[] = [], tops: number[] = []; let two = 0; for (const s of SCENES) { const ts = write(s); expect(ts.length, s.id).toBeGreaterThan(0); if (ts.length > 1) two++; for (const t of ts) { audit(z, s.ground, t, { range: { a: 0, b: s.ground.len }, where: s.id }); const q = look(t.notes, s.line, s.ground); steps.push(q.steps); if (q.n > 2) motif.push(q.motif); starts.push(q.starts); tops.push(...q.tops); if (t.why.includes('句頭和你錯開')) expect(q.starts, s.id).toBeGreaterThanOrEqual(0.9); } }
    const m = (x: number[]) => x.reduce((p, q) => p + q, 0) / x.length, ok = (x: number[], v: number) => x.filter((q) => q >= v).length / x.length; console.log(`own lines: steps ${share(m(steps), 1)}% (lowest ${share(Math.min(...steps), 1)}), motif twice or more ${share(ok(motif, 2), 1)}%, begins elsewhere ${share(ok(starts, 0.9), 1)}%, tops elsewhere ${share(ok(tops, 0.9), 1)}%, strong ${share(z.strongOk, z.strong)}%, long sour ${z.longSour}/${z.long}, two versions ${two}/${SCENES.length}`);
    expect(z.problems.slice(0, 5)).toEqual([]); expect(z.strongOk / z.strong).toBeGreaterThan(0.95); expect(z.longSour).toBe(0); expect(m(steps)).toBeGreaterThan(0.75); expect(ok(motif, 2)).toBeGreaterThan(0.9); expect(ok(starts, 0.9)).toBeGreaterThan(0.9); expect(ok(tops, 0.9)).toBeGreaterThan(0.75); });
  it('short ranges, every player and every density still give a sound line or a reason', () => { for (const s of FIVE) for (const p of PLAYERS) for (const range of [{ a: 0, b: s.ground.len }, { a: BAR, b: 2 * BAR }, { a: 2 * BAR, b: 4 * BAR }]) { const z = growths({ ...ask(s.ground, s.line), garden: 'independent', player: p, range }); if (!z.takes.length) expect(z.note, `${s.id} ${p.id}`).toBeTruthy(); for (const t of z.takes) for (const n of t.notes) { expect(n.t).toBeGreaterThanOrEqual(range.a); expect(end(n)).toBeLessThanOrEqual(range.b + 1); expect(n.p).toBeGreaterThanOrEqual(p.range[0]); expect(n.p).toBeLessThanOrEqual(p.range[1]); } }
    const per = (['minimal', 'sparse', 'balanced', 'busy'] as const).map((density) => FIVE.reduce((k, s) => k + growths({ ...ask(s.ground, s.line), garden: 'independent', player: player(s.line), magnet: { ...MAGNET, density } }).takes[0].notes.length, 0)); console.log('own line, notes by density', per.join(' < ')); for (let i = 1; i < 4; i++) expect(per[i]).toBeGreaterThan(per[i - 1]); });
});
