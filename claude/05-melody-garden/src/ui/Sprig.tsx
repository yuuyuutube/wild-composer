/** A small potted vine: the thumbnail of any melody. Same drawing as the big one, only smaller. */
import { useMemo } from 'preact/hooks';
import { BAR, barsIn, rangeOf, type Phrase } from '../music/model';
import type { Kind } from '../music/seeds';
import { drawVine, flower, hash } from './plant';

/** Pots thrown by hand, one shape for each kind of seed. Origin = middle of the rim. */
const POTS: Record<Kind | 'plain', { d: string; band?: string; ink: string }> = {
  sing: { d: 'M-13 0C-13.6 9 -10 19 -6.5 25L7 25.4C10.6 18 13.4 9 13 .4Z', band: 'M-12.6 6C-4 8 5 7.6 12.6 5.6', ink: '#c0714a' },
  groove: { d: 'M-12 0L-14 8 -9 12 -13 18 -8 25 9 25 13 17 9 12 14 7 12 0Z', ink: '#5a6b7b' },
  ask: { d: 'M-8 0C-9 5 -16 9 -15 16 -14 23 -7 25 0 25.3 8 25 15 22 15 15 15 8 8 5 8 .3Z', ink: '#b98a3a' },
  answer: { d: 'M-15 0C-15 14 -10 24 -5 25L6 25C11 23 15 13 15 .2Z', band: 'M-14 5.5L14.4 5M-13 10.5L13.2 10', ink: '#a85f45' },
  bass: { d: 'M-17 0C-18 12 -17 20 -14 25L15 25.4C18 19 18 10 17 .3Z', ink: '#6b4a34' },
  ornament: { d: 'M-10 0C-14 5 -7 9 -11 14 -13 19 -8 24 -5 25L6 25C9 23 13 19 11 14 7 9 14 5 10 .2Z', ink: '#7f8f6c' },
  minimal: { d: 'M-9.5 0L-8 25 8.4 25 9.6 .2Z', ink: '#cfc3ae' },
  odd: { d: 'M-12 1L-15 14 -4 25.4 10 24 15 9 9 -.6Z', ink: '#8c5a72' },
  plain: { d: 'M-12 0C-12 9 -9.6 18 -7.6 25L8 25.2C10 18 12.4 9 12 .2Z', ink: '#a89780' },
};

export function Sprig(props: { phrase: Phrase; kind?: Kind | 'plain'; w?: number; h?: number; pot?: boolean; bars?: number; mark?: Set<string>; tint?: string; class?: string; beat?: number }) {
  const { phrase: p, kind = 'plain', h = 96, pot = true } = props;
  const bars = props.bars ?? barsIn(p.len), w = props.w ?? 46 + bars * 74;
  const art = useMemo(() => {
    const [lo, hi] = rangeOf(p.notes), span = Math.max(9, hi - lo + 3), top = 12, bottom = pot ? 34 : 10, room = h - top - bottom, row = Math.min(5.2, room / span);
    const left = pot ? 30 : 8, x = (t: number) => left + 6 + (t / (bars * BAR)) * (w - left - 14);
    const mid = (lo + hi) / 2, cy = top + room / 2, y = (q: number) => cy - (q - mid) * row;
    return { v: drawVine(p, { x, y, row: Math.max(3.1, row * 1.12) }, pot ? h - 25 : h - 4, pot ? 18 : 4), row };
  }, [p, w, h, pot, bars]);
  const P = POTS[kind], v = art.v;
  return (
    <svg class={`sprig ${props.class ?? ''}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <g class="sprig-sway" style={{ transformOrigin: `18px ${h - 25}px` }}>
        <path d={v.stem} class="v-stem" stroke-width="1.7" />
        {v.twigs.map((d) => <path d={d} class="v-stem" stroke-width="1.2" />)}
        {v.tendrils.map((d) => <path d={d} class="v-tendril" stroke-width="1" />)}
        {v.leaves.map((l) => (
          <g class={`v-leaf${l.root ? ' is-root' : ''}${props.mark?.has(l.id) ? ' is-new' : ''}`} data-n={l.id} key={l.id}>
            <path d={l.body} class="v-under" transform="translate(1.3 1.5)" />
            <path d={l.body} class="v-body" />
            {l.flower && <path d={flower(l.x, l.y - 1, 4.6, hash(l.x * 7, l.y))} class="v-flower" />}
          </g>
        ))}
      </g>
      {pot && (
        <g transform={`translate(18 ${h - 27})`}>
          <path d={P.d} fill={P.ink} transform="translate(1.6 1.2)" opacity="0.32" />
          <path d={P.d} fill={P.ink} />
          {P.band && <path d={P.band} fill="none" stroke="#f8f5ef" stroke-width="1.6" stroke-linecap="round" opacity="0.75" />}
        </g>
      )}
    </svg>
  );
}
