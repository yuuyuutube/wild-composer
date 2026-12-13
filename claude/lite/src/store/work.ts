/**
 * A Lite work (pure model, no storage, no audio).
 *
 * The work stores CONCRETE music: every candidate on screen, every pick and the finished score
 * hold real notes / hits / chords, plus the material id, seed and engine version that made them
 * (provenance). Re-opening a work never re-runs a generator; a later engine only changes new
 * candidates.
 *
 * Candidate decks: each step has the 9 materials in a shuffled order. A round shows 3; a redraw
 * replaces the cards that are not kept with the next unseen materials — so the first round plus
 * two redraws (with nothing kept) has shown all nine. After that a fresh order starts, never
 * repeating the exact three on screen.
 *
 * Dependencies: melodyA is realised on the accompaniment's chords, melodyB on both. Changing the
 * accompaniment (or melody A) re-realises the later melodies — the same chosen material, written
 * again for the new chords — and rebuilds those decks, so new chords never play with old notes.
 * Choosing the card that is already chosen changes nothing.
 */
import { makeRng } from '@core/domain/rng';
import type { GenreDef } from '../music/catalog';
import { genre, materials } from '../music/genres';
import { ENGINE_VERSION, buildScore, makeArrange, makeEnding, makeHarmony, makeMelodyA, makeMelodyB, makeRhythm, type BuildInput } from '../music/song';
import type { ArrangePick, EndingPick, GenreId, HarmonyPick, MelodyPick, RhythmPick, Score, StepId } from '../music/types';
import { STEPS } from '../music/types';

export const WORK_FORMAT = 'claude.wild-composer.lite-work';
export const WORK_SCHEMA = 1;

export interface Picks {
  harmony?: HarmonyPick;
  rhythm?: RhythmPick;
  melodyA?: MelodyPick;
  melodyB?: MelodyPick;
  arrange?: ArrangePick;
  ending?: EndingPick;
}
type PickOf<S extends StepId> = NonNullable<Picks[S]>;

export interface Candidate<S extends StepId = StepId> {
  /** Unique inside the work. */
  id: string;
  materialId: string;
  seed: number;
  pick: PickOf<S>;
  /** Engine that made the notes. */
  engine: string;
  /** For melodies: the accompaniment / melody A candidate they were written on. */
  basis?: string;
}

export interface Deck {
  order: string[];
  cursor: number;
  cycle: number;
  shown: Candidate[];
  kept: string[];
  /** How many materials have been seen in this deck (for "9 of 9 heard"). */
  seen: string[];
  basis?: string;
}

export interface Work {
  format: typeof WORK_FORMAT;
  schema: number;
  id: string;
  name: string;
  genre: GenreId;
  key: number;
  seed: number;
  createdAt: string;
  updatedAt: string;
  status: 'draft' | 'done';
  /** Index into STEPS of the step on screen (6 = done page). */
  step: number;
  /** Version chain: the first work of the chain, and this one's number (1 = original). */
  rootId: string;
  version: number;
  parentId?: string;
  picks: Picks;
  /** Candidate id of each pick (for highlighting the chosen card). */
  chosen: Partial<Record<StepId, string>>;
  decks: Partial<Record<StepId, Deck>>;
  /** Finished, fully concrete piece (set when the last step is chosen). */
  score?: Score;
  provenance: { engine: string; app: string; createdWith: string; repairedFrom?: string; importedFrom?: string };
  /** Mode the work was created in. */
  mode: 'wizard' | 'quick';
}

