/**
 * Accompaniment: chord voicings with voice leading, and comping rhythms (pure).
 *
 * Voicings (MakeMusic jazz rhythm-section guide: piano comping stays roughly an octave below
 * middle C to two above, does not double the bass, 2–6 notes built on 3rds and 7ths):
 *   shell     3rd + 7th (guide tones), the bass has the root
 *   rootless  3–5–7–9 or 7–9–3–5 (four notes, no root)
 *   triad     close triad, inversion chosen by voice leading
 *   add9      triad with the 9th tucked in (pop piano / clean guitar)
 *   power     root + 5th + octave (rock guitar; Guitar World: root and 5th only)
 *   spread    root–5th–10th open layout (pads, strings)
 * Every candidate is checked: no two adjacent voices a semitone apart (unless the chord itself
 * is a ♭9 chord), nothing below the "mud line" closer than a fourth.
 */
import { makeRng } from '@core/domain/rng';
import { BAR, QUALITIES, m12, type Chord } from './theory';
import type { GNote } from './types';

export type VoicingKind = 'shell' | 'rootless' | 'triad' | 'add9' | 'power' | 'spread' | 'quartal';

export interface VoiceRange { lo: number; hi: number; center: number }

function tonesFor(c: Chord, kind: VoicingKind): number[][] {
  const q = QUALITIES[c.q];
  const t = q.tones;
  const third = t.includes(4) ? 4 : t.includes(3) ? 3 : t.includes(5) ? 5 : t.includes(2) ? 2 : null;
  const fifth = t.includes(7) ? 7 : t.includes(6) ? 6 : t.includes(8) ? 8 : 7;
  const sev = t.find((x) => x >= 9) ?? null;
  const ninth = q.tensions.find((x) => x === 13 || x === 14 || x === 15) ?? null;
  const n9 = ninth === null ? null : ninth - 12;
  switch (kind) {
    case 'power': return [[0, 7, 12]];
    case 'shell': {
      if (third === null) return [[0, 7]];
      return sev !== null ? [[third, sev], [sev, third + 12]] : [[third, 9], [0, third]];
    }
    case 'rootless': {
      if (third === null) return [[fifth, sev ?? 10, 12 + (n9 ?? 2)]];
      const s = sev ?? 9;
      const nn = n9 ?? (c.q === 'dim7' ? 9 : 2);
      return [[third, fifth, s, 12 + nn], [s, 12 + nn, 12 + third, 12 + fifth]];
    }
    case 'add9': {
      if (third === null) return [[0, 7, 14]];
      return [[0, third, fifth, 14], [third, fifth, 12, 14]];
    }
    case 'spread': return [[0, fifth, 12 + (third ?? 7)]];
    case 'quartal': return [[third ?? 5, (third ?? 5) + 5, (third ?? 5) + 10]];
    case 'triad':
    default: {
      const tri = [0, third ?? 7, fifth];
      return [tri, [tri[1], tri[2], 12], [tri[2], 12, 12 + tri[1]]];
    }
  }
}

const hasSemitone = (v: number[], allowB9: boolean) => {
  for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] === 1 && !allowB9) return true;
  return false;
};

/** Best voicing for a chord near `prev` (or `range.center` for the first chord). */
export function voiceChord(c: Chord, key: number, kind: VoicingKind, range: VoiceRange, prev: number[] | null): number[] {
  const root = key + c.deg;
  const forms = tonesFor(c, kind);
  let best: number[] | null = null;
  let bestCost = Infinity;
  for (const form of forms) {
    for (let base = range.lo - 12; base <= range.hi; base++) {
      if (m12(base) !== m12(root + form[0])) continue;
      const v = form.map((x) => base + (x - form[0]));
      if (v[0] < range.lo || v[v.length - 1] > range.hi) continue;
      if (hasSemitone(v, c.q === '7b9')) continue;
      // below E3 (52) only fifths/octaves: thirds down there turn to mud
      let mud = 0;
      for (let i = 1; i < v.length; i++) if (v[i - 1] < 52 && v[i] - v[i - 1] < 5) mud += 4;
      const mid = (v[0] + v[v.length - 1]) / 2;
      let move = 0;
      if (prev && prev.length) {
        const sp = [...prev].sort((a, b) => a - b);
        for (let i = 0; i < v.length; i++) move += Math.abs(v[i] - sp[Math.min(i, sp.length - 1)]);
        move += Math.abs(v[v.length - 1] - sp[sp.length - 1]) * 0.6; // keep the top voice smooth
      }
      const cost = move + Math.abs(mid - range.center) * (prev ? 0.35 : 1) + mud;
      if (cost < bestCost) { bestCost = cost; best = v; }
    }
  }
  if (!best) return [range.center];
  return best;
}

