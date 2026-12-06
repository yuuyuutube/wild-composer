/** 03's line icons (same grid / stroke as the shared set) and the printed role marks. */
import type { JSX } from 'preact';
import { Icon as CoreIcon } from '@core/ui/icons';
import type { WrfRole } from '../contracts/wrf';
import { ROLE_INK, ROLE_SHAPE, type Shape } from '../model/kits';
import type { Pattern, PadVoice } from '../model/types';
import type { Stamp } from '../model/stamps';

const extra: Record<string, JSX.Element> = {
  capture: <g><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4.5 4.5v3.2h3.2" /><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" /></g>,
  clock: <g><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></g>,
  gamepad: <g><rect x="3" y="8" width="18" height="9" rx="4.5" /><path d="M7.5 11v3M6 12.5h3" /><circle cx="15.5" cy="11.5" r=".9" fill="currentColor" stroke="none" /><circle cx="17.5" cy="13.5" r=".9" fill="currentColor" stroke="none" /></g>,
  chain: <g><rect x="3" y="9" width="7" height="6" rx="1.5" /><rect x="14" y="9" width="7" height="6" rx="1.5" /><path d="M10 12h4" /></g>,
  sprout: <g><path d="M12 20v-8" /><path d="M12 12c0-3.5-2.5-6-6-6 0 3.5 2.5 6 6 6z" /><path d="M12 14c0-3 2-5 5.5-5 0 3-2 5-5.5 5z" /></g>,
  lock: <g><rect x="5.5" y="10.5" width="13" height="9" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></g>,
  wizard: <g><path d="M5 19 15.5 8.5" /><path d="m14 7 3 3" /><path d="M18 3.5v3M16.5 5h3M7 4.5v2M6 5.5h2M19.5 14v2M18.5 15h2" /></g>,
  ab: <g><path d="M4 17 7 7l3 10M5 14h4" /><path d="M14 7v10h3.2a2.6 2.6 0 0 0 0-5.2H14M14 11.8h2.8a2.4 2.4 0 0 0 0-4.8H14" /></g>,
  star: <g><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z" stroke-linejoin="round" /></g>,
  starOn: <g><path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z" stroke-linejoin="round" fill="currentColor" /></g>,
  search: <g><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4.5 4.5" /></g>,
  tree: <g><circle cx="12" cy="5.5" r="2" /><circle cx="6" cy="18" r="2" /><circle cx="12" cy="18" r="2" /><circle cx="18" cy="18" r="2" /><path d="M12 7.5V16M12 11H6v5M12 11h6v5" /></g>,
  pads: <g><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></g>,
  music: <g><path d="M9 17.5V6l10-2v11.5" /><circle cx="6.8" cy="17.5" r="2.2" /><circle cx="16.8" cy="15.5" r="2.2" /></g>,
  chisel: <g><path d="m14 4 6 6-9.5 9.5H4.5v-6z" stroke-linejoin="round" /><path d="m11 7 6 6" /></g>,
  grid: <g><rect x="4" y="5" width="16" height="14" rx="1.5" /><path d="M8 5v14M12 5v14M16 5v14" opacity=".55" /></g>,
  repeat: <g><rect x="3.5" y="7.5" width="7" height="9" rx="1.2" /><rect x="13.5" y="7.5" width="7" height="9" rx="1.2" stroke-dasharray="2 2" /></g>,
  accent: <g><path d="M5 16 12 7l7 9" /></g>,
  rewind: <g><path d="M11 7 5 12l6 5zM19 7l-6 5 6 5z" stroke-linejoin="round" /></g>,
  panic: <g><circle cx="12" cy="12" r="8" /><path d="M9 9h6v6H9z" fill="currentColor" stroke="none" /></g>,
  send: <g><path d="M4.5 12h10" /><path d="m11 8 4 4-4 4" /><rect x="16.5" y="6" width="3.5" height="12" rx="1" /></g>,
  ghost: <g><path d="M6 19V10a6 6 0 0 1 12 0v9l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z" stroke-linejoin="round" /><circle cx="10" cy="10.5" r=".8" fill="currentColor" /><circle cx="14" cy="10.5" r=".8" fill="currentColor" /></g>,
};

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const e = extra[name];
  if (!e) return <CoreIcon name={name} size={size} />;
  return <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{e}</svg>;
}

