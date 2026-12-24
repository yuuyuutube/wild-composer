/**
 * WILD GYM: five small games on the same stage. No score, no answer: each one only decides where the pen may
 * go and what is out of sight. Whatever is on the stage can be planted at any moment.
 */
import { BAR, BEAT, end, pc, phrase, sortLeaves, type Leaf, type Phrase } from './model';
import type { Lead } from './garden';
import { sameLeaf } from './locks';

export type Game = 'forbid' | 'three' | 'half' | 'relay' | 'one';
export const GAMES: Array<{ id: Game; name: string; hint: string }> = [
  { id: 'forbid', name: '禁止下一個音', hint: '聽到一半停下來，換你接下去' },
  { id: 'three', name: '三個音的宇宙', hint: '只有三個音，能說多少話' },
  { id: 'half', name: '半成品花園', hint: '中間缺了一塊，補上或留空' },
  { id: 'relay', name: '旋律接龍', hint: '它說一句，你說一句' },
  { id: 'one', name: '手工突變', hint: '一次只改一個音' },
];
export interface GymState {
  game: Game;
  /** Revision it was copied from (null = made here). */
  from: string | null;
  title: string;
  orig: Phrase;
  draft: Phrase;
  lead: Lead;
  bpm: number;
  /** forbid: from here on the old notes are hidden. half: the hole. relay: whose bars are open. */
  a: number;
  b: number;
  show: boolean;
  /** three: the pitches of this universe. */
  set?: number[];
  octaves?: boolean;
  open?: boolean;
  dare?: string;
  /** relay: ends of the turns so far, and who said them; one: every version before this one. */
  turns?: Array<{ end: number; who: 'it' | 'you' }>;
  steps?: Phrase[];
  free?: boolean;
  bars?: number;
}
export const DARES = ['往另一個方向走', '停一下再說', '把一個音拉得很長', '同一個音，換節奏', '只用兩個音', '比原本晚半拍進來'];

/** Good places to stop: after a note that is not the last one, near the middle, on a new beat. */
export function cuts(p: Phrase): number[] {
  return p.notes.slice(1).map((n) => n.s).filter((t, i, a) => t > 0 && a.indexOf(t) === i);
}
type Base = { from: string | null; title: string; phrase: Phrase; lead: Lead; bpm: number };
export function start(game: Game, x: Base, seed: number): GymState {
  const p = x.phrase, s: GymState = { game, from: x.from, title: x.title, orig: p, draft: p, lead: x.lead, bpm: x.bpm, a: 0, b: p.len, show: false };
  if (game === 'forbid') { const c = cuts(p), at = c[Math.min(c.length - 1, Math.max(0, Math.floor(c.length * (0.4 + ((seed >>> 3) % 30) / 100))))] ?? Math.floor(p.len / 2); return cutAt(s, at); }
  if (game === 'half') { const n = Math.max(1, Math.round(p.len / BAR)), k = n > 1 ? (seed >>> 2) % n : 0; return n > 1 ? hole(s, k * BAR, (k + 1) * BAR) : hole(s, BEAT * 2, BAR); }
  if (game === 'three') { const pcs = [...new Set(p.notes.map((q) => Math.round(q.p)))].sort((a, b) => a - b), mid = Math.floor(pcs.length / 2), set = pcs.length >= 3 ? [pcs[0], pcs[mid], pcs[pcs.length - 1]] : [60, 62, 67]; const len = Math.max(BAR * 2, p.len > BAR * 4 ? BAR * 4 : p.len); return { ...s, draft: { len, notes: [] }, orig: { len, notes: [] }, b: len, set, bars: len / BAR, octaves: false }; }
  if (game === 'relay') return { ...s, turns: [{ end: p.len, who: 'it' }], a: p.len, b: p.len * 2, bars: p.len / BAR, draft: { len: p.len * 2, notes: p.notes } };
  return { ...s, steps: [] };
}
export function cutAt(s: GymState, at: number): GymState { const keep = s.orig.notes.filter((n) => n.s < at).map((n) => (end(n) > at ? short(n, at) : n)); return { ...s, a: at, b: s.orig.len, draft: { len: s.orig.len, notes: keep }, show: false }; }
/** The hole keeps every note that starts outside it whole; one that rings into it is cut at the edge. */
export function hole(s: GymState, a: number, b: number): GymState { return { ...s, a, b, draft: { len: s.orig.len, notes: s.orig.notes.filter((n) => n.s < a || n.s >= b).map((n) => (n.s < a && end(n) > a ? short(n, a) : n)) }, show: false }; }
const short = (n: Leaf, at: number): Leaf => ({ ...n, d: at - n.s, ...(n.c ? { c: n.c.filter((x) => x.tickOffset <= at - n.s) } : {}) });

