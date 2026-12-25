import { afterAll, describe, expect, it } from 'vitest';
import { GROOVES } from '@core/domain/grooves';
import { exportWild, parseWild } from '@core/storage/wmf';
import { allLanes, groundOf, timbre, toProject } from '@kit/ground';
import { SONGS, songById, songGround, songParts, useSounds, voicingsOf } from '@kit/songs';
import { SCORES } from '@kit/songs/scores';
import { BAR, BEAT, chordAt, degreeOf, inChord, inScale, mod, nextChord, noteName, sour, weight, type Chord } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { soundById, SOUND_IDS } from '@sound/library';

const each = (f: (g: Ground, tune: Note[], id: string) => void) => { for (const s of SONGS) { const g = songGround(s.id); f(g, g.melody!.notes, s.id); } };
const say = (g: Ground, n: Note) => `${g.id} ${Math.floor(n.t / BAR) + 1}.${((n.t % BAR) / BEAT + 1).toFixed(2)} ${noteName(n.p)} over ${chordAt(g.chords, n.t).sym} (${degreeOf(chordAt(g.chords, n.t), n.p)})`;
/** Collects every problem of every song, so one run shows all of them. */
const clean = (f: (must: (ok: unknown, what: string) => void) => void) => { const bad: string[] = []; f((ok, what) => { if (!ok) bad.push(what); }); expect(bad).toEqual([]); };
/** The plain fifth belongs to a chord even when its symbol (13, m11) leaves it out of the stack. */
const fits = (c: Chord, p: number) => inChord(c, p) || mod(p) === c.bass || (mod(p - c.root) === 7 && !c.ints.includes(6));
const step = (a: number, b: number) => Math.abs(a - b) <= 2 && a !== b;
const pcStep = (a: number, b: number) => Math.abs(mod(a - b + 6) - 6) <= 2;

describe('the set', () => {
  it('twelve different songs, four modes, two-chord bars and slash chords', () => {
    expect(SONGS).toHaveLength(12); for (const k of ['id', 'title', 'style', 'about'] as const) expect(new Set(SONGS.map((s) => s[k])).size).toBe(12);
    const modes = new Set(SONGS.map((s) => s.key.scale.join())); for (const m of ['0,2,4,5,7,9,11', '0,2,3,5,7,8,10', '0,2,3,5,7,9,10', '0,2,4,5,7,9,10']) expect(modes.has(m), m).toBe(true);
    expect(SONGS.filter((s) => s.chords.split('|').some((b) => b.trim().includes(' '))).length).toBeGreaterThanOrEqual(2); expect(SONGS.filter((s) => s.chords.includes('/')).length).toBeGreaterThanOrEqual(2);
    expect(new Set(SONGS.map((s) => songGround(s.id).melody!.notes.map((n) => n.t).join())).size).toBe(12);
  });
  it('points only at sounds and grooves that exist', () => { const ids = new Set<string>(SOUND_IDS.map((s) => s[0])); for (const s of SCORES) for (const id of [s.song.melodySound, s.song.backSound, s.song.bassSound, ...s.comps.flatMap((c) => c.sound ?? [])]) expect(ids.has(id), id).toBe(true); for (const s of SONGS) expect(GROOVES.some((g) => g.id === s.groove.preset), s.groove.preset).toBe(true); });
  it('words stay plain: no exclamation marks, short', () => { for (const s of SONGS) { expect(s.about).not.toMatch(/[!！]|\p{Extended_Pictographic}/u); expect(s.about.length).toBeLessThan(34); } });
});

