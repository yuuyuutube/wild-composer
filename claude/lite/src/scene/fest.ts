/** Hillside at dusk: five animals on a stage somebody nailed together, and everyone who walked up to hear them. */
import { drawPlayer } from './cast';
import type { Actor, DrawScene } from './stage';
import { air, layout, light } from './fest-air';
import { front, onTheHill } from './fest-crowd';
import { birds, kite } from './fest-kite';
import { grass, ground, hills, sky, tent, tree } from './fest-land';
import { apron, canopy, cloth, deck, gear, glow, half, lanterns, poles, riserX, strings, towers, waiting } from './fest-stand';

export const drawFest: DrawScene = (g, f, s) => {
  const { cx, cy, lay: L } = layout(f), a = air(g, s), c = light(s), k = cloth(L, a), W = half(L) / 304;
  g.save(); g.beginPath(); g.rect(0, 0, f.w, f.h); g.clip(); g.translate(cx, cy); g.scale(L.u, L.u); g.lineJoin = 'round';
  sky(g, L, c, a, s.bow); hills(g, L, c); ground(g, c);
  if (L.r > 420) { tent(g, -556, -140, 56, 1, c, c.cloth); tent(g, -496, -118, 40, 2, c, c.sun2); tent(g, 548, -106, 54, 0, c, c.straw); tree(g, 690, -150, 150, c, a); tree(g, -700, -196, 118, c, a); }
  kite(g, L, c, a, s.on.heron, s.pulse.heron.hold);
  onTheHill(g, L, c, a, s.crowd, s.bow, s.on.heron);
  poles(g, L, c, k, false); deck(g, L, c); glow(g, L, c);
  towers(g, L, c, a); gear(g, L, c, a); waiting(g, L, c, s.on);
  const player = (who: Actor, x: number, y: number, size: number, flip = false) => { if (s.on[who] > 0) drawPlayer(g, who, 'fest', { x: x * W, y, size, flip }, s); };
  player('tanuki', riserX / W, -78, 164);
  player('bear', -218, -14, 206); player('cat', 232, -13, 192, true); player('frog', 132, -6, 140, true); player('heron', -76, -5, 230);
  apron(g, L, c); poles(g, L, c, k, true); canopy(g, L, c, a, k); strings(g, L, c, a, k); lanterns(g, L, c, a, k);
  birds(g, L, c, a, s.on.frog, s.beat);
  for (const r of [0, 1, 2]) front(g, L, c, a, s.crowd, s.bow, r);
  grass(g, L, c, a);
  g.restore();
};