export function IBtn(props: { icon: string; label: string; onClick?: (e: MouseEvent) => void; active?: boolean; disabled?: boolean; size?: 'sm' | 'md' | 'lg'; showLabel?: boolean; pressed?: boolean; class?: string; data?: string }) {
  const { icon, label, size = 'md' } = props;
  return (
    <button type="button" class={`ibtn ibtn-${size}${props.active ? ' is-active' : ''}${props.showLabel ? ' has-label' : ''} ${props.class ?? ''}`}
      aria-label={label} title={label} aria-pressed={props.pressed} disabled={props.disabled} onClick={props.onClick} data-act={props.data}>
      <Icon name={icon} size={size === 'lg' ? 26 : size === 'sm' ? 18 : 22} />
      {props.showLabel && <span class="ibtn-label">{label}</span>}
    </button>
  );
}

/** One printed mark for a role, centred at (x, y), radius r. Colour is never the only cue: each role has a shape. */
export function Mark({ shape, x, y, r, fill, stroke, dashed, opacity = 1 }: { shape: Shape; x: number; y: number; r: number; fill: string; stroke?: string; dashed?: boolean; opacity?: number }) {
  const p = { fill: dashed ? 'none' : fill, stroke: dashed ? fill : stroke ?? 'none', 'stroke-width': dashed ? 1.4 : 1.2, 'stroke-dasharray': dashed ? '2 1.6' : undefined, opacity };
  const s = r;
  switch (shape) {
    case 'disc': return <circle cx={x} cy={y} r={s} {...p} />;
    case 'square': return <rect x={x - s * 0.9} y={y - s * 0.9} width={s * 1.8} height={s * 1.8} rx={s * 0.2} {...p} />;
    case 'tri': return <path d={`M${x} ${y - s}L${x + s} ${y + s * 0.8}H${x - s}Z`} {...p} />;
    case 'triOpen': return <path d={`M${x} ${y - s}L${x + s} ${y + s * 0.8}H${x - s}Z`} {...p} fill="none" stroke={fill} stroke-width={1.8} />;
    case 'diamond': return <path d={`M${x} ${y - s}L${x + s} ${y}L${x} ${y + s}L${x - s} ${y}Z`} {...p} />;
    case 'bar': return <rect x={x - s * 0.35} y={y - s} width={s * 0.7} height={s * 2} rx={s * 0.15} {...p} />;
    case 'half': return <path d={`M${x - s} ${y + s * 0.5}A${s} ${s} 0 0 1 ${x + s} ${y + s * 0.5}Z`} {...p} />;
    case 'halfSmall': return <path d={`M${x - s * 0.75} ${y + s * 0.35}A${s * 0.75} ${s * 0.75} 0 0 1 ${x + s * 0.75} ${y + s * 0.35}Z`} {...p} />;
    case 'burst': return <path d={Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; const rr = i % 2 ? s * 0.45 : s; return `${i ? 'L' : 'M'}${x + Math.cos(a) * rr} ${y + Math.sin(a) * rr}`; }).join('') + 'Z'} {...p} />;
    case 'ring': return <circle cx={x} cy={y} r={s * 0.8} fill="none" stroke={fill} stroke-width={s * 0.4} opacity={opacity} stroke-dasharray={dashed ? '2 1.6' : undefined} />;
    case 'dots': return <g {...p}><circle cx={x - s * 0.5} cy={y} r={s * 0.38} /><circle cx={x + s * 0.5} cy={y - s * 0.4} r={s * 0.38} /><circle cx={x + s * 0.3} cy={y + s * 0.55} r={s * 0.38} /></g>;
    case 'ringDots': return <g opacity={opacity}><circle cx={x} cy={y} r={s * 0.75} fill="none" stroke={fill} stroke-width={1.4} stroke-dasharray={dashed ? '2 1.6' : undefined} /><circle cx={x} cy={y - s * 0.75} r={s * 0.25} fill={fill} /><circle cx={x} cy={y + s * 0.75} r={s * 0.25} fill={fill} /></g>;
    case 'trap': return <path d={`M${x - s * 0.55} ${y - s * 0.8}H${x + s * 0.55}L${x + s} ${y + s * 0.8}H${x - s}Z`} {...p} />;
    case 'block': return <rect x={x - s} y={y - s * 0.6} width={s * 2} height={s * 1.2} rx={s * 0.15} {...p} />;
    case 'hex': return <path d={Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; return `${i ? 'L' : 'M'}${x + Math.cos(a) * s} ${y + Math.sin(a) * s}`; }).join('') + 'Z'} {...p} />;
    case 'zig': return <path d={`M${x - s} ${y + s * 0.4}L${x - s * 0.33} ${y - s * 0.5}L${x + s * 0.33} ${y + s * 0.5}L${x + s} ${y - s * 0.4}`} fill="none" stroke={fill} stroke-width={1.8} stroke-linecap="round" stroke-linejoin="round" opacity={opacity} />;
  }
}

