/** Turns an accompaniment card into notes: chord playing (voicings from 02), bass lines, drums. Pure. */
import { voice } from '@core/harmony/voicing';
import type { DrumVoice } from '@core/domain/grooves';
import { BAR, BEAT, chordAt, mod, progression, scaleOver, swing, type Chord, type Feel, type Key } from './theory';
import type { Bed, ChordUse, BassUse, CompDef, DrumUse, H, LayerDef, N, Part, RhythmDef } from './types';

interface Ev { b: number; d: number; what: string; v: number }
/** "1:1.5:b:8 3.5:.5:b | …" → events for four bars (patterns of 1 or 2 bars repeat). */
export function pattern(text: string): Ev[] {
  const bars = text.split('|').map((x) => x.trim());
  const out: Ev[] = [];
  for (let i = 0; i < 4; i++) for (const w of bars[i % bars.length].split(/\s+/).filter(Boolean)) {
    const [b, d, what, v] = w.split(':');
    out.push({ b: i * 4 + Number(b) - 1, d: Number(d), what, v: v ? Number(v) / 10 : 0.7 });
  }
  return out;
}

/** A length that ends just before the next sound of the same part, on the swung clock. */
const span = (b: number, d: number, feel: Feel, end = 4 * BAR) => {
  const t = swing(b * BEAT, feel);
  return { t, d: Math.max(60, Math.min(end, swing((b + d) * BEAT, feel)) - t) };
};

/** One voicing per chord, each moving as little as possible from the one before (02's voice leading). */
export function voicings(cs: Chord[], v: NonNullable<LayerDef['voicing']>): number[][] {
  let prev: number[] | undefined;
  return cs.map((c) => {
    let ints = c.ints;
    // the bass has the root; next to a major seventh it would only rub
    if ((v.rootless && ints.length >= 4) || ints.includes(11) || ints.includes(13)) ints = ints.filter((i) => i !== 0);
    const r = voice(ints, c.root, { spread: v.spread ?? 'close', thickness: v.thick ?? 0, bass: 'none', center: v.center, bassCenter: 40, prev });
    prev = r.upper;
    return r.upper;
  });
}

const HOLD = '1:3.9:b:6';
/** `after` is the chord the next section opens with, so anticipations and approach notes aim at the right place. */
export function playChords(L: LayerDef, cs: Chord[], feel: Feel, use: ChordUse, after: Chord = cs[0]): N[] {
  if (use === '-') return [];
  const all = [...cs, { ...after, start: 4 * BAR }];
  const vs = voicings(all, L.voicing ?? { center: 60 });
  const text = use === 'full' ? L.play : use === 'soft' ? L.soft ?? HOLD : use === 'one' ? '1:.9:b:7' : HOLD;
  if (text === '-') return [];
  const out: N[] = [];
  for (const e of pattern(text)) {
    // a chord struck on the last half beat belongs to the next bar's harmony (an anticipation)
    const push = e.what.endsWith('>');
    const what = push ? e.what.slice(0, -1) : e.what;
    const now = chordAt(cs, e.b * BEAT);
    const c = push ? all[all.indexOf(now) + 1] : now;
    const up = vs[all.indexOf(c)];
    // never ring across a chord change with the old notes
    const end = Math.min(4 * BAR, c.start + c.dur);
    const { t, d } = span(e.b, e.d, feel, end);
    const put = (p: number, v = e.v, dt = 0) => out.push({ t: t + dt, d: d - dt, p, v: Math.round(v * 1000) / 1000 });
    const low = (pc: number, floor: number) => floor + mod(pc - floor);
    if (what === 'b') up.forEach((p, i) => put(p, e.v * (i === up.length - 1 ? 1 : 0.88)));
    else if (what === 'u') up.slice(-3).forEach((p) => put(p));
    else if (what === 'r') up.forEach((p, i) => put(p, e.v * 0.92, i * 34));
    else if (what === 'P') { const r = low(c.root, 40); [r, r + 7, r + 12].forEach((p, i) => put(p, e.v * (i ? 0.85 : 1))); }
    else if (what === 'M') { const r = low(c.root, 40); [r, r + 7].forEach((p) => put(p)); }
    else if (what === 'S') { const r = low(c.root, 40); [r, r + 9].forEach((p) => put(p)); } // root + sixth, the boogie move
    else if (what[0] === 'q') put(low(c.root, L.voicing?.center ?? 52) + semis(what, c)); // a riff: semitones over the root
    else { const i = Number(what); const n = up.length; put(up[i % n] + 12 * Math.floor(i / n)); }
  }
  return out.sort((a, b) => a.t - b.t || a.p - b.p);
}

