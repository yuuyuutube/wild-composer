/**
 * Ten ways of being a musician (§12). A player is only numbers (kit/src/profile.ts): which answers they like, when they come in, how much
 * they play, where, with which rhythms and touch, and how often they rather say nothing. Everything below follows from those numbers,
 * so your own or a blended player behaves the same way. The names are archetypes, not people or story characters.
 */
import { makeRng } from '@core/domain/rng';
import { readProfile, type LockMode, type Profile } from '@kit/profile';
import { BEAT, mod, type Feel } from '@kit/theory';
import type { Art } from '@kit/types';
import { apart, said, type Said } from './listen';
import { answers, REPLIES, type Wear } from './reply';
import { cannot, centre, clamp, flat, hash, mean, type Dot, type Idea } from './pen';
import type { Ask, Reply, Take } from './types';

type Part = Partial<Omit<Profile, 'format' | 'version'>> & Pick<Profile, 'id' | 'name' | 'about'>;
const make = (p: Part): Profile => { const r = readProfile({ format: 'wild-player', version: '0.1.0', ...p }); if (!r.ok) throw new Error(r.error); return r.profile; };
const rh = (words: number[][], sync: number, repeat: number, hold: number, lean: number, lock: Partial<Record<LockMode, number>>) => ({ words, sync, repeat, hold, lean, lock });
const hm = (root: number, chord: number, scale: number, chromatic: number, color: number) => ({ root, chord, scale, chromatic, color });
const ln = (step: number, leap: number, repeat: number, octave: number, drift: number) => ({ step, leap, repeat, octave, drift });
const mo = (imitate: number, vary: number, extend: number, contrast: number, own: number) => ({ imitate, vary, extend, contrast, own });
const art = (x: Partial<Record<Art, number>>) => x;

