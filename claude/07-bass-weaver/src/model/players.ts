/**
 * BASS PERSONALITIES. A player is only numbers (WILD PLAYER v0.1, kit/src/profile.ts); `perform` turns any such numbers into bass lines
 * for any song. There is no code per player: change a number and the playing changes. 08 and ANOTHER CHILDHOOD call the same function.
 *
 *   1 listen   which bars are busy, where the melody rests, how the drums step, where chords change
 *   2 plan     how much to say in each bar (density, arc, silence), one rhythm word that comes back (repeat), a way with the drums (lock)
 *   3 pitch    the first bar becomes a motif; later bars want the same shape on their own chord, as strongly as the player repeats
 *   4 touch    articulation, loudness, length and lean
 */
import { BAR, BEAT, mod, weight } from '@kit/theory';
import type { LockMode, Profile } from '@kit/profile';
import type { Art, Note } from '@kit/types';
import { bars, beats, clamp, clock, commit, compose, distinct, E8, feet, gaps, harmFor, hash, inRange, lerp, LOWEST, melAt, pulse, release, S16, take, taste, tune, unclock, type Slot, type Taste } from './core';
import { kit, turns } from './lock';
import { degTo, nameOf, type Deg } from './motif';
import type { Ask, Take } from './types';

type P = Omit<Profile, 'format' | 'version' | 'seats' | 'seed'> & { seed?: number };
const player = (p: P): Profile => ({ format: 'wild-player', version: '0.1.0', seats: ['bass'], seed: 1, ...p });
const MOTIF = { imitate: 0.2, vary: 0.3, extend: 0.2, contrast: 0.2, own: 0.5 };

