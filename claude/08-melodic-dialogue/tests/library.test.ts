import { describe, expect, it } from 'vitest';
import { grooveById } from '@core/domain/grooves';
import { BAR, BEAT, DORIAN, inChord, chordAt, MAJOR, MINOR, MIXO, mod, progression } from '@kit/theory';
import { SOUND_IDS, soundById } from '@sound/library';
import type { ExchangeKind } from '../src/model/types';
import { hollow, inside, lint, proves, read, type As, type Piece } from '../src/library/check';
import { EXCHANGES, exchangeById, FOUR_NOTES, fourAt, KINDS, voicesOf } from '../src/library';

const has = (x: Piece, as: As[]) => x.links.some((l) => as.includes(l.as)), bars = (x: Piece) => progression(x.chords).reduce((n, c) => n + c.dur, 0) / BAR;
/** The relation a kind is named after must really be there. */
const MUST: Record<ExchangeKind, As[]> = {
  answer: ['gap'], imitate: ['same', 'moved', 'turned', 'rhythm'], contrary: ['apart'], parallel: ['thirds', 'sixths'], delay: ['same', 'moved'], canon: ['same', 'moved'], counter: ['held', 'under', 'apart'],
  bass: ['gap', 'same', 'turned', 'held', 'weave'], rhythm: ['rhythm', 'lock', 'weave'], fill: ['gap'], riff: ['under', 'weave'], solos: ['baton'], drone: ['pedal'], ending: ['settle'],
};
const all = [...EXCHANGES, FOUR_NOTES.piece];

describe('the collection', () => {
  it('has 48 pieces, every kind at least three times, 4–8 bars, 2–4 voices', () => {
    expect(EXCHANGES).toHaveLength(48); expect(new Set(all.map((x) => x.id)).size).toBe(49); expect(new Set(all.map((x) => x.name)).size).toBe(49); expect(KINDS).toHaveLength(14);
    for (const k of KINDS) expect(EXCHANGES.filter((x) => x.kind === k.id).length, k.id).toBeGreaterThanOrEqual(3);
    for (const x of all) { expect(bars(x), x.id).toBeGreaterThanOrEqual(4); expect(bars(x), x.id).toBeLessThanOrEqual(8); expect(x.bpm, x.id).toBeGreaterThanOrEqual(60); expect(x.bpm, x.id).toBeLessThanOrEqual(140); }
    for (const x of EXCHANGES) { expect(x.voices.length, x.id).toBeGreaterThanOrEqual(2); expect(x.voices.length, x.id).toBeLessThanOrEqual(4); expect(exchangeById(x.id)).toBe(x); }
  });
  it('covers four modes, slow and fast, straight and swung', () => {
    for (const m of [MAJOR, MINOR, DORIAN, MIXO]) expect(EXCHANGES.filter((x) => x.key.scale.join() === m.join()).length).toBeGreaterThanOrEqual(7);
    expect(EXCHANGES.filter((x) => x.feel === 'swing').length).toBeGreaterThanOrEqual(5); expect(EXCHANGES.filter((x) => x.bpm <= 75).length).toBeGreaterThanOrEqual(8); expect(EXCHANGES.filter((x) => x.bpm >= 120).length).toBeGreaterThanOrEqual(8);
    expect(new Set(EXCHANGES.map((x) => x.key.root)).size).toBeGreaterThanOrEqual(10);
  });
  it('uses real sounds inside their range and real grooves', () => {
    const ids = SOUND_IDS.map((s) => s[0] as string);
    for (const x of all) { if (x.groove) expect(grooveById(x.groove), x.id).toBeTruthy(); for (const v of x.voices) { expect(ids, `${x.id} ${v.id}`).toContain(v.sound); const [lo, hi] = soundById(v.sound)!.play.range; for (const n of read(v.text)) expect(n.p >= lo && n.p <= hi, `${x.id} ${v.id} ${n.p}`).toBe(true); } }
  });
  it('never says the same tune twice', () => {
    const tune = (x: Piece) => { const ns = read((x.voices.find((v) => v.role === 'melody') ?? x.voices[0]).text).slice(0, 7); return ns.map((n) => `${n.p - ns[0].p}@${n.t - ns[0].t}`).join(); };
    expect(new Set(all.map(tune)).size).toBe(all.length);
    for (const x of all) { const own = x.voices.map((v) => read(v.text)); for (let i = 0; i < own.length; i++) for (let j = 0; j < i; j++) { const twin = own[i].length === own[j].length && own[i].every((n, k) => n.t === own[j][k].t && mod(n.p - own[j][k].p) === 0); expect(twin, `${x.id}: one line in two sounds`).toBe(false); } }
  });
  it('writes plainly', () => { for (const x of all) for (const s of [x.name, x.listen, x.use, ...x.links.map((l) => l.how), ...x.voices.map((v) => v.name)]) { expect(s.length).toBeGreaterThan(1); expect(s.replace(/[♭♯]/g, '')).not.toMatch(/[!！\p{Extended_Pictographic}]/u); } });
});

