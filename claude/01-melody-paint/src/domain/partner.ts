/**
 * 伴奏夥伴 (Phase 1.1 §7.5, P2): a small, honest companion under the melody —
 * a held root, a simple bass line, or a soft pad. It follows the work's own pitch
 * environment (the colour's root, and its fifth / third only when the colour has
 * them); with a 1.2 harmony backing it follows each backing region's root instead.
 *
 * It is NOT a harmony tool (no chord choices, no progressions: that is 02's job).
 * Pure: the notes are derived on the fly for listening and optional WAV export,
 * never written into the work. Only the setting is saved (project extension).
 */
import { harmonyOf } from '../harmony/model';
import { EXT, TICKS_PER_BAR, type Note, type Patch, type Project, type Track } from './types';

export type PartnerKind = 'drone' | 'bass' | 'pad';

export interface PartnerCfg {
  on: boolean;
  kind: PartnerKind;
  /** 0..1 */
  volume: number;
  version: 1;
}

export const DEFAULT_PARTNER: PartnerCfg = { on: false, kind: 'drone', volume: 0.5, version: 1 };

export const PARTNER_KINDS: Array<{ id: PartnerKind; name: string; timbre: string; hint: string }> = [
  { id: 'drone', name: '持續根音', timbre: 'velvet', hint: '一直在下面的根音，像地平線。' },
  { id: 'bass', name: '簡單低音', timbre: 'roundbass', hint: '每小節踩一下根音，第三拍走到五度。' },
  { id: 'pad', name: '柔和鋪底', timbre: 'mist', hint: '一層柔軟的空氣，只用色票裡有的音。' },
];

export const PARTNER_TRACK = '__partner__';
export const PARTNER_PATCH = '__partner_patch__';

export function partnerOf(p: Project): PartnerCfg {
  const ext = (p.extensions?.[EXT] as { partner?: Partial<PartnerCfg> } | undefined)?.partner;
  const cfg = { ...DEFAULT_PARTNER, ...(ext ?? {}) };
  if (!PARTNER_KINDS.some((k) => k.id === cfg.kind)) cfg.kind = 'drone';
  cfg.volume = Math.max(0, Math.min(1, Number(cfg.volume) || 0));
  return cfg;
}

/** The fifth this colour really has (7, else a neighbour it has, else none). */
export function fifthOf(intervals: number[]): number | null {
  const set = new Set(intervals.map((x) => ((x % 12) + 12) % 12));
  for (const c of [7, 8, 6]) if (set.has(c)) return c;
  return null;
}

/** The third, only when the colour says which one (both or neither → none). */
export function thirdOf(intervals: number[]): number | null {
  const set = new Set(intervals.map((x) => ((x % 12) + 12) % 12));
  const minor = set.has(3);
  const major = set.has(4);
  return minor === major ? null : minor ? 3 : 4;
}

interface Span { start: number; end: number; pc: number; intervals: number[] }

/** Where the companion changes: backing regions if any, else the whole clip in the colour's root. */
export function partnerSpans(p: Project): Span[] {
  const h = harmonyOf(p);
  const len = p.lengthTicks;
  if (h && h.regions.length) {
    const out: Span[] = [];
    for (const r of [...h.regions].sort((a, b) => a.start - b.start)) {
      const start = Math.max(0, r.start);
      const end = Math.min(len, r.start + r.dur);
      if (end > start) out.push({ start, end, pc: ((r.root % 12) + 12) % 12, intervals: r.swatch.intervals });
    }
    if (out.length) return out;
  }
  const a = p.assistance;
  return [{ start: 0, end: len, pc: ((a.rootPitchClass % 12) + 12) % 12, intervals: a.scaleIntervals }];
}

export function partnerNotes(p: Project, cfg: PartnerCfg = partnerOf(p)): Note[] {
  const out: Note[] = [];
  let k = 0;
  const add = (start: number, end: number, pitch: number, velocity: number) => {
    const e = Math.min(end, p.lengthTicks);
    if (e - start < 30) return;
    out.push({ id: `${PARTNER_TRACK}.${(k++).toString(36)}`, trackId: PARTNER_TRACK, startTick: Math.round(start), durationTicks: Math.round(e - start), pitch, velocity });
  };
  for (const sp of partnerSpans(p)) {
    const root = 36 + sp.pc; // C2..B2
    const fifth = fifthOf(sp.intervals);
    if (cfg.kind === 'drone') {
      // re-breathe every two bars so a long clip does not hang on one attack
      for (let t = sp.start; t < sp.end; t += TICKS_PER_BAR * 2) {
        const e = Math.min(sp.end, t + TICKS_PER_BAR * 2);
        add(t, e, root, 0.42);
        if (fifth !== null) add(t, e, root + fifth, 0.26);
      }
    } else if (cfg.kind === 'bass') {
      for (let t = sp.start; t < sp.end; t += TICKS_PER_BAR) {
        const barEnd = Math.min(sp.end, t + TICKS_PER_BAR);
        const half = t + TICKS_PER_BAR / 2;
        if (half < barEnd - 240) {
          add(t, Math.min(half, barEnd) - 60, root, 0.62);
          add(half, barEnd - 60, fifth !== null ? root + fifth : root + 12, 0.5);
        } else {
          add(t, barEnd - 60, root, 0.62);
        }
      }
    } else {
      const third = thirdOf(sp.intervals);
      const tones = [12, ...(fifth !== null ? [12 + fifth] : []), ...(third !== null ? [24 + third] : []), 24];
      for (let t = sp.start; t < sp.end; t += TICKS_PER_BAR * 2) {
        const e = Math.min(sp.end, t + TICKS_PER_BAR * 2);
        for (const iv of tones) add(t, e, root + iv, 0.3);
      }
    }
  }
  return out;
}

/**
 * The work plus the companion as one extra (virtual) voice — what playback and an
 * opted-in WAV hear. The saved work never contains it.
 */
export function withPartner(p: Project, makePatch: (timbre: string, id: string) => Patch, cfg: PartnerCfg = partnerOf(p)): Project {
  if (!cfg.on) return p;
  const notes = partnerNotes(p, cfg);
  if (!notes.length) return p;
  const kind = PARTNER_KINDS.find((x) => x.id === cfg.kind)!;
  const track: Track = { id: PARTNER_TRACK, name: '伴奏夥伴', patchId: PARTNER_PATCH, gain: 0.15 + cfg.volume * 0.75 };
  return { ...p, tracks: [...p.tracks, track], patches: [...p.patches, makePatch(kind.timbre, PARTNER_PATCH)], notes: [...p.notes, ...notes] };
}