export const BASSISTS: Profile[] = [
  player({ id: 'bass-guardian', name: '沉默的守護者', about: '一個和弦幾個音就夠，根音站穩，從不搶話。', sounds: ['snd-finger-bass', 'snd-synth-bass'], range: [28, 47], home: [29, 41], styles: ['pop', 'soul', 'gospel'], density: [1, 2.6], silence: 0.6, seed: 11,
    rhythm: { words: [[0], [0, 2], [0, 2.5], [0, 3]], sync: 0.1, repeat: 0.85, hold: 0.96, lean: 6, lock: { floating: 0.7, anchor: 0.5, together: 0.3 } }, harmony: { root: 0.95, chord: 0.45, scale: 0.25, chromatic: 0, color: 0 }, line: { step: 0.5, leap: 0.2, repeat: 0.7, octave: 0.05, drift: -0.1 },
    motif: { ...MOTIF, own: 0.1 }, reply: { likes: { rest: 1 }, wait: [2, 4], overlap: 0, initiative: 0 }, relation: { support: 1, accompany: 0.6 }, art: { legato: 0.3 }, dyn: { lo: 0.62, hi: 0.8, accent: 0.3 }, arc: 'steady', variation: 0.15 }),
  player({ id: 'bass-dancefloor', name: '舞池的靈魂', about: '短音、八度跟切分，永遠讓大鼓有伴。', sounds: ['snd-slap-bass', 'snd-finger-bass'], range: [28, 53], home: [29, 51], styles: ['funk', 'disco', 'citypop'], density: [5, 9], silence: 0.15, seed: 22,
    rhythm: { words: [[0, 0.75, 1.5, 2.5, 3.5], [0, 0.5, 1.5, 2.25, 2.75, 3.5], [0, 0.75, 1.75, 2.5, 3.25], [0, 1.5, 1.75, 2.5, 3, 3.5], [0, 0.5, 1.5, 2, 2.5, 3.5]], sync: 0.8, repeat: 0.8, hold: 0.55, lean: 0, lock: { together: 0.8, syncopation: 0.6, conversation: 0.3 } }, harmony: { root: 0.95, chord: 0.65, scale: 0.25, chromatic: 0.35, color: 0.2 }, line: { step: 0.3, leap: 0.6, repeat: 0.6, octave: 0.95, drift: 0 },
    motif: MOTIF, reply: { likes: { rhythm: 1 }, wait: [0, 1], overlap: 0.6, initiative: 0.5 }, relation: { interlock: 1 }, art: { ghost: 0.55, staccato: 0.5, accent: 0.35, slap: 0.3 }, dyn: { lo: 0.55, hi: 0.95, accent: 0.7 }, arc: 'breathe', variation: 0.45 }),
  player({ id: 'bass-traveler', name: '散步的旅人', about: '一拍一步，總知道下一個和弦在哪個方向。', sounds: ['snd-upright', 'snd-finger-bass'], range: [28, 53], home: [30, 48], styles: ['jazz', 'soul', 'bossa'], density: [4, 4.6], silence: 0.1, seed: 33,
    rhythm: { words: [[0, 1, 2, 3]], sync: 0, repeat: 0.15, hold: 0.94, lean: -4, lock: { anchor: 1 } }, harmony: { root: 0.25, chord: 0.7, scale: 0.9, chromatic: 0.5, color: 0.2 }, line: { step: 0.95, leap: 0.25, repeat: 0, octave: 0.1, drift: 0 },
    motif: { ...MOTIF, own: 0.1 }, reply: { likes: { continue: 1 }, wait: [0, 0], overlap: 1, initiative: 0.3 }, relation: { support: 0.8 }, art: { ghost: 0.12 }, dyn: { lo: 0.64, hi: 0.8, accent: 0.15 }, arc: 'steady', variation: 0.6 }),
  player({ id: 'bass-romantic', name: '浪漫主義者', about: '把低音當歌來唱，句子長，會等旋律換氣才往上。', sounds: ['snd-fretless', 'snd-finger-bass'], range: [31, 60], home: [37, 53], styles: ['soul', 'jpop', 'classical'], density: [2, 5], silence: 0.35, seed: 44,
    rhythm: { words: [[0, 1.5, 2, 3], [0, 2, 3], [0, 1, 1.5, 2.5], [0, 2.5, 3, 3.5], [0, 1.5]], sync: 0.35, repeat: 0.25, hold: 0.99, lean: 14, lock: { floating: 0.6, independent: 0.5 } }, harmony: { root: 0.25, chord: 0.85, scale: 0.9, chromatic: 0.05, color: 0.3 }, line: { step: 0.95, leap: 0.45, repeat: 0.05, octave: 0.05, drift: 0.05 },
    motif: { ...MOTIF, vary: 0.6 }, reply: { likes: { complement: 1, continue: 0.5 }, wait: [0, 1], overlap: 0.15, initiative: 0.7 }, relation: { answer: 0.9, complete: 0.6 }, art: { legato: 0.7, slide: 0.5 }, dyn: { lo: 0.55, hi: 0.86, accent: 0.2 }, arc: 'breathe', variation: 0.6 }),
  player({ id: 'bass-mechanic', name: '精密機械師', about: '同樣的八分音符，同樣的長短，一格都不偏。', sounds: ['snd-synth-bass', 'snd-muted-bass'], range: [28, 45], home: [28, 41], styles: ['electronic', 'rock', 'house'], density: [6, 8], silence: 0, seed: 55,
    rhythm: { words: [[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 0.5, 1, 1.5, 2, 2.5, 3], [0, 0.5, 1.5, 2, 2.5, 3.5]], sync: 0.4, repeat: 1, hold: 0.5, lean: 0, lock: { anchor: 1 } }, harmony: { root: 0.95, chord: 0.5, scale: 0.1, chromatic: 0, color: 0 }, line: { step: 0.2, leap: 0.2, repeat: 1, octave: 0.2, drift: 0 },
    motif: { ...MOTIF, vary: 0 }, reply: { likes: { restate: 1 }, wait: [0, 0], overlap: 1, initiative: 0 }, relation: { support: 1 }, art: { mute: 0.45, accent: 0.25 }, dyn: { lo: 0.66, hi: 0.84, accent: 0.6 }, arc: 'steady', variation: 0.08 }),
  player({ id: 'bass-trickster', name: '淘氣的冒險家', about: '會突然停下來，再從你沒想到的高度跳回來。', sounds: ['snd-slap-bass', 'snd-rubber'], range: [28, 58], home: [30, 51], styles: ['funk', 'neosoul', 'experimental'], density: [2, 8], silence: 0.45, seed: 66,
    rhythm: { words: [[0, 0.75, 2.75], [0.5, 1.5, 2, 3.75], [0, 1.25, 1.75, 3], [0, 0.25, 2.5, 3.5], [1.5, 1.75, 2.5, 3.25]], sync: 0.9, repeat: 0.3, hold: 0.45, lean: 0, lock: { conversation: 0.9, syncopation: 0.5 } }, harmony: { root: 0.45, chord: 0.8, scale: 0.5, chromatic: 0.45, color: 0.5 }, line: { step: 0.25, leap: 0.95, repeat: 0.1, octave: 0.8, drift: 0.1 },
    motif: { ...MOTIF, contrast: 0.8 }, reply: { likes: { contrast: 1, invert: 0.6 }, wait: [0, 0.5], overlap: 0.4, initiative: 0.9 }, relation: { chase: 0.6, answer: 0.7 }, art: { fall: 0.4, slap: 0.35, staccato: 0.4, ghost: 0.35, slide: 0.25 }, dyn: { lo: 0.45, hi: 1, accent: 0.8 }, arc: 'surprise', variation: 0.9 }),
  player({ id: 'bass-creature', name: '電子生物', about: '一小句反覆爬行，滑音黏在一起，半音也是它的路。', sounds: ['snd-acid', 'snd-sub'], range: [28, 52], home: [28, 43], styles: ['electronic', 'house', 'hiphop'], density: [5, 9], silence: 0.1, seed: 77,
    rhythm: { words: [[0, 0.75, 1, 1.75, 2.5, 3.25], [0, 0.5, 0.75, 1.5, 2.25, 2.5, 3.25, 3.5], [0, 0.25, 1, 1.5, 2.25, 3, 3.75]], sync: 0.7, repeat: 0.95, hold: 0.8, lean: 0, lock: { independent: 1, syncopation: 0.4 } }, harmony: { root: 0.75, chord: 0.5, scale: 0.45, chromatic: 0.85, color: 0.1 }, line: { step: 0.75, leap: 0.3, repeat: 0.45, octave: 0.75, drift: 0 },
    motif: { ...MOTIF, own: 1 }, reply: { likes: { restate: 1, vary: 0.5 }, wait: [0, 0], overlap: 1, initiative: 0.4 }, relation: { interlock: 0.6, distance: 0.5 }, art: { slide: 0.6, staccato: 0.35, accent: 0.4 }, dyn: { lo: 0.5, hi: 0.95, accent: 0.5 }, arc: 'build', variation: 0.3 }),
  player({ id: 'bass-minimalist', name: '極簡主義者', about: '兩小節也許只有一個很低的音，其他時間都在聽。', sounds: ['snd-sub', 'snd-upright'], range: [28, 41], home: [28, 38], styles: ['ambient', 'hiphop', 'experimental'], density: [0.4, 1.2], silence: 0.95, seed: 88,
    rhythm: { words: [[0], [0.5], [1.5]], sync: 0.4, repeat: 0.5, hold: 0.8, lean: 20, lock: { floating: 1 } }, harmony: { root: 1, chord: 0.3, scale: 0, chromatic: 0, color: 0.3 }, line: { step: 0.4, leap: 0.3, repeat: 0.6, octave: 0, drift: -0.2 },
    motif: { ...MOTIF, own: 0.1 }, reply: { likes: { rest: 1, suspend: 0.4 }, wait: [2, 6], overlap: 0, initiative: 0 }, relation: { silence: 1, support: 0.4 }, art: { fall: 0.1 }, dyn: { lo: 0.68, hi: 0.86, accent: 0.2 }, arc: 'steady', variation: 0.4 }),
  player({ id: 'bass-storyteller', name: '巷口的說書人', about: '重音先立住，再用切分跟半音把每個和弦串成一段話，越講越起勁。', sounds: ['snd-finger-bass', 'snd-muted-bass'], range: [28, 52], home: [30, 47], styles: ['soul', 'rnb', 'gospel'], density: [4, 7.5], silence: 0.2, seed: 99,
    rhythm: { words: [[0, 1.5, 2, 2.5, 3.5], [0, 0.5, 1.5, 2.5, 3], [0, 1, 1.5, 2.5, 3.5], [0, 1.5, 2, 3, 3.5], [0, 0.75, 1.5, 2, 3, 3.5]], sync: 0.55, repeat: 0.45, hold: 0.8, lean: 10, lock: { together: 0.6, syncopation: 0.7 } }, harmony: { root: 0.45, chord: 0.8, scale: 0.65, chromatic: 0.75, color: 0.25 }, line: { step: 0.65, leap: 0.6, repeat: 0.3, octave: 0.25, drift: 0 },
    motif: { ...MOTIF, vary: 0.6 }, reply: { likes: { complement: 1, vary: 0.5 }, wait: [0, 1], overlap: 0.3, initiative: 0.6 }, relation: { answer: 0.7, support: 0.5 }, art: { ghost: 0.3, legato: 0.2, slide: 0.15, accent: 0.2 }, dyn: { lo: 0.58, hi: 0.92, accent: 0.45 }, arc: 'build', variation: 0.55 }),
  player({ id: 'bass-shade', name: '樹蔭下的人', about: '第一拍常常不彈，低低的一句落得有點晚，後面全是空氣。', sounds: ['snd-sub', 'snd-muted-bass'], range: [28, 45], home: [28, 41], styles: ['reggae', 'hiphop', 'neosoul'], density: [2.5, 4.5], silence: 0.5, seed: 110,
    rhythm: { words: [[1, 1.5, 2, 3], [1.5, 2, 2.5], [1, 2, 2.5, 3.5], [0.5, 1, 2, 2.5]], sync: 0.45, repeat: 0.75, hold: 0.75, lean: 34, lock: { conversation: 0.5, independent: 0.7 } }, harmony: { root: 0.7, chord: 0.9, scale: 0.35, chromatic: 0, color: 0.1 }, line: { step: 0.35, leap: 0.65, repeat: 0.55, octave: 0.15, drift: -0.1 },
    motif: { ...MOTIF, own: 0.8 }, reply: { likes: { complement: 0.6, rest: 0.6 }, wait: [1, 2], overlap: 0.1, initiative: 0.3 }, relation: { distance: 0.6, support: 0.5 }, art: { mute: 0.2, legato: 0.15 }, dyn: { lo: 0.7, hi: 0.92, accent: 0.2 }, arc: 'steady', variation: 0.35 }),
  player({ id: 'bass-architect', name: '樓梯上的建築師', about: '挑和弦裡最順的音當底，讓低音像樓梯一樣往旋律的反方向走。', sounds: ['snd-pizz', 'snd-upright'], range: [28, 55], home: [31, 50], styles: ['classical', 'pop', 'jpop'], density: [2, 3.2], silence: 0.2, seed: 121,
    rhythm: { words: [[0, 2], [0, 2, 3], [0, 1, 2]], sync: 0, repeat: 0.2, hold: 0.95, lean: 0, lock: { anchor: 0.8, floating: 0.4 } }, harmony: { root: 0.05, chord: 0.95, scale: 0.9, chromatic: 0.1, color: 0.1 }, line: { step: 1, leap: 0.1, repeat: 0, octave: 0.05, drift: -0.25 },
    motif: { ...MOTIF, own: 0.2 }, reply: { likes: { invert: 1, complement: 0.6 }, wait: [0, 0], overlap: 0.8, initiative: 0.4 }, relation: { contrast: 1, support: 0.5 }, art: { legato: 0.35 }, dyn: { lo: 0.6, hi: 0.82, accent: 0.25 }, arc: 'breathe', variation: 0.45 }),
];
export const bassistById = (id: string): Profile | undefined => BASSISTS.find((p) => p.id === id);

