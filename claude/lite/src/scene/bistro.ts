/** A small bistro at night, seen from a table near the stage. Room → band → listeners, drawn back to front. */
import { drawPlayer } from './cast';
import { K, between, clamp, ease, mix, type P, type Room } from './bistro-kit';
import { floor, lamps, lampsFront, lit, platform, rightWall, shelves, street, wall, windowFrame } from './bistro-room';
import { guests, ourTable, steam, tables, waiting } from './bistro-guests';
import type { Actor, DrawScene } from './stage';

/** x (phone, wide), floor line, height; listed back to front. */
const SPOTS: [Actor, number, number, number, number][] = [['bear', -50, -68, -8, 105], ['cat', -97, -134, -3, 88], ['tanuki', 99, 122, -4, 85], ['frog', 49, 57, 5, 76], ['heron', -7, -8, 7, 112]];

export const drawBistro: DrawScene = (g, f, s) => {
  const vis = f.h - f.top - f.bottom, u = Math.min(vis * 0.52, f.w * (f.w > 900 ? 0.24 : 0.36 - clamp((f.w - 820) / 80) * 0.12)), ground = f.h - f.bottom - vis * 0.235, k = u / 100, half = f.w / 2 / k;
  g.save(); const base = g.getTransform(); g.translate(f.w / 2, ground); g.scale(k, k);
  const r: Room = { left: -half, right: half, top: -ground / k, floor: (f.h - ground) / k, wide: ease((half - 139) / 62), base };
  const spot = (who: Actor): P => { const q = SPOTS.find((p) => p[0] === who)!; return [between(r, q[1], q[2]), q[3]]; };
  wall(g, r, s); street(g, r, s); windowFrame(g, r, s); shelves(g, r, s); rightWall(g, r, s); floor(g, r, s); platform(g, r, s); waiting(g, s, spot);
  const lead = SPOTS[4], out = 1 - [0, 2, 3, 4, 5].reduce((a, i) => a + lit(i, s), 0) / 5;
  for (const spec of SPOTS) {
    const [who, , , y, size] = spec, on = s.on[who]; if (on <= 0) continue; const [x] = spot(who);
    if (spec === lead) dusk(g, r, out, x);
    drawPlayer(g, who, 'bistro', { x, y, size }, s);
  }
  if (s.on.heron <= 0) dusk(g, r, out, spot('heron')[0]);
  lampsFront(g, r, s); tables(g, r, s); steam(g, r, s); guests(g, r, s); ourTable(g, r, s);
  g.restore();
};
/** The room goes quiet while the lead's lamp keeps its patch of light. */
function dusk(g: CanvasRenderingContext2D, r: Room, out: number, x: number): void {
  if (out <= 0) return; const l = lamps(r)[1];
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = out * 0.6; g.fillStyle = mix(K.cool, K.wash, 0.55);
  g.beginPath(); g.rect(r.left - 2, r.top - 2, r.right - r.left + 4, r.floor - r.top + 4);
  g.moveTo(l.x - 20 * l.k, l.y + 2); g.quadraticCurveTo(x - 50, -60, x - 60, 5); g.bezierCurveTo(x - 40, 13, x + 38, 15, x + 55, 4); g.quadraticCurveTo(x + 42, -62, l.x + 21 * l.k, l.y + 2); g.closePath(); g.fill('evenodd'); g.restore();
}
