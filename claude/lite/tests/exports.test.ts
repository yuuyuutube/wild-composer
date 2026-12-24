import { describe, expect, it } from 'vitest';
import { harmonyOf } from '@core/harmony/model';
import { reconcile } from '@core/harmony/model';
import { parseWild } from '@core/storage/wmf';
import { parseWrf } from '@core/storage/wrf';
import { soundOfVoice } from '@core/storage/wrfBridge';
import { readBackup } from '@song/model/io';
import { materialize } from '@song/model/materialize';
import { songLength, validateSong } from '@song/model/song';
import * as X from '../src/export/exports';
import { coverSvg } from '../src/export/cover';
import { LIB, SCENES } from '../src/music/lib';
import { BAR } from '../src/music/theory';
import { choose, keep, newPiece, openDeck, quick, songOf, type Piece } from '../src/state/piece';

const some = SCENES.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ ...quick(s, i * 7919 + 13), title: '測試' })));
const wmf = (f: X.TextFile) => { const r = parseWild(f.text); if (!r.ok) throw new Error(r.errors.join()); return r.project!; };
const plain = (ns: Array<{ t: number; d: number; p: number }>) => ns.map((n) => `${n.t}/${n.d}/${n.p}`).sort();
const read = (text: string) => { const r = X.readLiteBackup(text); if (!r.ok) throw new Error(r.error); return r.pieces; };
const why = (text: string) => { const r = X.readLiteBackup(text); return r.ok ? 'accepted' : r.error; };
const heard = (p: Piece) => { const m = materialize(songOf(p, p.music!), { forExport: true }); return { len: m.lengthTicks, notes: m.notes.map((n) => [n.laneId, n.start, n.dur, n.pitch, n.velocity, n.gain, n.patch.name].join()).sort(), drums: m.drums.map((d) => [d.at, d.voice, d.vel, d.gain].join()), auto: m.lanes.map((l) => l.auto) }; };