const nowIso = () => new Date().toISOString();
export const newId = (rng = makeRng((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0)): string =>
  `w${Date.now().toString(36)}${Math.floor(rng.next() * 36 ** 6).toString(36).padStart(6, '0')}`;

export const APP_REV: string = typeof __BUILD__ !== 'undefined' ? __BUILD__.rev : 'dev';

export function createWork(gid: GenreId, seed: number, mode: Work['mode'] = 'wizard', id = newId()): Work {
  const g = genre(gid);
  const rng = makeRng(seed ^ g.salt);
  const key = g.keys[Math.floor(rng.next() * g.keys.length)];
  const t = nowIso();
  const w: Work = {
    format: WORK_FORMAT, schema: WORK_SCHEMA, id, name: '', genre: gid, key, seed: seed >>> 0,
    createdAt: t, updatedAt: t, status: 'draft', step: 0, rootId: id, version: 1,
    picks: {}, chosen: {}, decks: {},
    provenance: { engine: ENGINE_VERSION, app: APP_REV, createdWith: `lite ${APP_REV}` },
    mode,
  };
  ensureDeck(w, 'harmony');
  return w;
}

// ── decks ───────────────────────────────────────────────────────────────

const hash = (...xs: Array<number | string>): number => {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    const s = String(x);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= 0x9e; h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
};

function shuffled(ids: string[], seed: number): string[] {
  const rng = makeRng(seed);
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** What a step's candidates depend on (a changed basis rebuilds the deck). */
function basisOf(w: Work, step: StepId): string | undefined {
  if (step === 'melodyA') return w.chosen.harmony;
  if (step === 'melodyB') return `${w.chosen.harmony}|${w.chosen.melodyA}`;
  return undefined;
}

export function canStart(w: Work, step: StepId): boolean {
  if (step === 'melodyA') return !!w.picks.harmony;
  if (step === 'melodyB') return !!w.picks.harmony && !!w.picks.melodyA;
  return true;
}

/** Make one concrete candidate (pure). */
export function makeCandidate(w: Work, step: StepId, materialId: string, cycle: number): Candidate {
  const g = genre(w.genre);
  const seed = hash(w.seed, step, materialId, cycle, w.picks.harmony?.materialId ?? '', w.picks.melodyA?.materialId ?? '');
  const id = `${step}:${materialId}:${cycle}:${(seed % 1679616).toString(36)}`;
  const base = { id, materialId, seed, engine: ENGINE_VERSION } as const;
  switch (step) {
    case 'harmony': return { ...base, pick: makeHarmony(g, g.harmony.find((m) => m.id === materialId)!, w.key, seed) };
    case 'rhythm': return { ...base, pick: makeRhythm(g.rhythm.find((m) => m.id === materialId)!, seed) };
    case 'melodyA': return { ...base, basis: basisOf(w, step), pick: makeMelodyA(g, g.melodyA.find((m) => m.id === materialId)!, w.picks.harmony!, seed) };
    case 'melodyB': return { ...base, basis: basisOf(w, step), pick: makeMelodyB(g, g.melodyB.find((m) => m.id === materialId)!, w.picks.harmony!, w.picks.melodyA!, seed) };
    case 'arrange': return { ...base, pick: makeArrange(g.arrange.find((m) => m.id === materialId)!, seed) };
    case 'ending': return { ...base, pick: makeEnding(g.ending.find((m) => m.id === materialId)!, seed) };
  }
}

/** The deck of a step, built (or rebuilt when its basis changed). */
export function ensureDeck(w: Work, step: StepId): Deck | null {
  if (!canStart(w, step)) return null;
  const basis = basisOf(w, step);
  let d = w.decks[step];
  if (d && d.basis === basis) return d;
  const ids = materials(genre(w.genre), step).map((m) => m.id);
  if (!d) {
    d = { order: shuffled(ids, hash(w.seed, step, 'order')), cursor: 0, cycle: 0, shown: [], kept: [], seen: [], basis };
    w.decks[step] = d;
    fill(w, step, d);
  } else {
    // same cards (same materials, same order), written again on the new basis; keeps are kept
    d.basis = basis;
    d.shown = d.shown.map((c) => makeCandidate(w, step, c.materialId, Number(c.id.split(':')[2]) || 0));
    d.kept = d.kept.map((id) => d!.shown.find((c) => c.materialId === id.split(':')[1])?.id).filter((x): x is string => !!x);
  }
  return d;
}

function nextMaterial(w: Work, step: StepId, d: Deck, onScreen: Set<string>, avoidSet: Set<string> | null): string {
  for (let guard = 0; guard < 40; guard++) {
    if (d.cursor >= d.order.length) {
      d.cycle++;
      d.order = shuffled(d.order, hash(w.seed, step, 'order', d.cycle));
      d.cursor = 0;
    }
    const id = d.order[d.cursor++];
    if (onScreen.has(id)) continue;
    if (avoidSet && avoidSet.has(id) && guard < 20) continue;
    return id;
  }
  return d.order.find((x) => !onScreen.has(x)) ?? d.order[0];
}

function fill(w: Work, step: StepId, d: Deck, previous: Set<string> | null = null) {
  const keptSet = new Set(d.kept);
  const shown = d.shown.filter((c) => keptSet.has(c.id));
  const onScreen = new Set(shown.map((c) => c.materialId));
  // a redraw must not give back the exact same three: after a wrap, skip the ones just shown
  while (shown.length < 3) {
    const wrapped = d.cursor >= d.order.length;
    const mid = nextMaterial(w, step, d, onScreen, wrapped || d.cycle > 0 ? previous : null);
    onScreen.add(mid);
    shown.push(makeCandidate(w, step, mid, d.cycle));
    if (!d.seen.includes(mid)) d.seen.push(mid);
  }
  d.shown = shown;
}

/** 重新抽選: replace the cards that are not kept. */
export function redraw(w: Work, step: StepId): Deck | null {
  const d = ensureDeck(w, step);
  if (!d) return null;
  const prev = new Set(d.shown.map((c) => c.materialId));
  fill(w, step, d, prev);
  // never the same three again
  if ([...d.shown].every((c) => prev.has(c.materialId)) && d.kept.length < 3) {
    const keep = new Set(d.kept);
    const victim = d.shown.find((c) => !keep.has(c.id));
    if (victim) {
      const onScreen = new Set(d.shown.map((c) => c.materialId));
      const mid = d.order.find((x) => !onScreen.has(x));
      if (mid) d.shown[d.shown.indexOf(victim)] = makeCandidate(w, step, mid, d.cycle);
    }
  }
  w.updatedAt = nowIso();
  return d;
}

export const MAX_KEEP = 2;
/** 保留: toggle; at most two kept, so a redraw always brings something new. */
export function toggleKeep(w: Work, step: StepId, candId: string): boolean {
  const d = w.decks[step];
  if (!d) return false;
  const i = d.kept.indexOf(candId);
  if (i >= 0) { d.kept.splice(i, 1); return true; }
  if (d.kept.length >= MAX_KEEP) return false;
  if (!d.shown.some((c) => c.id === candId)) return false;
  d.kept.push(candId);
  return true;
}

// ── choosing ────────────────────────────────────────────────────────────

/**
 * 選擇並繼續. Returns which later steps were re-written (for a short notice).
 * Choosing the already chosen candidate changes nothing.
 */
export function choose(w: Work, step: StepId, candId: string): StepId[] {
  const d = w.decks[step];
  const c = d?.shown.find((x) => x.id === candId);
  if (!d || !c) throw new Error('no such candidate');
  const idx = STEPS.indexOf(step);
  if (w.chosen[step] === candId) { w.step = Math.max(w.step, idx + 1); return []; }
  setPick(w, step, c);
  w.chosen[step] = candId;
  const changed: StepId[] = [];
  // later melodies depend on this choice
  if (step === 'harmony' || step === 'melodyA') {
    for (const s of ['melodyA', 'melodyB'] as StepId[]) {
      if (s === step || STEPS.indexOf(s) < idx) continue;
      if (!w.decks[s]) continue;
      ensureDeck(w, s);
      const prevPick = w.picks[s] as MelodyPick | undefined;
      if (prevPick) {
        const dd = w.decks[s]!;
        // the same material, written again on the new chords / new melody A
        let cand = dd.shown.find((x) => x.materialId === prevPick.materialId);
        if (!cand) { cand = makeCandidate(w, s, prevPick.materialId, dd.cycle); dd.shown[dd.shown.length - 1] = cand; }
        setPick(w, s, cand);
        w.chosen[s] = cand.id;
        changed.push(s);
      }
    }
  }
  w.step = Math.max(w.step, idx + 1);
  if (w.step < STEPS.length) ensureDeck(w, STEPS[w.step]);
  for (let i = idx + 1; i < STEPS.length; i++) if (w.decks[STEPS[i]]) ensureDeck(w, STEPS[i]);
  refreshScore(w);
  w.updatedAt = nowIso();
  return changed;
}

function setPick(w: Work, step: StepId, c: Candidate) {
  (w.picks as Record<string, unknown>)[step] = structuredClone(c.pick);
}

export const complete = (w: Work): boolean => STEPS.every((s) => !!w.picks[s]);

export function buildInput(w: Work, override: Partial<Picks> = {}): BuildInput | null {
  const p = { ...w.picks, ...override };
  if (!p.harmony || !p.rhythm || !p.melodyA || !p.melodyB || !p.arrange || !p.ending) return null;
  return { genre: genre(w.genre), harmony: p.harmony, rhythm: p.rhythm, melA: p.melodyA, melB: p.melodyB, arrange: p.arrange, ending: p.ending };
}

/** The finished piece is stored; it is rebuilt only when a pick changes. */
export function refreshScore(w: Work) {
  const input = buildInput(w);
  if (!input) { delete w.score; return; }
  w.score = buildScore(input, input.ending.kind);
}

/** Go to a step (上一步 / step bar). Only reachable steps. */
export function goto(w: Work, step: number) {
  const max = firstOpenStep(w);
  w.step = Math.max(0, Math.min(step, max));
  if (w.step < STEPS.length) ensureDeck(w, STEPS[w.step]);
  w.updatedAt = nowIso();
}

export function firstOpenStep(w: Work): number {
  const i = STEPS.findIndex((s) => !w.picks[s]);
  return i < 0 ? STEPS.length : i;
}

// ── versions, quick mode ────────────────────────────────────────────────

/** 修改作品: a finished work is never edited in place; a new version opens. */
export function newVersion(w: Work, siblings: Work[]): Work {
  const v = structuredClone(w);
  v.id = newId();
  v.parentId = w.id;
  v.rootId = w.rootId;
  v.version = Math.max(w.version, ...siblings.filter((s) => s.rootId === w.rootId).map((s) => s.version)) + 1;
  v.status = 'draft';
  v.step = 0;
  v.createdAt = v.updatedAt = nowIso();
  return v;
}

/** 隨機產生一首: the same six decks, one card drawn at random from each round. */
export function quickWork(gid: GenreId, seed: number): Work {
  const w = createWork(gid, seed, 'quick');
  const rng = makeRng(seed ^ 0x51c);
  for (const s of STEPS) {
    const d = ensureDeck(w, s)!;
    const c = d.shown[Math.floor(rng.next() * d.shown.length)];
    choose(w, s, c.id);
  }
  w.step = STEPS.length;
  refreshScore(w);
  w.status = 'done';
  return w;
}

export function sceneName(w: Pick<Work, 'genre'>): string { return genre(w.genre).scene; }
export const genreOf = (w: Pick<Work, 'genre'>): GenreDef => genre(w.genre);

/** Work duration in seconds (32 bars at the chosen tempo). */
export const workSeconds = (w: Work): number => (w.picks.rhythm ? (32 * 4 * 60) / w.picks.rhythm.tempo : 0);
