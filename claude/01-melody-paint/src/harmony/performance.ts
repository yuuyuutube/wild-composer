/**
 * Performance patterns (pure): how a frozen chord (upper voices + bass) is
 * played across a region. Each pattern produces real onsets, lengths and
 * velocities — not an animation. Small timing/velocity variations come from the
 * region's seed, so a loop sounds the same every pass and on every device.
 *
 * All events stay inside [0, dur) of the region; shorter regions get a
 * truncated cycle (they are never stretched).
 */
import { makeRng } from '../domain/rng';

export type PerfId = 'held' | 'rain' | 'ripple' | 'swing' | 'sparse' | 'breath' | 'cut';

export interface PerfDef {
  id: PerfId;
  name: string;
  hint: string;
}

export const PERFORMANCES: PerfDef[] = [
  { id: 'held', name: '平塗', hint: '一起響，撐滿整格' },
  { id: 'rain', name: '雨落', hint: '從低到高一個一個落下' },
  { id: 'ripple', name: '漣漪', hint: '每拍輕輕重複一部分' },
  { id: 'swing', name: '搖擺', hint: '低音和上方輪流出現' },
  { id: 'sparse', name: '留白', hint: '只在幾個點上發聲' },
  { id: 'breath', name: '呼吸', hint: '慢慢進來，慢慢離開' },
  { id: 'cut', name: '切光', hint: '短促、有切分的重音' },
];

export const perfById = (id: string): PerfDef => PERFORMANCES.find((p) => p.id === id) ?? PERFORMANCES[0];

export interface PerfEvent {
  role: 'upper' | 'bass';
  pitch: number;
  /** Offset from the region start. */
  start: number;
  dur: number;
  /** 0–1, multiplied by the region velocity later. */
  vel: number;
}

export interface PerfOpts {
  /** 0 = sparser, 1 = busier (affects ripple / cut / sparse). */
  density?: number;
}

const BEAT = 960;
const BAR = BEAT * 4;
const MIN_DUR = 30;

/** Loudness balance: more voices → each one a little softer, so a thick chord isn't just louder. */
export const voiceScale = (n: number): number => Math.sqrt(3 / Math.max(3, n));

