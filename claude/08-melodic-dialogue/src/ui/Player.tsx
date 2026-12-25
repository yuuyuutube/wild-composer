/** One musician as SVG, for choosing a band and for small portraits. The room draws the same person on canvas. */
import { useMemo } from 'preact/hooks';
import type { Seat } from '@kit/profile';
import { ACCENT, INK, INKS, PAGE, PALE, WOOD } from './room/scene';
import { BOX, figure, personOf, still, toolFor, type Act, type Fill, type Mood, type Tool } from './room/people';

export interface PlayerProps {
  /** One of the ten players or 'you'; an unknown id (your own player) is drawn as 'you' unless `as` names a posture. */
  id: string; as?: string; seat?: Seat; state?: Mood; /** Height in px, 64–140 reads best. */ size?: number; ink?: string; paper?: string;
  /** Where the speaker is, −1 above … 1 below. */ toward?: number; /** Live posture from real notes; overrides state. */ act?: Act;
  /** Instrument, when it should not follow the seat. */ tool?: Tool; /** For screen readers; decorative without it. */ label?: string;
}
export function Player({ id, as, seat = 'melody', state = 'play', size = 96, ink, paper = PAGE, toward = 0, act, tool, label }: PlayerProps) {
  const who = personOf(as ?? id), f = useMemo(() => figure(who, tool ?? toolFor(who, seat), act ?? still(state, { toward })), [who, tool, seat, act, state, toward]);
  const col: Record<Fill, string> = { ink: who === 'you' ? INK : ink ?? INKS[0], paper, wood: WOOD, pale: PALE, accent: ACCENT, none: 'none' }, thin = (0.95 * BOX.h) / size;
  return <svg class="rm-player" viewBox={`0 0 ${BOX.w} ${BOX.h}`} width={(size * BOX.w) / BOX.h} height={size} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
    {f.shapes.map((s, i) => <path key={i} d={s.d} fill={col[s.fill]} {...(s.line ? { stroke: col[s.line], 'stroke-width': Math.max(s.w ?? 1, thin), 'paint-order': 'stroke', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : {})} />)}
  </svg>;
}
