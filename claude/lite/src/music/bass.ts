/**
 * Bass lines (pure). Each mode is a rhythm-section habit, written from the research notes in
 * docs/RESEARCH.md:
 *   two     half notes on 1 and 3; beat 3 = 3rd or 5th, or the root of a new chord; in even bars
 *           a quarter on 4 that approaches the next root by half step (pianowithjonny two-feel)
 *   walk    quarter notes outlining the chord, beat 4 a chromatic approach into the next root
 *   bossa   root on 1 and fifth on 3, each a dotted quarter + eighth pickup: a steady floor
 *           while the chords carry the syncopation (Soundbrenner; Yamaha Hub: root and fifth only)
 *   kick    the bass plays where the kick drum plays (Drumeo: the kick often follows the bass)
 *   eighths steady root eighths (driving rock)
 *   pop / octave / synco / pedal — pop push, disco octaves, 16th city-pop line, long roots
 */
import { makeRng } from '@core/domain/rng';
import { BAR, BEAT, QUALITIES, bassPc, chordScale, m12, type Chord } from './theory';
import type { BassMode, GHit, GNote } from './types';

const LO = 33;
const HI = 55;

/** The pitch of pc nearest to `near`, kept inside the bass range. */
function place(pc: number, near: number): number {
  let best = -1;
  for (let p = LO; p <= HI; p++) if (m12(p) === pc && (best < 0 || Math.abs(p - near) < Math.abs(best - near))) best = p;
  return best;
}

