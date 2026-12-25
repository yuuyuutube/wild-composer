/**
 * A LITE piece: six choices plus the finished notes. The notes are stored, not only the choices, so an old piece never
 * changes when the material or the engine does.
 */
import { makeRng, randomSeed } from '@core/domain/rng';
import { newId } from '@core/domain/ids';
import type { Song } from '@song/model/types';
import { LIB, matOf } from '../music/lib';
import { basic, cut, ending, firstSeven, section, wholeSong, type Choice } from '../music/render';
import { DRUMS_OF, toSong, type SongMeta } from '../music/song';
import { BAR, mod, type Key } from '../music/theory';
import { STEPS, type CompDef, type Mat, type RhythmDef, type SceneId, type SectionMusic, type Step } from '../music/types';

/** Raised whenever the same choices would give different notes. */
export const ENGINE = 'lite-2.0';
export type Picks = Partial<Record<Step, string>>;
/** A card put aside, with its own music. */
export interface Kept { id: string; music: SectionMusic[]; bpm: number }
export interface Deck { order: string[]; at: number; shown: string[]; seen: string[]; kept: Kept[]; draws: number }
export interface Piece {
  format: 'claude-lite.piece'; schema: 2; engine: string;
  id: string; title: string; createdAt: number; updatedAt: number;
  scene: SceneId; shift: number; seed: number; bpm: number; key: Key;
  picks: Picks; decks: Partial<Record<Step, Deck>>;
  /** Eight finished sections; null until all six steps are chosen. */
  music: SectionMusic[] | null;
  /** The piece this one was changed from. */
  from?: { id: string; title: string };
}

export function newPiece(scene: SceneId, seed = randomSeed()): Piece {
  const now = Date.now(), r = makeRng(seed);
  return { format: 'claude-lite.piece', schema: 2, engine: ENGINE, id: newId('lite'), title: '', createdAt: now, updatedAt: now, scene, shift: r.int(-2, 2), seed, bpm: 120, key: { root: 0, scale: [0, 2, 4, 5, 7, 9, 11] }, picks: {}, decks: {}, music: null };
}

// ── from choices to music ─────────────────────────────────────────────────

export function choiceOf(p: Piece, x: Picks = {}): Choice {
  const k = { ...p.picks, ...x };
  if (!k.comp) throw new Error('還沒有伴奏');
  return {
    scene: p.scene, shift: p.shift, seed: p.seed, comp: matOf(p.scene, 'comp', k.comp),
    rhythm: k.rhythm ? matOf(p.scene, 'rhythm', k.rhythm) : undefined, melody: k.melody ? matOf(p.scene, 'melody', k.melody) : undefined,
    second: k.second ? matOf(p.scene, 'second', k.second) : undefined, form: k.form ? matOf(p.scene, 'form', k.form) : undefined, ending: k.ending ? matOf(p.scene, 'ending', k.ending) : undefined,
  };
}
export const keyOf = (c: Choice): Key => ({ root: mod(c.comp.key + c.shift), scale: [...c.comp.scale] });
export const barsOf = (s: SectionMusic) => Math.max(1, Math.round(s.chords.reduce((m, c) => Math.max(m, c.start + c.dur), 0) / BAR));
export const metaOf = (p: Pick<Piece, 'id' | 'title' | 'scene' | 'bpm' | 'key'>, music: SectionMusic[]): SongMeta => ({ id: p.id, title: p.title || '未命名', bpm: p.bpm, key: p.key, drums: DRUMS_OF[p.scene], sectionBars: music.map(barsOf) });
/** The one object that is played, rendered to WAV and exported to 04. */
export const songOf = (p: Pick<Piece, 'id' | 'title' | 'scene' | 'bpm' | 'key'>, music: SectionMusic[]): Song => toSong(music, metaOf(p, music));

const lastOf = (s: SectionMusic) => s.parts.find((x) => x.role === 'melody')?.notes.at(-1)?.p;
const weight = (s: SectionMusic) => s.parts.reduce((m, p) => m + p.notes.length, 0) + s.drums.length;

/** The seven sections before the ending, worked out once per set of choices. */
let memo: { key: string; secs: SectionMusic[] } | null = null;
function seven(p: Piece, c: Choice): SectionMusic[] {
  const key = [p.seed, p.shift, c.comp.id, c.rhythm?.id, c.melody?.id, c.second?.id, c.form?.id].join();
  if (memo?.key !== key) memo = { key, secs: firstSeven(c) };
  return memo.secs;
}
export interface Preview { music: SectionMusic[]; bpm: number; key: Key; /** which of the eight sections each piece of the preview comes from (arrangement and ending cards) */ from?: number[] }
/** What a card plays before you choose it. Loops, except endings. */
export function preview(p: Piece, step: Step, id: string): Preview {
  let from: number[] | undefined;
  const c = choiceOf(p, { [step]: id });
  const music = (() => {
    switch (step) {
      case 'comp': return [basic({ ...c, rhythm: undefined }, 'A', '-'), basic({ ...c, rhythm: undefined }, 'B', '-')];
      case 'rhythm': return [basic(c, 'A', '-')];
      case 'melody': return [basic(c, 'A', 'A')];
      case 'second': { const a = basic(c, 'A', 'A'); return [cut(a, 3, 4), basic(c, 'B', 'B', undefined, lastOf(a))]; }
      case 'form': {
        // two bars from four telling places: the start, the fullest, the emptiest after it, the last before the ending
        const s = seven(p, c), mid = s.slice(1, 6).map((x, i) => ({ i: i + 1, w: weight(x) }));
        const thin = mid.reduce((a, b) => (b.w < a.w ? b : a)).i, full = mid.reduce((a, b) => (b.w > a.w ? b : a)).i;
        from = [...new Set([0, full, thin, 6])].sort((a, b) => a - b);
        return from.map((i) => cut(s[i], 0, 2));
      }
      default: { const s = seven(p, c); from = [6, 7]; return [cut(s[6], 2, 4), ending(c, c.ending!, { from: lastOf(s[6]) })]; }
    }
  })();
  return { music, bpm: c.comp.bpm, key: keyOf(c), ...(from ? { from } : {}) };
}
export const loops = (step: Step) => step !== 'ending' && step !== 'form';

