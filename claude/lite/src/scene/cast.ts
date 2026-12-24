/** The five musicians. Everyone faces right (or front); `flip` turns them to face left. */
import { INKS, arrive, clamp, ease } from './ink';
import type { Actor, DrawPlayer } from './stage';
import type { Part } from './cast-kit';
import { cat } from './cast-cat';
import { bear } from './cast-bear';
import { tanuki } from './cast-tanuki';
import { heron } from './cast-heron';
import { frog } from './cast-frog';

const DRAW: Record<Actor, (p: Part) => void> = { cat, bear, tanuki, heron, frog };
/** Each breathes and blinks in its own time. [breath seconds, blink every, offset] */
const TEMPO: Record<Actor, [number, number, number]> = { cat: [4.4, 6.1, 0.8], bear: [6.4, 7.7, 3.1], tanuki: [4.8, 5.3, 2.2], heron: [5.6, 8.3, 5.4], frog: [3.8, 6.7, 4.3] };

export const drawPlayer: DrawPlayer = (g, who, scene, at, s) => {
  const on = clamp(s.on[who]); if (on <= 0.001) return;
  const q = s.pulse[who], [br, bl, off] = TEMPO[who], u = arrive(on), px = at.size / 100, still = s.still;
  const play = (1 - ease(s.bow * 1.8)) * clamp((on - 0.8) / 0.2), move = still ? 0 : play, live = s.beat === null ? 0 : move;
  const p: Part = {
    g, k: INKS[scene], sc: scene, s, px, hit: clamp(q.hit) * move, hold: clamp(q.hold) * move, pitch: still ? 0.5 : 0.5 + (clamp(q.pitch) - 0.5) * play, count: q.count, odd: q.count % 2 === 1, live, glow: clamp(q.hit) * play,
    air: still ? 0 : Math.sin((s.time / br) * Math.PI * 2 + off), sway: live ? Math.sin(((s.beat ?? 0) / 2) * Math.PI) * live : 0,
    u, on, bow: still ? s.bow * 0.5 : s.bow, blink: !still && (s.time + off) % bl < 0.13,
  };
  g.save(); g.translate(at.x, at.y); g.scale(at.flip ? -px : px, px); if (on < 0.16 || still) g.globalAlpha *= clamp(still ? on : on / 0.16);
  g.lineCap = 'round'; g.lineJoin = 'round'; DRAW[who](p); g.restore();
};
