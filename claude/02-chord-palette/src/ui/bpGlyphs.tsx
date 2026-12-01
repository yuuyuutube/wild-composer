/** Pictures for Phase 2.1, drawn from real data (chord colours and lengths, bass heights). */
import type { ToolId } from '../blueprint/alchemy';
import { isLight } from './Library';

export interface StripCell { start: number; dur: number; color: string; upper: number[]; bass: number | null; label?: string | null }

/**
 * A progression as painted cells (width = time). Each cell can be tapped to hear
 * that one chord. A thin line under the cells follows the bass height.
 */
export function RecipeStrip({ cells, length, onChord, sounding, showNames }: { cells: StripCell[]; length: number; onChord?: (i: number) => void; sounding?: number | null; showNames?: boolean }) {
  const basses = cells.map((c) => c.bass).filter((b): b is number => b !== null);
  const lo = basses.length ? Math.min(...basses) : 36;
  const hi = basses.length ? Math.max(...basses) : 48;
  return (
    <div class="rstrip" role="group" aria-label="每一格">
      {cells.map((c, i) => {
        const ink = isLight(c.color) ? '#2B2722' : '#FBF8F2';
        const y = c.bass === null ? null : 4 + (1 - (c.bass - lo) / Math.max(1, hi - lo)) * 10;
        return (
          <button type="button" class={`rcell${sounding === i ? ' is-sounding' : ''}`} style={{ flexGrow: c.dur / Math.max(1, length), background: c.color, color: ink }}
            aria-label={`聽第 ${i + 1} 格`} title={c.label ?? undefined} onClick={(e) => { e.stopPropagation(); onChord?.(i); }} tabIndex={onChord ? 0 : -1}>
            {showNames && c.label && <span class="rcell-name">{c.label}</span>}
            {y !== null && <svg class="rcell-bass" width="100%" height="18" viewBox="0 0 20 18" preserveAspectRatio="none" aria-hidden="true"><path d={`M1 ${y}H19`} stroke={ink} stroke-width="1.6" stroke-linecap="round" opacity=".55" /></svg>}
          </button>
        );
      })}
    </div>
  );
}

const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' as const, 'stroke-linejoin': 'round' as const };

/** One small picture per alchemy tool. */
export function ToolGlyph({ tool, size = 26 }: { tool: ToolId; size?: number }) {
  const body = (() => {
    switch (tool) {
      case 'density': return <>{[0, 1, 2, 3].map((i) => <rect x={5 + i * 4.5} y={20 - (i + 1) * 3.6} width="3" height={(i + 1) * 3.6} rx="1" fill="currentColor" opacity={0.35 + i * 0.2} />)}</>;
      case 'clear': return <>{[[7, 8], [13, 6], [19, 9], [10, 16], [17, 17]].map(([x, y], i) => <circle cx={x} cy={y} r="2.2" fill={i < 2 ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.2" opacity={i < 2 ? 1 : 0.45} />)}</>;
      case 'smooth': return <><path {...P} d="M4 16c4 0 5-8 9-8s5 6 9 6" /><circle cx="4" cy="16" r="2" fill="currentColor" /><circle cx="22" cy="14" r="2" fill="currentColor" /></>;
      case 'foreign': return <><circle cx="11" cy="13" r="6.5" {...P} /><path d="M17 6.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" opacity=".8" /><circle cx="17" cy="13" r="6.5" {...P} opacity=".6" /></>;
      case 'gravity': return <><path {...P} d="M6 7h14M6 11h14" opacity=".45" /><circle cx="13" cy="19" r="3" fill="currentColor" /><path {...P} d="M13 12v3" /></>;
      case 'detour': return <><path {...P} d="M4 18h5c2 0 2-10 5-10s3 10 5 10h3" /><circle cx="4" cy="18" r="1.6" fill="currentColor" /><circle cx="22" cy="18" r="1.6" fill="currentColor" /></>;
      case 'suspense': return <><path {...P} d="M4 6h18" /><path {...P} d="M13 6v7" /><circle cx="13" cy="16.5" r="3.2" {...P} /></>;
      case 'reverse': return <><path {...P} d="M5 9h14l-3-3M21 17H7l3 3" /></>;
      case 'release': return <><path {...P} d="M13 4v11m-4-4 4 4 4-4" /><path {...P} d="M5 20h16" /></>;
      case 'wild': return <><path {...P} d="M3 15l4-7 3 9 4-12 3 10 3-6 3 4" /></>;
    }
  })();
  return <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">{body}</svg>;
}

/** A lock for the bass (anchor-like). */
export function BassLockGlyph({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path {...P} d="M4 15h12" />
      <circle cx="10" cy="15" r="2.6" fill={on ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.4" />
      <path {...P} d={on ? 'M7 8V6a3 3 0 0 1 6 0v2' : 'M7 8V6a3 3 0 0 1 6-.5'} />
      <rect x="6" y="8" width="8" height="4" rx="1.2" {...P} />
    </svg>
  );
}

/** Play / stop as one toggling picture. */
export function PlayStop({ on, size = 18 }: { on: boolean; size?: number }) {
  return on
    ? <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="5" width="10" height="10" rx="1.5" fill="currentColor" /></svg>
    : <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4.5v11l9-5.5z" fill="currentColor" /></svg>;
}
