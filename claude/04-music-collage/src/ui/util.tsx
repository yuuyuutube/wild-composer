import type { Block, Role } from '../model/types';
import { BAR, BEAT, COLORS, GROOVE_PART, ROLE_NAMES } from '../model/types';

export const ROLE_COLOR: Record<Role, string> = {
  melody: '#e5482f',
  response: '#8a5fb0',
  harmony: '#3d6fb4',
  bass: '#4e8a5f',
  drums: '#c98a1e',
  other: '#7b6a58',
  unknown: '#9a948a',
};
/** A second cue beside colour: a short glyph per role. */
export const ROLE_MARK: Record<Role, string> = { melody: 'M', response: 'R', harmony: 'H', bass: 'B', drums: 'D', other: 'O', unknown: '?' };

export const roleName = (r: Role) => ROLE_NAMES[r];
export const blockColor = (b: Block) => COLORS[b.color % COLORS.length];

export function barsText(ticks: number): string {
  const bars = ticks / BAR;
  if (Number.isInteger(bars)) return `${bars} 小節`;
  const beats = Math.round(ticks / BEAT * 2) / 2;
  return `${Math.floor(ticks / BAR)} 小節 ${beats - Math.floor(ticks / BAR) * 4} 拍`;
}
export function secText(ticks: number, bpm: number): string {
  const s = (ticks / 960) * (60 / bpm);
  if (s < 60) return `${s.toFixed(1)} 秒`;
  const m = Math.floor(s / 60);
  return `${m} 分 ${Math.round(s - m * 60)} 秒`;
}
export function clock(ticks: number, bpm: number): string {
  const s = Math.max(0, (ticks / 960) * (60 / bpm));
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
}
export function barBeat(ticks: number): string {
  const bar = Math.floor(ticks / BAR) + 1;
  const beat = Math.floor((ticks % BAR) / BEAT) + 1;
  return `${bar}.${beat}`;
}

/** A tiny picture of a block: its notes as short strokes, coloured by role (drums as dots). */
export function BlockThumb({ b, w = 120, h = 34 }: { b: Block; w?: number; h?: number }) {
  const ns = b.snapshot.notes.filter((n) => n.velocity > 0);
  const lo = ns.length ? Math.min(...ns.map((n) => n.pitch)) : 60;
  const hi = ns.length ? Math.max(...ns.map((n) => n.pitch)) : 72;
  const span = Math.max(12, hi - lo);
  const x = (t: number) => (t / b.lengthTicks) * w;
  const y = (p: number) => h - 3 - ((p - lo) / span) * (h - 6);
  const role = (trackId: string) => b.parts.find((p) => p.id === trackId)?.role ?? 'unknown';
  const hasDrums = b.parts.some((p) => p.id === GROOVE_PART);
  return (
    <svg class="thumb" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {Array.from({ length: Math.ceil(b.lengthTicks / BAR) - 1 }, (_, i) => <line x1={x((i + 1) * BAR)} x2={x((i + 1) * BAR)} y1="0" y2={h} class="thumb-bar" />)}
      {ns.slice(0, 600).map((n) => (
        <line x1={x(n.startTick)} x2={Math.max(x(n.startTick) + 1.5, x(n.startTick + n.durationTicks) - 0.5)} y1={y(n.pitch)} y2={y(n.pitch)} stroke={ROLE_COLOR[role(n.trackId)]} stroke-width="2" stroke-linecap="round" />
      ))}
      {hasDrums && Array.from({ length: Math.round(b.lengthTicks / BEAT) }, (_, i) => <circle cx={x(i * BEAT) + 2} cy={h - 2} r="1.3" fill={ROLE_COLOR.drums} />)}
    </svg>
  );
}

export function RoleDot({ role }: { role: Role }) {
  return <span class="role-dot" style={{ background: ROLE_COLOR[role] }} aria-hidden="true">{ROLE_MARK[role]}</span>;
}
