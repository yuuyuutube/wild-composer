import { describe, expect, it } from 'vitest';
import { newPattern } from '../src/model/pattern';
import { kitVoices } from '../src/model/kits';
import {
  breath, endingFill, feelOf, FEELS, heartSame, laidBack, onlyInRange, oneMore, rotate, rush, ROLE_SWAPS, smallVariation, swapRole, swingABit,
} from '../src/model/advanced';
import { DEFAULT_RF, keepsTiming, melodyProject, onsetsFromMusic, onsetsOf, rhythmToMelody } from '../src/model/melody';
import { Lookback } from '../src/model/lookback';
import { analyzeTaps, msToTicks } from '../src/model/latency';
import { readMyStamps, stampFromHits } from '../src/model/mystamps';
import { stampInto } from '../src/model/stamps';
import { boundary, chainPattern, slice } from '../src/model/chain';
import { crc32, zipFiles } from '../src/model/zip';
import { commitPass } from '../src/model/record';
import { padForNote, noteOnOf } from '../src/input/hardware';
import { PAD_ROLES } from '../src/model/kits';
import { parseWild } from '@core/storage/wmf';
import { patchFromTimbre, timbreById } from '@core/audio/patches';
import type { WrfRole } from '../src/contracts/wrf';
import type { Accompaniment, Pattern } from '../src/model/types';

const V = kitVoices('paper');
const id = (r: WrfRole) => V.find((v) => v.role === r)!.id;
const pat = (hits: Array<[WrfRole, number, number]>, bars = 1): Pattern => ({ ...newPattern('t', bars), hits: hits.map(([r, t, vel], i) => ({ id: `h${i}`, voiceId: id(r), tick: t, velocity: vel })) });
/** A plain rock bar: kick 1 & 3, snare 2 & 4, hats on 8ths. */
const rock = (bars = 1) => pat(Array.from({ length: bars }, (_, b) => [
  ['kick', b * 3840, 0.9], ['kick', b * 3840 + 1920, 0.85], ['snare', b * 3840 + 960, 0.8], ['snare', b * 3840 + 2880, 0.8],
  ...Array.from({ length: 8 }, (_, i) => ['closed-hat', b * 3840 + i * 480, i % 2 ? 0.4 : 0.55] as [WrfRole, number, number]),
] as Array<[WrfRole, number, number]>).flat(), bars);
const ticksOf = (p: Pattern, r: WrfRole) => p.hits.filter((h) => h.voiceId === id(r)).map((h) => h.tick).sort((a, b) => a - b);
const sig = (p: Pattern) => p.hits.map((h) => `${h.voiceId}@${h.tick}:${h.velocity}`).sort().join();