describe('files for 01–05', () => {
  it('melodies are the notes of the piece, with its speed, key and sound', () => {
    for (const p of some) for (const [w, f] of [['A', X.exportMelody(p)], ['B', X.exportSecond(p)]] as const) {
      const j = wmf(f), s = X.statement(p, w), part = s.section.parts.find((x) => x.lane === s.lane)!;
      expect(j.notes.map((n) => `${n.startTick}/${n.durationTicks}/${n.pitch}`).sort()).toEqual(plain(part.notes));
      if (s.at !== null) expect(p.music![s.at].parts).toContain(part);
      expect([j.tempoBpm, j.lengthTicks, j.tracks.length, j.assistance.rootPitchClass, j.assistance.scaleIntervals]).toEqual([p.bpm, 4 * BAR, 1, p.key.root, p.key.scale]);
      expect(j.patches[0].extensions?.['claude.wild-composer']).toBeTruthy();
    }
  });
  it('the first and the second melody are different tunes', () => { for (const p of some) expect(plain(X.statement(p, 'A').section.parts[0].notes)).not.toEqual(plain(X.statement(p, 'B').section.parts[0].notes)); });
  it('harmony is eight bars of every accompaniment part, as regions 02 keeps', () => {
    for (const p of some) {
      const j = wmf(X.exportHarmony(p)), h = harmonyOf(j)!, b = X.band(p);
      expect(j.lengthTicks).toBe(8 * BAR);
      expect(j.notes.length).toBe(b.parts.reduce((m, x) => m + x.notes.length, 0));
      expect(new Set(j.tracks.map((t) => t.id))).toEqual(new Set(p.music!.flatMap((s) => s.parts.map((x) => x.lane)).filter((l) => l !== 'lead' && l !== 'second')));
      expect(h.regions.map((r) => r.start)).toEqual(b.chords.map((c) => c.start));
      expect(h.regions.reduce((m, r) => m + r.dur, 0)).toBe(8 * BAR);
      for (const t of ['chords', 'bass']) for (const half of [0, 4 * BAR]) expect(j.notes.some((n) => n.trackId === t && n.startTick >= half && n.startTick < half + 4 * BAR)).toBe(true);
      expect(reconcile(j).notes).toEqual(j.notes);
    }
  });
  it('rhythm is four full bars, every hit with its own drum sound', () => {
    for (const p of some) {
      const r = parseWrf(X.exportRhythm(p).text); if (!r.ok) throw new Error(r.errors.join());
      const of = (id: string) => soundOfVoice(r.doc.voices.find((v) => v.id === id)!);
      expect(r.doc.lengthTicks).toBe(4 * BAR); expect(r.doc.tempoBpm).toBe(p.bpm);
      expect(r.doc.hits.map((h) => `${h.tick}/${of(h.voiceId)}`).sort()).toEqual(X.groove(p).map((h) => `${Math.round(h.t)}/${h.s}`).sort());
      expect(r.doc.hits.some((h) => h.tick >= 3 * BAR)).toBe(true);
    }
  });
  it('the 04 project opens in 04’s own reader and sounds the same as the piece', () => {
    for (const p of some) {
      const r = readBackup(X.exportCollage(p).text); expect(r.errors).toEqual([]);
      expect(validateSong(r.song!)).toEqual([]); expect(songLength(r.song!)).toBe(32 * BAR); expect(r.song!.sections.length).toBe(8);
      const m = materialize(r.song!, { forExport: true }), h = heard(p);
      expect(m.notes.map((n) => [n.laneId, n.start, n.dur, n.pitch, n.velocity, n.gain, n.patch.name].join()).sort()).toEqual(h.notes);
      expect(m.drums.map((d) => [d.at, d.voice, d.vel, d.gain].join())).toEqual(h.drums);
    }
  });
  it('a piece whose material no longer exists still exports from its stored notes', () => {
    const p: Piece = { ...some[0], picks: { ...some[0].picks, comp: 'gone', melody: 'gone', form: 'gone' } };
    for (const f of [X.exportMelody, X.exportSecond, X.exportHarmony]) expect(wmf(f(p)).notes.length).toBeGreaterThan(3);
    expect(parseWrf(X.exportRhythm(p).text).ok).toBe(true); expect(X.notices(p).length).toBeGreaterThan(0);
  });
  it('an unfinished piece is refused in words', () => { for (const f of [X.exportMelody, X.exportCollage, X.exportCover]) expect(() => f(newPiece('fest', 1))).toThrow(/還沒有完成/); });
  it('says what matters: raised sevenths, swing, extra layers', () => {
    const with_ = (scene: 'bistro' | 'isekai', ok: (c: (typeof LIB)['bistro']['comp'][number]) => boolean) => { const c = LIB[scene].comp.find(ok)!; return choose({ ...quick(scene, 5) }, 'comp', c.id, 'keep'); };
    const minor = with_('bistro', (c) => c.id === 'bs-c-descend'); const full = minor.picks.rhythm ? minor : choose(minor, 'rhythm', LIB.bistro.rhythm.find((r) => r.feel === 'swing')!.id, 'keep');
    const t = X.notices(full).join('\n'); expect(t).toMatch(/^\S+ 用了升高的第七音/); expect(t).toMatch(/不要再加搖擺/); expect(t).toMatch(/合成的/);
  });
});

describe('names and cover', () => {
  it('file names are safe and follow 01–05', () => {
    const p = { ...some[0], title: '../a/b:c*?"<>|\u202e\n 夜' };
    expect(X.exportMelody(p).name).toBe('a b c 夜・主旋律.wild.json'); expect(X.exportRhythm({ ...p, title: '  ' }).name).toBe('未命名・節奏.wild-rhythm.json');
    expect([...X.exportCollage({ ...p, title: '🎷'.repeat(300) }).name].length).toBeLessThan(100); expect(X.exportCollage(p).name).toMatch(/\.collage\.json$/);
  });
  it('covers escape the title, hold no broken numbers and differ between scenes and pieces', () => {
    const all = some.map((p) => coverSvg({ ...p, title: '<b>&"夜"' }));
    for (const s of all) { expect(s).not.toMatch(/NaN|undefined|Infinity|<b>/); expect(s).toContain('&lt;b&gt;&amp;&quot;夜&quot;'); }
    expect(new Set(all).size).toBe(all.length); expect(coverSvg({ ...some[0], title: '' })).not.toContain('<text'); expect(coverSvg(some[0])).toBe(coverSvg(some[0]));
  });
});