/** What the player hears in one bar. */
interface Heard { b: number; /** 0…1 how much the melody says. */ busy: number; rests: Array<{ a: number; b: number }>; K: number[]; S: number[]; leans: Map<number, number>; T: number[]; /** 0…1 how full this bar should be. */ level: number; end: boolean }
function listen(p: Profile, a: Ask, shift: number): Heard[] {
  const { ground: g } = a, total = Math.max(1, g.len / BAR), bs = bars(a.range);
  return bs.map((b, i) => {
    const mel = (g.melody?.notes ?? []).filter((n) => n.t < (b + 1) * BAR && n.t + n.d > b * BAR), { K, S } = kit(a, b), q = mod(b, 4), x = total > 1 ? b / (total - 1) : 0.5, near = bs.length > 2 ? i / (bs.length - 1) : x, lv = p.arc === 'build' ? 0.15 + 0.6 * x + 0.2 * near : p.arc === 'breathe' ? [0.35, 0.55, 0.8, 0.35][q] : p.arc === 'surprise' ? [0.35, 0.75, 0.1, 0.95][mod(b + p.seed, 4)] : 0.45;
    return { b, busy: clamp(mel.filter((n) => n.t >= b * BAR).length / 6, 0, 1), rests: g.melody ? gaps(g.melody, b * BAR, (b + 1) * BAR, BEAT) : [], K: K.map((k) => k.t), S: S.map((s) => s.t), leans: new Map(K.map((k) => [k.t, k.lean ?? 0])), T: turns(a, b), level: clamp(lv + shift, 0, 1), end: q === 3 || (i === bs.length - 1 && bs.length > 1) };
  });
}
const pickMode = (p: Profile, k: number): LockMode => { const xs = (Object.entries(p.rhythm.lock) as Array<[LockMode, number]>).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]); return xs.length ? xs[xs.length > 1 && k > 0 && p.variation > 0.1 ? k % xs.length : 0][0] : 'anchor'; };
/** A rhythm word in the song's own pulse: sixteenths become eighths when the song swings or runs too fast for them. */
const speakable = (w: number[], fine: boolean) => [...new Set(w.map((x) => (fine ? x : Math.floor(x * 2) / 2)))].sort((x, y) => x - y);

