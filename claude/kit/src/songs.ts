/**
 * The shared demonstration songs of 06–08. Notes live in songs/scores.ts; here they become a Ground.
 * This file knows sound ids only: whoever owns the sounds hands over a lookup with useSounds(), so nothing imports in a circle.
 */
import type { SoundId } from '@sound/library/ids';
import { grooveHits, note, timbre } from './ground';
import type { Instrument } from './instrument';
import { line } from './line';
import { SCORES, type Comp, type Score, type Song } from './songs/scores';
import { BAR, BEAT, pitchOfName, progression, swing, type Chord } from './theory';
import type { Ground, Lane, Note } from './types';

export type { Song };
export const SONGS: Song[] = SCORES.map((s) => s.song);
export const songById = (id: string): Song | null => SONGS.find((s) => s.id === id) ?? null;

// ── sounds ──
/** Until a library is handed over (or when it lacks an id), the nearest of 01's own timbres plays the part. */
const STAND_IN: Array<[RegExp, string]> = [[/bass|upright|sub|fretless|acid/, 'roundbass'], [/piano|ep$|harp|gtr|nylon|pluck|pizz|kalimba/, 'amber'], [/vibes|marimba|bells|glass-bowl/, 'glass'], [/pad|sweep|ensemble|choir|mist/, 'mist'], [/drawbar|pipe/, 'reed'], [/flute|whistle|breath|string/, 'breath']];
const standIn = (id: SoundId): Instrument => timbre(STAND_IN.find(([r]) => r.test(id))?.[1] ?? 'reed');
let find: (id: SoundId) => Instrument | null = () => null;
/** Call once at start-up, e.g. `useSounds(soundById)`. */
export function useSounds(f: (id: SoundId) => Instrument | null) { find = f; made.clear(); }
// copied, because everything in a finished song is frozen and the library's own object must stay as it is
const soundOf = (id: SoundId): Instrument => structuredClone(find(id) ?? standIn(id));

// ── notes ──
const BARS = 8;
/** Moves every second sixteenth as late as the groove does. */
const late = (t: number, k: number) => { const s = t / (BEAT / 4), r = Math.round(s); return k && Math.abs(s - r) < 0.02 && r % 2 ? t + Math.round((k * BEAT) / 4) : t; };
function written(text: string, s: Score, id: string): Note[] {
  const ns = line(text, { feel: s.triplets ? 'straight' : s.song.feel, id: `${s.song.id}-${id}` }), k = s.lilt ?? 0;
  return k ? ns.map((n) => { const t = late(n.t, k); return { ...n, t, d: n.t + n.d - t }; }) : ns;
}
/** "F3 A3 | E3 G3 , D3 F3" → one stack of pitches per chord. */
export function voicingsOf(s: Score, cs: Chord[]): number[][] {
  const vs = s.voicing.split(/[|,]/).map((x) => x.trim().split(/\s+/).map(pitchOfName));
  if (vs.length !== cs.length) throw new Error(`${s.song.id}: ${vs.length} voicings for ${cs.length} chords`);
  return vs;
}
function accompany(c: Comp, k: number, s: Score, cs: Chord[]): Note[] {
  const out: Note[] = [], vs = voicingsOf(s, cs), bars = (c.hit ?? c.pick ?? '').split('|').map((x) => x.trim()), v0 = c.vel ?? 0.6;
  // one clock for all bars, so a "-" at the start of a bar keeps the last sound of the bar before ringing
  const cells = Array.from({ length: BARS }, (_, b) => { const x = bars[b % bars.length], n = x.length; return [...x].map((ch, i) => { const at = (j: number) => { const t = b * BAR + (j * BAR) / n; return Math.round(n % 3 === 0 ? t : late(swing(t, s.song.feel), s.lilt ?? 0)); }; return { ch, t: at(i), end: at(i + 1) }; }); }).flat();
  cells.forEach(({ ch, t, end }, i) => {
    if (ch === '.' || ch === '-') return;
    const now = cs.findIndex((x) => t >= x.start && t < x.start + x.dur), early = /[a-i]/.test(ch), h = early ? (now + 1) % cs.length : now, stop = cs[now].start + cs[now].dur + (early && h > now ? cs[h].dur : 0);
    for (let j = i + 1; cells[j]?.ch === '-'; j++) end = cells[j].end;
    const len = (a: number, b: number) => Math.min((b - a) * 0.95, (c.short ?? 99) * BEAT);
    const put = (p: number, v: number, dt = 0, a = t, b = Math.min(end, stop)) => out.push(note(a + dt, Math.max(60, len(a, b) - dt), p, Math.round(v * 1000) / 1000, { id: `${s.song.id}-c${k}-${out.length + 1}` }));
    if (c.pick) { const x = Number(ch), up = vs[h], n = up.length; put(up[x % n] + 12 * Math.floor(x / n), v0 * (t % BAR === 0 ? 1.1 : t % BEAT === 0 ? 1 : 0.9)); return; }
    const up = c.top ? vs[h].slice(-c.top) : vs[h], v = (early ? ch.charCodeAt(0) - 96 : Number(ch)) / 9;
    up.forEach((p, q) => put(p, v * (q === up.length - 1 ? 1 : 0.9), q * (c.strum ?? 0)));
    // held across a chord change: the player moves to the new chord
    for (let j = h + 1; !early && cs[j] && cs[j].start < end; j++) vs[j].slice(c.top ? -c.top : 0).forEach((p) => put(p, v * 0.92, 0, cs[j].start, Math.min(end, cs[j].start + cs[j].dur)));
  });
  return out;
}

// ── songs ──
const made = new Map<string, Ground>();
function freeze<T>(x: T): T { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; }
/** A finished song. The same frozen object every time: copy what you want to change. Unknown ids throw. */
export function songGround(id: string): Ground {
  const old = made.get(id); if (old) return old;
  const s = SCORES.find((x) => x.song.id === id); if (!s) throw new Error(`no song ${id}`);
  const g = s.song, cs = progression(g.chords), len = BARS * BAR, lane = (key: string, name: string, role: Lane['role'], sound: SoundId, notes: Note[], gain: number, pan = 0): Lane => ({ id: key, name, role, inst: soundOf(sound), notes, gain, pan });
  const r: Ground = freeze({
    id: g.id, title: g.title, bpm: g.bpm, len, feel: g.feel, key: structuredClone(g.key), chords: structuredClone(cs), chordsFrom: 'written' as const,
    drums: grooveHits(g.groove.preset, len, g.groove.variant).map((h) => ({ ...h, v: Math.round(h.v * s.drums * 1000) / 1000 })),
    melody: lane('melody', '主旋律', 'melody', g.melodySound, written(s.tune, s, 'm'), s.gain.melody),
    backing: s.comps.map((c, k) => lane(`back${k + 1}`, c.name, c.role ?? 'harmony', c.sound ?? g.backSound, accompany(c, k + 1, s, cs), c.gain, c.pan)),
    bass: lane('bass', '低音', 'bass', g.bassSound, written(s.bass, s, 'b'), s.gain.bass),
    from: { kind: 'song' as const, key: g.id },
  });
  made.set(id, r); return r;
}
export type Part = 'melody' | 'backing' | 'bass' | 'drums';
/** The song with only some of its players, e.g. everything but the bass for writing a new one. */
export function songParts(id: string, keep: Part[]): Ground {
  const g = songGround(id), has = (p: Part) => keep.includes(p);
  return { ...g, melody: has('melody') ? g.melody : null, backing: has('backing') ? g.backing : [], bass: has('bass') ? g.bass : null, drums: has('drums') ? g.drums : [] };
}
