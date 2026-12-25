/** Every generator on every song: rules that hold for any bass, whoever plays it. */
import { describe, expect, it, vi } from 'vitest';
import { songGround, SONGS as SHARED } from '@kit/songs';
import { BAR, mod, weight } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { BREED_LOCKS, CROSSES, cross, mutate } from '@bass/model/breed';
import { apart, harmFor, HIGHEST, inRange, LEVEL, LOWEST, MAGNET, unclock } from '@bass/model/core';
import { DICE, roll } from '@bass/model/dice';
import { riffs } from '@bass/model/hero';
import { LOCKS, lockTo, pitchOnly, rhythmOnly } from '@bass/model/lock';
import { pullLine } from '@bass/model/magnet';
import { counterBass, WAYS } from '@bass/model/melody';
import { byMethod, METHODS } from '@bass/model/methods';
import { BASSISTS, perform } from '@bass/model/players';
import { foundations } from '@bass/model/read';
import { applyGravity, GRAVITIES } from '@bass/model/gravity';
import { walking } from '@bass/model/walk';
import type { Ask, Take } from '@bass/model/types';
import { SONGS as OWN, UNKNOWN } from './engine-songs.test';

// many songs times many generators: slow on a busy machine, not stuck
vi.setConfig({ testTimeout: 180_000 });

const freeze = <T,>(x: T): T => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
const GROUNDS: Ground[] = [...OWN, UNKNOWN, ...SHARED.map((s) => songGround(s.id))].map(freeze);
const ask = (ground: Ground, x: Partial<Ask> = {}): Ask => ({ ground, line: [], range: { a: 0, b: ground.len }, gravity: LEVEL, magnet: MAGNET, seed: 3, ...x });
/** Every way to get a bass. `writes` = invents notes; the rest reshape what is there. */
const MAKERS: Array<{ id: string; writes: boolean; go: (a: Ask) => Take[] }> = [
  ...METHODS.map((m) => ({ id: `method ${m.id}`, writes: true, go: (a: Ask) => byMethod(a, m.id) })), ...LOCKS.map((l) => ({ id: `lock ${l.id}`, writes: true, go: (a: Ask) => lockTo(a, l.id, 'none') })), ...LOCKS.map((l) => ({ id: `lock-pitch ${l.id}`, writes: false, go: (a: Ask) => lockTo(a, l.id, 'pitch') })),
  { id: 'rhythmOnly', writes: false, go: rhythmOnly }, { id: 'pitchOnly', writes: false, go: pitchOnly }, { id: 'walking', writes: true, go: walking }, ...BASSISTS.map((p) => ({ id: p.id, writes: true, go: (a: Ask) => perform(p, a) })), ...WAYS.map((w) => ({ id: `melody ${w.id}`, writes: true, go: (a: Ask) => counterBass(a, w.id) })),
  ...DICE.map((d) => ({ id: `dice ${d.id}`, writes: false, go: (a: Ask) => roll(a, d.id) })), { id: 'riffs', writes: true, go: riffs }, { id: 'foundations', writes: true, go: foundations }, { id: 'mutate', writes: false, go: (a: Ask) => mutate(a, [], 2) }, { id: 'mutate locked', writes: false, go: (a: Ask) => mutate(a, BREED_LOCKS.map((l) => l.id), 2) },
  ...GRAVITIES.flatMap((g) => [0, 1].map((x) => ({ id: `gravity ${g.id} ${x}`, writes: false, go: (a: Ask): Take[] => [{ id: g.id, name: g.name, why: g.how, notes: applyGravity({ ...a, gravity: { ...LEVEL, [g.id]: x } }, a.line) }] }))), { id: 'pull', writes: false, go: (a: Ask): Take[] => [{ id: 'pull', name: '磁力', why: '靠過去。', notes: pullLine({ ...a, magnet: { ...MAGNET, harmony: 'chord' } }) }] },
];
const base = new Map(GROUNDS.map((g) => [g.id, freeze(perform(BASSISTS[8], ask(g), { n: 1 })[0].notes)]));
const sound = (ns: Note[]) => [...ns].filter((n) => n.art !== 'ghost').sort((a, b) => a.t - b.t);

