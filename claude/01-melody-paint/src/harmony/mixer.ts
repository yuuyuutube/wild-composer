/**
 * Mixing chords like paint (pure). Every result is a real set of pitches; there
 * is no cross-fading of recordings. If two chords share nothing, we say so
 * instead of inventing a common tone.
 */

export interface Chord {
  upper: number[];
  bass: number | null;
}

export interface MixOption {
  id: string;
  name: string;
  hint: string;
  chord: Chord;
}

const pc = (p: number) => ((Math.round(p) % 12) + 12) % 12;
const sortU = (a: number[]) => [...new Set(a.map((p) => Math.round(p * 10000) / 10000))].sort((x, y) => x - y);
export const MAX_VOICES = 8;
export const PITCH_MIN = 28;
export const PITCH_MAX = 100;

/** Nearest pitch with pitch class `target` to `near`. */
const nearestPc = (target: number, near: number) => {
  const base = Math.round(near);
  const d = ((target - base) % 12 + 18) % 12 - 6; // −6 … +5
  return base + d;
};

export function parts(a: Chord, b: Chord) {
  const pa = new Set(a.upper.map(pc));
  const pb = new Set(b.upper.map(pc));
  return {
    shared: [...pa].filter((x) => pb.has(x)),
    onlyA: [...pa].filter((x) => !pb.has(x)),
    onlyB: [...pb].filter((x) => !pa.has(x)),
  };
}

/** Basic mixes (P0) and a few richer schemes (P1). Empty list entries are never returned. */
export function mixOptions(a: Chord, b: Chord): { options: MixOption[]; note?: string } {
  const { shared, onlyB } = parts(a, b);
  const opts: MixOption[] = [];
  const center = a.upper.length ? (a.upper[0] + a.upper[a.upper.length - 1]) / 2 : 64;

  // keep the shared voices exactly where they are, move the others to B's nearest tones
  if (shared.length) {
    const upper = a.upper.map((p) => (b.upper.some((q) => pc(q) === pc(p)) ? p : nearestOf(p, b.upper.map(pc))));
    opts.push({ id: 'keep-common', name: '保留共同聲音', hint: `共同的${shared.length}個聲音不動，其他走到 B`, chord: { upper: sortU(upper), bass: a.bass } });
  }
  // add one of B's voices
  for (const t of onlyB.slice(0, 3)) {
    if (a.upper.length >= MAX_VOICES) break;
    let p = nearestPc(t, center + 4);
    while (a.upper.some((q) => Math.abs(q - p) < 1)) p += 12;
    opts.push({ id: `add-${t}`, name: '加入 B 的一個聲音', hint: '多一個 B 的顏色', chord: { upper: sortU([...a.upper, p]), bass: a.bass } });
  }
  // swap one: the A voice closest to a B-only tone becomes that tone
  for (const t of onlyB.slice(0, 2)) {
    let bestI = -1;
    let bestD = Infinity;
    a.upper.forEach((p, i) => {
      if (shared.includes(pc(p))) return;
      const d = Math.abs(nearestPc(t, p) - p);
      if (d < bestD) { bestD = d; bestI = i; }
    });
    if (bestI >= 0) {
      const upper = [...a.upper];
      upper[bestI] = nearestPc(t, a.upper[bestI]);
      opts.push({ id: `swap-${t}`, name: '交換一個聲音', hint: '把一個聲音換成 B 的', chord: { upper: sortU(upper), bass: a.bass } });
    }
  }
  // P1 schemes
  opts.push({ id: 'shared-bass', name: '共用低音', hint: 'B 的上方，A 的低音', chord: { upper: sortU(b.upper), bass: a.bass } });
  if (a.upper.length >= 2 && b.upper.length >= 2) {
    const low = a.upper.slice(0, Math.ceil(a.upper.length / 2));
    const high = b.upper.slice(Math.floor(b.upper.length / 2)).map((p) => { let q = p; while (q <= low[low.length - 1]) q += 12; return q; });
    opts.push({ id: 'a-weight-b-color', name: 'A 的重心＋B 的色彩', hint: '下半是 A，上面染上 B', chord: { upper: sortU([...low, ...high]).slice(0, MAX_VOICES), bass: a.bass } });
  }
  return { options: dedupe(opts, a), note: shared.length ? undefined : '這兩張沒有共同的聲音，可以試試「加入」或「交換」' };
}

function nearestOf(p: number, targets: number[]): number {
  let best = p;
  let bestD = Infinity;
  for (const t of targets) {
    const q = nearestPc(t, p);
    const d = Math.abs(q - p);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

function dedupe(opts: MixOption[], a: Chord): MixOption[] {
  const seen = new Set([`${a.bass}|${a.upper.join(',')}`]);
  return opts.filter((o) => {
    const k = `${o.chord.bass}|${o.chord.upper.join(',')}`;
    if (seen.has(k) || !o.chord.upper.length) return false;
    seen.add(k);
    return true;
  });
}

// ── direct pitch editing (one voice at a time) ──

export function addVoice(c: Chord, pitch: number): Chord {
  if (c.upper.length >= MAX_VOICES) return c;
  const p = Math.max(PITCH_MIN, Math.min(PITCH_MAX, Math.round(pitch * 10000) / 10000));
  if (c.upper.some((q) => Math.abs(q - p) < 0.01)) return c;
  return { ...c, upper: sortU([...c.upper, p]) };
}

export function removeVoice(c: Chord, index: number): Chord {
  if (c.upper.length <= 1) return c;
  return { ...c, upper: c.upper.filter((_, i) => i !== index) };
}

/** Move one voice. Fractional amounts are kept (zero gravity); nothing else moves. */
export function moveVoice(c: Chord, index: number, delta: number): Chord {
  const p = c.upper[index];
  if (p === undefined) return c;
  const q = Math.max(PITCH_MIN, Math.min(PITCH_MAX, Math.round((p + delta) * 10000) / 10000));
  if (c.upper.some((x, i) => i !== index && Math.abs(x - q) < 0.01)) return c;
  const upper = [...c.upper];
  upper[index] = q;
  return { ...c, upper: sortU(upper) };
}

export function setBass(c: Chord, bass: number | null): Chord {
  return { ...c, bass: bass === null ? null : Math.max(PITCH_MIN, Math.min(60, Math.round(bass * 10000) / 10000)) };
}

/** Intervals relative to the lowest upper voice (for saving a chord as a re-usable template). */
export function toTemplate(c: Chord): { root: number; intervals: number[] } {
  const root = c.upper.length ? c.upper[0] : (c.bass ?? 60);
  return { root, intervals: c.upper.map((p) => Math.round((p - root) * 10000) / 10000) };
}