export function viewOf(s: GymState): { phrase: Phrase; base?: Phrase; edit: { a: number; b: number } | null; hide?: null; only?: number[]; cue?: number; theirs?: Array<{ a: number; b: number }> } {
  const all = { a: 0, b: s.draft.len };
  if (s.game === 'one') { const last = s.steps?.[s.steps.length - 1]; return { phrase: s.show ? last ?? s.orig : s.draft, base: s.show ? undefined : last, edit: s.show ? null : all }; }
  if (s.show) return { phrase: s.orig, base: s.draft, edit: null };
  if (s.game === 'three') return { phrase: s.draft, edit: all, only: s.open ? undefined : s.octaves ? [...new Set(s.set!.map(pc))].flatMap((k) => Array.from({ length: 8 }, (_, o) => k + 24 + o * 12)) : s.set };
  const theirs = s.turns?.map((t, i, l) => ({ a: i ? l[i - 1].end : 0, b: t.end, who: t.who })).filter((t) => t.who === 'it');
  return { phrase: s.draft, theirs, edit: { a: s.a, b: s.b }, cue: s.game === 'relay' ? Math.max(0, s.a - (s.bars ?? 1) * BAR) : 0 };
}
/** Put an edit into the game, or say why this game does not allow it. */
export function edited(s: GymState, p: Phrase, _what: string): GymState | string {
  if (s.game === 'one' && !s.free) {
    const old = new Map(s.draft.notes.map((n) => [n.id, n])), now = new Map(p.notes.map((n) => [n.id, n]));
    let k = 0;
    for (const n of p.notes) { const o = old.get(n.id); if (!o || !sameLeaf(o, n)) k++; }
    for (const n of s.draft.notes) if (!now.has(n.id)) k++;
    if (!k) return s;
    if (k > 1) return '這裡一次只改一個音。想一起改，按「不限一個」。';
    return { ...s, draft: p, steps: [...(s.steps ?? []), s.draft].slice(-60) };
  }
  if (s.game === 'one') return { ...s, draft: p, steps: [...(s.steps ?? []), s.draft].slice(-60) };
  return { ...s, draft: p };
}
export function relayNext(s: GymState, who: 'it' | 'you', p?: Phrase): GymState {
  // the open bars were said (or left silent on purpose): close them and open the next ones
  const d = p ?? s.draft, bars = s.bars ?? 1, turns = [...(s.turns ?? []), { end: s.b, who }];
  return { ...s, turns, a: s.b, b: s.b + bars * BAR, draft: { len: s.b + bars * BAR, notes: sortLeaves(d.notes) } };
}
export function relayBack(s: GymState): GymState {
  const t = s.turns ?? []; if (t.length < 2) return s;
  const turns = t.slice(0, -1), a = turns[turns.length - 1].end, b = t[t.length - 1].end;
  return { ...s, turns, a, b, draft: { len: b, notes: s.draft.notes.filter((n) => n.s < b) } };
}
/** What can be planted: the notes really on the stage, without the empty bars nobody used. */
export function harvest(s: GymState): Phrase {
  if (s.game !== 'relay') return s.draft;
  const used = s.draft.notes.some((n) => n.s >= s.a) ? s.b : s.a;
  return phrase(used, s.draft.notes.filter((n) => n.s < used));
}