describe('any line from any generator', () => {
  for (const g of GROUNDS) it(`${g.title}: whole notes, one at a time, inside the song and the instrument`, () => {
    const bad: string[] = [];
    for (const m of MAKERS) for (const t of m.go(ask(g, { line: m.writes ? [] : base.get(g.id)! }))) {
      const ns = [...t.notes].sort((a, b) => a.t - b.t), say = (x: string) => bad.push(`${m.id} / ${t.name}: ${x}`); if (new Set(ns.map((n) => n.id)).size !== ns.length) say('same id twice');
      ns.forEach((n, i) => { const q = ns[i + 1]; if (!(n.d >= 30) || !Number.isFinite(n.t + n.d + n.p) || n.t < 0 || n.t + n.d > g.len + 1) say(`bad note ${JSON.stringify(n)}`); if (q && n.t + n.d > q.t + 1) say(`overlap at ${n.t}`); if (n.p < LOWEST - (m.id.startsWith('bass-') || m.id.startsWith('dice') ? 5 : 0) || n.p > HIGHEST) say(`pitch ${n.p}`); if (!(n.v > 0 && n.v <= 1)) say(`loudness ${n.v}`); });
      if (!t.why.endsWith('。') || !t.name || /[A-Za-z]{4,}|！|!/.test(t.why + t.name)) say(`text ${t.name} ${t.why}`);
    }
    expect(bad.slice(0, 12)).toEqual([]);
  });
  for (const g of GROUNDS) it(`${g.title}: strong places are carried, outside notes lead somewhere, big leaps are rare`, () => {
    const bad: string[] = [];
    for (const m of MAKERS) for (const t of m.go(ask(g, { line: m.writes ? [] : base.get(g.id)! }))) {
      const ns = sound(t.notes), n = Math.max(1, ns.length); if (ns.length < 4) continue;
      // asked for: a fixed figure or pedal under moving chords, tenths, strange directions, tension turned all the way up
      const still = /pedal|ostinato|stay|strange|method free|dice hook|riff|tense 1/.test(m.id + t.id), wide = /third-tenth|free|strange/.test(t.id + m.id), hs = ns.map((x) => harmFor(g, x.t, x.d)), pc = (x: Note) => mod(Math.round(x.p));
      // a short push just before the change already names the chord
      const head = ns.filter((x, i) => (!i || hs[i] !== hs[i - 1]) && x.t - hs[i].start < 600 && !(i && hs[i].start - ns[i - 1].t <= 560 && hs[i].solid.includes(pc(ns[i - 1])))), off = head.filter((x) => !harmFor(g, x.t, x.d).solid.includes(pc(x))).length / Math.max(1, head.length), strong = ns.filter((x) => weight(unclock(x.t, g.feel)) >= 2), mid = strong.filter((x) => !harmFor(g, x.t, x.d).solid.includes(pc(x))).length / Math.max(1, strong.length);
      // resolved = a half step to the next note, the two halves of an enclosure, or a fifth into another chord
      const loose = ns.filter((x, i) => { const q = ns[i + 1], z = ns[i + 2]; if (!q || hs[i].solid.includes(pc(x)) || hs[i].scale.includes(pc(x)) || Math.abs(q.p - x.p) === 1 || (z && Math.abs(z.p - x.p) === 1)) return false; return !(hs[i + 1] !== hs[i] && [5, 7].includes(Math.abs(q.p - x.p))); }).length / n, leaps = ns.filter((x, i) => i && Math.abs(x.p - ns[i - 1].p) > 14).length / n;
      const say = (x: number, what: string) => bad.push(`${m.id} / ${t.name} (${t.id}): ${Math.round(x * 100)}% ${what}`); if (off > (still ? 1 : 0.13)) say(off, 'of chords start on a foreign note'); if (mid > (still ? 1 : 0.5)) say(mid, 'of strong notes foreign'); if (loose > (still ? 0.35 : 0.1)) say(loose, 'outside notes without a resolution'); if (leaps > (wide ? 1 : /octave/.test(m.id) ? 0.2 : 0.15)) say(leaps, 'leaps over a tenth');
    }
    expect(bad).toEqual([]);
  });
  it('locked notes and everything outside the range stay, tick for tick', () => {
    const bad: string[] = [];
    for (const g of GROUNDS) { const line = freeze(base.get(g.id)!.map((n, i) => (i % 5 === 2 ? { ...n, lock: true } : n))), range = { a: BAR, b: Math.min(g.len, 3 * BAR) }, stay = line.filter((n) => !inRange(n, range) || n.lock).map((n) => JSON.stringify(n)); for (const m of MAKERS) for (const t of m.go(ask(g, { line, range }))) { const got = new Set(t.notes.map((n) => JSON.stringify(n))); if (stay.some((s) => !got.has(s))) bad.push(`${g.title} ${m.id} / ${t.name}`); if (t.notes.some((n) => !inRange(n, range) && !stay.includes(JSON.stringify(n)))) bad.push(`${g.title} ${m.id} / ${t.name} wrote outside`); } }
    expect(bad).toEqual([]);
  });
  it('same request, same notes; and another seed gives something else', () => {
    for (const g of [GROUNDS[0], GROUNDS[2]]) for (const m of MAKERS) { const a = ask(g, { line: m.writes ? [] : base.get(g.id)! }); expect(m.go(a), m.id).toEqual(m.go(a)); }
    let moved = 0; for (const p of BASSISTS) if (apart(perform(p, ask(GROUNDS[0]), { n: 1 })[0].notes, perform(p, ask(GROUNDS[0], { seed: 9 }), { n: 1 })[0].notes, { a: 0, b: GROUNDS[0].len }) > 0.05) moved++; expect(moved).toBeGreaterThanOrEqual(7);
  });
  it('candidates of one question really differ', () => {
    const same: string[] = []; let one = 0, all = 0; for (const g of GROUNDS) for (const m of MAKERS) { const ts = m.go(ask(g, { line: m.writes ? [] : base.get(g.id)! })); if (!/gravity|pull/.test(m.id)) { all++; if (ts.length < 2) one++; } ts.forEach((t, i) => ts.slice(0, i).forEach((u) => { if (JSON.stringify(t.notes.map((n) => [n.t, n.p, n.d, n.art])) === JSON.stringify(u.notes.map((n) => [n.t, n.p, n.d, n.art]))) same.push(`${g.title} ${m.id}: ${t.name} = ${u.name}`); })); }
    expect(same).toEqual([]); expect(one / all).toBeLessThan(0.08);
  });
  it('crosses work between any two players, or say why not', () => {
    for (const g of GROUNDS) for (const c of CROSSES) for (const i of [0, 3, 7]) { const r = cross(base.get(g.id)!, perform(BASSISTS[i], ask(g), { n: 1 })[0].notes, c.id, g); if (r.ok) { const ns = [...r.take.notes].sort((a, b) => a.t - b.t); expect(ns.length).toBeGreaterThan(0); expect(ns.every((n, k) => n.d > 0 && (!ns[k + 1] || n.t + n.d <= ns[k + 1].t + 1))).toBe(true); } else expect(r.why).toMatch(/。$/); }
  });
});
