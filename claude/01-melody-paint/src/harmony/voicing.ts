/**
 * Voicing engine (pure): swatch intervals + root → real pitches, with explicit,
 * independent controls. Changing one control never silently changes another.
 *
 *   spread    close | open | wide      靠近／展開 — where the upper voices sit
 *   thickness -2 … +2                 薄／厚 — how many voices really sound
 *   bass      root | third | fifth | seventh | pedal | none   漂浮／落地
 *   center    register centre for the upper voices
 *   prev      previous upper voicing → smooth voice leading (common tones stay)
 */

export type Spread = 'close' | 'open' | 'wide';
export type BassChoice = 'root' | 'third' | 'fifth' | 'seventh' | 'pedal' | 'none';

export interface VoicingOpts {
  spread: Spread;
  thickness: number;
  bass: BassChoice;
  center: number;
  bassCenter: number;
  /** Pitch class used by `pedal` (defaults to the palette root). */
  pedalPc?: number;
  prev?: number[];
}

export const DEFAULT_VOICING: VoicingOpts = { spread: 'close', thickness: 0, bass: 'root', center: 64, bassCenter: 43 };

export interface Voicing {
  bass: number | null;
  upper: number[];
}

const UPPER_MIN = 50; // keep the low register for the bass (no muddy low clusters)
const UPPER_MAX = 88;
const BASS_MIN = 31;
const BASS_MAX = 52;

const sortNum = (a: number[]) => [...a].sort((x, y) => x - y);
const round4 = (v: number) => Math.round(v * 10000) / 10000;

/** Close stack for one rotation: tones placed upward from a starting tone. */
function closeStack(base: number[], ext: number[], rot: number, startPitch: number): number[] {
  const order = [...base.slice(rot), ...base.slice(0, rot)];
  const out: number[] = [];
  let p = startPitch;
  for (let i = 0; i < order.length; i++) {
    const pc = order[i];
    if (i === 0) p = startPitch + (((pc - startPitch) % 12) + 12) % 12;
    else { p = p + 1 + (((pc - (p + 1)) % 12) + 12) % 12; }
    out.push(p);
  }
  // extensions keep their colour on top: placed above the stack
  for (const e of ext) {
    let q = out[out.length - 1] + 1 + (((e - (out[out.length - 1] + 1)) % 12) + 12) % 12;
    if (q - out[out.length - 1] < 2) q += 12; // avoid a semitone rub at the very top unless asked
    out.push(q);
  }
  return out;
}

/** Sum of nearest distances between two voicings (voices may differ in count). */
export function movement(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 0;
  let s = 0;
  for (const x of b) s += Math.min(...a.map((y) => Math.abs(x - y)));
  for (const y of a) s += Math.min(...b.map((x) => Math.abs(x - y))) * 0.5;
  return s;
}