describe('every relation is in the notes', () => {
  for (const x of all) it(x.id, () => { expect(has(x, MUST[x.kind])).toBe(true); for (const l of x.links) expect(proves(x, l), `${l.as} ${l.from.voice}@${l.from.at} → ${l.to.voice}@${l.to.at}`).toBeNull(); });
  it('answers and fills speak only in the silence of the other voice', () => {
    for (const x of EXCHANGES.filter((q) => q.kind === 'answer' || q.kind === 'fill')) { const g = x.links.filter((l) => l.as === 'gap'), [lead, other] = [g[0].from.voice, g[0].to.voice].map((id) => read(x.voices.find((v) => v.id === id)!.text)); for (const n of other) expect(lead.some((m) => m.t < n.t + n.d - 12 && n.t < m.t + m.d - 12), `${x.id} at ${n.t / BEAT}`).toBe(false); }
  });
  it('a canon follows for more than half of the piece', () => { for (const x of EXCHANGES.filter((q) => q.kind === 'canon')) expect(Math.max(...x.links.filter((l) => l.as === 'same' || l.as === 'moved').map((l) => l.from.len)) / (bars(x) * 4), x.id).toBeGreaterThanOrEqual(0.5); });
  it('contrary voices never move the same way inside a phrase, parallel ones never leave their distance', () => {
    const covered = (x: Piece, as: As[], id: string) => { const v = read(x.voices.find((q) => q.id === id)!.text); return x.links.filter((l) => as.includes(l.as)).reduce((n, l) => n + inside(v, l.from.at, l.from.len).length, 0) / v.length; };
    for (const x of EXCHANGES.filter((q) => q.kind === 'contrary')) expect(covered(x, ['apart'], x.voices[0].id), x.id).toBeGreaterThan(0.6);
    for (const x of EXCHANGES.filter((q) => q.kind === 'parallel')) expect(covered(x, ['thirds', 'sixths'], x.voices[0].id), x.id).toBe(1);
  });
  it('endings: all voices strike and let go together', () => { for (const x of EXCHANGES.filter((q) => q.kind === 'ending')) { const last = x.voices.map((v) => read(v.text).at(-1)!), c = progression(x.chords).at(-1)!; for (const n of last) { expect(n.t, x.id).toBe(last[0].t); expect(Math.abs(n.t + n.d - last[0].t - last[0].d), x.id).toBeLessThan(12); expect(inChord(c, n.p), x.id).toBe(true); } } });
});