describe('§7.2 advanced candidates', () => {
  it('稍微靠後 moves only the backbeat, by a bounded amount, never past the bar', () => {
    const p = rock();
    const r = laidBack(p, V, 999);
    expect(ticksOf(r.p, 'snare')).toEqual([960 + 60, 2880 + 60]);
    expect(ticksOf(r.p, 'kick')).toEqual(ticksOf(p, 'kick'));
    expect(ticksOf(r.p, 'closed-hat')).toEqual(ticksOf(p, 'closed-hat'));
    expect(r.moved).toBe(2);
  });
  it('急著往前 moves hats earlier and never below 0 with clamp; wrap puts the first one at the end', () => {
    const p = rock();
    const c = rush(p, V, 18);
    expect(Math.min(...c.p.hits.map((h) => h.tick))).toBeGreaterThanOrEqual(0);
    expect(ticksOf(c.p, 'closed-hat')[1]).toBe(480 - 18);
    const w = rush(p, V, 18, {}, 'wrap');
    expect(ticksOf(w.p, 'closed-hat')).toContain(3840 - 18);
    expect(ticksOf(c.p, 'kick')).toEqual(ticksOf(p, 'kick'));
  });
  it('搖擺一下 picks the subdivision in use and never swings twice', () => {
    const p = rock();
    const a = swingABit(p);
    expect(a.grid).toBe(480);
    expect(sig(swingABit(a.p).p)).toBe(sig(a.p));
  });
  it('留一口氣 removes only non-backbone hits in the range', () => {
    const r = breath(rock(), V, 2880, 3840);
    expect(ticksOf(r.p, 'snare')).toContain(2880);
    expect(ticksOf(r.p, 'closed-hat').filter((t) => t >= 2880)).toEqual([]);
    expect(r.removed).toBe(2);
  });
  it('多說一句 adds an answering voice after the backbeats only where it is free', () => {
    const r = oneMore(rock(2), V);
    expect(r.voice).not.toBeNull();
    expect(r.added).toBe(5);
    const again = oneMore(r.p, V);
    expect(again.voice!.id === r.voice!.id ? again.added : 0).toBe(0);
  });
  it('心跳不變 never touches a kick', () => {
    for (const how of ['hats', 'snare', 'sparse'] as const) {
      const r = heartSame(rock(2), V, how);
      expect(ticksOf(r, 'kick')).toEqual(ticksOf(rock(2), 'kick'));
      expect(sig(r)).not.toBe(sig(rock(2)));
    }
  });
  it('交換角色 keeps every time and velocity, only the instrument changes', () => {
    const p = rock();
    const r = swapRole(p, V, 'closed-hat', 'shaker')!;
    expect(ticksOf(r.p, 'shaker')).toEqual(ticksOf(p, 'closed-hat'));
    expect(ticksOf(r.p, 'closed-hat')).toEqual([]);
    expect(r.p.hits.length).toBe(p.hits.length);
    expect(ROLE_SWAPS.length).toBeGreaterThan(3);
  });
  it('移動重心 rotates with wrap: same count, same intervals', () => {
    const p = rock();
    const r = rotate(p, 480);
    expect(r.hits.length).toBe(p.hits.length);
    expect(ticksOf(r, 'kick')).toEqual([480, 2400]);
    expect(ticksOf(rotate(r, -480), 'kick')).toEqual(ticksOf(p, 'kick'));
  });
  it('小小變奏 changes exactly one thing in the chosen bar', () => {
    const p = rock(2);
    const k = smallVariation(p, V, 1, 'kick');
    expect(k.changed).toBe(1);
    expect(ticksOf(k.p, 'kick')).toEqual([0, 1920, 3840, 3840 + 1920 + 240]);
    const o = smallVariation(p, V, 1, 'open');
    expect(ticksOf(o.p, 'open-hat')).toEqual([3840 + 3360]);
  });
  it('結尾過門 writes a rising fill and removes the hats inside it', () => {
    const r = endingFill(rock(), V, 'half');
    const fill = r.hits.filter((h) => h.tick >= 1920);
    expect(fill.some((h) => h.voiceId === id('closed-hat'))).toBe(false);
    const sn = r.hits.filter((h) => h.tick >= 1920 && h.voiceId === id('snare')).map((h) => h.velocity);
    expect(sn[sn.length - 1]).toBeGreaterThan(sn[0]);
  });
  it('locked voices are never touched by any op', () => {
    const lockedVoices = new Set([id('closed-hat'), id('snare')]);
    const p = rock();
    for (const q of [laidBack(p, V, 30, { lockedVoices }).p, rush(p, V, 18, { lockedVoices }).p, rotate(p, 240, { lockedVoices })]) {
      expect(ticksOf(q, 'closed-hat')).toEqual(ticksOf(p, 'closed-hat'));
      expect(ticksOf(q, 'snare')).toEqual(ticksOf(p, 'snare'));
    }
  });
});

describe('§8 feel candidates', () => {
  it('each feel is a different pattern made from the same source; the source is unchanged', () => {
    const p = rock(2);
    const before = sig(p);
    const sigs = FEELS.map((f) => sig(feelOf(p, V, f.id)));
    expect(new Set(sigs).size).toBe(FEELS.length);
    expect(sig(p)).toBe(before);
  });
  it('逐小節採用 keeps everything outside the bar exactly', () => {
    const p = rock(2);
    const f = onlyInRange(p, feelOf(p, V, 'minimal'), 3840, 7680);
    expect(sig({ ...f, hits: f.hits.filter((h) => h.tick < 3840) })).toBe(sig({ ...p, hits: p.hits.filter((h) => h.tick < 3840) }));
    expect(f.hits.filter((h) => h.tick >= 3840).length).toBeLessThan(p.hits.filter((h) => h.tick >= 3840).length);
  });
});

const acc = (): Accompaniment => {
  // a 1-bar C major chord (C E G) held, plus a melody line
  const wmf = {
    format: 'wild-music', version: '0.1.0', kind: 'melody', id: 'm1', title: 'm', ppq: 960, tempoBpm: 100, meter: [4, 4], lengthTicks: 3840,
    tracks: [{ id: 'chords', name: 'c', patchId: 'p', gain: 0.8 }, { id: 'lead', name: 'l', patchId: 'p', gain: 0.8 }],
    patches: [{ ...patchFromTimbre(timbreById('amber')!), id: 'p' }],
    notes: [
      ...[60, 64, 67].map((pitch, i) => ({ id: `c${i}`, trackId: 'chords', startTick: 0, durationTicks: 3840, pitch, velocity: 0.6 })),
      ...[0, 480, 1440, 1450, 2880].map((t, i) => ({ id: `l${i}`, trackId: 'lead', startTick: t, durationTicks: 300, pitch: 72, velocity: 0.7 })),
    ],
    assistance: { mode: 'greenhouse', pitchSnap: 'scale', timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 5, 7, 9, 11] },
  } as unknown as Accompaniment['wmf'];
  return { title: 'm', source: { tool: 'file' }, wmf, gain: 0.8, groove: null };
};