export const PLAYERS: Profile[] = [
  make({ id: 'listener', name: '傾聽者', about: '等你說完，過一會兒才放下一兩個長音。你說得越多，他們說得越少。', seats: ['answer', 'keys', 'melody', 'drums'], sounds: ['snd-felt-piano', 'snd-vibes', 'snd-glass-bowl'], range: [48, 84], home: [55, 72], styles: ['ambient', 'ballad'], density: [0.7, 2], silence: 0.78,
    rhythm: rh([[0], [2], [0, 2]], 0.05, 0.4, 0.98, 10, { floating: 0.7, anchor: 0.4 }), harmony: hm(0.2, 0.7, 0.3, 0, 0.3), line: ln(0.7, 0.2, 0.2, 0, 0), motif: mo(0.2, 0.2, 0.1, 0.2, 0.1), reply: { likes: { complement: 0.95, rest: 0.9, close: 0.4, continue: 0.25 }, wait: [1, 2], overlap: 0, initiative: 0.1 }, relation: { silence: 0.6, accompany: 0.9, distance: 0.5 }, art: art({ legato: 0.5 }), dyn: { lo: 0.32, hi: 0.56, accent: 0.2 }, arc: 'breathe', variation: 0.2, seed: 11 }),
  make({ id: 'echo', name: '回聲', about: '先把你說的話照樣說一次，再慢慢改掉一點點。', seats: ['answer', 'melody', 'guitar', 'extra'], sounds: ['snd-vibes', 'snd-kalimba', 'snd-glass-breath'], range: [55, 96], home: [67, 86], styles: ['dreampop', 'ambient', 'pop'], density: [2, 7], silence: 0.2,
    rhythm: rh([[0, 1, 2, 3], [0, 0.5, 1, 2]], 0.25, 0.9, 0.85, 0, { together: 0.5, conversation: 0.6 }), harmony: hm(0.2, 0.5, 0.6, 0, 0.1), line: ln(0.6, 0.3, 0.3, 0, 0), motif: mo(0.98, 0.7, 0.2, 0, 0.05), reply: { likes: { imitate: 1, vary: 0.65, restate: 0.45, rhythm: 0.25 }, wait: [0, 0.4], overlap: 0.3, initiative: 0.1 }, relation: { echo: 1, chase: 0.8, together: 0.3 }, art: art({}), dyn: { lo: 0.42, hi: 0.68, accent: 0.3 }, arc: 'steady', variation: 0.35, seed: 23 }),
  make({ id: 'storyteller', name: '說書人', about: '從你停下的地方接下去，把一句話講成一段話。', seats: ['melody', 'answer', 'extra'], sounds: ['snd-clarinet', 'snd-reed', 'snd-solo-string'], range: [50, 84], home: [55, 76], styles: ['folk', 'jazz', 'cinematic'], density: [3, 6], silence: 0.15,
    rhythm: rh([[0, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 3], [0, 1.5, 2, 3]], 0.25, 0.35, 0.9, 6, { conversation: 0.7, independent: 0.3 }), harmony: hm(0.2, 0.5, 0.7, 0.1, 0.2), line: ln(0.8, 0.3, 0.1, 0, 0.2), motif: mo(0.2, 0.5, 1, 0.1, 0.25), reply: { likes: { continue: 1, vary: 0.4, suspend: 0.5, close: 0.35 }, wait: [0, 0.6], overlap: 0.2, initiative: 0.6 }, relation: { answer: 0.9, trade: 0.8, complete: 0.4 }, art: art({ legato: 0.35, slide: 0.12 }), dyn: { lo: 0.45, hi: 0.82, accent: 0.35 }, arc: 'build', variation: 0.5, seed: 37 }),
  make({ id: 'minimalist', name: '極簡者', about: '一小節最多一個音，而且每一個都很短、很確定。', seats: ['answer', 'keys', 'extra', 'drums', 'guitar'], sounds: ['snd-kalimba', 'snd-bells', 'snd-woodblock'], range: [60, 96], home: [69, 86], styles: ['minimal', 'electronic'], density: [0.5, 1.4], silence: 0.5,
    rhythm: rh([[0], [3], [0, 3]], 0.1, 1, 0.45, 0, { anchor: 0.8 }), harmony: hm(0.6, 0.9, 0.1, 0, 0), line: ln(0.3, 0.4, 0.7, 0.1, 0), motif: mo(0.3, 0, 0, 0.3, 0.2), reply: { likes: { restate: 0.9, close: 0.6, contrast: 0.5, rest: 0.45 }, wait: [0, 1], overlap: 0, initiative: 0.2 }, relation: { distance: 0.8, support: 0.5, silence: 0.4 }, art: art({ staccato: 0.6 }), dyn: { lo: 0.5, hi: 0.66, accent: 0.1 }, arc: 'steady', variation: 0.1, seed: 41 }),
  make({ id: 'dancer', name: '舞者', about: '借走你的節奏，把它變成身體會動的反拍。', seats: ['answer', 'guitar', 'keys', 'drums', 'bass'], sounds: ['snd-marimba', 'snd-clean-gtr', 'snd-pizz'], range: [48, 84], home: [57, 74], styles: ['funk', 'latin', 'disco'], density: [4, 9], silence: 0.12,
    rhythm: rh([[0, 0.5, 1.5, 2.5, 3], [0.5, 1.5, 2, 2.5, 3.5], [0, 1.5, 2.5, 3.5]], 0.85, 0.85, 0.5, 0, { syncopation: 0.8, together: 0.6 }), harmony: hm(0.4, 0.8, 0.3, 0.1, 0.1), line: ln(0.3, 0.5, 0.7, 0.2, 0), motif: mo(0.3, 0.6, 0.2, 0.2, 0.85), reply: { likes: { rhythm: 1, complement: 0.5, vary: 0.45 }, wait: [0, 0.5], overlap: 0.4, initiative: 0.6 }, relation: { interlock: 1, challenge: 0.4, together: 0.5 }, art: art({ staccato: 0.65, accent: 0.5, ghost: 0.15 }), dyn: { lo: 0.5, hi: 0.95, accent: 0.8 }, arc: 'build', variation: 0.45, seed: 53 }),
  make({ id: 'explorer', name: '探險家', about: '走你沒走的方向：音程更寬，也敢停在和弦外緣的顏色上。', seats: ['melody', 'answer', 'extra', 'keys'], sounds: ['snd-glass-breath', 'snd-far-star', 'snd-bent-metal'], range: [45, 98], home: [60, 90], styles: ['experimental', 'jazz'], density: [2, 5], silence: 0.3,
    rhythm: rh([[0, 1.5, 3], [0.5, 2, 3.5], [0, 2.5]], 0.55, 0.1, 0.85, 0, { independent: 0.8, floating: 0.5 }), harmony: hm(0, 0.3, 0.6, 0.35, 0.9), line: ln(0.2, 0.95, 0, 0.4, 0.3), motif: mo(0, 0.5, 0.4, 0.8, 0.45), reply: { likes: { invert: 1, contrast: 0.7, suspend: 0.85 }, wait: [0.5, 1.5], overlap: 0.3, initiative: 0.8 }, relation: { contrast: 0.9, distance: 0.4, challenge: 0.5 }, art: art({ slide: 0.2 }), dyn: { lo: 0.35, hi: 0.8, accent: 0.3 }, arc: 'surprise', variation: 0.9, seed: 67 }),
  make({ id: 'romantic', name: '浪漫派', about: '把你的骨架音拉長，一個接一個唱得很連。', seats: ['melody', 'answer', 'keys'], sounds: ['snd-solo-string', 'snd-soft-horn', 'snd-flute'], range: [48, 88], home: [57, 79], styles: ['ballad', 'classical', 'pop'], density: [1.5, 3.4], silence: 0.2,
    rhythm: rh([[0, 1.5, 2], [0, 2, 3], [0, 3]], 0.1, 0.4, 1, 18, { floating: 0.7, anchor: 0.3 }), harmony: hm(0.1, 0.6, 0.6, 0.1, 0.45), line: ln(1, 0.2, 0, 0, 0.3), motif: mo(0.3, 0.4, 0.6, 0.1, 0.3), reply: { likes: { restate: 0.8, close: 0.65, continue: 0.75 }, wait: [0, 1], overlap: 0.35, initiative: 0.4 }, relation: { accompany: 0.6, answer: 0.7, together: 0.6 }, art: art({ legato: 0.9, slide: 0.35 }), dyn: { lo: 0.38, hi: 0.88, accent: 0.25 }, arc: 'build', variation: 0.4, seed: 71 }),
  make({ id: 'architect', name: '建築師', about: '把你的動機當磚塊：倒過來、疊兩次、換位置，每一塊都對得整齊。', seats: ['answer', 'melody', 'keys', 'bass', 'drums'], sounds: ['snd-drawbar', 'snd-pipe', 'snd-bright-piano'], range: [43, 88], home: [55, 74], styles: ['baroque', 'minimal', 'classical'], density: [2, 6], silence: 0.2,
    rhythm: rh([[0, 1, 2, 3], [0, 0.5, 1, 1.5, 2, 3]], 0, 1, 0.8, 0, { anchor: 0.7, together: 0.6 }), harmony: hm(0.4, 0.8, 0.5, 0, 0), line: ln(0.6, 0.3, 0.2, 0, 0), motif: mo(0.5, 1, 0.8, 0.3, 0), reply: { likes: { vary: 1, invert: 0.75, continue: 0.6 }, wait: [0, 0], overlap: 0.1, initiative: 0.5 }, relation: { chase: 0.8, contrast: 0.5, support: 0.4 }, art: art({}), dyn: { lo: 0.6, hi: 0.74, accent: 0.3 }, arc: 'steady', variation: 0.25, seed: 83 }),
  make({ id: 'trickster', name: '搗蛋鬼', about: '你話還沒說完就插嘴，或者講到一半突然停住。', seats: ['answer', 'extra', 'guitar', 'drums', 'bass'], sounds: ['snd-square-lead', 'snd-rubber', 'snd-paper-flick'], range: [48, 98], home: [72, 90], styles: ['electronic', 'funk', 'experimental'], density: [2, 7], silence: 0.35,
    rhythm: rh([[0.5, 0.75, 2.5], [1.5, 1.75, 3.5], [0.5, 2.5, 2.75, 3.5]], 1, 0.2, 0.4, -8, { syncopation: 0.9, independent: 0.5 }), harmony: hm(0.1, 0.5, 0.4, 0.5, 0.5), line: ln(0.2, 0.8, 0.3, 0.6, 0), motif: mo(0.2, 0.5, 0, 0.9, 0.6), reply: { likes: { suspend: 1, contrast: 0.9, rhythm: 0.4, invert: 0.3, rest: 0.25 }, wait: [0, 0.2], overlap: 0.9, initiative: 0.9 }, relation: { challenge: 1, interlock: 0.6, contrast: 0.7 }, art: art({ staccato: 0.75, accent: 0.4, fall: 0.35 }), dyn: { lo: 0.45, hi: 1, accent: 0.7 }, arc: 'surprise', variation: 1, seed: 97 }),
  make({ id: 'guardian', name: '守護者', about: '在低一點的地方用長音撐住和弦，最後把句子送回家。', seats: ['answer', 'bass', 'keys', 'drums', 'guitar'], sounds: ['snd-ensemble', 'snd-soft-horn', 'snd-fretless'], range: [36, 67], home: [43, 60], styles: ['ballad', 'gospel', 'folk'], density: [1, 2.4], silence: 0.2,
    rhythm: rh([[0, 2], [0], [0, 2, 3]], 0, 0.9, 1, 8, { anchor: 1, together: 0.6 }), harmony: hm(0.95, 0.9, 0.2, 0, 0), line: ln(0.7, 0.2, 0.4, 0.1, -0.2), motif: mo(0.2, 0.2, 0.2, 0, 0.2), reply: { likes: { close: 1, complement: 0.7, restate: 0.5 }, wait: [0, 0.5], overlap: 0.5, initiative: 0.2 }, relation: { support: 1, accompany: 0.8 }, art: art({ legato: 0.6 }), dyn: { lo: 0.45, hi: 0.66, accent: 0.4 }, arc: 'steady', variation: 0.15, seed: 101 }),
];
export const playerById = (id: string, own: Record<string, Profile> = {}): Profile | undefined => own[id] ?? PLAYERS.find((p) => p.id === id);