export const complete = (p: Piece) => STEPS.every((s) => p.picks[s]);
/** Puts the current choices into notes. Pieces with fewer than six choices have no finished music yet. */
export function render(p: Piece): Piece {
  if (!p.picks.comp) return { ...p, music: null };
  const c = choiceOf(p);
  return { ...p, engine: ENGINE, bpm: c.comp.bpm, key: keyOf(c), music: complete(p) ? wholeSong(c) : null };
}

// ── decks of cards ────────────────────────────────────────────────────────

/** Cards that fit what is already chosen (a swing accompaniment only gets swing rhythms). */
export function pool(p: Piece, step: Step): Mat[] {
  const all = LIB[p.scene][step] as Mat[];
  if (step !== 'rhythm' || !p.picks.comp) return all;
  const feel = (matOf(p.scene, 'comp', p.picks.comp) as CompDef).feel;
  return (all as RhythmDef[]).filter((r) => r.feel === feel);
}
export function openDeck(p: Piece, step: Step, salt = 0): Deck {
  const r = makeRng((p.seed ^ Math.imul(STEPS.indexOf(step) + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0);
  const order = pool(p, step).map((m) => m.id);
  for (let i = order.length - 1; i > 0; i--) { const j = r.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  return { order, at: 3, shown: order.slice(0, 3), seen: order.slice(0, 3), kept: [], draws: 0 };
}
/** Three other cards. Every card of the step comes up once before any comes back; then the order is reshuffled without repeating the three on the table. */
export function redraw(p: Piece, step: Step, d: Deck): Deck {
  const out = new Set([...d.shown, ...d.kept.map((k) => k.id)]);
  let order = d.order, at = d.at;
  const take: string[] = [];
  for (let guard = 0; take.length < 3 && guard < 40; guard++) {
    if (at >= order.length) { order = openDeck(p, step, d.draws + 1).order; at = 0; }
    const id = order[at++];
    if (!out.has(id) && !take.includes(id)) take.push(id);
    else if (guard > 24 && !d.shown.includes(id) && !take.includes(id)) take.push(id);
  }
  return { ...d, order, at, shown: take, seen: [...new Set([...d.seen, ...take])], draws: d.draws + 1 };
}
export const MAX_KEPT = 4;
export function keep(p: Piece, step: Step, d: Deck, id: string): Deck {
  if (d.kept.some((k) => k.id === id)) return { ...d, kept: d.kept.filter((k) => k.id !== id) };
  if (d.kept.length >= MAX_KEPT) return d;
  const v = preview(p, step, id);
  return { ...d, kept: [...d.kept, { id, music: v.music, bpm: v.bpm }] };
}

// ── choosing ──────────────────────────────────────────────────────────────

export const after = (step: Step): Step[] => STEPS.slice(STEPS.indexOf(step) + 1);
/** Later steps whose sound depends on this one (an ending does not depend on the arrangement). */
export const touched = (step: Step): Step[] => after(step);
/**
 * Choose a card. The same card again changes nothing. A different one either keeps the later choices (their notes are
 * made again around the new card; a rhythm of the wrong feel is dropped) or clears them for new cards.
 */
export function choose(p: Piece, step: Step, id: string, later: 'keep' | 'clear' = 'clear'): Piece {
  if (p.picks[step] === id) return p;
  const picks: Picks = { ...p.picks, [step]: id }, decks = { ...p.decks };
  for (const s of after(step)) { delete decks[s]; if (later === 'clear') delete picks[s]; }
  const next = { ...p, picks, decks, updatedAt: Date.now() };
  if (picks.rhythm && !pool(next, 'rhythm').some((m) => m.id === picks.rhythm)) delete picks.rhythm;
  return render(next);
}
/** Would this choice disturb anything already decided? */
export const disturbs = (p: Piece, step: Step, id: string) => p.picks[step] !== id && after(step).some((s) => p.picks[s]);
export const nextStep = (p: Piece): Step | null => STEPS.find((s) => !p.picks[s]) ?? null;

/** Fast mode: the same six choices, made by the dice, all changeable afterwards. */
export function quick(scene: SceneId, seed = randomSeed()): Piece {
  let p = newPiece(scene, seed);
  const r = makeRng(seed ^ 0x5bd1e995);
  for (const s of STEPS) { const d = openDeck(p, s); p = { ...p, decks: { ...p.decks, [s]: d } }; const id = d.shown[r.int(0, 2)]; p = { ...p, picks: { ...p.picks, [s]: id } }; }
  return render(p);
}
/** A finished piece is never changed: this makes the next version, which remembers where it came from. */
export const branch = (p: Piece, title: string): Piece => ({ ...structuredClone(p), id: newId('lite'), title, createdAt: Date.now(), updatedAt: Date.now(), from: { id: p.id, title: p.title } });
export { section };
