/**
 * Voice leading for a whole progression (pure).
 *
 * For each chord, a set of playable upper voicings is built (rotations, octave
 * placements, close / drop-2 / spread). A dynamic programme (Viterbi) then picks
 * one per chord, minimising
 *   - movement between neighbours (nearest-pitch matching, so a 3-voice chord can
 *     follow a 5-voice one: voices may enter and leave; never index subtraction),
 *   - a leaping top line,
 *   - distance from the register centre,
 * with hard-ish range costs. For loops the seam last → first is costed too; for
 * cadences it is not. Locked chords keep their exact pitches (one state).
 *
 * The bass is a second, smaller DP over octave choices: stepwise where possible,
 * at least a fifth under the lowest upper voice, inside a low register.
 *
 * This is for smooth candidates. It does not forbid leaps, parallels or odd
 * colours: other tools ask for those on purpose.
 */
import { m12 } from './chords';

export interface LeadChord {
  root: number;
  intervals: number[];
  /** Explicit bass pitch class (slash chord / pedal). null = root. */
  bassPc: number | null;
  /** Keep these exact upper pitches (locked chord). */
  fixedUpper?: number[];
  /** Keep this exact bass pitch (bass lock). */
  fixedBass?: number | null;
  /** No bass at all. */
  noBass?: boolean;
}

export type SpreadPref = 'any' | 'close' | 'open' | 'wide';

export interface LeadOpts {
  center: number;
  loop: boolean;
  spread?: SpreadPref;
  /** Pitches before the first chord / after the last (neighbours outside the range). */
  before?: { upper: number[]; bass: number | null } | null;
  after?: { upper: number[]; bass: number | null } | null;
  /** 0 = smooth, 1 = bold (prefers wide spacing and allows big moves). */
  bold?: number;
  /** Weight that keeps common tones on the very same pitch (柔化: common tones). */
  hold?: number;
}

export interface Voiced { upper: number[]; bass: number | null }

const UP_LO = 52;
const UP_HI = 84;
const BASS_LO = 33;
const BASS_HI = 55;

const sortN = (a: number[]) => [...a].sort((x, y) => x - y);

/** Nearest-pitch matching distance; extra voices cost half (they enter or leave). */
export function moveCost(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 0;
  let s = 0;
  for (const x of b) s += Math.min(...a.map((y) => Math.abs(x - y)));
  for (const y of a) s += Math.min(...b.map((x) => Math.abs(x - y))) * 0.5;
  return s;
}

/** Same pitch kept (not just same pitch class). */
const held = (a: number[], b: number[]) => b.filter((x) => a.some((y) => Math.abs(x - y) < 1e-6)).length;

function stack(order: number[], ext: number[], start: number): number[] {
  const out: number[] = [];
  let p = start;
  order.forEach((pc, i) => {
    p = i === 0 ? start + (((pc - start) % 12) + 12) % 12 : p + 1 + (((pc - (p + 1)) % 12) + 12) % 12;
    out.push(p);
  });
  for (const e of ext) {
    const top = out[out.length - 1];
    let q = top + 1 + (((e - (top + 1)) % 12) + 12) % 12;
    if (q - top < 2) q += 12;
    out.push(q);
  }
  return out;
}

/** Playable upper voicings for one chord around a centre. */
export function candidates(c: LeadChord, center: number, spread: SpreadPref = 'any'): number[][] {
  if (c.fixedUpper) return [c.fixedUpper];
  const r = Math.round(c.root);
  const core = [...new Set(c.intervals.filter((i) => i < 12).map((i) => m12(r + i)))];
  const ext = [...new Set(c.intervals.filter((i) => i >= 12).map((i) => m12(r + i)))].filter((pc) => !core.includes(pc));
  if (!core.length && !ext.length) return [[]];
  const base = core.length ? core : ext;
  const tops = core.length ? ext : [];
  const seen = new Set<string>();
  const out: number[][] = [];
  const push = (v: number[]) => {
    const s = sortN(v);
    // no low clusters, no voices outside the playable band
    if (s[0] < UP_LO - 2 || s[s.length - 1] > UP_HI + 4) return;
    for (let i = 1; i < s.length; i++) if (s[i] < 58 && s[i] - s[i - 1] < 3) return;
    const k = s.join(',');
    if (!seen.has(k)) { seen.add(k); out.push(s); }
  };
  for (let rot = 0; rot < base.length; rot++) {
    const order = [...base.slice(rot), ...base.slice(0, rot)];
    for (const shift of [-12, 0, 12]) {
      const st = stack(order, tops, Math.round(center - 5) + shift);
      if (spread === 'any' || spread === 'close') push(st);
      if (st.length >= 3 && (spread === 'any' || spread === 'open')) {
        const i = st.length - 2;
        push([...st.slice(0, i), st[i] - 12, ...st.slice(i + 1)]);
      }
      if (st.length >= 3 && (spread === 'any' || spread === 'wide')) push(st.map((p, i) => (i % 2 === 1 ? p + 12 : p)));
    }
  }
  if (!out.length) {
    // a dense chord that never fits the band: keep its close stack anyway (stated by the range cost)
    out.push(sortN(stack(base, tops, Math.round(center - 5))));
  }
  return out;
}

function stateCost(v: number[], center: number, bold: number): number {
  if (!v.length) return 0;
  const lo = v[0];
  const hi = v[v.length - 1];
  let c = Math.abs((lo + hi) / 2 - center) * 0.35;
  if (lo < UP_LO) c += (UP_LO - lo) * 3;
  if (hi > UP_HI) c += (hi - UP_HI) * 3;
  if (bold > 0) c -= Math.min(24, hi - lo) * 0.25 * bold; // bold: wider is welcome
  return c;
}