// ── how the numbers become behaviour ──
/** What this phrase invites: an open one wants an ending, a leap wants filling, a crowded one wants room. */
export function invites(s: Said): Record<Reply, number> {
  const ds = s.dots, leap = Math.max(0, ...ds.slice(1).map((d, i) => Math.abs(d.h - ds[i].h))), busy = s.perBar >= 5, short = ds.length <= 4, plain = new Set(ds.slice(1).map((d, i) => d.t - ds[i].t)).size < 2;
  return { continue: s.open ? 1.15 : 0.85, imitate: short ? 1.15 : 0.95, restate: busy ? 1.15 : 0.9, complement: leap >= 3 ? 1.25 : 0.95, contrast: busy || s.perBar < 2.5 ? 1.15 : 0.9, close: s.open ? 1.2 : 0.6, suspend: s.open ? 0.85 : 1.25, rhythm: plain ? 0.8 : 1.2, invert: s.dir ? 1.15 : 0.9, vary: ds.length >= 4 ? 1.1 : 0.9, rest: busy ? 1.3 : 0.8 };
}
/** The idea said with this player's own rhythm words: same pitches in the same order, new places in the bar. */
export function reword(i: Idea, p: Profile, at: number, seed: number, feel: Feel = 'straight'): Idea {
  const rng = makeRng((seed ^ (p.seed * 131)) >>> 0), dots: Dot[] = [], bar = 4 * BEAT; let w = rng.pick(p.rhythm.words), k = 0; const first = Math.floor(at / bar), src = i.dots;
  for (let b = first; b * bar < at + i.len - 240 && k < src.length; b++) { for (const x of feel === 'swing' ? [...new Set(w.map((q) => Math.round(q * 2) / 2))] : w) { const t = Math.round(b * bar + x * BEAT) - at; if (t < 0 || t > i.len - 240 || k >= src.length) continue; dots.push({ ...src[k++], t, d: 0 }); } if (rng.next() > p.rhythm.repeat) w = rng.pick(p.rhythm.words); }
  if (dots.length < 2) return i; const z = src.at(-1)!; if (k < src.length) { const l = dots.at(-1)!; l.h = z.h; l.only = z.only; l.src = z.src; }
  return { ...i, dots: dots.map((d, j) => ({ ...d, d: Math.min((dots[j + 1]?.t ?? Math.min(i.len, d.t + 2 * BEAT)) - d.t, 4 * BEAT) })) };
}
export const wearOf = (p: Profile, seed: number, feel: Feel = 'straight'): Wear => (i, at, _kind, timed) => {
  let own = false;
  let x = i; const did: string[] = [], rng = makeRng((seed * 97 + p.seed) >>> 0);
  if (!timed && !i.dots.some((d) => d.only) && p.motif.own > 0.4 && rng.next() < p.motif.own && x.dots.length > 2) { const y = reword(x, p, at, seed, feel); if (y !== x) { x = y; own = true; did.push('換成自己習慣的節奏'); } }
  if (p.line.leap > 0.75 && x.dots.length > 2) { const m = centre(x); x = { ...x, dots: x.dots.map((d) => ({ ...d, h: Math.round(m + (d.h - m) * 1.7) })) }; did.push('把音程拉寬'); }
  if (p.arc === 'build' && x.dots.length > 3) x = { ...x, dots: x.dots.map((d, k) => ({ ...d, v: clamp(d.v - 0.1 + (0.2 * k) / (x.dots.length - 1), 0.1, 1) })) };
  return { idea: x, own, did: did.length ? `；${did.join('，')}` : '' };
};
/** Distance between what was written and what this player usually sounds like. */
function strange(p: Profile, t: Take, a: Ask): number {
  if (t.silent) return 0; const f = t.notes.map((n) => flat(n.t, a.ground.feel)), beats = Math.max(2, (t.range.b - t.range.a) / BEAT), per = (t.notes.length / beats) * 4, mid = (p.density[0] + p.density[1]) / 2, off = mean(f.map((x) => (mod(x, BEAT) > 60 && mod(x, BEAT) < 900 ? 1 : 0)));
  const iv = mean(t.notes.slice(1).map((n, i) => Math.min(12, Math.abs(n.p - t.notes[i].p)))), long = mean(t.notes.map((n) => n.d / BEAT));
  return Math.abs(Math.log2(Math.max(0.3, per) / Math.max(0.3, mid))) + Math.abs(off - p.rhythm.sync) * 1.2 + Math.abs(iv - (1.5 + 5 * p.line.leap)) / 5 + Math.abs(long - (0.4 + 1.6 * p.rhythm.hold * (1 - Math.min(1, mid / 8)))) * 0.4;
}
export interface Reaction { takes: Take[]; note?: string }
/** How this player answers this phrase: `n` takes, most like them first. Saying nothing is one of the answers. */
export function reactAs(p: Profile, ask: Ask, o: { n?: number } = {}): Reaction {
  const a0: Ask = { ...ask, player: p }, n = o.n ?? 2, no = cannot(a0); if (no) return { takes: [], note: no }; const s = said(a0); if (!s) return { takes: [], note: '前面還沒有人說話，沒有東西可以回答' };
  const rng = makeRng(Number.parseInt(hash(ask.seed, p.id, s.notes.map((x) => [x.t, x.p])), 36) >>> 0), inv = invites(s), room = s.next === null ? Infinity : s.next - s.at - s.len;
  // someone who talks over people comes in before the other one is done; someone who extends needs more time
  let wait = ask.wait, length = ask.length; if (wait === undefined && p.reply.overlap > 0.7 && s.last.d >= 1.5 * BEAT) wait = -Math.min(1.5, Math.round((s.last.d / BEAT) * 0.5 * 2) / 2);
  if (length === undefined && p.motif.extend > 0.8 && ask.range.b - Math.max(ask.range.a, s.at + s.len) >= 6 * BEAT && room >= 6 * BEAT) length = Math.min(16, Math.max(6, Math.round((s.len / BEAT) * 1.6 / 2) * 2), Math.floor((Math.min(ask.range.b, s.next ?? Infinity) - Math.max(ask.range.a, s.at + s.len)) / BEAT));
  const kinds = ask.reply ? [ask.reply] : REPLIES.map((r) => r.id).map((id) => ({ id, w: (p.reply.likes[id] ?? 0.02) * inv[id] * (1 + (rng.next() - 0.5) * p.variation * 0.6) * (id === 'rest' ? 0.4 + p.silence * (room < 3 * BEAT ? 1.6 : 0.9) : 1) })).sort((x, y) => y.w - x.w).map((x) => x.id);
  const out: Take[] = []; let note: string | undefined;
  for (const [ki, reply] of kinds.entries()) {
    if (out.length >= n) break; const r = answers({ ...a0, reply, wait, length }, wearOf(p, ask.seed + ki, ask.ground.feel)); note ??= r.takes.length ? undefined : r.note;
    const ranked = r.takes.map((t) => ({ t, s: strange(p, t, a0) + rng.next() * p.variation * 0.8 })).sort((x, y) => x.s - y.s).map((x) => x.t); const fresh = ranked.filter((t) => !out.some((q) => (!!q.silent && !!t.silent) || (!q.silent && !t.silent && apart(q.notes, t.notes, ask.ground) < 0.15)));
    out.push(...fresh.slice(0, ask.reply ? n - out.length : 1));
  }
  return { takes: out, ...(out.length < n && note ? { note } : {}) };
}
export const answerAs = (p: Profile, ask: Ask, o: { n?: number } = {}): Take[] => reactAs(p, ask, o).takes;