/** Someone who mostly listens does not fill bars, they choose moments: a downbeat every second bar, fewer when calmer, every bar when fuller. */
const listens = (p: Profile) => p.density[1] < 1.6 && p.silence > 0.9;
function moments(p: Profile, hs: Heard[], shift: number, other: boolean): number[][] {
  const per = shift <= -0.5 ? 8 : shift < 0 ? 4 : shift < 0.3 ? 2 : 1, starts = [...new Set(p.rhythm.words.map((w) => w[0]).filter((x) => x !== undefined))].sort((x, y) => weight(y * BEAT) - weight(x * BEAT) || x - y), x = (other ? starts[1] : undefined) ?? starts[0] ?? 0;
  const some = hs.some((h) => mod(h.b, per) === 0); return hs.map((h, i) => (some ? mod(h.b, per) === 0 : i === 0) ? [x, ...(shift >= 0.5 ? h.T.map((t) => (t - h.b * BAR) / BEAT).filter((t) => t > x + 0.5 && t < 4) : [])] : []);
}

function words(p: Profile, a: Ask, hs: Heard[], mode: LockMode, seed: number): number[][] {
  const g = a.ground, fine = g.feel === 'straight' && g.bpm <= 126, vocab = p.rhythm.words.map((w) => speakable(w, fine)), on = (xs: number[], t: number) => xs.some((x) => Math.abs(x - t) < S16 * 0.6);
  const want = (h: Heard) => lerp(p.density[0], p.density[1], h.level) * (1 - 0.4 * h.busy * (1 - p.reply.overlap)) * (g.bpm > 150 ? 0.85 : 1);
  const score = (w: number[], h: Heard, salt: number) => {
    const o = h.b * BAR, ts = w.map((x) => o + x * BEAT), n = Math.max(1, w.length), kick = ts.filter((t) => on(h.K, t)).length / n, hit = ts.filter((t) => on(h.K, t) || on(h.S, t)).length / n, off = w.filter((x) => x % 1 !== 0).length / n;
    const lock = mode === 'together' ? 1 - kick : mode === 'conversation' ? hit : mode === 'syncopation' ? 1 - off : mode === 'anchor' ? off * 0.6 : mode === 'floating' ? n / 4 : 0.3;
    return Math.abs(n - want(h)) * 0.45 + lock * 1.4 + Math.abs(off - p.rhythm.sync) * 0.9 + hash(seed, salt, w.length * 31 + Math.round(w.reduce((x, y) => x * 3 + y * 4, 1))) * 1.8 * p.variation;
  };
  const best = (h: Heard, salt: number, not?: number[]) => [...vocab].sort((x, y) => score(x, h, salt) - score(y, h, salt)).find((w) => vocab.length < 2 || w !== not)!;
  let A = vocab[0], B = vocab[0]; const kindOf = p.rhythm.repeat >= 0.7 ? 'AAAA' : p.rhythm.repeat >= 0.4 ? 'ABAB' : 'free';
  return hs.map((h, i) => {
    // a phrase chooses its word once; that is what makes it a groove and not a row of bars
    if (i === 0 || (mod(h.b, 4) === 0 && (p.rhythm.repeat < 0.9 || p.arc === 'build') && i % 8 === 0)) { const mid = { ...h, level: hs.slice(i, i + 4).reduce((n, x) => n + x.level, 0) / Math.min(4, hs.length - i) }; A = best(mid, 1 + i); B = best(mid, 2 + i, A); }
    const w = kindOf === 'AAAA' ? A : kindOf === 'ABAB' ? (mod(h.b, 2) ? B : A) : best(h, 40 + h.b); return shape(p, h, w, want(h), mode, fine, seed);
  });
}
/** One bar: the word, bent by the chords, the kick, the melody and how much there is to say. Beats inside the bar. */
function shape(p: Profile, h: Heard, word: number[], want: number, mode: LockMode, fine: boolean, seed: number): number[] {
  const o = h.b * BAR, grid0 = fine ? 0.25 : 0.5; let w = [...word]; const has = (x: number, d = 0.2) => w.some((y) => Math.abs(y - x) < d), calm = p.density[1] < 1.6;
  // a new chord wants to be named: on time or just before
  for (const t of h.T) { const x = (t - o) / BEAT; if (x > 0 && !has(x, 0.3) && !w.some((y) => x - y > 0 && x - y <= 0.5) && !(calm && x > 0)) { const near = w.find((y) => y > x && y - x <= (p.silence > 0.4 ? 1 : 0.5)); if (near === undefined) w.push(x); } }
  // an answer-minded player waits for the melody to stop
  const eager = Math.max(p.relation.answer ?? 0, p.relation.complete ?? 0, p.relation.chase ?? 0) * p.reply.initiative;
  if (h.busy > 0.5 && p.reply.overlap < 0.5) w = w.filter((x) => weight(x * BEAT) >= 2 || h.T.some((t) => Math.abs((t - o) / BEAT - x) < 0.1) || hash(seed, h.b, Math.round(x * 4)) > p.silence * h.busy);
  if (eager > 0.35) for (const r of h.rests) { const s = Math.ceil(((r.a - o) / BEAT + p.reply.wait[0] * 0.5) / 0.5) * 0.5, n = Math.round(1 + eager * 2); for (let k = 0; k < n; k++) { const x = s + k * 0.5; if (x < 4 && x * BEAT + o < r.b - 60 && !has(x)) w.push(x); } }
  // a full bar at the end of a phrase leads on; a quiet player leaves the space open instead
  if (h.end && !calm) { if (p.silence >= 0.45 && p.arc !== 'surprise') w = w.filter((x) => x < 3); else if (p.arc !== 'steady' || p.density[1] > 7) { const n = Math.round(p.variation * 2 + h.level * 1.6); for (let k = 0; k < n; k++) { const x = 3.5 - k * (fine && p.density[1] > 7 ? 0.25 : 0.5); if (x >= 2.5 && !has(x)) w.push(x); } } }
  const rank = (x: number) => weight(x * BEAT) * 2 + (h.K.some((k) => Math.abs(k - o - x * BEAT) < 60) ? 1.5 * (p.rhythm.lock.together ?? 0) + 0.4 : 0) + (h.T.some((t) => Math.abs((t - o) / BEAT - x) < 0.1) ? 6 : 0) + (word.includes(x) ? 1.2 : 0) + hash(seed, 7, Math.round(x * 4)) * 0.4;
  const max = Math.max(1, Math.round(want + 1.4)); while (w.length > max) w.splice(w.indexOf([...w].sort((x, y) => rank(x) - rank(y))[0]), 1);
  // more to say than the word holds: first the kicks it missed, then the places this player likes
  if (w.length < want - 1.6) { const spots = [...(mode === 'together' ? h.K.map((k) => (k - o) / BEAT) : []), ...[...Array(4 / grid0).keys()].map((k) => k * grid0).filter((x) => (x % 1 !== 0) === (p.rhythm.sync > 0.5)), 2, 3, 1]; for (const x of spots) if (w.length < want - 1 && !has(x) && x < 4) w.push(x); }
  return [...new Set(w)].sort((x, y) => x - y);
}

