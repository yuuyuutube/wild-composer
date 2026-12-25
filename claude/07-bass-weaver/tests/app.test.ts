import { describe, expect, it } from 'vitest';
import { SONGS, songGround, useSounds } from '@kit/songs';
import { BAR, BEAT } from '@kit/theory';
import type { Note } from '@kit/types';
import { soundById } from '@sound/library';
import { groundOf, toProject } from '@kit/ground';
import { exportWild, parseWild } from '@core/storage/wmf';
import * as M from '../src/app/makers';
import * as T from '../src/app/toys';
import { drumRoom, guard, newWork, pinned, planOf, projectOf, readWork, splice, whole, writeWork, type Hearing, type Work } from '../src/app/work';
import { BASSISTS } from '../src/model/players';

useSounds(soundById);
const work = (i = 0): Work => newWork(songGround(SONGS[i].id), { plain: true });
const valid = (l: Note[], len: number) => { const s = [...l].sort((a, b) => a.t - b.t); s.forEach((n, i) => { expect(n.t).toBeGreaterThanOrEqual(0); expect(n.d).toBeGreaterThan(0); expect(n.t).toBeLessThan(len); if (s[i + 1]) expect(n.t + n.d).toBeLessThanOrEqual(s[i + 1].t + 1); expect(Number.isFinite(n.p)).toBe(true); }); expect(new Set(l.map((n) => n.id)).size).toBe(l.length); };
const flat: Hearing = { who: 'mine', scene: 'full', mute: [], solo: [], levels: { drums: 1, harmony: 1, melody: 1, bass: 1 } };

describe('the work', () => {
  it('starts every song with a plain bass and leaves the ground alone', () => { SONGS.forEach((s, i) => { const g = songGround(s.id), was = JSON.stringify(g), w = work(i); expect(w.line.length).toBeGreaterThan(0); valid(w.line, w.ground.len); M.another(w, whole(g), 3); expect(JSON.stringify(g)).toBe(was); }); });
  it('takes only the bars that were asked for', () => { const w = work(1), r = { a: BAR, b: 2 * BAR }, cand = M.fromMethod(w, whole(w.ground), 1, 'octave')[0], out = splice(w, cand.notes, r); valid(out, w.ground.len); const far = (l: Note[]) => l.filter((n) => n.t >= r.b || n.t + n.d <= r.a); expect(far(out)).toEqual(far(w.line)); expect(out.some((n) => n.t >= r.a && n.t < r.b && !w.line.includes(n))).toBe(true); });
  it('a kept stretch keeps notes and rests through every maker', () => {
    const w = { ...work(2), regions: [{ a: BAR, b: 2 * BAR }] }, r = whole(w.ground), inside = (l: Note[]) => l.filter((n) => n.t >= BAR && n.t < 2 * BAR), was = inside(w.line);
    const made = [...M.fromMethod(w, r, 1, 'arpeggio'), ...M.fromLock(w, r, 1, 'syncopation', 'pitch'), ...M.fromPlayer(w, r, 1, BASSISTS[1]), ...M.fromCells(w, r, { role: 'groove' }).slice(0, 6), ...M.throwDice(w, r, 1, 'groove'), ...M.kids(w, r, 1, ['rhythm']), ...M.another(w, r, 1)];
    expect(made.length).toBeGreaterThan(10); for (const x of made) { expect(inside(x.notes)).toEqual(was); valid(x.notes, w.ground.len); }
    expect(guard(w.line, w.line, w.regions)).toEqual(w.line); expect(pinned(w.line, w.regions).filter((n) => n.lock).length).toBe(was.length);
  });
  it('survives a trip through its own file, and refuses rubbish kindly', () => {
    const w = { ...work(3), regions: [{ a: 0, b: BAR }] }, r = readWork(JSON.parse(writeWork(w))); expect(r.ok && r.work.line).toEqual(w.line); expect(r.ok && r.work.regions).toEqual(w.regions); expect(r.ok && r.work.ground.melody?.notes).toEqual(w.ground.melody?.notes); expect(r.ok && r.work.head).toBe(w.head);
    for (const x of [null, 3, {}, { format: 'claude-bass-weaver' }, { ...w, ground: { len: 'x' } }]) { const q = readWork(x); expect(q.ok).toBe(false); if (!q.ok) expect(q.why.length).toBeGreaterThan(3); }
    const broken = JSON.parse(writeWork(w)); broken.line[0].p = 'no'; broken.branches = 'gone'; const q = readWork(broken); expect(q.ok && q.work.line.length).toBe(w.line.length - 1); expect(q.ok && q.warnings.length).toBeTruthy();
  });
  it('gives every other voice back exactly as it came', () => {
    const g = songGround(SONGS[4].id), src = toProject(g, [g.melody!, ...g.backing, g.bass!], { id: 'src' }).project, back = parseWild(exportWild(src)).project!, w0 = newWork(groundOf(back)), take = M.fromPlayer(w0, whole(w0.ground), 5, BASSISTS[0])[0], w = { ...w0, line: take.notes }, out = parseWild(exportWild(projectOf(w).project)).project!;
    const voice = (p: typeof out, id: string) => p.notes.filter((n) => n.trackId === id).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity, n.pitchCurve ?? null]); for (const l of [g.melody!, ...g.backing]) { expect(voice(out, l.id)).toEqual(voice(back, l.id)); expect(voice(back, l.id).length).toBeGreaterThan(0); }
    expect(out.tempoBpm).toBe(back.tempoBpm); expect(out.lengthTicks).toBe(back.lengthTicks); expect(w0.ground.bass?.notes.length).toBe(g.bass!.notes.length); expect(projectOf(w).lost.join()).toContain('原本的低音');
  });
  it('takes the bass away and puts the first one back without touching the rest', () => { const w = work(0), p = planOf(w.ground, w.line, w.inst, 1, flat), none = planOf(w.ground, w.line, w.inst, 1, { ...flat, who: 'none' }), orig = planOf(w.ground, w.line, w.inst, 1, { ...flat, who: 'orig' }), rest = (x: typeof p) => x.lanes.filter((l) => l.id !== 'bass-07'); expect(none.mute).toContain('bass-07'); expect(rest(orig)).toEqual(rest(p)); expect(orig.lanes.find((l) => l.id === 'bass-07')!.notes).toBe(w.ground.bass!.notes); });
});