export function genBass(chords: Chord[], key: number, mode: BassMode, kickLoop: GHit[], seed: number, center = 41): GNote[] {
  const rng = makeRng(seed ^ 0xba55);
  const out: GNote[] = [];
  const at = (t: number) => chords.find((c) => t >= c.at && t < c.at + c.dur) ?? chords[chords.length - 1];
  const rootP = (c: Chord, near = center) => place(bassPc(c, key), near);
  const fifthP = (c: Chord, near: number) => place(m12(key + c.deg + (QUALITIES[c.q].tones.includes(7) ? 7 : QUALITIES[c.q].tones[2] ?? 7)), near);
  const thirdP = (c: Chord, near: number) => place(m12(key + c.deg + (QUALITIES[c.q].tones[1] ?? 7)), near);
  const push = (t: number, d: number, p: number, v: number) => out.push({ t, d: Math.max(60, d), p, v });
  const nextRootAfter = (t: number) => { const c = at(t % (4 * BAR)); return rootP(c); };

  if (mode === 'kick') {
    const hits = kickLoop.filter((h) => h.voice === 'kick' || h.voice === 'kickSoft').map((h) => h.t).sort((a, b) => a - b);
    const loopLen = 2 * BAR;
    const ticks: number[] = [];
    for (let base = 0; base < 4 * BAR; base += loopLen) for (const h of hits) ticks.push(base + h);
    // a chord change with no kick on it still gets its root
    for (const c of chords) if (!ticks.some((x) => Math.abs(x - c.at) < 120)) ticks.push(c.at);
    ticks.sort((a, b) => a - b);
    ticks.forEach((t, i) => {
      const nx = i + 1 < ticks.length ? ticks[i + 1] : 4 * BAR;
      const c = at(t);
      const accent = t % BAR === 0 ? 0.95 : t % BEAT === 0 ? 0.8 : 0.72;
      const len = Math.min(nx - t, at(t).at + at(t).dur - t, 960);
      push(t, len - 30, rootP(c), accent);
    });
    return out;
  }
  for (let bar = 0; bar < 4; bar++) {
    const b0 = bar * BAR;
    const c1 = at(b0);
    const c3 = at(b0 + 2 * BEAT);
    const next = at((b0 + BAR) % (4 * BAR));
    switch (mode) {
      case 'two': {
        const r1 = rootP(c1);
        push(b0, 2 * BEAT - 40, r1, 0.86);
        const p3 = c3 !== c1 ? rootP(c3, r1) : (bar % 2 === 0 ? fifthP(c1, r1 + 3) : thirdP(c1, r1 + 2));
        if (bar % 2 === 1) {
          push(b0 + 2 * BEAT, BEAT - 30, p3, 0.74);
          const target = rootP(next, p3);
          push(b0 + 3 * BEAT, BEAT - 40, target + (rng.next() < 0.5 ? -1 : 1), 0.7);
        } else push(b0 + 2 * BEAT, 2 * BEAT - 40, p3, 0.76);
        break;
      }
      case 'walk': {
        const r1 = rootP(c1);
        const target = rootP(next, r1);
        const sc = chordScale(c3, key);
        const notes: number[] = [r1];
        // beats 2–3: step through the chord-scale toward the next root, beat 4: chromatic approach
        const dir = target >= r1 ? 1 : -1;
        let p = r1;
        for (let k = 1; k <= 2; k++) {
          const want = r1 + ((target - r1) * k) / 3 + (Math.abs(target - r1) < 3 ? dir * 2 * k : 0);
          let best = p;
          for (let q = p - 5; q <= p + 5; q++) if (sc.includes(m12(q)) && q !== p && Math.abs(q - want) < Math.abs(best - want) + (best === p ? 99 : 0)) best = q;
          if (c3 !== c1 && k === 2) best = rootP(c3, p);
          p = Math.max(LO, Math.min(HI, best));
          notes.push(p);
        }
        const appr = target + (p > target ? 1 : -1);
        notes.push(Math.max(LO, Math.min(HI, appr)));
        notes.forEach((q, i) => push(b0 + i * BEAT, BEAT - 50, q, i === 0 ? 0.86 : 0.74));
        break;
      }
      case 'bossa': {
        const r1 = rootP(c1);
        const f = c3 !== c1 ? rootP(c3, r1) : fifthP(c1, r1 + 4);
        push(b0, 1400, r1, 0.84);
        push(b0 + 1440, 440, r1, 0.62);
        push(b0 + 1920, 1400, f, 0.8);
        push(b0 + 3360, 440, f, 0.6);
        break;
      }
      case 'eighths': {
        for (let k = 0; k < 8; k++) {
          const t = b0 + k * 480;
          const c = at(t);
          push(t, 440, rootP(c), k % 2 === 0 ? (k === 0 ? 0.92 : 0.8) : 0.66);
        }
        break;
      }
      case 'pedal': {
        push(b0, c1.dur >= BAR ? BAR - 60 : c1.dur - 40, rootP(c1), 0.82);
        if (c3 !== c1) push(c3.at, c3.at + c3.dur - (b0 + 2 * BEAT) - 40, rootP(c3), 0.78);
        break;
      }
      case 'pop': {
        const r1 = rootP(c1);
        push(b0, 1400, r1, 0.88);
        push(b0 + 1440, 440, c3 !== c1 ? rootP(c3) : r1, 0.7);
        push(b0 + 1920, 900, c3 !== c1 ? rootP(c3) : r1, 0.8);
        push(b0 + 2880, 440, (c3 !== c1 ? rootP(c3) : r1) + 12 <= HI + 7 ? (c3 !== c1 ? rootP(c3) : r1) + 12 : r1, 0.66);
        const tgt = rootP(next, r1);
        push(b0 + 3360, 440, fifthP(c3, tgt) === tgt ? tgt - 2 : fifthP(c3, tgt), 0.64);
        break;
      }
      case 'octave': {
        for (let k = 0; k < 8; k++) {
          const t = b0 + k * 480;
          const r = rootP(at(t), 38);
          push(t, 400, k % 2 === 0 ? r : r + 12, k % 2 === 0 ? 0.86 : 0.7);
        }
        break;
      }
      case 'synco': {
        // 16th city-pop line: 1, a-of-1, and-of-2, 3, e-of-4 (octave), and-of-4 (approach)
        const r1 = rootP(c1);
        const r3 = c3 !== c1 ? rootP(c3) : r1;
        const tgt = rootP(next, r3);
        push(b0, 600, r1, 0.9);
        push(b0 + 720, 220, r1, 0.62);
        push(b0 + 1440, 440, r1 + 12 <= 60 ? r1 + 12 : r1, 0.7);
        push(b0 + 1920, 600, r3, 0.86);
        push(b0 + 2640, 220, r3, 0.6);
        push(b0 + 3120, 220, fifthP(c3, r3 + 5), 0.66);
        push(b0 + 3360, 440, tgt + (tgt > r3 ? -1 : 1), 0.64);
        break;
      }
    }
  }
  void nextRootAfter;
  return out.sort((a, b) => a.t - b.t);
}