export function perform(upper: number[], bass: number | null, dur: number, perf: PerfId, seed: number, opts: PerfOpts = {}): PerfEvent[] {
  const out: PerfEvent[] = [];
  if (dur <= 0 || (!upper.length && bass === null)) return out;
  const rng = makeRng(seed ^ 0x51f15e);
  const density = opts.density ?? 0.5;
  const up = [...upper].sort((a, b) => a - b);
  const vs = voiceScale(up.length);
  const add = (role: PerfEvent['role'], pitch: number, start: number, d: number, vel: number) => {
    const s = Math.max(0, Math.round(start));
    const e = Math.min(dur, Math.round(start + d));
    if (e - s < MIN_DUR) return;
    out.push({ role, pitch, start: s, dur: e - s, vel: Math.max(0.05, Math.min(1, Math.round(vel * 1000) / 1000)) });
  };
  const chord = (start: number, d: number, vel: number) => { for (const p of up) add('upper', p, start, d, vel * vs); };
  const jit = (amt: number) => Math.round((rng.next() - 0.5) * 2 * amt);
  const cycles = Math.max(1, Math.ceil(dur / BAR));

  switch (perf) {
    case 'held': {
      if (bass !== null) add('bass', bass, 0, dur, 0.74);
      chord(0, dur, 0.62);
      break;
    }
    case 'rain': {
      // low → high, each voice holds to the end of its bar; a bar repeats with a softer second pass
      const step = dur < BEAT * 2 ? 240 : 480;
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        const end = Math.min(dur, t0 + BAR);
        let t = t0;
        if (bass !== null) { add('bass', bass, t, end - t, 0.7); t += step; }
        up.forEach((p, i) => add('upper', p, t + i * step + jit(10), end - (t + i * step), (0.5 + 0.12 * (i / Math.max(1, up.length - 1)) + jit(4) / 100) * vs * 1.3));
      }
      break;
    }
    case 'ripple': {
      // bass holds the bar; on each beat a changing subset of the upper voices
      const hits = density > 0.66 ? 2 : 1; // per beat
      const sub = BEAT / hits;
      const accents = [0.62, 0.42, 0.54, 0.42];
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        if (bass !== null) add('bass', bass, t0, Math.min(BAR, dur - t0), 0.68);
        for (let b = 0; b < 4 * hits; b++) {
          const t = t0 + b * sub;
          if (t >= dur) break;
          const beat = Math.floor(b / hits);
          // alternate: upper half / lower half / all, decided by the seed
          const pick = rng.int(0, 2);
          const voices = pick === 0 ? up.slice(Math.floor(up.length / 2)) : pick === 1 ? up.slice(0, Math.ceil(up.length / 2)) : up;
          const v = accents[beat] * (b % hits === 0 ? 1 : 0.75) + jit(5) / 100;
          for (const p of voices) add('upper', p, t + jit(8), sub * 0.92, v * vs * 1.15);
        }
      }
      break;
    }
    case 'swing': {
      // bass on 1 and 3, the chord answers on 2 and 4, slightly behind the beat
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        for (let b = 0; b < 4; b++) {
          const t = t0 + b * BEAT;
          if (t >= dur) break;
          if (b % 2 === 0) { if (bass !== null) add('bass', bass, t, BEAT * 0.9, b === 0 ? 0.78 : 0.66); else chord(t, BEAT * 0.5, 0.4); }
          else chord(t + 28 + jit(10), BEAT * 0.72, (b === 3 ? 0.56 : 0.6) + jit(3) / 100);
        }
      }
      break;
    }
    case 'sparse': {
      // a few chosen moments per bar, the rest is silence
      const cells: Array<Array<[number, number]>> = [
        [[0, BEAT * 1.5]],
        [[0, BEAT * 0.75], [BEAT * 2.5, BEAT * 0.5]],
        [[BEAT * 0.5, BEAT * 1.5]],
        [[0, BEAT * 0.5], [BEAT * 1.5, BEAT * 0.5]],
        [[BEAT * 2, BEAT * 1.5]],
      ];
      const busy = density > 0.66;
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        const cell = cells[rng.int(0, cells.length - 1)];
        const hits = busy ? cell : cell.slice(0, 1);
        hits.forEach(([s, d], i) => {
          if (bass !== null && i === 0) add('bass', bass, t0 + s, d, 0.66);
          chord(t0 + s, d, i === 0 ? 0.58 : 0.46);
        });
      }
      break;
    }
    case 'breath': {
      // voices enter one by one and leave from the top down; quiet
      const n = up.length;
      const enter = Math.min(180, dur / (n + 3));
      const tail = Math.max(MIN_DUR * 2, Math.min(240, dur / (n + 3)));
      if (bass !== null) add('bass', bass, 0, dur - 40, 0.5);
      up.forEach((p, i) => {
        const s = i * enter + Math.abs(jit(20));
        const e = dur - 40 - (n - 1 - i) * tail;
        add('upper', p, s, e - s, (0.4 + jit(3) / 100) * vs * 1.2);
      });
      break;
    }
    case 'cut': {
      // short stabs on a syncopated 16th grid; a bass note under the first of each half bar
      const pats = density > 0.66
        ? ['x..x..x...x.x..x', 'x..x.x..x..x..x.', 'x.x..x...x.x.x..']
        : ['x..x..x.........', 'x.....x...x.....', '...x..x...x.....'];
      for (let c = 0; c < cycles; c++) {
        const t0 = c * BAR;
        const pat = pats[rng.int(0, pats.length - 1)];
        let lastBassHalf = -1;
        for (let k = 0; k < 16; k++) {
          if (pat[k] !== 'x') continue;
          const t = t0 + k * 240;
          if (t >= dur) break;
          const accent = k % 4 !== 0; // off-beat hits are the accented ones
          const half = Math.floor(k / 8);
          if (bass !== null && half !== lastBassHalf) { add('bass', bass, t, 220, 0.72); lastBassHalf = half; }
          chord(t, k % 4 === 3 ? 200 : 170, accent ? 0.7 : 0.54);
        }
      }
      break;
    }
  }
  return out.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}