/**
 * Rhythm strings: one character per sixteenth over one or two bars.
 *   '1'..'9' a hit (velocity), '-' holds the previous hit, '.' silence.
 * A hit that starts within the last eighth before a chord change and is held across it
 * anticipates the NEXT chord (the pushed "and of 4" every pop and jazz pianist plays).
 */
export interface CompStyle {
  voicing: VoicingKind;
  range: VoiceRange;
  /** 16 or 32 characters (repeats). */
  rhythm: string;
  /** Arpeggio instead of block chords: per hit, which voice (index low→high, wraps up an octave). */
  arp?: number[];
  /** Small deterministic velocity variation. */
  humanize?: number;
}

interface Hit { s: number; len: number; v: number }

export function parseRhythm(str: string): Hit[] {
  const out: Hit[] = [];
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch >= '1' && ch <= '9') out.push({ s: i, len: 1, v: Number(ch) / 9 });
    else if (ch === '-' && out.length && out[out.length - 1].s + out[out.length - 1].len === i) out[out.length - 1].len++;
  }
  return out;
}

export function renderComp(chords: Chord[], key: number, style: CompStyle, seed: number): GNote[] {
  const rng = makeRng(seed ^ 0xc0c0);
  const out: GNote[] = [];
  const hits = parseRhythm(style.rhythm);
  const cycle = style.rhythm.length * 240;
  const voiced = new Map<Chord, number[]>();
  let prev: number[] | null = null;
  for (const c of chords) { const v = voiceChord(c, key, style.voicing, style.range, prev); voiced.set(c, v); prev = v; }
  const chordAtTick = (t: number) => chords.find((c) => t >= c.at && t < c.at + c.dur) ?? chords[chords.length - 1];
  let arpN = 0;
  for (let base = 0; base < 4 * BAR; base += cycle) {
    for (const h of hits) {
      const t = base + h.s * 240;
      if (t >= 4 * BAR) continue;
      let d = h.len * 240;
      let c = chordAtTick(t);
      const end = c.at + c.dur;
      if (end - t <= 480 && t + d > end && end < 4 * BAR) c = chordAtTick(end); // push
      else if (t + d > end) d = end - t; // never ring into the next chord
      const v = voiced.get(c)!;
      const vel = Math.max(0.12, Math.min(1, h.v * (1 + (style.humanize ?? 0.06) * (rng.next() * 2 - 1))));
      if (style.arp) {
        const idx = style.arp[arpN++ % style.arp.length];
        const p = v[idx % v.length] + 12 * Math.floor(idx / v.length);
        out.push({ t, d: Math.max(60, d - 20), p, v: vel });
      } else {
        for (const p of v) out.push({ t, d: Math.max(60, d - 20), p, v: vel });
      }
    }
  }
  return out.sort((a, b) => a.t - b.t || a.p - b.p);
}

/** A sustained layer (strings / pad): one spread voicing per chord, held, soft. */
export function renderPad(chords: Chord[], key: number, range: VoiceRange, vel = 0.42): GNote[] {
  const out: GNote[] = [];
  let prev: number[] | null = null;
  for (const c of chords) {
    const v = voiceChord(c, key, 'triad', range, prev);
    prev = v;
    for (const p of v) out.push({ t: c.at, d: Math.max(120, c.dur - 30), p, v: vel });
  }
  return out;
}