function once(p: Profile, a: Ask, k: number, shift: number): Note[] {
  const g = a.ground, hs = listen(p, a, shift), seed = Math.round(p.seed * 7919 + a.seed * 131 + k * 17), mode = pickMode(p, k), ws = listens(p) ? moments(p, hs, shift, k % 6 === 3) : words(p, a, hs, mode, seed), end = Math.min(a.range.b, g.len), { snare } = beats(g.drums);
  const home: [number, number] = [p.home[0], p.home[1]], range: [number, number] = [Math.max(p.range[0], LOWEST - 5), p.range[1]], ft = feet(g, [home[0], (home[0] + home[1]) / 2 + 2], range);
  // ── rhythm → slots ──
  const raw = hs.flatMap((h, i) => ws[i].map((x) => { const t = h.b * BAR + x * BEAT, lean = [...h.leans].find(([q]) => Math.abs(q - t) < 60)?.[1]; return { t, bar: i, x, lean }; })).filter((s) => clock(s.t, g.feel) >= a.range.a - 1 && clock(s.t, g.feel) < end);
  const slots: Slot[] = raw.map((s, i) => {
    const gap = (raw[i + 1]?.t ?? end) - s.t, w = weight(s.t), h = harmFor(g, clock(s.t, g.feel), gap), stay = Math.max(S16, Math.min(gap * p.rhythm.hold, h.end - s.t > E8 ? h.end - s.t : gap)); let d = p.rhythm.hold < 0.7 ? Math.min(stay, w >= 2 ? BEAT * 0.9 : E8 * 0.8) : Math.min(stay, p.silence > 0.9 ? BAR * 1.6 : 2 * BAR);
    if (p.rhythm.hold < 0.7) { const sn = snare.find((q) => q > s.t + S16 && q < s.t + d); if (sn) d = sn - s.t - 20; }
    return { t: s.t, d, v: 0.7, ...(s.lean !== undefined && (p.rhythm.lock.together ?? 0) > 0 ? { lean: s.lean } : {}) };
  });
  // ── pitch ──
  const w: Taste = taste({ root: p.harmony.root, chord: p.harmony.chord, scale: p.harmony.scale, chromatic: p.harmony.chromatic, color: p.harmony.color, step: p.line.step, leap: p.line.leap, repeat: p.line.repeat, octave: p.line.octave, drift: p.line.drift, lead: clamp(0.15 + 0.7 * p.line.step + 0.5 * p.harmony.chromatic, 0, 1.4), invert: clamp(1 - p.harmony.root * 2.2, 0, 0.92), home, range });
  const against = (p.relation.contrast ?? 0) - (p.relation.together ?? 0), max = p.limits?.maxLeap ?? 24;
  const relate = (i: number, q: number, x: number) => { const s = slots[i]; let c = Math.abs(x - q) > max ? 20 : 0; if (against && s && slots[i - 1] && g.melody) { const m0 = melAt(g.melody, clock(slots[i - 1].t, g.feel)), m1 = melAt(g.melody, clock(s.t, g.feel)); if (m0 !== null && m1 !== null && m0 !== m1 && x !== q) c += Math.sign(x - q) === Math.sign(m1 - m0) ? 0.7 * against : 0; } return c; };
  // the first bar with something in it is the motif; a bar with the same rhythm repeats its shape on its own chord
  if (p.rhythm.repeat > 0.35 && slots.length > 2) {
    const first = new Map<number, Deg>(), lead = raw.filter((s) => s.bar === raw[0].bar).length, two = p.rhythm.repeat < 0.7 ? raw.filter((s) => s.bar <= raw[0].bar + 1).length : lead, head = slots.slice(0, two), ps = tune(head, g, { ...w, lead: w.lead * 0.5 }, { seed, noise: 0.25 + p.variation, before: null });
    head.forEach((s, i) => { const h = harmFor(g, clock(s.t, g.feel), s.d); first.set(raw[i].x + (two > lead && mod(hs[raw[i].bar].b - hs[raw[0].bar].b, 2) ? 4 : 0), nameOf(ps[i], ft[h.i], h)); });
    slots.forEach((s, i) => {
      const odd = two > lead && mod(hs[raw[i].bar].b - hs[raw[0].bar].b, 2) ? 4 : 0, d = first.get(raw[i].x + odd) ?? first.get(raw[i].x), h = harmFor(g, clock(s.t, g.feel), s.d), nx = slots[i + 1], leads = nx ? harmFor(g, clock(nx.t, g.feel), nx.d) !== h : true; if (!d || (d.k === 'step' && !h.scale.includes(mod(ft[h.i] + d.by)) && !h.solid.includes(mod(ft[h.i] + d.by)) && p.harmony.chromatic < 0.6)) return;
      const q = degTo(d, ft[h.i], h); if (q < range[0] || q > range[1]) return; s.want = q; s.pull = p.rhythm.repeat * 1.5 * (leads ? 0.35 : 1) * (hs[raw[i].bar].end ? 1 - p.motif.vary * 0.7 : 1);
    });
  }
  touchUp(p, a, slots, raw.map((r) => hs[r.bar]), seed);
  const ghosted = dead(p, a, slots, seed, ws);
  const pos = ghosted.map((s) => slots.indexOf(s)), line = compose(a, ghosted, w, { tag: `${p.id}-${k}`, seed, noise: 0.15 + p.variation * 0.9, lean: p.rhythm.lean, extra: (i, q, x) => relate(pos[i] ?? -1, q, x) });
  return articulate(p, a, line, seed);
}
/** Loudness follows the bar, the player's own accents and how far the piece has come. */
function touchUp(p: Profile, a: Ask, slots: Slot[], hs: Heard[], seed: number) {
  const { kick } = beats(a.ground.drums);
  slots.forEach((s, i) => { const w = weight(s.t), on = kick.some((k) => Math.abs(k - clock(s.t, a.ground.feel)) < 60), base = [0.3, 0.45, 0.62, 0.8][w] + (on ? 0.15 : 0), x = lerp(0.55, base, 0.35 + 0.65 * p.dyn.accent) + (hs[i].level - 0.45) * 0.4 + (hash(seed, i, 3) - 0.5) * 0.12; s.v = lerp(p.dyn.lo, p.dyn.hi, clamp(x, 0, 1)); });
}
/** Dead notes: a small knock just before a beat, where there is room and never more than the player likes. */
function dead(p: Profile, a: Ask, slots: Slot[], seed: number, ws: number[][]): Slot[] {
  const g = p.art.ghost ?? 0; if (g <= 0) return slots; const st = a.ground.feel === 'straight' && a.ground.bpm <= 126 && pulse(a.ground) === S16 ? S16 : E8, out = [...slots], each = Math.max(1, Math.round(g * 3)); let bar = -1, n = 0; void ws;
  slots.forEach((s, i) => { const b = Math.floor(s.t / BAR), q = slots[i - 1]; if (b !== bar) { bar = b; n = 0; } if (!q || n >= each || s.t - q.t < st * 2 || weight(s.t) === 0 && st === E8) return; const t = s.t - st; if (Math.floor(t / BAR) !== b || hash(seed, Math.round((s.t % BAR) / S16), 51) > g + 0.15) return; n++; q.d = Math.min(q.d, t - q.t - 30); out.push({ t, d: S16 * 0.7, v: 0.52, dead: true, art: 'ghost' }); }); return out.sort((x, y) => x.t - y.t);
}
/** Articulation is chosen from what the notes do: slides go into leaps, falls end phrases, short notes sit off the beat. */
function articulate(p: Profile, a: Ask, line: Note[], seed: number): Note[] {
  const own = line.filter((n) => inRange(n, a.range) && !n.lock && n.art !== 'ghost'), did = new Map<string, Note>(), like = (x: Art) => p.art[x] ?? 0;
  own.forEach((n, i) => {
    const prev = own[i - 1], next = own[i + 1], w = weight(n.t), gap = next ? next.t - n.t : BAR, up = prev ? n.p - prev.p : 0, r = (k: number) => hash(seed, Math.round((n.t % (2 * BAR)) / S16), k); let art: Art | undefined;
    const tries: Array<[Art, number, boolean]> = [['fall', 1.2, gap > BEAT * 1.4 && n.d >= E8 * 0.7 && w < 3], ['slide', 1, up >= 2 && up <= 12 && n.d >= S16 && (w >= 1 || like('slide') > 0.5) || (!prev && n.d > BEAT)], ['slap', 1, w >= 1 && n.d <= BEAT && Math.abs(up) !== 1], ['accent', 1, w >= 2 || (w === 0 && n.d >= E8 * 0.7)], ['staccato', 1.1, w <= 1 && n.d <= E8 * 1.1 && gap >= E8 * 0.9], ['mute', 1, w <= 1 && n.d <= E8 * 1.1], ['legato', 1.1, n.d >= E8 && (n.d >= BEAT || (!!prev && Math.abs(up) <= 2)) && gap - n.d < E8]];
    for (const [k, [x, m, ok]] of tries.entries()) if (ok && like(x) > 0 && r(60 + k) < like(x) * m) { art = x; break; } if (art) did.set(n.id, { ...n, art });
  });
  return line.map((n) => did.get(n.id) ?? n);
}