describe('backup', () => {
  const withCards = (() => { let p = newPiece('fest', 77); const comp = LIB.fest.comp[0].id; p = choose(p, 'comp', comp); const d = openDeck(p, 'melody'); const q = choose(p, 'rhythm', LIB.fest.rhythm.find((r) => r.feel === LIB.fest.comp[0].feel)!.id); return { ...q, title: '做到一半', decks: { ...q.decks, melody: keep(q, 'melody', keep(q, 'melody', d, d.shown[0]), d.shown[2]) } }; })();
  it('returns every choice, deck, kept card and note, under a new id, any number of times', () => {
    const src = [...some.slice(0, 4), withCards], text = X.exportBackup(src).text, a = read(text), b = read(text);
    expect(a.length).toBe(5);
    a.forEach((p, i) => { expect({ ...p, id: src[i].id }).toEqual(JSON.parse(JSON.stringify(src[i]))); if (p.music) expect(heard(p)).toEqual(heard(src[i])); });
    expect(a[4].decks.melody!.kept.length).toBe(2); expect(a[4].decks.melody!.kept[0].music[0].parts.length).toBeGreaterThan(1);
    expect(new Set([...src, ...a, ...b].map((p) => p.id)).size).toBe(15);
  });
  it('a version still points at its original when both are in the file', () => {
    const one = some[0], two = { ...some[1], from: { id: one.id, title: one.title } }, [a, b] = read(X.exportBackup([one, two]).text);
    expect(b.from!.id).toBe(a.id); expect(read(X.exportBackup([two]).text)[0].from!.id).toBe(one.id);
  });
  it('drops anything it does not know instead of storing it', () => {
    const d = JSON.parse(X.exportBackup(some[0]).text); d.pieces[0].extra = '<script>'; d.pieces[0].music[0].parts[0].evil = 1; d.pieces[0].picks.constructor = 'x';
    const p = read(JSON.stringify(d))[0]; expect(JSON.stringify(p)).not.toMatch(/script|evil/); expect(Object.keys(p.picks).length).toBe(6);
  });
  it('refuses bad files in plain words and takes nothing from them', () => {
    const text = X.exportBackup([some[0], some[1]]).text;
    const spoil = (f: (d: any) => void) => { const d = JSON.parse(text); f(d); return why(JSON.stringify(d)); };
    expect(why('{"a":')).toMatch(/打不開/); expect(why('null')).toMatch(/不是 LITE/); expect(why('[]')).toMatch(/不是 LITE/); expect(why(text.slice(0, -9))).toMatch(/打不開/);
    expect(why(X.exportMelody(some[0]).text)).toMatch(/01–05/); expect(why(X.exportCollage(some[0]).text)).toMatch(/04/);
    expect(why(`{"format":"claude-lite.backup","x":"${'a'.repeat(X.MAX_BACKUP_BYTES)}"}`)).toMatch(/25 MB/);
    expect(spoil((d) => { d.version = 9; })).toMatch(/第 9 版/); expect(spoil((d) => { d.pieces = []; })).toMatch(/沒有作品/);
    const bad: Array<(d: any) => void> = [
      (d) => { d.pieces[1].schema = 3; }, (d) => { d.pieces[1].scene = 'coast'; }, (d) => { d.pieces[1].scene = 'constructor'; }, (d) => { d.pieces[1].bpm = 0; }, (d) => { d.pieces[1].music.pop(); }, (d) => { d.pieces[1].music = null; },
      (d) => { d.pieces[1].music[2].parts[0].notes[0].t = -5; }, (d) => { d.pieces[1].music[2].parts[0].notes[0].p = 'C4'; }, (d) => { d.pieces[1].music[2].parts[0].notes[0].d = 1e9; }, (d) => { d.pieces[1].music[2].parts[0].patch = 'nope'; },
      (d) => { d.pieces[1].music.find((s: any) => s.drums.length).drums[0].s = 'toString'; }, (d) => { d.pieces[1].music[2].parts[1].lane = d.pieces[1].music[2].parts[0].lane; }, (d) => { d.pieces[1].music[0].chords = []; }, (d) => { delete d.pieces[1].picks.form; },
      (d) => { d.pieces[1].id = '<img>'; }, (d) => { d.pieces[1].id = d.pieces[0].id; }, (d) => { d.pieces[1].decks.comp.kept = [{ id: 'x' }]; }, (d) => { d.pieces[1].key.scale = [0, 0, 4]; }, (d) => { d.pieces[1] = 7; },
    ];
    bad.forEach((f, i) => { const e = spoil(f); expect(e, `case ${i}`).not.toBe('accepted'); expect(e, `case ${i}`).toMatch(/[\u4e00-\u9fff]/); });
  });
});