export function RoleMark({ role, size = 18 }: { role: WrfRole; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><Mark shape={ROLE_SHAPE[role]} x={10} y={10} r={7} fill={ROLE_INK[role]} /></svg>;
}

/** A small picture of a pattern: one lane per role row used, marks by velocity. */
export function PatternThumb({ p, voices, w = 140, h = 34 }: { p: Pattern; voices: PadVoice[]; w?: number; h?: number }) {
  const byId = new Map(voices.map((v) => [v.id, v]));
  const used = [...new Set(p.hits.map((x) => x.voiceId))].map((id) => byId.get(id)).filter((v): v is PadVoice => !!v).sort((a, b) => (a.pad < 0 ? 99 : a.pad) - (b.pad < 0 ? 99 : b.pad));
  const rows = Math.max(1, used.length);
  const rowOf = new Map(used.map((v, i) => [v.id, i]));
  const bars = p.lengthTicks / 3840;
  return (
    <svg class="pthumb" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      {Array.from({ length: bars + 1 }, (_, i) => <line x1={(i / bars) * w} x2={(i / bars) * w} y1={0} y2={h} class="pthumb-bar" />)}
      {p.hits.slice(0, 800).map((x) => {
        const v = byId.get(x.voiceId);
        if (!v) return null;
        const y = ((rowOf.get(v.id) ?? 0) + 0.5) * (h / rows);
        return <Mark shape={ROLE_SHAPE[v.role]} x={2 + (x.tick / p.lengthTicks) * (w - 4)} y={y} r={Math.max(1.3, Math.min(h / rows / 2.2, 1.2 + x.velocity * 2.2))} fill={ROLE_INK[v.role]} dashed={x.muted} />;
      })}
    </svg>
  );
}

export function StampThumb({ s, w = 96, h = 30 }: { s: Stamp; w?: number; h?: number }) {
  const roles = [...new Set((s.rest && s.rest !== 'all' ? s.rest : s.hits.map((x) => x.role)))];
  const rows = Math.max(1, roles.length);
  return (
    <svg class="sthumb" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      {Array.from({ length: s.lengthTicks / 960 + 1 }, (_, i) => <line x1={(i * 960 / s.lengthTicks) * w} x2={(i * 960 / s.lengthTicks) * w} y1={2} y2={h - 2} class="pthumb-bar" />)}
      {s.rest ? <rect x={2} y={4} width={w - 4} height={h - 8} rx={3} class="sthumb-rest" /> : s.hits.map((x) => <Mark shape={ROLE_SHAPE[x.role]} x={2 + (x.tick / s.lengthTicks) * (w - 4)} y={(roles.indexOf(x.role) + 0.5) * (h / rows)} r={Math.max(1.4, Math.min(h / rows / 2.2, 1.3 + x.velocity * 2))} fill={ROLE_INK[x.role]} />)}
    </svg>
  );
}
