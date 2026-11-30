/** Small pictures drawn from the real musical data (pitches, onsets), so every option shows what it does. */
import { perform, type PerfId } from '@core/harmony/performance';
import { voice, DEFAULT_VOICING, type BassChoice, type Spread } from '@core/harmony/voicing';
import type { SketchDef } from '@core/harmony/sketches';
import { TENSION } from '@core/harmony/context';

const INK = '#2B2722';

/** A chord as stacked dots (height = pitch); the bass is a small bar under them. */
export function ChordGlyph({ upper, bass, w = 44, h = 40, color = INK, lo, hi }: { upper: number[]; bass: number | null; w?: number; h?: number; color?: string; lo?: number; hi?: number }) {
  const all = [...upper, ...(bass === null ? [] : [bass])];
  if (!all.length) {
    return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path d={`M${w * 0.25} ${h / 2}h${w * 0.5}`} stroke={color} stroke-width="1.5" stroke-dasharray="2 3" stroke-linecap="round" opacity=".55" /></svg>;
  }
  const a = lo ?? Math.min(...all) - 1;
  const b = hi ?? Math.max(...all) + 1;
  const y = (p: number) => h - 4 - ((p - a) / Math.max(1, b - a)) * (h - 8);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {upper.map((p, i) => <circle cx={w / 2 + ((i % 2) - 0.5) * 6} cy={y(p)} r="3.2" fill={color} />)}
      {bass !== null && <rect x={w / 2 - 8} y={y(bass) - 1.6} width="16" height="3.2" rx="1.6" fill={color} opacity=".75" />}
    </svg>
  );
}

/** How a performance pattern plays a chord: real onsets and lengths from the pattern engine. */
export function PerfGlyph({ perf, w = 72, h = 30, color = INK }: { perf: PerfId; w?: number; h?: number; color?: string }) {
  const up = [62, 66, 69, 73];
  const ev = perform(up, 45, 3840, perf, 3);
  const pitches = [45, ...up];
  const y = (p: number) => h - 3 - (pitches.indexOf(p) / (pitches.length - 1)) * (h - 6);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {ev.map((e) => (
        <rect x={(e.start / 3840) * w} y={y(e.pitch) - 1.5} width={Math.max(1.5, (e.dur / 3840) * w - 0.5)} height="3" rx="1.5" fill={color} opacity={0.35 + e.vel * 0.65} />
      ))}
    </svg>
  );
}

export function SpreadGlyph({ spread, w = 40, h = 30, color = INK }: { spread: Spread; w?: number; h?: number; color?: string }) {
  const v = voice([0, 4, 7, 11], 0, { ...DEFAULT_VOICING, spread, bass: 'none', center: 64 });
  return <ChordGlyph upper={v.upper} bass={null} w={w} h={h} color={color} lo={50} hi={84} />;
}

export function ThickGlyph({ n, w = 30, h = 24, color = INK }: { n: number; w?: number; h?: number; color?: string }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <rect x="6" y={h - 5 - i * 4} width={w - 12} height="2.6" rx="1.3" fill={color} opacity={0.5 + 0.5 * (i / Math.max(1, n - 1))} />)}
    </svg>
  );
}

const BASS_Y: Record<BassChoice, number | null> = { root: 0, third: 1, fifth: 2, seventh: 3, pedal: -1, none: null };
export function BassGlyph({ bass, w = 36, h = 30, color = INK }: { bass: BassChoice; w?: number; h?: number; color?: string }) {
  const k = BASS_Y[bass];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {[0, 1, 2].map((i) => <circle cx={w / 2} cy={5 + i * 5} r="2.4" fill={color} opacity=".45" />)}
      {k === null ? <path d={`M${w / 2 - 7} ${h - 5}h14`} stroke={color} stroke-width="1.5" stroke-dasharray="2 2.5" stroke-linecap="round" />
        : k === -1 ? <path d={`M5 ${h - 5}h${w - 10}`} stroke={color} stroke-width="3" stroke-linecap="round" />
        : <rect x={w / 2 - 7} y={h - 6 - k * 1.6} width="14" height="3.4" rx="1.7" fill={color} />}
    </svg>
  );
}

/** Rising / falling tension of a sketch's four slots. */
export function SketchGlyph({ def, w = 92, h = 30, colors }: { def: SketchDef; w?: number; h?: number; colors?: string[] }) {
  const t = def.slots.map((s) => (s.cat === 'settle' ? 0.12 : s.cat === 'suspend' ? 0.85 : s.cat === 'turn' ? 0.6 : 0.35));
  const step = w / def.slots.length;
  const pts = t.map((v, i) => `${step * i + step / 2},${h - 4 - v * (h - 10)}`).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {def.slots.map((_, i) => <rect x={step * i + 1.5} y={h - 5} width={step - 3} height="4" rx="2" fill={colors?.[i] ?? INK} opacity={colors ? 1 : 0.22} />)}
      <polyline points={pts} fill="none" stroke={INK} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      {t.map((v, i) => <circle cx={step * i + step / 2} cy={h - 4 - v * (h - 10)} r="2.4" fill={INK} />)}
    </svg>
  );
}

/** 原旋律／和聲／合奏 */
export function HearGlyph({ mode, w = 34, h = 20 }: { mode: 'mix' | 'melody' | 'harmony'; w?: number; h?: number }) {
  const mel = mode !== 'harmony';
  const harm = mode !== 'melody';
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d="M3 7c4-4 7 3 11-1s7-3 9 0 6 1 8-1" fill="none" stroke={INK} stroke-width="1.7" stroke-linecap="round" opacity={mel ? 1 : 0.18} />
      {[0, 1, 2].map((i) => <rect x={3 + i * 10} y="12" width="8.5" height="6" rx="1.5" fill={['#F2C14E', '#A88FB0', '#7F9BB5'][i]} opacity={harm ? 1 : 0.2} />)}
    </svg>
  );
}

/** Category of a suggestion: a small line showing where it leads. */
export function CategoryGlyph({ cat, w = 26, h = 18 }: { cat: string; w?: number; h?: number }) {
  const d = cat === 'continue' ? `M3 ${h - 6}C${w / 2} ${h - 8} ${w / 2} ${h - 9} ${w - 3} ${h - 9}`
    : cat === 'turn' ? `M3 ${h - 5}L${w / 2} ${h - 8}L${w - 3} 4`
    : cat === 'suspend' ? `M3 ${h - 5}C${w / 2} 2 ${w - 6} 3 ${w - 3} 6`
    : cat === 'settle' ? `M3 4C${w / 2} 4 ${w / 2} ${h - 4} ${w - 3} ${h - 4}`
    : `M3 ${h / 2}h${w - 6}`;
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path d={d} fill="none" stroke={INK} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />{cat === 'settle' && <path d={`M${w - 7} ${h - 4}h6`} stroke={INK} stroke-width="2.4" stroke-linecap="round" />}</svg>;
}

/** Tension of a swatch as a small level (used in the advanced view only). */
export const tensionLevel = (id: string) => TENSION[id] ?? 0.3;
