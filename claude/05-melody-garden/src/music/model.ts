/**
 * A phrase, as the garden sees it: leaves on a timeline.
 * Ticks are WMF ticks (960 per beat, 4/4); pitch is a MIDI-note float; the curve is WMF's own.
 * Everything in src/music is pure: no DOM, no AudioContext, so it can be tested and reused.
 */
import type { CurvePoint, Extensions } from '@core/domain/types';

export const BEAT = 960;
export const BAR = 3840;
export const ENGINE = 'vine/1';

export interface Leaf {
  id: string;
  s: number;
  d: number;
  p: number;
  v: number;
  c?: CurvePoint[];
  /** WMF note extensions, carried untouched. */
  x?: Extensions;
}
export interface Phrase { len: number; notes: Leaf[] }

export const end = (n: Leaf) => n.s + n.d;
export const sortLeaves = (ns: Leaf[]) => [...ns].sort((a, b) => a.s - b.s || a.p - b.p || (a.id < b.id ? -1 : 1));
export const phrase = (len: number, notes: Leaf[]): Phrase => ({ len, notes: sortLeaves(notes) });
export const barsIn = (len: number) => Math.max(1, Math.ceil(len / BAR - 1e-9));
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const pc = (p: number) => ((Math.round(p) % 12) + 12) % 12;

let counter = 0;
/** Ids only have to be unique inside one phrase; the random part keeps pasted phrases apart too. */
export function leafId(): string {
  counter = (counter + 1) % 1e9;
  return `n${counter.toString(36)}${Math.floor(Math.random() * 46656).toString(36).padStart(3, '0')}`;
}
export const withFreshIds = (ns: Leaf[]): Leaf[] => ns.map((n) => ({ ...n, id: leafId() }));

/** Highest and lowest sounding pitch, curves included. */
export function rangeOf(ns: Leaf[]): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const n of ns) for (const o of [0, ...(n.c ?? []).map((x) => x.semitones)]) { lo = Math.min(lo, n.p + (n.c?.length ? o : 0)); hi = Math.max(hi, n.p + (n.c?.length ? o : 0)); }
  return ns.length ? [lo, hi] : [60, 72];
}
export const centerOf = (ns: Leaf[]) => (ns.length ? ns.reduce((a, n) => a + n.p * n.d, 0) / ns.reduce((a, n) => a + n.d, 0) : 66);

/** Plain reasons why a phrase could not be written as WMF; empty = legal. */
export function problems(p: Phrase): string[] {
  const out: string[] = [];
  if (!Number.isInteger(p.len) || p.len <= 0) out.push('長度不合法');
  const ids = new Set<string>();
  for (const n of p.notes) {
    if (ids.has(n.id)) out.push(`重複的 id ${n.id}`);
    ids.add(n.id);
    if (!Number.isInteger(n.s) || !Number.isInteger(n.d) || n.s < 0 || n.d <= 0) out.push(`${n.id} 時間不合法`);
    if (end(n) > p.len) out.push(`${n.id} 超出片段`);
    if (!(n.v >= 0 && n.v <= 1)) out.push(`${n.id} 力度不合法`);
    const [lo, hi] = rangeOf([n]);
    if (!(lo >= 0 && hi <= 127 && n.p >= 0 && n.p <= 127)) out.push(`${n.id} 音高超出範圍`);
    if (n.c) {
      if (!n.c.length || n.c[0].tickOffset !== 0) out.push(`${n.id} 曲線起點不在 0`);
      for (let i = 1; i < n.c.length; i++) if (n.c[i].tickOffset <= n.c[i - 1].tickOffset) out.push(`${n.id} 曲線時間沒有遞增`);
      if (n.c.length && n.c[n.c.length - 1].tickOffset > n.d) out.push(`${n.id} 曲線超過音長`);
    }
  }
  return out;
}

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const nameOf = (p: number) => `${NAMES[pc(p)]}${Math.floor(Math.round(p) / 12) - 1}${Math.abs(p - Math.round(p)) > 0.05 ? '~' : ''}`;