/** "q5" = five semitones over the root; "q3" takes the chord's own third. */
const semis = (w: string, c: Chord) => (w === 'q3' ? c.ints.find((i) => i === 3 || i === 4) ?? 3 : Number(w.slice(1)));

const inBass = (pc: number, near: number) => { let p = 28 + mod(pc - 28); while (near - p > 6 && p + 12 <= 48) p += 12; return p; };

export function playBass(L: LayerDef, cs: Chord[], key: Key, feel: Feel, use: BassUse, kicks: number[] = [], after: Chord = cs[0]): N[] {
  if (use === '-') return [];
  const text = use === 'full' ? L.play : use === 'two' ? L.soft ?? '1:1.9:R:7 3:1.9:5:6' : '1:3.8:R:7';
  const evs = pattern(text);
  let last = inBass(cs[0].bass, 36);
  const out: N[] = [];
  let lastChord: Chord | null = null;
  let walk = 0;
  for (const e of evs) {
    const c = chordAt(cs, e.b * BEAT), nx = cs[cs.indexOf(c) + 1] ?? after, sc = scaleOver(key, c);
    const third = c.ints.find((i) => i === 3 || i === 4) ?? 7, fifth = c.ints.find((i) => i === 7 || i === 6) ?? 7, sev = c.ints.find((i) => i === 10 || i === 11 || i === 9) ?? 12;
    if (c !== lastChord) { last = inBass(c.bass, last); lastChord = c; walk++; }
    const R = inBass(c.bass, e.b < 1 ? 36 : last);
    const NR = inBass(nx.bass, R);
    const base = inBass(c.root, R);
    const step = (from: number, dir: number) => { let p = from + dir; while (!sc.includes(mod(p))) p += dir; return p; };
    const near = (p: number) => { while (p - last > 9 && p - 12 >= 28) p -= 12; while (last - p > 9 && p + 12 <= 48) p += 12; while (p > 49 && p - 12 >= 28) p -= 12; return p; };
    let p: number;
    let what = e.what;
    if (what === 'w') {
      // walking: J. B. Dyas's three ways of joining two chords, taken in turn
      const beat = Math.round(e.b - c.start / BEAT), len = Math.round(c.dur / BEAT), mode = walk % 3;
      if (beat === 0) what = 'R';
      else if (beat === len - 1) what = 'a';
      else if (len <= 2) what = '5';
      else what = mode === 0 ? ['', '3', '5'][beat] : mode === 1 ? ['', 'v7', '6'][beat] : ['', '2', '3'][beat];
    }
    switch (what) {
      case 'R': p = R; break;
      case '8': p = R + 12 <= 49 ? R + 12 : R - 12 >= 28 ? R - 12 : R; break;
      case '5': p = near(base + fifth); break;
      case '3': p = near(base + third); break;
      case '7': p = near(base + sev); break;
      case 'v7': p = near(base + sev - 12 >= 28 ? base + sev - 12 : base + sev); break;
      case '6': { const s = sc.find((x) => { const i = mod(x - c.root); return i === 9 || i === 8; }); p = near(s === undefined ? base + fifth : base + mod(s - c.root)); break; }
      case '2': p = step(base, 1); break;
      case 'n': p = NR; break;
      case 'a': p = last <= NR ? NR - 1 : NR + 1; break; // a half step into the next root
      case 'd': p = last <= NR ? step(NR, -1) : step(NR, 1); break;
      default: p = base + semis(what, c);
    }
    while (p < 28) p += 12;
    while (p > 52) p -= 12;
    const lim = what === 'n' ? 4 * BAR : Math.min(4 * BAR, c.start + c.dur);
    const { t, d } = span(e.b, e.d, feel, lim);
    out.push({ t, d, p, v: e.v });
    last = p;
  }
  out.sort((a, b) => a.t - b.t);
  return kicks.length ? lock(out, kicks) : out;
}

/** Bass and kick together: held bass notes re-strike where the kick lands, and meeting points are played a little harder. */
export function lock(ns: N[], kicks: number[]): N[] {
  const out: N[] = [];
  for (const n of ns) {
    const cuts = kicks.filter((k) => k % 480 === 0 && k - n.t >= 480 && n.t + n.d - k >= 420);
    let t = n.t;
    for (const k of [...cuts, n.t + n.d]) { out.push({ ...n, t, d: Math.max(60, k - t - (k === n.t + n.d ? 0 : 30)), v: n.v * (t === n.t ? 1 : 0.92) }); t = k; }
  }
  return out.map((n) => ({ ...n, v: Math.round(Math.min(1, n.v * (kicks.some((k) => Math.abs(k - n.t) < 20) ? 1.12 : 0.94)) * 1000) / 1000 }));
}