describe('every tune', () => {
  it('stays in the scale the chord asks for', () => clean((must) => each((g, ns) => ns.forEach((n) => must(inScale(g.key, chordAt(g.chords, n.t), n.p), say(g, n))))));
  it('has chord tones on strong beats and long notes, or resolves by step', () => clean((must) => each((g, ns) => ns.forEach((n, i) => {
    const c = chordAt(g.chords, n.t), x = ns[i + 1], long = n.d >= 0.9 * BEAT;
    if ((weight(n.t) >= 2 || long) && !fits(c, n.p)) must(x && step(x.p, n.p) && fits(chordAt(g.chords, x.t), x.p), say(g, n));
    if (long) must(!sour(c, mod(n.p)), `sour ${say(g, n)}`);
  }))));
  it('a note held into the next chord still fits it', () => clean((must) => each((g, ns) => ns.forEach((n) => { const c = chordAt(g.chords, n.t), e = chordAt(g.chords, Math.min(g.len - 1, n.t + n.d - 1)); if (e !== c && n.t + n.d - e.start > BEAT / 4) must(fits(e, n.p), `${say(g, n)} into ${e.sym}`); }))));
  it('passing notes arrive or leave by step and do not hang', () => clean((must) => each((g, ns) => ns.forEach((n, i) => { const x = ns[i + 1], o = ns[i - 1]; if (!fits(chordAt(g.chords, n.t), n.p)) must(x && (step(x.p, n.p) || (o && step(o.p, n.p) && Math.abs(x.p - n.p) <= 5)), say(g, n)); }))));
  it('turns back after a big leap inside a phrase', () => clean((must) => each((g, ns) => ns.forEach((n, i) => { const o = ns[i - 1], x = ns[i + 1]; if (!o || !x || n.t - o.t - o.d > BEAT * 0.4 || x.t - n.t - n.d > BEAT * 0.4) return; const j = n.p - o.p, k = x.p - n.p; if (Math.abs(j) >= 7) must(j * k <= 0 && Math.abs(k) <= 7, say(g, n)); }))));
  it('never says one pitch three times running, breathes, has one clear top and a singable range', () => clean((must) => each((g, ns, id) => {
    ns.forEach((n, i) => must(!(ns[i + 1]?.p === n.p && ns[i + 2]?.p === n.p), `three times ${say(g, n)}`));
    must(ns.filter((n, i) => (ns[i + 1]?.t ?? g.len) - n.t - n.d > 0.4 * BEAT).length >= 4, `${id} breath`);
    const ps = ns.map((n) => n.p), hi = Math.max(...ps), span = hi - Math.min(...ps), top = ns.filter((n) => n.p === hi); must(span >= 9 && span <= 20, `${id} spans ${span}`); must(top.length === 1, `${id} ${top.length} tops: ${top.map((n) => say(g, n)).join('; ')}`); must(top[0].t >= 3 * BAR, `${id} top comes early`);
  })));
  it('closes on the home chord, then leaves room before the loop', () => clean((must) => each((g, ns, id) => { const z = ns.at(-1)!, c = chordAt(g.chords, z.t); must(c.root === g.key.root && inChord(c, z.p), `end ${say(g, z)}`); must(z.d >= 0.9 * BEAT, `${id} last note is short`); must(g.len - z.t - z.d >= 0.4 * BEAT, `${id} no room`); must(Math.abs(ns[0].p - z.p) <= 7, `${id} loop leap`); })));
});

describe('bass', () => {
  it('plays the written bass note where each chord starts', () => clean((must) => each((g) => g.chords.forEach((c) => { const n = g.bass!.notes.find((x) => x.t >= c.start && x.t < c.start + c.dur); must(n && mod(n.p) === c.bass && n.t - c.start <= BEAT / 2, `${g.id} ${c.sym} in bar ${c.start / BAR + 1}`); }))));
  it('is one voice in a playable range', () => clean((must) => each((g) => { const b = g.bass!.notes; b.forEach((n, i) => { must(n.p >= 28 && n.p <= 50, say(g, n)); must(!b[i + 1] || n.t + n.d <= b[i + 1].t, `overlap ${say(g, n)}`); }); })));
  it('off-chord bass notes lead somewhere by step', () => clean((must) => each((g) => { const b = g.bass!.notes; b.forEach((n, i) => { const c = chordAt(g.chords, n.t), x = b[(i + 1) % b.length], o = b[i - 1]; if (!fits(c, n.p)) must(pcStep(x.p, n.p) || (o && pcStep(o.p, n.p) && inScale(g.key, c, n.p)), say(g, n)); }); })));
});

describe('accompaniment', () => {
  it('voicings: only chord tones, third (or fourth) and seventh present, nothing muddy, small movements', () => clean((must) => {
    for (const s of SCORES) { const g = songGround(s.song.id), vs = voicingsOf(s, g.chords); vs.forEach((v, i) => {
      const c = g.chords[i], at = `${s.song.id} ${i + 1} ${c.sym}: ${v.map(noteName).join(' ')}`; v.forEach((p) => must(inChord(c, p), `${at} foreign ${noteName(p)}`));
      const has = (xs: number[]) => { const w = c.ints.filter((x) => xs.includes(x)); return !w.length || w.some((x) => mod(c.root + x) === c.bass || v.some((p) => mod(p - c.root) === x)); }; must(has([3, 4, 5]), `${at} no third`); must(has([10, 11]), `${at} no seventh`);
      v.forEach((p, k) => { if (k) { must(p > v[k - 1], `${at} order`); if (v[k - 1] < 48) must(p - v[k - 1] >= 5, `${at} muddy`); } }); must(v[0] >= 45, `${at} low`);
      const w = vs[(i + 1) % vs.length], move = w.map((p) => Math.min(...v.map((q) => Math.abs(p - q)))); must(Math.max(...move) <= 5 && move.reduce((a, b) => a + b, 0) / move.length <= 3, `${at} jumps to ${w.map(noteName).join(' ')}`);
    }); }
  }));
  it('stays under the tune and never holds a semitone or minor ninth against its long notes', () => clean((must) => each((g, ns) => g.backing.forEach((l) => l.notes.forEach((b) => ns.forEach((n) => {
    const shared = Math.min(b.t + b.d, n.t + n.d) - Math.max(b.t, n.t); if (shared <= 60) return; const at = `${say(g, n)} against ${noteName(b.p)} in ${l.name}`;
    if (b.p < 72) must(b.p < n.p, `covered ${at}`); if (shared > 0.7 * BEAT) must(![1, 13].includes(Math.abs(n.p - b.p)), `rub ${at}`);
  }))))));
  it('every chord is heard soon after it starts, from each player', () => clean((must) => each((g) => g.backing.forEach((l) => { if (l.role !== 'rhythm' && l.name !== '遠處的亮點') g.chords.forEach((c) => must(l.notes.some((n) => n.t < c.start + 1.5 * BEAT && n.t + n.d > c.start + 60 && inChord(c, n.p) && n.t >= c.start - BEAT), `${g.id} ${l.name} ${c.sym} bar ${Math.floor(c.start / BAR) + 1}`)); }))));
  it('chord notes never ring into a chord they do not belong to', () => clean((must) => each((g) => g.backing.forEach((l) => l.notes.forEach((n) => { const c = chordAt(g.chords, n.t), e = chordAt(g.chords, Math.min(g.len - 1, n.t + n.d - 1)), next = nextChord(g.chords, c); must(n.t + n.d <= g.len, `past the end ${say(g, n)}`); must(e === c ? inChord(c, n.p) || (inChord(next, n.p) && c.start + c.dur - n.t <= BEAT) : inChord(e, n.p), `${l.name} ${say(g, n)}`); })))));
});