describe('the checker is not asleep', () => {
  const broken = (id: string, voice: string, from: string, to: string): Piece => { const x = structuredClone(exchangeById(id)!), v = x.voices.find((q) => q.id === voice)!; expect(v.text).toContain(from); v.text = v.text.replace(from, to); return x; };
  it.each([
    ['answer-porch', 'ask', '-:4', 'D4:4', 'gap'], ['imitate-stairs', 'follow', 'B4:.5', 'C5:.5', 'moved'], ['imitate-reflection', 'water', 'D4:.5@66', 'F#4:.5@66', 'turned'], ['imitate-murmur', 'back', 'D4:.75@70 F4:.25@60', 'D4:.5@70 F4:.5@60', 'rhythm'],
    ['contrary-doors', 'low', 'F#4:1', 'A4:1', 'apart'], ['parallel-walk', 'low', 'E4:.5', 'D4:.5', 'thirds'], ['parallel-veranda', 'low', 'B4:1.5@72', 'C5:1.5@72', 'sixths'], ['delay-valley', 'valley', 'D4:.5@46', 'E4:.5@46', 'same'],
    ['rhythm-hocket', 'right', '-:.5 A4:.5@72', 'A4:.5@72 -:.5', 'weave'], ['drone-hill', 'drone', 'D3:4@58~ | D3:4', 'D3:4@58 | C3:4', 'pedal'], ['ending-curtain', 'mid', 'D4:4@66', 'D4:3@66 -:1', 'settle'],
  ] as const)('%s: a changed %s breaks %s → %s (%s)', (id, voice, from, to, as) => { const x = broken(id, voice, from, to); expect(x.links.filter((l) => l.as === as).some((l) => proves(x, l))).toBe(true); });
  it('hears a wrong note on a strong beat and a long clash', () => { expect(lint(broken('ending-curtain', 'mid', 'D4:4@66', 'C#4:4@66')).join()).toMatch(/off the chord|against/); });
});

describe('craft', () => {
  it('strong beats and long notes sit in the chord or resolve; leaps turn back; no long clashes', () => { for (const x of all) expect(lint(x), x.id).toEqual([]); });
  it('independent lines do not collapse into parallel fifths or octaves', () => { for (const x of EXCHANGES.filter((q) => ['contrary', 'canon', 'counter'].includes(q.kind))) { const bass = x.voices.filter((v) => v.role === 'bass').map((v) => v.id); expect(hollow(x).filter((s) => !bass.some((b) => s.split(' ')[0].split('/').includes(b))), x.id).toEqual([]); } });
});

describe('voicesOf', () => {
  it('gives plain lanes inside the length, chords without gaps, and a bed of chord tones', () => {
    for (const x of all) {
      const { ground: g, voices } = voicesOf(x); expect(voices.map((v) => v.id)).toEqual(x.voices.map((v) => v.id)); let t = 0; for (const c of g.chords) { expect(c.start).toBe(t); t += c.dur; } expect(t).toBe(g.len); expect(g.drums.length > 0).toBe(!!x.groove);
      for (const l of [...voices, ...g.backing]) { expect(new Set(l.notes.map((n) => n.id)).size, `${x.id} ${l.id}`).toBe(l.notes.length); for (const n of l.notes) expect(n.t >= 0 && n.t + n.d <= g.len + 1, `${x.id} ${l.id}`).toBe(true); }
      for (const l of g.backing) for (const n of l.notes) { const c = chordAt(g.chords, n.t); expect(inChord(c, n.p) || mod(n.p) === c.bass, x.id).toBe(true); }
      expect(g.backing.length > 0).toBe(x.comp !== 'none'); expect(voicesOf(x, { bed: false }).ground.backing).toEqual([]); expect(JSON.parse(JSON.stringify(g.chords))).toEqual(g.chords);
    }
  });
  it('is the same every time', () => { const f = () => JSON.stringify(EXCHANGES.map((x) => { const r = voicesOf(x); return [r.voices.map((v) => v.notes), r.ground.backing.map((v) => v.notes), r.ground.drums]; })); expect(f()).toBe(f()); });
});

describe('four notes', () => {
  it('grows one voice at a time over eight bars and never changes the four notes', () => {
    const { piece: x, motif, stages } = FOUR_NOTES; expect(bars(x)).toBe(8); expect(stages).toHaveLength(5);
    const say = read(x.voices.find((v) => v.id === motif.voice)!.text), first = inside(say, motif.at, motif.len); expect(first).toHaveLength(4);
    expect([...new Set(say.map((n) => n.p))].every((p) => first.some((n) => n.p === p))).toBe(true);
    for (const b of [2, 4, 6]) expect(inside(say, b * 4, 4).map((n) => [n.p, n.t - b * BAR])).toEqual(first.map((n) => [n.p, n.t]));
    stages.forEach((s, i) => { expect(s.voices).toHaveLength(i + 1); expect(s.voices.at(-1)).toBe(s.adds); expect(fourAt(i).voices.map((v) => v.id).sort()).toEqual([...s.voices].sort()); if (i) expect(s.voices.slice(0, i)).toEqual(stages[i - 1].voices); });
  });
});