describe('§9 RHYTHM FIRST', () => {
  const p = pat([['woodblock', 0, 0.8], ['woodblock', 700, 0.6], ['snare', 710, 0.9], ['woodblock', 1923, 0.7], ['woodblock', 2880, 0.5]]);
  it('simultaneous hits (< 30 ticks) merge into one onset (earliest time, loudest); off-grid times are kept', () => {
    const o = onsetsOf(p, null);
    expect(o.map((x) => x.tick)).toEqual([0, 700, 1923, 2880]);
    expect(o[1].vel).toBe(0.9);
    expect(onsetsOf(p, [id('woodblock')]).length).toBe(4);
  });
  it('同一個音: one pitch; durations run to the next onset (gate), last one to the end', () => {
    const r = rhythmToMelody(p, null, { ...DEFAULT_RF });
    expect(new Set(r.notes.map((n) => n.pitch)).size).toBe(1);
    expect(keepsTiming(r.notes, r.onsets)).toBe(true);
    expect(r.notes[0].dur).toBeLessThanOrEqual(700);
    expect(r.notes[0].dur).toBeGreaterThan(600);
    expect(r.notes[3].dur).toBeLessThanOrEqual(3840 - 2880);
    const short = rhythmToMelody(p, null, { ...DEFAULT_RF, gate: 'short' });
    expect(short.notes.every((n) => n.dur <= 240)).toBe(true);
  });
  it('三個音 uses at most three pitches; 跟著和聲 picks chord tones of the music sounding there', () => {
    const t = rhythmToMelody(p, null, { ...DEFAULT_RF, path: 'three' });
    expect(new Set(t.notes.map((n) => n.pitch)).size).toBeLessThanOrEqual(3);
    const c = rhythmToMelody(p, acc(), { ...DEFAULT_RF, path: 'chord' });
    expect(c.notes.every((n) => [0, 4, 7].includes(n.pitch % 12))).toBe(true);
  });
  it('edits: step up, same as before, tie into the previous note, rest', () => {
    const o = onsetsOf(p, null);
    const r = rhythmToMelody(p, null, { ...DEFAULT_RF, edits: { [o[1].id]: { step: 2 }, [o[2].id]: { tie: true }, [o[3].id]: { rest: true } } });
    expect(r.notes.length).toBe(2);
    expect(r.notes[1].pitch).toBeGreaterThan(r.notes[0].pitch);
    expect(r.notes[1].dur).toBeGreaterThan(1923 - 700); // ran through the tied onset
    expect(r.notes[1].dur).toBeLessThanOrEqual(2880 - 700); // and stopped at the rest
  });
  it('the result is a valid WMF v0.1 work: the music kept exactly, one new melody track, the rhythm untouched', () => {
    const before = JSON.stringify(p);
    const a = acc();
    const r = rhythmToMelody(p, a, { ...DEFAULT_RF, path: 'chord' });
    const w = melodyProject(r.notes, p, a, '節奏長出來的旋律', 100, r.key);
    const v = parseWild(JSON.stringify(w));
    expect(v.errors ?? []).toEqual([]);
    expect(v.ok).toBe(true);
    expect(w.notes.filter((n) => n.trackId === 'chords').length).toBe(3);
    expect(w.tracks.length).toBe(3);
    expect(w.notes.filter((n) => n.trackId === 'rhythm-first').map((n) => n.startTick)).toEqual(r.notes.map((n) => n.tick));
    expect(JSON.stringify(p)).toBe(before);
  });
  it('the other way: a melody\'s onsets become a rhythm (harmony tracks skipped, close onsets merged)', () => {
    const on = onsetsFromMusic(acc(), id('woodblock'), 3840);
    expect(on.map((x) => x.tick)).toEqual([0, 480, 1440, 2880]);
  });
});

