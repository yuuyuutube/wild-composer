/**
 * WILD PLAYER v0.1: a musician's lasting habits as plain data. Shared by 07 (bass) and 08 (every seat), and meant for ANOTHER CHILDHOOD.
 * It never holds: the song at hand, one request, notes already played, memories, or story state.
 * Playing something never changes a profile.
 */
import type { Art } from './types';
export const PLAYER_FORMAT = 'wild-player', PLAYER_VERSION = '0.1.0';
export type Seat = 'melody' | 'answer' | 'keys' | 'guitar' | 'bass' | 'drums' | 'extra';
/** How a line sits with the drums (07 §09). */
export type LockMode = 'together' | 'conversation' | 'syncopation' | 'anchor' | 'floating' | 'independent';
/** How a line sits with another melody (07 §16, 08 §10). */
export type Relation = 'accompany' | 'echo' | 'answer' | 'complete' | 'chase' | 'contrast' | 'interlock' | 'support' | 'challenge' | 'together' | 'trade' | 'distance' | 'silence';
/** What a reply does with what was said (08 §07). */
export type Reply = 'continue' | 'imitate' | 'restate' | 'complement' | 'contrast' | 'close' | 'suspend' | 'rhythm' | 'invert' | 'vary' | 'rest';
type W<K extends string> = Partial<Record<K, number>>;
export interface Profile {
  format: typeof PLAYER_FORMAT; version: typeof PLAYER_VERSION;
  id: string; name: string;
  /** One plain sentence about how this player plays. */
  about: string;
  seats: Seat[];
  /** Instrument ids of 06's library, favourite first. */
  sounds: string[];
  /** Where they can play and where they like to be (MIDI). */
  range: [number, number]; home: [number, number];
  styles: string[];
  /** Notes per bar, from calm to busy. */
  density: [number, number];
  /** 0 = always playing, 1 = mostly listening. */
  silence: number;
  rhythm: {
    /** Their rhythmic vocabulary: onsets in beats inside one bar, e.g. [0, 1.5, 2.5]. */
    words: number[][];
    /** 0 on the beat … 1 off the beat; how much a rhythm comes back; note length as a share of the space it has. */
    sync: number; repeat: number; hold: number;
    /** Ticks behind (+) or ahead (−) of the beat, applied evenly. */
    lean: number;
    lock: W<LockMode>;
  };
  /** Weights for choosing pitches on weak places; strong places follow root/chord. */
  harmony: { root: number; chord: number; scale: number; chromatic: number; color: number };
  line: { step: number; leap: number; repeat: number; octave: number; /** −1 falls, 1 climbs. */ drift: number };
  motif: { imitate: number; vary: number; extend: number; contrast: number; own: number };
  reply: { likes: W<Reply>; /** Beats after the other voice stops. */ wait: [number, number]; /** 0 never talks over someone. */ overlap: number; /** 0 waits to be asked … 1 brings ideas. */ initiative: number };
  relation: W<Relation>;
  art: W<Art>;
  /** Softest and loudest velocity; how much strong beats stand out. */
  dyn: { lo: number; hi: number; accent: number };
  /** What they do as a piece goes on. */
  arc: 'steady' | 'build' | 'breathe' | 'surprise';
  /** 0 = nearly the same every time, 1 = very different takes. */
  variation: number;
  /** Things this player cannot do. */
  limits?: { voices?: number; maxLeap?: number };
  seed: number;
  extensions?: Record<string, unknown>;
}
export type ProfileResult = { ok: true; profile: Profile } | { ok: false; error: string };
const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d), pair = (x: unknown, lo: number, hi: number, d: [number, number]): [number, number] => { const a = Array.isArray(x) ? x : d, p = n(a[0], lo, hi, d[0]), q = n(a[1], lo, hi, d[1]); return p <= q ? [p, q] : [q, p]; };
/** Reads a profile file; keeps unknown keys; pulls every number into its range. */
export function readProfile(input: unknown): ProfileResult {
  let d = input as Partial<Profile> | null; if (typeof input === 'string') try { d = JSON.parse(input) as Partial<Profile>; } catch { return { ok: false, error: '檔案讀不出來' }; }
  if (!d || d.format !== PLAYER_FORMAT) return { ok: false, error: '這不是樂手檔' }; if (!/^0\./.test(String(d.version))) return { ok: false, error: `看不懂 ${String(d.version)} 版的樂手檔` };
  const r = d.rhythm ?? ({} as Partial<Profile['rhythm']>), h = d.harmony ?? ({} as Partial<Profile['harmony']>), l = d.line ?? ({} as Partial<Profile['line']>), m = d.motif ?? ({} as Partial<Profile['motif']>), y = d.reply ?? ({} as Partial<Profile['reply']>), v = d.dyn ?? ({} as Partial<Profile['dyn']>);
  const words = (Array.isArray(r.words) ? r.words : []).map((w) => (Array.isArray(w) ? w.filter((x) => typeof x === 'number' && x >= 0 && x < 4).sort((a, b) => a - b) : [])).filter((w) => w.length).slice(0, 24);
  return { ok: true, profile: { ...(d as Profile), version: PLAYER_VERSION, id: String(d.id || 'player').slice(0, 80), name: String(d.name || '樂手').slice(0, 40), about: String(d.about ?? '').slice(0, 300), seats: Array.isArray(d.seats) && d.seats.length ? d.seats : ['melody'], sounds: Array.isArray(d.sounds) ? d.sounds.map(String) : [], styles: Array.isArray(d.styles) ? d.styles.map(String) : [], range: pair(d.range, 0, 127, [48, 84]), home: pair(d.home, 0, 127, [55, 76]), density: pair(d.density, 0, 24, [2, 5]), silence: n(d.silence, 0, 1, 0.3), rhythm: { words: words.length ? words : [[0, 2]], sync: n(r.sync, 0, 1, 0.3), repeat: n(r.repeat, 0, 1, 0.5), hold: n(r.hold, 0.1, 1, 0.8), lean: n(r.lean, -60, 90, 0), lock: r.lock ?? {} }, harmony: { root: n(h.root, 0, 1, 0.3), chord: n(h.chord, 0, 1, 0.5), scale: n(h.scale, 0, 1, 0.4), chromatic: n(h.chromatic, 0, 1, 0), color: n(h.color, 0, 1, 0.1) }, line: { step: n(l.step, 0, 1, 0.6), leap: n(l.leap, 0, 1, 0.2), repeat: n(l.repeat, 0, 1, 0.2), octave: n(l.octave, 0, 1, 0), drift: n(l.drift, -1, 1, 0) }, motif: { imitate: n(m.imitate, 0, 1, 0.3), vary: n(m.vary, 0, 1, 0.3), extend: n(m.extend, 0, 1, 0.3), contrast: n(m.contrast, 0, 1, 0.2), own: n(m.own, 0, 1, 0.3) }, reply: { likes: y.likes ?? {}, wait: pair(y.wait, 0, 8, [0, 1]), overlap: n(y.overlap, 0, 1, 0.2), initiative: n(y.initiative, 0, 1, 0.3) }, relation: d.relation ?? {}, art: d.art ?? {}, dyn: { lo: n(v.lo, 0.05, 1, 0.5), hi: n(v.hi, 0.05, 1, 0.85), accent: n(v.accent, 0, 1, 0.4) }, arc: d.arc ?? 'steady', variation: n(d.variation, 0, 1, 0.4), seed: Math.round(n(d.seed, 0, 2 ** 31, 1)) } };
}
