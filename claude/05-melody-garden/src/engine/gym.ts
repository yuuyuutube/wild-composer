/**
 * WILD GYM Lite (§10). Short exercises where the PERSON writes the notes; the system sets up
 * the situation, plays it, and says plainly what happened. There are no right answers, no
 * points, no streaks: a check only says which constraint the person chose was kept, and the
 * person may always accept their result anyway or leave the constraint.
 *
 * P0: 禁止下一個音 · 三個音的宇宙 · 半成品花園 · 旋律接龍 · 手工突變
 * P1: 預想實驗 (a quiet moment before a blank canvas) · 換條路 (a local constraint on demand)
 */
import { makeRng } from '@core/domain/rng';
import { diff, noteEnd, slice, sorted } from './mel';
import { extend, type GrowDir } from './grow';
import type { PitchSpace } from './space';
import { NEUTRAL } from './envs';
import { seedMel, type SeedDef } from './seeds';
import { BAR, type EnvPrefs, type Mel, type Note } from './types';

export type GameId = 'forbidden' | 'three' | 'unfinished' | 'chain' | 'mutation' | 'inner' | 'habit';
export const GAMES: Array<{ id: GameId; name: string; en: string; hint: string; p0: boolean }> = [
  { id: 'forbidden', name: '禁止下一個音', en: 'Forbidden next note', hint: '聽到一半，原本的下一個音被藏起來。換你畫出新的下一步。', p0: true },
  { id: 'three', name: '三個音的宇宙', en: 'Three note universe', hint: '只有三個聲音。重複、留白、長短、力度都由你決定。', p0: true },
  { id: 'unfinished', name: '半成品花園', en: 'Unfinished garden', hint: '一句旋律中間缺了一塊。補上它、留空、或延伸。', p0: true },
  { id: 'chain', name: '旋律接龍', en: 'Melody continue', hint: '一人一句輪流接。回答不會蓋掉前一句。', p0: true },
  { id: 'mutation', name: '手工突變', en: 'Handmade mutation', hint: '每輪只改一顆音：高低、長短、力度或時間之一。', p0: true },
  { id: 'inner', name: '預想實驗', en: 'Inner ear', hint: '聽完前句，先安靜地想，再打開空白畫布試出來。', p0: false },
  { id: 'habit', name: '換條路', en: 'Break the habit', hint: '覺得又想到熟悉的歌時，抽一個局部限制換條路走。', p0: false },
];

// ── 禁止下一個音 (10.1) ──────────────────────────────────────────────────

/** Places a line can be interrupted: before each note after the second (the person picks one). */
export function breakPoints(m: Mel): number[] {
  const s = sorted(m);
  return [...new Set(s.slice(2).map((n) => n.startTick))];
}

export interface Challenge { id: string; text: string }
/** Creative nudges, not a forbidden-note quiz. */
export const NEXT_CHALLENGES: Challenge[] = [
  { id: 'other-way', text: '往另一個方向走' },
  { id: 'pause', text: '先停一下再說' },
  { id: 'long', text: '把下一個音拉得很長' },
  { id: 'same-new-rhythm', text: '同一個音，但換節奏' },
  { id: 'free', text: '不設限制，畫你聽到的' },
];

export interface NextRound { from: Mel; at: number; prefix: Mel; hidden: Mel; length: number }

/** The line up to `at` (what is heard) and the hidden rest (only for the A/B afterwards). */
export function nextRound(from: Mel, at: number): NextRound {
  const before = slice(from, 0, at, 'cut').mel;
  return { from, at, prefix: { notes: before.notes, lengthTicks: from.lengthTicks }, hidden: slice(from, at, from.lengthTicks, 'cut').mel, length: from.lengthTicks };
}

/** What the person did next, compared to the hidden original — information, never a verdict. */
export function compareNext(r: NextRound, answer: Mel): { wrote: number; sameAsOriginal: boolean; message: string } {
  const mine = sorted(answer).filter((n) => n.startTick >= r.at);
  if (!mine.length) return { wrote: 0, sameAsOriginal: false, message: '還沒有寫下一步（留空也是一種回答）' };
  const orig = sorted(r.hidden)[0];
  const same = !!orig && Math.abs(orig.pitch - mine[0].pitch) < 0.5 && orig.startTick + r.at === mine[0].startTick;
  return { wrote: mine.length, sameAsOriginal: same, message: same ? '你的第一個音和原本的一樣：可以就這樣留著，或換條路試試' : `你寫了 ${mine.length} 個音的新下一步` };
}

// ── 三個音的宇宙 (10.2) ──────────────────────────────────────────────────