export function bed(def: CompDef, which: 'A' | 'B', shift: number, o: { chords?: ChordUse; bass?: BassUse; kicks?: number[]; prog?: string; after?: Chord } = {}): Bed {
  const chords = progression(o.prog ?? (which === 'A' ? def.a : def.b), shift);
  const key: Key = { root: mod(def.key + shift), scale: def.scale };
  const layers: Part[] = def.layers.map((L, i) => ({ notes: playChords(L, chords, def.feel, o.chords ?? 'full', o.after), patch: L.patch, gain: L.gain, pan: L.pan ?? 0, role: 'harmony', name: i ? `和聲 ${i + 1}` : '和聲' }));
  return { chords, key, layers, bass: { notes: playBass(def.bass, chords, key, def.feel, o.bass ?? 'full', o.kicks, o.after), patch: def.bass.patch, gain: def.bass.gain, pan: 0, role: 'bass', name: '低音' } };
}

const CYMBAL: DrumVoice[] = ['ride', 'hatC', 'hatO', 'hatSoft', 'shaker', 'tambourine', 'triangle', 'chipHat', 'guiro', 'brush', 'crash'];
const KICK: DrumVoice[] = ['kick', 'kickSoft', 'chipKick', 'taiko'];
const SNARE: DrumVoice[] = ['snare', 'clap', 'chipSnare'];
export const isKick = (s: DrumVoice) => KICK.includes(s);

export function playDrums(r: RhythmDef, use: DrumUse, bars = 4): H[] {
  if (use === '-') return [];
  const out: H[] = [];
  for (const [s, str] of Object.entries(r.steps) as Array<[DrumVoice, string]>) {
    const g = str.replace(/[ |]/g, '');
    const per = g.length / r.bars, unit = BAR / per;
    for (let i = 0; i < per * bars; i++) {
      const ch = g[i % g.length];
      if (ch === '.') continue;
      const t0 = i * unit;
      const t = r.triplet ? Math.round(t0) : swing(t0, r.feel);
      let v = Number(ch) / 9, voice = s;
      if (use === 'light') {
        if (SNARE.includes(s)) { if (v < 0.5) continue; voice = 'rim'; v *= 0.8; } else if (KICK.includes(s)) { if (v < 0.6) continue; v *= 0.75; } else v *= 0.85;
      }
      if (use === 'top' && !CYMBAL.includes(s) && s !== 'rim' && s !== 'snap') continue;
      if (use === 'top') v *= 0.85;
      if (use === 'kick' && !KICK.includes(s)) continue;
      out.push({ t, s: voice, v: Math.round(v * 1000) / 1000 });
    }
  }
  return out.sort((a, b) => a.t - b.t || a.s.localeCompare(b.s));
}

/** Fills live in the last beats of a section and replace what the kit was playing there. */
const FILLS: Record<string, Record<number, string>> = {
  swing: { 1: '1:s5 1.67:s6 2:', 2: '1:s5 1.67:m5 2:l6 2.67:k5', 4: '1:s5 1.67:s4 2:s6 3:h5 3.33:m5 3.67:m6 4:l6 4.67:k6' },
  straight: { 1: '1:s6 1.5:s8', 2: '1:s6 1.5:h6 2:m7 2.5:l8', 4: '1:s6 1.5:s6 2:h6 2.5:h7 3:m7 3.5:m8 4:l8 4.5:s9' },
  rock: { 1: '1:s6 1.25:s6 1.5:s7 1.75:s8', 2: '1:s7 1.25:s6 1.5:h7 1.75:h7 2:m8 2.25:m8 2.5:l8 2.75:l9', 4: '1:s6 1.5:s6 2:s7 2.5:s7 3:h7 3.25:h7 3.5:m8 3.75:m8 4:l8 4.25:l8 4.5:s9 4.75:s9' },
};
const FV: Record<string, DrumVoice> = { s: 'snare', h: 'tomHigh', m: 'tomMid', l: 'tomLow', k: 'kick' };
export function withFill(hs: H[], beats: number, feel: Feel, hard: boolean): H[] {
  const from = 4 * BAR - beats * BEAT, kind = feel === 'swing' ? 'swing' : hard ? 'rock' : 'straight';
  const text = FILLS[kind][beats];
  const out = hs.filter((h) => h.t < from || isKick(h.s) || CYMBAL.includes(h.s) && Math.round((h.t - from) % BEAT) === 0);
  for (const w of text.split(' ')) { const [b, x] = w.split(':'); if (!x) continue; const s = FV[x[0]]; out.push({ t: Math.round(from + (Number(b) - 1) * BEAT), s: s === 'snare' && !hard ? 'snareSoft' : s, v: (Number(x[1]) / 9) * (hard ? 1 : 0.7) }); }
  return out.sort((a, b) => a.t - b.t);
}