describe('§4.2 lookback and latency', () => {
  it('captures the last N whole bars, in loop phase, folding passes of a short pattern without doubling', () => {
    const lb = new Lookback();
    const k = id('kick');
    // bars 0–3 played (lin ticks), a 1-bar pattern: presses at beat 1 of bars 0..3 and an off-beat in bar 3
    for (const b of [0, 1, 2, 3]) lb.push({ voiceId: k, lin: b * 3840 + 5, velocity: 0.5 + b * 0.1 });
    lb.push({ voiceId: id('snare'), lin: 3 * 3840 + 978, velocity: 0.7 });
    const two = lb.capture(3 * 3840 + 2000, 2, 3840);
    expect(two.map((h) => h.tick)).toEqual([5, 978]);
    expect(two[0].velocity).toBe(0.8); // the louder of bars 2 and 3
    expect(Lookback.window(3 * 3840 + 2000, 2)).toEqual([2 * 3840, 4 * 3840]);
    const four = lb.capture(3 * 3840 + 2000, 4, 4 * 3840);
    expect(four.filter((h) => h.voiceId === k).map((h) => h.tick)).toEqual([5, 3845, 7685, 11525]);
  });
  it('the buffer forgets presses older than 8 bars', () => {
    const lb = new Lookback();
    for (let b = 0; b < 12; b++) lb.push({ voiceId: id('kick'), lin: b * 3840, velocity: 0.5 });
    expect(lb.all.length).toBeLessThanOrEqual(9);
  });
  it('latency: median offset of the taps that belong to a click; too few or too scattered is refused', () => {
    const beat = 0.6;
    const clicks = Array.from({ length: 12 }, (_, i) => 1 + i * beat);
    const taps = clicks.slice(2).map((c, i) => c + 0.042 + (i % 2 ? 0.004 : -0.004));
    const c = analyzeTaps(clicks, taps, beat);
    expect(c.ok).toBe(true);
    expect(Math.abs(c.offsetMs - 42)).toBeLessThanOrEqual(4);
    expect(analyzeTaps(clicks, taps.slice(0, 2), beat).ok).toBe(false);
    const wild = clicks.slice(2).map((x, i) => x + (i % 2 ? 0.2 : -0.15));
    expect(analyzeTaps(clicks, wild, beat).ok).toBe(false);
    expect(msToTicks(50, 120)).toBe(96);
  });
  it('a compensated take keeps both: the hit at the compensated time, the take as played', () => {
    const p = newPattern('t', 1);
    const lat = msToTicks(50, 120);
    const { p: q, take } = commitPass(p, { key: '0:0', index: 1, voiceIds: [id('kick')], hits: [{ id: 'a', voiceId: id('kick'), tick: 1000 - lat, velocity: 0.8 }] }, '第 1 次', null, lat);
    expect(q.hits[0].tick).toBe(1000 - lat);
    expect(q.hits[0].raw).toBe(1000 - lat);
    expect(take.raw[0].tick).toBe(1000);
    expect(take.latencyTicks).toBe(lat);
  });
});

describe('private stamps, chain, hardware, zip', () => {
  it('a selection becomes a role-based stamp that stamps into another kit', () => {
    const p = rock();
    const st = stampFromHits(p.hits.filter((h) => h.tick >= 1920), V, '後半', { kind: 'mine', from: 'selection', work: 'w', pattern: 'p', at: 1 })!;
    expect(st.lengthTicks).toBe(1920);
    expect(st.hits[0].tick).toBe(0);
    const V2 = kitVoices('earth');
    const r = stampInto(newPattern('x', 1), V2, st, 0, 'overlay');
    expect(r.p.hits.length).toBe(st.hits.filter((h) => V2.some((v) => v.role === h.role)).length);
    expect(readMyStamps([st, { junk: 1 }, null]).length).toBe(1);
  });
  it('a chain never doubles or drops a hit; the boundary is the last bar of one and the first of the next', () => {
    const a = rock(1), b = rock(2);
    const c = chainPattern([a, a, b]);
    expect(c.hits.length).toBe(a.hits.length * 2 + b.hits.length);
    expect(new Set(c.hits.map((h) => h.id)).size).toBe(c.hits.length);
    expect(c.lengthTicks).toBe(4 * 3840);
    expect(boundary([a, a, b], 1)).toEqual([3840, 3 * 3840]);
    expect(slice(c, 3840, 3 * 3840).hits.length).toBe(a.hits.length + b.hits.length / 2);
  });
  it('MIDI: GM notes reach the right pads, learned notes win, note-off is ignored', () => {
    expect(padForNote(36, PAD_ROLES, {})).toBe(PAD_ROLES.indexOf('kick'));
    expect(padForNote(40, PAD_ROLES, {})).toBe(PAD_ROLES.indexOf('snare'));
    expect(padForNote(36, PAD_ROLES, { 36: 5 })).toBe(5);
    expect(padForNote(1, PAD_ROLES, {})).toBeNull();
    expect(noteOnOf([0x99, 38, 100])).toEqual({ note: 38, velocity: 100 / 127 });
    expect(noteOnOf([0x89, 38, 0])).toBeNull();
    expect(noteOnOf([0x99, 38, 0])).toBeNull();
  });
  it('zip: a stored archive with correct CRCs', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const z = zipFiles([{ name: 'a.txt', data: new TextEncoder().encode('hi') }]);
    expect(new DataView(z.buffer).getUint32(0, true)).toBe(0x04034b50);
    expect(new DataView(z.buffer).getUint32(z.length - 22, true)).toBe(0x06054b50);
  });
});