/** Three pitches from the world's key (or the harmony there), spread inside about an octave. */
export function threeNotes(space: PitchSpace, seed: number, tick = 0): number[] {
  const rng = makeRng(seed);
  const core = space.coreAt(tick);
  const c = Math.round((space.low + space.high) / 2);
  if (core && core.length >= 3 && rng.next() < 0.5) {
    const ps = core.slice(0, 3).map((pc) => { let p = c - 6 + ((pc - (c - 6)) % 12 + 12) % 12; return p; }).sort((a, b) => a - b);
    if (new Set(ps).size === 3) return ps;
  }
  for (let k = 0; k < 40; k++) {
    const a = space.snap(c - 5 + Math.floor(rng.next() * 6), tick);
    const b = space.step(a, 1 + Math.floor(rng.next() * 3), tick);
    const d = space.step(b, 1 + Math.floor(rng.next() * 3), tick);
    const set = [...new Set([a, b, d])].sort((x, y) => x - y);
    if (set.length === 3 && set[2] - set[0] >= 4 && set[2] - set[0] <= 12) return set;
  }
  return [space.snap(c - 3, tick), space.snap(c, tick), space.snap(c + 4, tick)];
}

/** Three pitches taken from a line the person likes (its most used ones). */
export function threeFrom(m: Mel): number[] {
  const count = new Map<number, number>();
  for (const n of m.notes) count.set(Math.round(n.pitch), (count.get(Math.round(n.pitch)) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3).map(([p]) => p).sort((a, b) => a - b);
}

/**
 * Which notes leave the universe. With `octaves`, the same pitch class in another octave stays
 * inside (then it is no longer three absolute pitches — the UI says so). A glide leaves it.
 * Using fewer than all of them is fine.
 */
export function outsideUniverse(pitches: number[], m: Mel, octaves = false): string[] {
  const inside = (p: number) => pitches.some((q) => (octaves ? Math.abs(((p - q) % 12 + 12) % 12) < 0.01 || Math.abs(((p - q) % 12 + 12) % 12 - 12) < 0.01 : Math.abs(p - q) < 0.01));
  return m.notes.filter((n) => !inside(n.pitch) || (n.pitchCurve?.some((c) => c.semitones !== 0) ?? false)).map((n) => n.id);
}

/** 「節奏不變換音高」: the same rhythm with the universe's pitches in another order. */
export function rhythmKeepPitchesNew(m: Mel, pitches: number[], seed: number): Mel {
  const rng = makeRng(seed);
  const s = sorted(m);
  return { lengthTicks: m.lengthTicks, notes: s.map((n) => ({ ...n, pitch: pitches[Math.floor(rng.next() * pitches.length)], pitchCurve: undefined })).map((n) => { const { pitchCurve: _c, ...r } = n; return r; }) };
}

/** 「音高不變換節奏」: the same pitch order on a new even / dotted / syncopated rhythm. */
export function pitchesKeepRhythmNew(m: Mel, kind: 'even' | 'dotted' | 'sync'): Mel {
  const s = sorted(m);
  const L = m.lengthTicks;
  const n = s.length;
  if (!n) return m;
  const unit = Math.max(120, Math.floor(L / n / 120) * 120);
  const pattern = kind === 'even' ? [unit] : kind === 'dotted' ? [Math.round(unit * 1.5 / 60) * 60, Math.round(unit * 0.5 / 60) * 60] : [Math.round(unit * 0.75 / 60) * 60, Math.round(unit * 1.25 / 60) * 60];
  let t = kind === 'sync' ? Math.min(240, unit / 2) : 0;
  const out: Note[] = [];
  s.forEach((x, i) => {
    const d = Math.max(60, pattern[i % pattern.length]);
    if (t >= L) return;
    out.push({ ...x, startTick: t, durationTicks: Math.max(1, Math.min(L - t, Math.round(d * 0.92))), pitchCurve: undefined });
    t += d;
  });
  return { lengthTicks: L, notes: out.map((x) => { const { pitchCurve: _c, ...r } = x; return r; }) };
}

// ── 半成品花園 (10.3) ────────────────────────────────────────────────────

export interface Gap { from: Mel; a: number; b: number; given: Mel; hidden: Mel; cut: number; crossing: 'cut' | 'whole' }

/**
 * A copy of the line with [a, b) taken out (fixed length, context before AND after kept).
 * Notes crossing the gap are cut at its edges ('cut') or kept whole and the gap shrinks to
 * avoid them ('whole') — stated either way; no curve is left illegal.
 */
export function makeGap(from: Mel, a: number, b: number, crossing: 'cut' | 'whole' = 'cut'): Gap {
  let A = Math.max(0, Math.min(a, b)), B = Math.min(from.lengthTicks, Math.max(a, b));
  if (crossing === 'whole') {
    for (const n of from.notes) {
      if (n.startTick < A && noteEnd(n) > A) A = Math.min(B, noteEnd(n));
      if (n.startTick < B && noteEnd(n) > B && n.startTick >= A) B = Math.max(A, n.startTick);
    }
  }
  const before = slice(from, 0, A, 'cut');
  const after = slice(from, B, from.lengthTicks, 'cut');
  const hidden = slice(from, A, B, 'cut');
  const notes = [...before.mel.notes, ...after.mel.notes.map((n) => ({ ...n, startTick: n.startTick + B }))];
  return { from, a: A, b: B, given: { notes, lengthTicks: from.lengthTicks }, hidden: hidden.mel, cut: crossing === 'cut' ? before.cut + after.cut : 0, crossing };
}

/** A gap in a seed: roughly the middle third, on note boundaries. */
export function seedGap(def: SeedDef, seed: number): Gap {
  const full = seedMel(def);
  const s = sorted(full);
  const rng = makeRng(seed);
  const i = Math.max(1, Math.min(s.length - 2, Math.floor(s.length * (0.3 + rng.next() * 0.2))));
  const j = Math.min(s.length - 1, i + Math.max(1, Math.round(s.length / 3)));
  return makeGap(full, s[i].startTick, j < s.length ? s[j].startTick : full.lengthTicks, 'whole');
}

export function describeFill(g: Gap, answer: Mel): string {
  const inGap = answer.notes.filter((n) => n.startTick >= g.a && n.startTick < g.b).length;
  return inGap ? `缺口裡有 ${inGap} 個你的音` : '缺口留空（安靜也是一種回答）';
}

// ── 旋律接龍 (10.4) ──────────────────────────────────────────────────────

/** The garden's answer (2–4 candidates the person may use, edit or ignore); shares §8's engine. */
export function chainAnswers(m: Mel, space: PitchSpace, seed: number, o: { bars?: number; gap?: number; count?: number; prefs?: EnvPrefs } = {}): Mel[] {
  const dirs: GrowDir[] = ['answer', 'continue', 'turn', 'hesitate'];
  const count = Math.max(2, Math.min(4, o.count ?? 3));
  const out: Mel[] = [];
  for (let i = 0; i < dirs.length && out.length < count; i++) {
    const b = extend({ parent: m, parentId: 'chain', dir: dirs[i], addTicks: (o.bars ?? 1) * BAR, startOffset: o.gap ?? 0, space, prefs: o.prefs ?? NEUTRAL, seed: seed + i * 7919, count: 1 });
    if (b.candidates[0]) out.push(b.candidates[0].mel);
  }
  return out;
}

export interface Turn { who: 'me' | 'garden'; a: number; b: number; kept: boolean }

/** The rounds so far as stripes (who wrote which bars). */
export function addTurn(turns: Turn[], who: Turn['who'], a: number, b: number): Turn[] {
  return [...turns, { who, a, b, kept: true }];
}

// ── 手工突變 (10.5) ──────────────────────────────────────────────────────

export type OneChange = { ok: true; kind: 'pitch' | 'duration' | 'velocity' | 'time' | 'rest' | 'fill'; noteId: string | null; text: string } | { ok: false; text: string };

/** Was exactly one thing changed (one note's pitch, length, level or time, or one rest)? Never blocks: it only says. */
export function oneChange(parent: Mel, mine: Mel): OneChange {
  const d = diff(parent, mine);
  if (!d.changed.size && !d.added.size && !d.removed && parent.lengthTicks === mine.lengthTicks) return { ok: false, text: '還沒有改動' };
  if (d.removed === 1 && !d.added.size && !d.changed.size) return { ok: true, kind: 'rest', noteId: null, text: '把一個音變成休止' };
  if (d.added.size === 1 && !d.removed && !d.changed.size) return { ok: true, kind: 'fill', noteId: [...d.added][0], text: '在一個休止裡放了一個音' };
  if (d.changed.size === 1 && !d.added.size && !d.removed) {
    const id = [...d.changed][0];
    const p = parent.notes.find((n) => n.id === id)!, m = mine.notes.find((n) => n.id === id)!;
    const kinds = [Math.abs(p.pitch - m.pitch) > 1e-6 || JSON.stringify(p.pitchCurve ?? []) !== JSON.stringify(m.pitchCurve ?? []) ? 'pitch' : '', p.durationTicks !== m.durationTicks ? 'duration' : '', Math.abs(p.velocity - m.velocity) > 1e-6 ? 'velocity' : '', p.startTick !== m.startTick ? 'time' : ''].filter(Boolean) as Array<'pitch' | 'duration' | 'velocity' | 'time'>;
    const name = { pitch: '高低', duration: '長短', velocity: '力度', time: '時間' };
    if (kinds.length === 1) return { ok: true, kind: kinds[0], noteId: id, text: `改了一顆音的${name[kinds[0]]}` };
    return { ok: false, text: `同一顆音改了 ${kinds.map((k) => name[k]).join('和')}（可以照樣保留，或回到一次一個）` };
  }
  const n = d.changed.size + d.added.size + d.removed;
  return { ok: false, text: `這次動了 ${n} 個地方（可以照樣保留，或回到一次一個）` };
}

// ── 換條路 (10.7, P1) ────────────────────────────────────────────────────

/** Local constraints offered when the person presses 「換條路」. Not detection, not a ban. */
export const HABIT_TURNS: Challenge[] = [
  { id: 'accent', text: '把重音移到另一拍' },
  { id: 'tail', text: '讓句尾往反方向走' },
  { id: 'one-less', text: '少一個音' },
  { id: 'long-rest', text: '留一段長長的空白' },
  { id: 'world', text: '換一個背景世界再聽' },
  { id: 'three', text: '只用三個音' },
];

export const pickTurn = (seed: number, not?: string): Challenge => { const pool = HABIT_TURNS.filter((c) => c.id !== not); return pool[Math.floor(makeRng(seed).next() * pool.length)]; };
