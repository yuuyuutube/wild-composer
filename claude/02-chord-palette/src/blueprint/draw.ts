/**
 * Drawing recipes (pure). Four ways in:
 *   random   – three different recipes (different styles, lengths, shapes)
 *   feeling  – recipes tagged with any of the chosen images, then diversified
 *   melody   – fit recipes (any transposition, aligned to bars) under the
 *              melody's real notes; three *tendencies*, not scores:
 *              貼合 / 對比 / 意外
 *   continue – recipes whose first chord connects to the last chord of the work
 *
 * Candidates are draws from the pool, then ordered by context and variety; the
 * same recipe is never offered twice in a round, and transposed copies of the
 * same recipe never fill a round. Same seed + same input → same round.
 */
import { makeRng } from '@core/domain/rng';
import { TICKS_PER_BAR, type Note, type Project } from '@core/domain/types';
import { harmonyOf, refTrackIds } from '@core/harmony/model';
import { chordPcs, m12 } from './chords';
import { RECIPES, type Mood, type Recipe } from './recipes';
import { prefs } from '@core/library/prefs';

/** The user's own marks: hidden or disliked recipes are never drawn (Curator Mode). */
export const recipeAllowed = (r: Recipe) => { const p = prefs(); const k = `recipe:${r.id}`; return !p.hidden.includes(k) && p.rating[k] !== 'dislike'; };

export type DrawMode = 'random' | 'feeling' | 'melody' | 'continue';
export type Tendency = 'fit' | 'contrast' | 'surprise';

export const TENDENCY_NAMES: Record<Tendency, string> = { fit: '貼合', contrast: '對比', surprise: '意外' };

export interface DrawCard {
  key: string;
  recipeId: string;
  transpose: number;
  tendency?: Tendency;
  /** Plain words: why this one (no theory). */
  reason: string;
  /** For melody fits: share of weighted melody that sits on chord or colour tones (0–1). */
  fit?: number;
}

export interface DrawInput {
  mode: DrawMode;
  seed: number;
  moods?: Mood[];
  /** Recipes to leave out (kept cards, last round). */
  exclude?: string[];
  pool?: Recipe[];
  count?: number;
}

const key = (id: string, t: number) => `${id}@${m12(t)}`;

/** Pick `n` with different styles first (then different lengths), seeded. */
function diversify(sorted: Recipe[], n: number, seed: number): Recipe[] {
  const rng = makeRng(seed ^ 0xd1ce);
  const out: Recipe[] = [];
  const styles = new Set<string>();
  const lens = new Set<number>();
  for (const pass of [0, 1, 2]) {
    for (const r of sorted) {
      if (out.length >= n) break;
      if (out.includes(r)) continue;
      if (pass === 0 && (styles.has(r.style) || lens.has(r.lengthTicks)) && rng.next() < 0.85) continue;
      if (pass === 1 && styles.has(r.style)) continue;
      out.push(r); styles.add(r.style); lens.add(r.lengthTicks);
    }
  }
  return out;
}