const say = (ns: Note[], a: Ask): string => {
  const own = ns.filter((n) => inRange(n, a.range) && n.art !== 'ghost'), nb = Math.max(1, (Math.min(a.range.b, a.ground.len) - a.range.a) / BAR), per = own.length / nb, { kick } = beats(a.ground.drums), met = own.filter((n) => kick.some((k) => Math.abs(k - n.t) < 62)).length / Math.max(1, own.length), steps = own.slice(1).filter((n, i) => { const d = Math.abs(n.p - own[i].p); return d > 0 && d <= 2; }).length / Math.max(1, own.length - 1), jumps = own.slice(1).filter((n, i) => Math.abs(n.p - own[i].p) >= 7).length / Math.max(1, own.length - 1), off = own.filter((n) => weight(unclock(n.t, a.ground.feel)) === 0).length / Math.max(1, own.length), roots = own.filter((n) => { const h = harmFor(a.ground, n.t, n.d); return [h.root, h.bass].includes(mod(Math.round(n.p))); }).length / Math.max(1, own.length);
  if (!own.some((n) => !n.lock)) return a.line.some((n) => inRange(n, a.range) || (n.t < a.range.a && n.t + n.d > a.range.a)) ? '這段已經被留著的音佔住，放不下新的音。' : '這段太短，放不下音。'; if (per < 1) return '平均不到一小節一個音，其他時間留白。'; const much = `平均一小節 ${Math.round(per)} 個音`, oct = own.slice(1).filter((n, i) => Math.abs(n.p - own[i].p) === 12).length / Math.max(1, own.length - 1), how = roots > 0.85 && oct > 0.25 ? '多半在根音和高八度之間跳' : roots > 0.9 ? '幾乎只踩根音' : steps > 0.5 ? '多半一步一步走' : jumps > 0.4 ? '常常大跳' : off > 0.5 ? '重心在反拍' : kick.length && met > 0.6 ? '多半跟大鼓落在一起' : steps < 0.15 && jumps < 0.15 ? '音高很少動' : '走走跳跳都有'; return `${much}，${how}。`;
};
/** How much is said: how many notes sound, and for how long together. Dead notes do not count. */
const amount = (ns: Note[], r: Ask['range']) => { const own = ns.filter((n) => n.art !== 'ghost' && inRange(n, r)); return { n: own.length, d: own.reduce((x, n) => x + n.d, 0) }; };
/** `x` says less than `y`: not more notes, not more sound, and really less of one of them. */
const less = (x: Note[], y: Note[], r: Ask['range']) => { const p = amount(x, r), q = amount(y, r); return p.n <= q.n && p.d <= q.d && (p.n < q.n || p.d < q.d * 0.9); };
/** A step you can tell: a note every two bars, or a tenth of the sound. */
const clear = (x: Note[], y: Note[], r: Ask['range']) => { const p = amount(x, r), q = amount(y, r); return q.n - p.n >= Math.max(1, (r.b - r.a) / BAR / 2) || p.d <= q.d * 0.9; };
/** Fewer but longer notes are not calmer, more but shorter ones not fuller: lengths follow, as far as the notes allow. */
function weigh(ns: Note[], ref: Note[], a: Ask, dir: number): Note[] {
  const x = amount(ns, a.range), y = amount(ref, a.range), own = ns.filter((n) => inRange(n, a.range) && !n.lock && n.art !== 'ghost'); if (!own.length || (dir < 0 ? x.n > y.n || x.d <= y.d : x.n < y.n || x.d >= y.d)) return ns;
  const mine = own.reduce((s, n) => s + n.d, 0), f = (y.d - (x.d - mine)) / mine; if (dir < 0 ? f < 0.5 : f > 2) return ns;
  const all = [...ns].sort((p, q) => p.t - q.t), stop = (n: Note) => Math.min(all.find((q) => q.t > n.t)?.t ?? Infinity, harmFor(a.ground, n.t, n.d).end, a.range.b, a.ground.len);
  let need = y.d - x.d; return ns.map((n) => { if (!own.includes(n)) return n; if (dir < 0) { const { art, ...rest } = n, d = Math.max(60, Math.floor(n.d * f)); return { ...rest, d, ...(art && art !== 'legato' ? { art } : {}) }; } const d = Math.min(Math.max(n.d, Math.floor(stop(n) - n.t)), n.d + Math.ceil(Math.max(0, need))); need -= d - n.d; return { ...n, d }; });
}
/** The same line with its lighter notes left out: chord changes and strong beats stay. */
function thin(ref: Note[], a: Ask, tag: string): Note[] {
  const own = ref.filter((n) => inRange(n, a.range) && !n.lock && n.art !== 'ghost').sort((x, y) => x.t - y.t); if (own.length < 2) return own.length ? commit(a, own.map((n) => ({ ...n, d: Math.max(60, Math.round(n.d * 0.6)) })), tag) : ref;
  const rank = (n: Note, i: number) => (i && harmFor(a.ground, n.t, n.d) === harmFor(a.ground, own[i - 1].t, own[i - 1].d) ? 0 : 4) + weight(unclock(n.t, a.ground.feel)) + hash(Math.round(n.t / S16), 5) * 0.3, stay = new Set(own.map((n, i) => ({ n, w: rank(n, i) })).sort((x, y) => y.w - x.w).slice(0, Math.max(1, Math.floor(own.length * 0.65))).map((x) => x.n));
  return commit(a, release(ref, own.filter((n) => stay.has(n)), a.ground), tag);
}
/** Nobody hands in an empty page: if the plan left nothing, the first place that has room gets the root. */
function voiced(p: Profile, a: Ask, ns: Note[], tag: string): Note[] {
  if (ns.some((n) => inRange(n, a.range) && !n.lock && n.art !== 'ghost')) return ns; const g = a.ground, end = Math.min(a.range.b, g.len), at: number[] = []; for (let t = Math.ceil(unclock(a.range.a, g.feel) / E8 - 0.02) * E8; clock(t, g.feel) < end - S16; t += E8) at.push(t);
  for (const t of at.sort((x, y) => weight(y) - weight(x) || x - y)) { const c = clock(t, g.feel), next = Math.min(end, harmFor(g, c, E8).end, ...a.line.filter((n) => n.t > c && (n.lock || !inRange(n, a.range))).map((n) => n.t)); if (next - c < S16) continue; const out = compose(a, [{ t, d: Math.min(2 * BEAT, (next - c) * p.rhythm.hold), v: lerp(p.dyn.lo, p.dyn.hi, 0.6) }], taste({ root: 1, home: [p.home[0], p.home[1]], range: [Math.max(p.range[0], LOWEST - 5), p.range[1]] }), { tag, seed: 1, lean: p.rhythm.lean }); if (out.some((n) => inRange(n, a.range) && !n.lock)) return out; }
  return ns;
}
/**
 * Up to `n` takes by one player on the given song and range. Deterministic: same profile, same song, same seeds → same notes.
 * Take 0 is how they would usually play it; then calmer and fuller ones, and other ways to say it. Locked notes and everything outside the range stay.
 * The names are measured, not promised: a calmer take has no more notes and no more sound than the one before it, a fuller one no less.
 */