describe('bass first', () => {
  it('grows from drums to a riff, chords and a tune without moving the bass', () => {
    const w0 = newWork(drumRoom('funk')); expect(w0.line).toEqual([]); const riff = M.fromRiff(w0, whole(w0.ground), 1); expect(riff.length).toBeGreaterThan(1); const w1 = { ...w0, line: riff[0].notes }, ch = M.chordsFor(w1); expect(ch.length).toBeGreaterThan(1);
    for (const c of ch) { expect(c.notes).toBe(w1.line); expect(c.ground!.backing[0].notes.length).toBeGreaterThan(5); for (const n of c.ground!.backing[0].notes) { expect(n.p).toBeGreaterThanOrEqual(50); expect(n.p).toBeLessThanOrEqual(80); } }
    const w2 = { ...w1, ground: ch[0].ground! }, tunes = M.tunesFor(w2, 1); expect(tunes.length).toBeGreaterThan(0); expect(tunes[0].notes).toBe(w1.line); expect(tunes[0].ground!.melody!.notes.length).toBeGreaterThan(3);
  });
  it('offers rhythms on an empty line over drums only', () => { const w = newWork(drumRoom('l1-warehouse')); expect(M.fromLock(w, whole(w.ground), 1, 'together', 'none').length).toBeGreaterThan(0); expect(M.fromMethod(w, whole(w.ground), 1, 'ostinato').length).toBeGreaterThan(0); });
});

describe('the small experiments', () => {
  it('every toy gives a clean line on every song and leaves the rest alone', () => {
    SONGS.forEach((_, i) => { const w = work(i), g = w.ground, r = { a: 0, b: Math.min(g.len, 4 * BAR) }, on = T.onsets(w, r), cells = [2, 0, 0, 1, 0, 0, 3, 0, 2, 0, 0, 0, 1, 0, 0, 3], out = [T.gate(w, r, new Set([1])), T.floor(w, { a: g.chords[0].start, b: g.chords[0].start + g.chords[0].dur }, 7, false), T.grid(w, r, cells, true, 'a'), T.grid(w, r, T.kickCells(g), false, 'b', 33), T.heights(w, r, on, on.map((_, k) => k % 6)), T.answers(w, r, new Set([0, 1, 2])), T.fewer(w, r, 0.3)]; for (const l of out) { valid(l, g.len); expect(l.filter((n) => n.t >= r.b)).toEqual(w.line.filter((n) => n.t >= r.b)); } expect(T.gate(w, r, new Set([1])).some((n) => n.t >= BAR && n.t < 2 * BAR)).toBe(false); });
  });
  it('taking away keeps where the chords change', () => { const w = { ...work(0) }; w.line = M.fromMethod(w, whole(w.ground), 1, 'arpeggio')[0].notes; const l = T.fewer(w, whole(w.ground), 0.25), on = l.filter((n) => w.ground.chords.some((c) => Math.abs(c.start - n.t) < 130)).length; expect(l.length).toBeLessThan(w.line.length * 0.3); expect(on / l.length).toBeGreaterThan(0.8); });
  it('finds where the tune breathes', () => { const w = work(0); for (const q of T.breaths(w.ground, whole(w.ground))) { expect(q.b - q.a).toBeGreaterThanOrEqual(BEAT * 0.45); expect(w.ground.melody!.notes.some((n) => n.t < q.b - 1 && n.t + n.d > q.a + 1)).toBe(false); } });
});

describe('names in the key of the song', () => {
  it('spells like the clef, and leaves chords alone', async () => {
    const { clef, inKey, nameIn } = await import('../src/app/names'); const A = { root: 9, scale: [0, 2, 4, 5, 7, 9, 11] }, Ab = { ...A, root: 8 }, F = { ...A, root: 5 }, Em = { root: 4, scale: [0, 2, 3, 5, 7, 8, 10] };
    expect([A, Ab, F, Em].map(clef)).toEqual([3, -4, -1, 1]); expect(nameIn(44, A)).toBe('G♯2'); expect(nameIn(46, A)).toBe('A♯2'); expect(nameIn(37, Ab)).toBe('D♭2'); expect(nameIn(46, F)).toBe('B♭2');
    expect(inKey('F#7 聽起來像 F#7/B♭：三音在下面', A)).toBe('F#7 聽起來像 F#7/A♯：三音在下面'); expect(inKey('Dm7♭5', A)).toBe('Dm7♭5'); expect(inKey('A♭ 是減五度', A)).toBe('G♯ 是增四度'); expect(inKey('A♭ 是減五度', F)).toBe('A♭ 是減五度');
  });
});
