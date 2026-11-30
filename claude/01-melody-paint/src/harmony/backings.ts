/**
 * Phase 1.2 backing cards (pure). Seven short progressions from the brief,
 * written as 02 harmony regions (one bar each), so a backing in 01 is the same
 * data 02 edits: it opens in 02 as editable strips, and 02's harmony-only export
 * opens here as a backing without conversion.
 *
 * Roots are reference pitch classes (C = 0); the user never needs to know them.
 */
import { TICKS_PER_BAR, EXT, type Project } from '../domain/types';
import { ensureHarmony, harmonyOf, makeRegion, placeRegion, removeRegion, snapOf, type HarmonyData, type RegionVoicing } from './model';
import { SWATCHES, type SwatchDef } from './swatches';
import type { PerfId } from './performance';
import type { BassChoice } from './voicing';

type Q = 'maj' | 'min' | 'maj7' | 'm7' | '7';
const Q_INTERVALS: Record<Q, number[]> = { maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10] };
const Q_SWATCH: Record<Q, string> = { maj: 'dawn', min: 'rain', maj7: 'photo', m7: 'letter', '7': 'question' };

export interface BackingChord { root: number; q: Q; bass?: BassChoice; label: string }

export interface BackingCard {
  id: string;
  name: string;
  hint: string;
  chords: BackingChord[];
  /** Ticks per chord (one bar). */
  slot: number;
}

const c = (root: number, q: Q, label: string, bass?: BassChoice): BackingChord => ({ root, q, label, bass });

export const BACKINGS: BackingCard[] = [
  { id: 'pop-loop', name: '開窗', hint: '熟悉、開闊的循環', slot: TICKS_PER_BAR, chords: [c(0, 'maj', 'C'), c(7, 'maj', 'G'), c(9, 'min', 'Am'), c(5, 'maj', 'F')] },
  { id: 'nostalgic', name: '舊照片', hint: '溫暖、像回憶', slot: TICKS_PER_BAR, chords: [c(0, 'maj', 'C'), c(9, 'min', 'Am'), c(5, 'maj', 'F'), c(7, 'maj', 'G')] },
  { id: 'minor-start', name: '獨行', hint: '從比較暗的顏色開始', slot: TICKS_PER_BAR, chords: [c(9, 'min', 'Am'), c(5, 'maj', 'F'), c(0, 'maj', 'C'), c(7, 'maj', 'G')] },
  {
    id: 'canon-variant', name: '小小旅程', hint: '八格的長句，低音一步一步往下走', slot: TICKS_PER_BAR,
    chords: [c(0, 'maj', 'C'), c(7, 'maj', 'G/B', 'third'), c(9, 'min', 'Am'), c(4, 'min', 'Em/G', 'third'), c(5, 'maj', 'F'), c(0, 'maj', 'C/E', 'third'), c(2, 'min', 'Dm'), c(7, 'maj', 'G')],
  },
  { id: 'royal', name: '青春的陰影', hint: '明亮裡帶著一點酸', slot: TICKS_PER_BAR, chords: [c(5, 'maj7', 'Fmaj7'), c(7, '7', 'G7'), c(4, 'm7', 'Em7'), c(9, 'm7', 'Am7')] },
  { id: 'city-night', name: '深夜散步', hint: '城市的夜，帶一點藍', slot: TICKS_PER_BAR, chords: [c(5, 'maj7', 'Fmaj7'), c(4, '7', 'E7'), c(9, 'm7', 'Am7'), c(0, '7', 'C7')] },
  { id: 'return-home', name: '回家的路', hint: '第三格回到家，第四格停在那裡', slot: TICKS_PER_BAR, chords: [c(2, 'm7', 'Dm7'), c(7, '7', 'G7'), c(0, 'maj7', 'Cmaj7'), c(0, 'maj7', 'Cmaj7')] },
];

export const backingById = (id: string) => BACKINGS.find((b) => b.id === id);
export const cardLength = (b: BackingCard) => b.chords.length * b.slot;

