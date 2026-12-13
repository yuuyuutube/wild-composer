/**
 * The feel map: straight grid → played time. One function for every part, so every part
 * swings (or does not) together.
 *  swing8:  inside each beat, [0, 480) → [0, r·960) and [480, 960) → [r·960, 960)
 *  swing16: inside each eighth, [0, 240) → [0, r·480) and [240, 480) → [r·480, 480)
 * Downbeats never move; a note keeps its end on the same map, so lengths follow the feel.
 */
import type { Feel } from './types';

export const STRAIGHT: Feel = { kind: 'straight', ratio: 0.5 };

export function feelTick(t: number, f: Feel): number {
  if (f.kind === 'straight' || Math.abs(f.ratio - 0.5) < 1e-6) return t;
  const unit = f.kind === 'swing8' ? 960 : 480;
  const half = unit / 2;
  const base = Math.floor(t / unit) * unit;
  const x = t - base;
  const y = x < half ? (x / half) * (f.ratio * unit) : f.ratio * unit + ((x - half) / half) * ((1 - f.ratio) * unit);
  return Math.round(base + y);
}

/** Map a note [t, t+d) through the feel (never shorter than 30 ticks). */
export function feelSpan(t: number, d: number, f: Feel): { t: number; d: number } {
  const a = feelTick(t, f);
  const b = feelTick(t + d, f);
  return { t: a, d: Math.max(30, b - a) };
}

export const feelName = (f: Feel): string => (f.kind === 'straight' ? '直拍' : f.kind === 'swing8' ? (f.ratio >= 0.64 ? '三連音跳躍' : '搖擺') : '十六分彈跳');