export function voice(intervals: number[], root: number, o: VoicingOpts): Voicing {
  if (!intervals.length) return { bass: null, upper: [] };
  const frac = root - Math.round(root); // zero gravity: a microtonal root keeps its offset
  const r = Math.round(root);
  const pcOf = (i: number) => ((r + i) % 12 + 12) % 12;
  // core tones (within the first octave) vs colour extensions (≥ 12 above)
  let core = [...new Set(intervals.filter((i) => i < 12).map(pcOf))];
  let ext = [...new Set(intervals.filter((i) => i >= 12).map(pcOf))].filter((pc) => !core.includes(pc));
  // thinner: drop the fifth first (it carries the least colour), then an extension
  let thin = Math.min(0, Math.round(o.thickness));
  if (thin < 0 && core.length + ext.length >= 4 && core.includes(pcOf(7)) && intervals.length > 2) { core = core.filter((pc) => pc !== pcOf(7)); thin++; }
  while (thin < 0 && ext.length && core.length + ext.length > 2) { ext = ext.slice(0, -1); thin++; }
  while (thin < 0 && core.length > 2) { core = core.slice(0, -1); thin++; }

  // candidate rotations, centred near `center`; with `prev` choose the smoothest
  const span = Math.min(12, core.length * 3.5);
  let best: number[] = [];
  let bestCost = Infinity;
  for (let rot = 0; rot < core.length; rot++) {
    for (const shift of [-12, 0, 12]) {
      let stack = closeStack(core, ext, rot, Math.round(o.center - span / 2) + shift);
      if (o.spread === 'open' && stack.length >= 3) {
        // drop-2: second voice from the top an octave down
        const i = stack.length - 2;
        stack = sortNum([...stack.slice(0, i), stack[i] - 12, ...stack.slice(i + 1)]);
      } else if (o.spread === 'wide' && stack.length >= 3) {
        // every other voice up an octave: about two octaves wide
        stack = sortNum(stack.map((p, i) => (i % 2 === 1 ? p + 12 : p)));
      }
      const lo = stack[0];
      const hi = stack[stack.length - 1];
      let cost = Math.abs((lo + hi) / 2 - o.center) * 0.6;
      if (o.prev && o.prev.length) cost = movement(o.prev, stack) + cost * 0.3;
      // range limits are not traded for smoothness: a muddy low voice is never worth it
      if (lo < UPPER_MIN) cost += (UPPER_MIN - lo) * 3;
      if (hi > UPPER_MAX) cost += (hi - UPPER_MAX) * 3;
      if (cost < bestCost - 1e-9) { bestCost = cost; best = stack; }
    }
  }
  // thicker: octave doublings of real chord tones (top voice down, then the root up)
  let upper = best;
  for (let k = 0; k < Math.max(0, Math.round(o.thickness)) && upper.length < 7; k++) {
    const cand = k % 2 === 0 ? upper[upper.length - 1] - 12 : upper[0] + 12;
    if (!upper.includes(cand) && cand >= UPPER_MIN - 2 && cand <= UPPER_MAX + 4) upper = sortNum([...upper, cand]);
    else {
      const alt = upper[0] + 12 + 7 <= UPPER_MAX ? upper[0] + 12 : upper[upper.length - 1] - 12;
      if (!upper.includes(alt)) upper = sortNum([...upper, alt]);
    }
  }
  // keep low upper voices from clustering
  for (let i = 1; i < upper.length; i++) {
    if (upper[i] < 57 && upper[i] - upper[i - 1] < 3) upper[i] += 12;
  }
  upper = sortNum([...new Set(upper)]);

  // bass
  let bass: number | null = null;
  const bassPc = (() => {
    const third = intervals.find((i) => i % 12 === 3 || i % 12 === 4);
    const fifth = intervals.find((i) => i % 12 === 7 || i % 12 === 6 || i % 12 === 8);
    const seventh = intervals.find((i) => i % 12 === 10 || i % 12 === 11 || i % 12 === 9);
    switch (o.bass) {
      case 'none': return null;
      case 'third': return pcOf(third ?? 0);
      case 'fifth': return pcOf(fifth ?? 7);
      case 'seventh': return pcOf(seventh ?? 0);
      case 'pedal': return ((o.pedalPc ?? r) % 12 + 12) % 12;
      default: return pcOf(0);
    }
  })();
  if (bassPc !== null) {
    bass = o.bassCenter - 6 + (((bassPc - (o.bassCenter - 6)) % 12) + 12) % 12;
    while (bass > BASS_MAX) bass -= 12;
    while (bass < BASS_MIN) bass += 12;
    // keep a little air between the bass and the lowest upper voice
    while (upper.length && upper[0] - bass < 7 && bass - 12 >= BASS_MIN) bass -= 12;
  }
  return { bass: bass === null ? null : round4(bass + frac), upper: upper.map((p) => round4(p + frac)) };
}

/** Rough description of what changed between two voicings (for candidate hints). */
export function commonTones(a: number[], b: number[]): number {
  const pa = new Set(a.map((p) => ((Math.round(p) % 12) + 12) % 12));
  return [...new Set(b.map((p) => ((Math.round(p) % 12) + 12) % 12))].filter((pc) => pa.has(pc)).length;
}