function transCost(a: number[], b: number[], o: LeadOpts): number {
  if (!a.length || !b.length) return 0;
  const bold = o.bold ?? 0;
  let c = moveCost(a, b) * (1 - 0.7 * bold);
  c += Math.abs(a[a.length - 1] - b[b.length - 1]) * 0.3 * (1 - bold);
  if (o.hold) c -= held(a, b) * o.hold;
  return c;
}

/** Pick one voicing per chord (Viterbi; with the loop seam when `loop`). */
export function leadUpper(chords: LeadChord[], o: LeadOpts): number[][] {
  const n = chords.length;
  if (!n) return [];
  const cands = chords.map((c) => candidates(c, o.center, o.spread));
  const bold = o.bold ?? 0;
  const run = (firstOnly: number | null): { cost: number; path: number[] } => {
    let cost = cands[0].map((v, i) => (firstOnly !== null && i !== firstOnly ? Infinity : stateCost(v, o.center, bold) + (o.before ? transCost(o.before.upper, v, o) : 0)));
    const back: number[][] = [];
    for (let k = 1; k < n; k++) {
      const next: number[] = [];
      const bk: number[] = [];
      for (let j = 0; j < cands[k].length; j++) {
        let best = Infinity;
        let bi = 0;
        for (let i = 0; i < cands[k - 1].length; i++) {
          const c = cost[i] + transCost(cands[k - 1][i], cands[k][j], o);
          if (c < best) { best = c; bi = i; }
        }
        next.push(best + stateCost(cands[k][j], o.center, bold));
        bk.push(bi);
      }
      cost = next;
      back.push(bk);
    }
    let end = 0;
    let best = Infinity;
    cost.forEach((c, j) => {
      let t = c;
      if (o.after) t += transCost(cands[n - 1][j], o.after.upper, o);
      if (o.loop && firstOnly !== null && n > 1) t += transCost(cands[n - 1][j], cands[0][firstOnly], o);
      if (t < best) { best = t; end = j; }
    });
    const path = [end];
    for (let k = n - 2; k >= 0; k--) path.unshift(back[k][path[0]]);
    return { cost: best, path };
  };
  let result: { cost: number; path: number[] };
  if (o.loop && n > 1 && !o.before) {
    result = { cost: Infinity, path: [] };
    for (let f = 0; f < cands[0].length; f++) {
      const r = run(f);
      if (r.cost < result.cost) result = r;
    }
  } else result = run(null);
  return result.path.map((j, k) => cands[k][j]);
}

/** Bass pitches for the chords under given upper voicings (stepwise where it can be). */
export function leadBass(chords: LeadChord[], uppers: number[][], o: Pick<LeadOpts, 'loop' | 'before' | 'after'>, target = 43): Array<number | null> {
  const n = chords.length;
  const opts = chords.map((c, k) => {
    if (c.noBass) return [null];
    if (c.fixedBass !== undefined) return [c.fixedBass];
    const pc = m12(c.bassPc ?? c.root);
    const list: number[] = [];
    for (let p = BASS_LO; p <= BASS_HI; p++) if (m12(p) === pc) list.push(p);
    // air under the upper voices: at least a fifth below the lowest one
    const lowUp = uppers[k]?.[0];
    const ok = lowUp === undefined ? list : list.filter((p) => lowUp - p >= 7);
    return ok.length ? ok : list.slice(0, 1);
  });
  const sc = (p: number | null) => (p === null ? 0 : Math.abs(p - target) * 0.12);
  const tc = (a: number | null, b: number | null) => (a === null || b === null ? 0 : Math.abs(a - b) > 7 ? Math.abs(a - b) * 0.9 : Math.abs(a - b) * 0.35);
  const run = (first: number | null) => {
    let cost = opts[0].map((p, i) => (first !== null && i !== first ? Infinity : sc(p) + (o.before ? tc(o.before.bass, p) : 0)));
    const back: number[][] = [];
    for (let k = 1; k < n; k++) {
      const nx: number[] = [];
      const bk: number[] = [];
      opts[k].forEach((p) => {
        let best = Infinity; let bi = 0;
        opts[k - 1].forEach((q, i) => { const c = cost[i] + tc(q, p); if (c < best) { best = c; bi = i; } });
        nx.push(best + sc(p)); bk.push(bi);
      });
      cost = nx; back.push(bk);
    }
    let end = 0; let best = Infinity;
    cost.forEach((c, j) => {
      let t = c + (o.after ? tc(opts[n - 1][j], o.after.bass) : 0);
      if (o.loop && first !== null && n > 1) t += tc(opts[n - 1][j], opts[0][first]);
      if (t < best) { best = t; end = j; }
    });
    const path = [end];
    for (let k = n - 2; k >= 0; k--) path.unshift(back[k][path[0]]);
    return { cost: best, path };
  };
  let res = { cost: Infinity, path: [] as number[] };
  if (o.loop && n > 1 && !o.before) for (let f = 0; f < opts[0].length; f++) { const r = run(f); if (r.cost < res.cost) res = r; }
  else res = run(null);
  return res.path.map((j, k) => opts[k][j]);
}

/** Both at once. */
export function lead(chords: LeadChord[], o: LeadOpts): Voiced[] {
  const up = leadUpper(chords, o);
  const bs = leadBass(chords, up, o);
  return up.map((u, i) => ({ upper: u, bass: bs[i] }));
}

/** Total upper movement of a sequence (for reports and tests). */
export function totalMovement(vs: Voiced[], loop: boolean): number {
  let s = 0;
  for (let i = 1; i < vs.length; i++) s += moveCost(vs[i - 1].upper, vs[i].upper);
  if (loop && vs.length > 1) s += moveCost(vs[vs.length - 1].upper, vs[0].upper);
  return s;
}