describe('songGround', () => {
  it('gives a complete, frozen, repeatable ground', () => each((g, _ns, id) => {
    expect(songGround(id)).toBe(g); expect(Object.isFrozen(g.melody!.notes[0]) && Object.isFrozen(g.chords[0]) && Object.isFrozen(g.key.scale)).toBe(true); expect(() => { g.melody!.notes[0].p = 1; }).toThrow();
    expect(g.len).toBe(8 * BAR); expect(g.chords[0].start).toBe(0); expect(g.chords.reduce((a, c) => a + c.dur, 0)).toBe(g.len); expect(g.drums.length).toBeGreaterThan(8); expect(g.backing.length).toBeGreaterThan(0);
    const ids = allLanes(g).flatMap((l) => l.notes.map((n) => n.id)); expect(new Set(ids).size).toBe(ids.length); expect(new Set(allLanes(g).map((l) => l.id)).size).toBe(allLanes(g).length); for (const n of allLanes(g).flatMap((l) => l.notes)) expect(Number.isInteger(n.t) && Number.isInteger(n.d) && n.t >= 0 && n.d > 0 && n.v > 0 && n.v <= 1).toBe(true);
  }));
  it('drops only the players that were not asked for', () => { const id = SONGS[0].id, g = songGround(id), p = songParts(id, ['melody', 'backing', 'drums']); expect(p.bass).toBeNull(); expect(p.melody).toBe(g.melody); expect(p.chords).toBe(g.chords); expect(songById('nope')).toBeNull(); expect(() => songGround('nope')).toThrow(); });
  it('uses the sounds it is given and leaves them untouched', () => { const own = timbre('glass'); useSounds((id) => (id === SONGS[0].melodySound ? own : null)); const g = songGround(SONGS[0].id); expect(g.melody!.inst).toEqual(own); expect(Object.isFrozen(own)).toBe(false); });
  it('every part lies inside the range of the library sound that plays it', () => { useSounds(soundById); clean((must) => { for (const s of SONGS) for (const l of allLanes(songGround(s.id))) { const [lo, hi] = l.inst.play.range; l.notes.forEach((n) => must(n.p >= lo && n.p <= hi, `${s.id} ${l.name} ${noteName(n.p)} in ${l.inst.name}`)); must(l.gain > 0 && l.gain <= 1, `${s.id} ${l.name} gain`); } }); });
  it('survives a trip through a WMF file with its chords, key and roles', () => { useSounds(() => null); each((g) => { const { project } = toProject(g, allLanes(g)), text = exportWild(project), r = parseWild(text); expect(r.errors).toEqual([]); const b = groundOf(r.project!); expect(b.chords.map((c) => c.sym)).toEqual(g.chords.map((c) => c.sym)); expect(b.key).toEqual(g.key); expect(b.melody!.notes.map((n) => [n.t, n.d, n.p])).toEqual(g.melody!.notes.map((n) => [n.t, n.d, n.p])); expect(b.bass!.notes).toHaveLength(g.bass!.notes.length); }); });
  it('also survives it with the real library sounds', () => { useSounds(soundById); each((g) => { const { project } = toProject(g, allLanes(g)), r = parseWild(exportWild(project)); expect(r.errors).toEqual([]); const b = groundOf(r.project!); expect(b.melody!.inst.id).toBe(g.melody!.inst.id); expect(b.bass!.inst.layers).toEqual(g.bass!.inst.layers); }); });
  afterAll(() => useSounds(() => null));
});