function shuffle<T>(a: T[], seed: number): T[] {
  const rng = makeRng(seed);
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export function drawRandom(i: DrawInput): DrawCard[] {
  const pool = (i.pool ?? RECIPES).filter((r) => recipeAllowed(r) && !(i.exclude ?? []).includes(r.id));
  return diversify(shuffle(pool, i.seed), i.count ?? 3, i.seed).map((r) => ({ key: key(r.id, 0), recipeId: r.id, transpose: 0, reason: '' }));
}

export function drawFeeling(i: DrawInput): DrawCard[] {
  const moods = i.moods ?? [];
  const pool = (i.pool ?? RECIPES).filter((r) => recipeAllowed(r) && !(i.exclude ?? []).includes(r.id));
  const rng = makeRng(i.seed ^ 0xfee1);
  const scored = pool.map((r) => ({ r, s: r.moods.filter((m) => moods.includes(m)).length + rng.next() * 0.9 })).filter((x) => !moods.length || x.s >= 1);
  scored.sort((a, b) => b.s - a.s);
  const picked = diversify(scored.map((x) => x.r), i.count ?? 3, i.seed);
  return picked.map((r) => ({ key: key(r.id, 0), recipeId: r.id, transpose: 0, reason: '' }));
}

// ── melody fitting ──

export interface MelodyFacts {
  notes: Array<{ pc: number; start: number; dur: number; w: number; held: boolean }>;
  micro: boolean;
  lengthTicks: number;
}

/** Read the melody's real notes: weight by length, downbeat and beat; between-semitone notes are unknown. */
export function melodyFacts(p: Project): MelodyFacts {
  const ids = new Set(refTrackIds(p));
  const mel: Note[] = p.notes.filter((n) => ids.has(n.trackId));
  let micro = 0;
  const notes = mel.flatMap((n) => {
    if (Math.abs(n.pitch - Math.round(n.pitch)) > 0.15 || (n.pitchCurve && n.pitchCurve.some((c) => Math.abs(c.semitones) > 0.3))) { micro++; return []; }
    const inBar = n.startTick % TICKS_PER_BAR;
    const beat = inBar % 960 === 0;
    const down = inBar === 0;
    const held = n.durationTicks >= 720 || beat;
    const w = Math.min(4, n.durationTicks / 480) * (down ? 1.6 : beat ? 1.25 : 0.7) * (0.6 + 0.4 * n.velocity);
    return [{ pc: m12(n.pitch), start: n.startTick, dur: n.durationTicks, w, held }];
  });
  return { notes, micro: mel.length > 0 && micro / mel.length > 0.3, lengthTicks: p.lengthTicks };
}

/** How the melody sits on a recipe looped from bar 1 at a transposition (0–1, plus clash share). */
export function fitScore(m: MelodyFacts, r: Recipe, t: number): { fit: number; clash: number } {
  let total = 0; let good = 0; let clash = 0;
  for (const n of m.notes) {
    const pos = n.start % r.lengthTicks;
    const c = r.chords.find((x) => pos >= x.start && pos < x.start + x.dur) ?? r.chords[0];
    const core = chordPcs(c.root + t, c.intervals.filter((i) => i < 12), c.bassPc === null ? null : c.bassPc + t);
    const colour = c.intervals.filter((i) => i >= 12).map((i) => m12(c.root + t + i));
    total += n.w;
    if (core.includes(n.pc)) good += n.w;
    else if (colour.includes(n.pc)) good += n.w * 0.7;
    else if (n.held && core.some((x) => m12(n.pc - x) === 1)) clash += n.w; // a held semitone above a chord tone rubs
    else if (!n.held) good += n.w * 0.35; // passing notes are welcome
  }
  return total ? { fit: good / total, clash: clash / total } : { fit: 0, clash: 0 };
}

export function drawForMelody(p: Project, i: DrawInput): { cards: DrawCard[]; note?: string } {
  const m = melodyFacts(p);
  if (!m.notes.length) return { cards: drawRandom(i), note: m.micro ? '旋律裡大多是半音之間的音，沒辦法判斷搭配，先隨便抽三張' : '還沒有旋律，先隨便抽三張' };
  const pool = (i.pool ?? RECIPES).filter((r) => recipeAllowed(r) && !(i.exclude ?? []).includes(r.id));
  const rng = makeRng(i.seed ^ 0x3e1);
  const scored = pool.map((r) => {
    let best = { t: 0, fit: -1, clash: 1 };
    for (let t = 0; t < 12; t++) {
      const s = fitScore(m, r, t);
      if (s.fit - s.clash > best.fit - best.clash) best = { t, ...s };
    }
    return { r, ...best, v: best.fit - best.clash + rng.next() * 0.04 };
  }).sort((a, b) => b.v - a.v);
  if (!scored.length) return { cards: [] };
  const top = scored[0];
  const cards: DrawCard[] = [{ key: key(top.r.id, top.t), recipeId: top.r.id, transpose: top.t, tendency: 'fit', fit: top.fit, reason: '最貼著你的長音和重拍' }];
  // what the harmony really is under THIS melody (looped / cut to its length): two cards must never sound the same here
  const heard = (r: Recipe, t: number) => { const out: string[] = []; for (let at = 0; at < m.lengthTicks; at += 960) { const pos = at % r.lengthTicks; const c = r.chords.find((x) => pos >= x.start && pos < x.start + x.dur) ?? r.chords[0]; out.push(chordPcs(c.root + t, c.intervals, c.bassPc === null ? null : c.bassPc + t).join('.')); } return out.join('|'); };
  const used = new Set([heard(top.r, top.t)]);
  const fresh = (x: { r: Recipe; t: number }) => !used.has(heard(x.r, x.t));
  const far = (r: Recipe) => r.style !== top.r.style && r.chords.length !== top.r.chords.length;
  const contrast = scored.find((x) => x !== top && far(x.r) && x.v >= top.v * 0.75 && fresh(x)) ?? scored.find((x) => x !== top && fresh(x));
  if (contrast) used.add(heard(contrast.r, contrast.t));
  if (contrast) cards.push({ key: key(contrast.r.id, contrast.t), recipeId: contrast.r.id, transpose: contrast.t, tendency: 'contrast', fit: contrast.fit, reason: '也合得來，但走另一種路' });
  const wildStyles = ['jazz', 'neosoul', 'artpop', 'experimental', 'cinematic', 'ambient'];
  const surp = shuffle(scored.filter((x) => !cards.some((c) => c.recipeId === x.r.id) && wildStyles.includes(x.r.style) && x.v >= top.v * 0.45 && fresh(x)), i.seed)[0]
    ?? scored.find((x) => !cards.some((c) => c.recipeId === x.r.id) && fresh(x));
  if (surp) cards.push({ key: key(surp.r.id, surp.t), recipeId: surp.r.id, transpose: surp.t, tendency: 'surprise', fit: surp.fit, reason: '和旋律之間會有一點摩擦或意外' });
  if (surp) used.add(heard(surp.r, surp.t));
  while (cards.length < (i.count ?? 3)) {
    const x = scored.find((y) => !cards.some((c) => c.recipeId === y.r.id) && fresh(y)) ?? scored.find((y) => !cards.some((c) => c.recipeId === y.r.id));
    if (!x) break;
    cards.push({ key: key(x.r.id, x.t), recipeId: x.r.id, transpose: x.t, tendency: 'contrast', fit: x.fit, reason: '另一種搭法' });
  }
  return { cards, note: m.micro ? '旋律裡有些半音之間的音，搭配只看其他的音' : undefined };
}

// ── continuing what is there ──

export function drawContinue(p: Project, i: DrawInput): { cards: DrawCard[]; note?: string } {
  const h = harmonyOf(p);
  const rs = (h?.regions ?? []).filter((r) => r.upper.length).sort((a, b) => a.start - b.start);
  const last = rs[rs.length - 1];
  if (!last) return { cards: drawRandom(i), note: '還沒有和聲，先隨便抽三張' };
  const lastPcs = new Set([...last.upper, ...(last.bass === null ? [] : [last.bass])].map(m12));
  const lastRoot = m12(last.root);
  const pool = (i.pool ?? RECIPES).filter((r) => recipeAllowed(r) && !(i.exclude ?? []).includes(r.id));
  const rng = makeRng(i.seed ^ 0xc0e);
  const scored = pool.map((r) => {
    let best = { t: 0, v: -Infinity, common: 0 };
    for (let t = 0; t < 12; t++) {
      const c = r.chords[0];
      const pcs = chordPcs(c.root + t, c.intervals, c.bassPc === null ? null : c.bassPc + t);
      const common = pcs.filter((x) => lastPcs.has(x)).length;
      const motion = m12(c.root + t - lastRoot);
      const same = motion === 0 && common === pcs.length;
      const v = common * 0.6 + ([5, 7, 2, 10, 9, 3].includes(motion) ? 0.8 : 0) - (same ? 3 : 0) + rng.next() * 0.3;
      if (v > best.v) best = { t, v, common };
    }
    return { r, ...best };
  }).sort((a, b) => b.v - a.v);
  const picked = diversify(scored.map((x) => x.r), i.count ?? 3, i.seed);
  return {
    cards: picked.map((r) => { const s = scored.find((x) => x.r === r)!; return { key: key(r.id, s.t), recipeId: r.id, transpose: s.t, reason: s.common ? `和最後一格共用 ${s.common} 個聲音` : '從最後一格轉個方向' }; }),
  };
}

export function draw(p: Project, i: DrawInput): { cards: DrawCard[]; note?: string } {
  switch (i.mode) {
    case 'random': return { cards: drawRandom(i) };
    case 'feeling': return { cards: drawFeeling(i) };
    case 'melody': return drawForMelody(p, i);
    case 'continue': return drawContinue(p, i);
  }
}