/** Between two players: x = 0 is all A, 1 is all B. Numbers meet in between; words and sounds come from both in proportion. */
export function blend(a: Profile, b: Profile, x: number): Profile {
  const k = clamp(x, 0, 1); if (k === 0) return a; if (k === 1) return b; const mix = (p: unknown, q: unknown): unknown => (typeof p === 'number' && typeof q === 'number' ? p + (q - p) * k : Array.isArray(p) && Array.isArray(q) && p.every((v) => typeof v === 'number') ? p.map((v, i) => mix(v, q[i])) : p && q && typeof p === 'object' && typeof q === 'object' ? Object.fromEntries([...new Set([...Object.keys(p), ...Object.keys(q)])].map((key) => [key, mix((p as Record<string, unknown>)[key] ?? 0, (q as Record<string, unknown>)[key] ?? 0)])) : k < 0.5 ? p : q);
  const share = <T,>(p: T[], q: T[]) => { const n = Math.max(p.length, q.length), nb = Math.max(1, Math.min(n - 1, Math.round(n * k))) || 1; return [...new Set([...(k < 0.5 ? p.slice(0, Math.max(1, n - nb)) : q.slice(0, nb)), ...(k < 0.5 ? q.slice(0, nb) : p.slice(0, Math.max(1, n - nb)))])]; }, pct = Math.round(k * 10);
  const r = readProfile({ ...a, ...{ harmony: mix(a.harmony, b.harmony), line: mix(a.line, b.line), motif: mix(a.motif, b.motif), dyn: mix(a.dyn, b.dyn), relation: mix(a.relation, b.relation), art: mix(a.art, b.art), density: mix(a.density, b.density), silence: mix(a.silence, b.silence), variation: mix(a.variation, b.variation), range: [Math.min(a.range[0], b.range[0]), Math.max(a.range[1], b.range[1])], home: (mix(a.home, b.home) as number[]).map(Math.round) },
    reply: { ...(mix({ wait: a.reply.wait, overlap: a.reply.overlap, initiative: a.reply.initiative }, { wait: b.reply.wait, overlap: b.reply.overlap, initiative: b.reply.initiative }) as object), likes: mix(a.reply.likes, b.reply.likes) }, rhythm: { ...(mix({ sync: a.rhythm.sync, repeat: a.rhythm.repeat, hold: a.rhythm.hold, lean: a.rhythm.lean, lock: a.rhythm.lock }, { sync: b.rhythm.sync, repeat: b.rhythm.repeat, hold: b.rhythm.hold, lean: b.rhythm.lean, lock: b.rhythm.lock }) as object), words: share(a.rhythm.words, b.rhythm.words) },
    id: `mix-${a.id}-${b.id}-${Math.round(k * 100)}`, name: `${a.name}與${b.name}`.slice(0, 40), about: `${10 - pct} 分像${a.name}，${pct} 分像${b.name}。`, seats: [...new Set([...a.seats, ...b.seats])], sounds: share(a.sounds, b.sounds), styles: share(a.styles, b.styles), arc: k < 0.5 ? a.arc : b.arc, seed: Number.parseInt(hash(a.id, b.id, Math.round(k * 100)), 36) % 100000 });
  if (!r.ok) throw new Error(r.error); return r.profile;
}