export function perform(profile: Profile, a: Ask, o: { n?: number } = {}): Take[] {
  const n = clamp(o.n ?? 3, 1, 6), p = profile, out: Take[] = [], add = (k: number, name: string, ns: Note[]) => { const t = take(`${p.id}-${k}`, name, say(ns, a), ns, p.sounds[0]), ok = distinct([...out, t], a.range, 0.08).length > out.length; if (ok) out.push(t); return ok; };
  const go = (k: number, shift: number, more = 1) => voiced(p, a, once(more === 1 ? p : { ...p, density: [p.density[0] * more, p.density[1] * more] }, a, k, shift), `${p.id}-${k}`);
  const usual = go(0, 0); add(0, '平常的樣子', usual); if (n === 1 || !usual.some((x) => inRange(x, a.range) && !x.lock)) return out;
  // each direction starts from the last step taken in it
  const edge = { down: usual, up: usual }, names = { down: ['收一點', '再安靜一點'], up: ['放開一點', '再滿一點'] };
  const step = (k: number, dir: 'down' | 'up') => {
    const ref = edge[dir], tries: Array<() => Note[]> = dir === 'down' ? [() => go(k, k > 3 ? -0.5 : -0.35), () => go(0, -0.5), () => thin(ref, a, `${p.id}-${k}`)] : [() => go(k, k > 3 ? 0.5 : 0.35), () => go(0, 0.5), () => go(k, 0.5, 1.4), () => go(0, 0.55, 1.8)];
    // one note more or less is true but nobody hears it: a clear step first, a small one only when there is no other
    const near: Note[][] = [], put = (ns: Note[]) => { if (!add(k, names[dir][0], ns)) return false; edge[dir] = ns; names[dir].shift(); return true; };
    for (const make of tries) { const ns = weigh(make(), ref, a, dir === 'down' ? -1 : 1), [x, y] = dir === 'down' ? [ns, ref] : [ref, ns]; if (!less(x, y, a.range)) continue; if (clear(x, y, a.range)) { if (put(ns)) return; } else near.push(ns); }
    near.some(put);
  };
  const plan: Array<() => void> = [() => step(1, 'down'), () => step(2, 'up'), () => { add(3, '換個說法', go(3, 0.05)); }, () => step(4, 'down'), () => step(5, 'up'), () => { add(9, '再換個說法', go(9, 0.05)); }];
  for (const f of plan) if (out.length < n) f(); return out;
}