/** Per-work backing record (namespaced extension; not a shared contract). */
export interface BackingInfo {
  version: 1;
  /** Tracks that form the backing (locked against drawing / selecting by default). */
  trackIds: string[];
  source: 'preset' | 'import';
  card?: string;
  title: string;
  /** For imports: where it came from. */
  from?: { id: string; title: string; tempoBpm: number; lengthTicks: number };
  /** Repetitions used to fill the work (1 = played once). */
  repeats?: number;
  unlocked?: boolean;
}

const ext = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
export function backingOf(p: Project): BackingInfo | null {
  const b = ext(p).backing as BackingInfo | undefined;
  return b && b.version === 1 && Array.isArray(b.trackIds) ? b : null;
}
export function withBacking(p: Project, b: BackingInfo | null): Project {
  const e = { ...ext(p) };
  if (b) e.backing = b; else delete e.backing;
  return { ...p, extensions: { ...(p.extensions ?? {}), [EXT]: e } };
}

const swatchFor = (q: Q): SwatchDef => SWATCHES.find((s) => s.id === Q_SWATCH[q])!;

export const BACKING_VOICING: RegionVoicing = { spread: 'close', thickness: 0, bass: 'root', center: 58 };

/**
 * Put a card under the work, repeating it to fill `lengthTicks` (the last chord
 * is cut at the clip end — the caller says so before). Any previous backing
 * harmony is replaced; melody notes are never touched.
 */
export function applyBacking(p: Project, card: BackingCard, opts: { perf?: PerfId; lengthTicks?: number } = {}): Project {
  const len = opts.lengthTicks ?? p.lengthTicks;
  let q: Project = len !== p.lengthTicks ? { ...p, lengthTicks: len } : p;
  q = clearBackingHarmony(q);
  let { project, h } = ensureHarmony(q);
  q = project;
  let prev: number[] | undefined;
  let i = 0;
  for (let t = 0; t < len; t += card.slot, i++) {
    const ch = card.chords[i % card.chords.length];
    const intervals = Q_INTERVALS[ch.q];
    const dur = Math.min(card.slot, len - t);
    const r = makeRegion({
      start: t, dur, swatch: { ...snapOf(swatchFor(ch.q), intervals), name: swatchFor(ch.q).name }, root: ch.root,
      voicing: { ...BACKING_VOICING, bass: ch.bass ?? 'root' }, perf: opts.perf ?? 'held', velocity: 0.8, seed: 7 + i,
      source: { kind: 'swatch', reason: ch.label },
    }, prev, 0);
    prev = r.upper;
    const res = placeRegion(q, h, r, 'replace');
    if (res.project) { q = res.project; h = harmonyOf(q)!; }
  }
  const repeats = Math.ceil(len / cardLength(card));
  return withBacking(q, { version: 1, trackIds: [h.harmonyTrackId, h.bassTrackId], source: 'preset', card: card.id, title: card.name, repeats });
}

/** Remove the backing harmony (its regions and notes) — the melody stays. */
export function clearBackingHarmony(p: Project): Project {
  let q = p;
  let h: HarmonyData | null = harmonyOf(q);
  if (!h) return q;
  for (const r of [...h.regions]) { q = removeRegion(q, h, r.id); h = harmonyOf(q)!; }
  return q;
}

/** Remove the whole backing: harmony notes and any imported backing tracks with their notes. */
export function removeBacking(p: Project): Project {
  const b = backingOf(p);
  let q = clearBackingHarmony(p);
  if (b) {
    const h = harmonyOf(q);
    const keepHarm = new Set(h ? [h.harmonyTrackId, h.bassTrackId] : []);
    const drop = new Set(b.trackIds.filter((id) => !keepHarm.has(id)));
    if (drop.size) q = { ...q, tracks: q.tracks.filter((t) => !drop.has(t.id)), notes: q.notes.filter((n) => !drop.has(n.trackId)) };
  }
  return withBacking(q, null);
}

/** Tracks that are the backing (empty when there is none). */
export function backingTrackIds(p: Project): Set<string> {
  return new Set(backingOf(p)?.trackIds ?? []);
}

/** Locked = the backing's notes can't be drawn over, selected or erased until unlocked. */
export function isLockedTrack(p: Project, trackId: string): boolean {
  const b = backingOf(p);
  return !!b && !b.unlocked && b.trackIds.includes(trackId);
}
