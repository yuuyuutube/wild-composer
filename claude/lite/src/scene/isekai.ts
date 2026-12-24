/** Another world: a mountain of a snail walks across it with a town on its back, and the band plays on the moss behind its neck. */
import { INKS, blob, clamp, ease, lerp, rnd, stroke, through, type P } from './ink';
import { drawPlayer } from './cast';
import { ACTORS, type Actor, type DrawScene, type Stage } from './stage';
import { alpha, along, cut, leaf, lump, ribbon, type G } from './isekai-kit';
import { drawFolk, drawShell, drawTownLife, drawWindows } from './isekai-town';
import { drawGround, drawLand, drawNear, drawSky, type View } from './isekai-land';

const K = INKS.isekai;
const SKIN = '#E8CDA0', SKIN_SHADE = '#D6B07D', SKIN_DEEP = '#B98C5E', MOSS = '#9DAE6B', MOSS_LIGHT = '#B7C284', MOSS_DEEP = '#6F8650';

/** How far this canvas has walked. Kept per canvas so pausing, looping and starting never make the land jump. */
interface Walk { scroll: number; wind: number; time: number; beat: number | null }
const walks = new WeakMap<object, Walk>();
const PACE = 0.062;
function walk(key: object, s: Stage): Walk {
  let m = walks.get(key);
  if (!m) { m = { scroll: 3.1 + (s.beat ?? 0) * PACE, wind: 0.35 + (s.beat ?? 0) * 0.2, time: s.time, beat: s.beat }; walks.set(key, m); return m; }
  const dt = clamp(s.time - m.time, 0, 0.1), go = 1 - ease(s.bow * 1.6);
  if (s.still) { /* reduced motion: the land stands still */ }
  else if (s.beat !== null) { const db = m.beat === null ? 0 : s.beat - m.beat; m.scroll += (db > 0 && db < 1 ? db : dt * 1.6) * PACE * go; }
  else m.scroll += dt * 0.008 * go;
  if (!s.still) m.wind += dt * (0.12 + (s.on.cat > 0.5 ? s.pulse.cat.hit * 2.6 + s.pulse.cat.hold * 0.5 : 0));
  m.time = s.time; m.beat = s.beat; return m;
}

/** Where things stand, in picture units (1 = visible height); wide pictures let the snail stretch out. */
interface Plan { shell: P; neck: number; head: P; tail: number; moss: [number, number]; spots: Record<Actor, { x: number; y: number; size: number; flip?: boolean }> }
function layout(a: number, bow: number): Plan {
  const k = clamp((a - 1.3) / 1.1), c = a / 2, m = (narrow: number, wide: number) => lerp(c + narrow, c + wide, k), b = ease(bow);
  const shell: P = [m(-0.235, -0.44), 0.462];
  const neck = m(0.27, 0.5), head: P = [m(0.45, 0.79) + b * lerp(0.03, 0.14, k), lerp(0.35, 0.655, b)];
  const size = lerp(0.4, 0.41, k), at = (narrow: number, wide: number, y: number, z = 1, flip = false) => ({ x: m(narrow, wide), y, size: size * z, flip });
  return { shell, neck, head, tail: m(-0.86, -1.12), moss: [m(-0.72, -0.8), m(0.575, 0.785)],
    spots: { tanuki: at(-0.465, -0.35, 0.812, 0.93), bear: at(-0.245, -0.105, 0.795, 1.06), cat: at(-0.012, 0.125, 0.8, 0.94), heron: at(0.225, 0.395, 0.835, 1.04), frog: at(0.462, 0.65, 0.836, 0.9) } };
}

function snail(g: G, p: Plan, s: Stage, scroll: number, t: number): void {
  const { neck: n, head: [hx, hy], tail, shell: [sx] } = p, b = ease(s.bow), kick = s.still ? 0 : s.drums.kick;
  const front = Math.max(n + 0.33, hx + 0.02);
  // the sole ripples forward as it walks; the kick makes the ripple swell
  const sole: P[] = []; const count = 26;
  for (let i = 0; i <= count; i++) { const q = i / count, x = lerp(front, tail, q), wave = Math.sin(x * 19 - (s.still ? 0 : scroll * 46)); sole.push([x, 0.972 + Math.sin(q * Math.PI) * 0.004 - (0.5 + 0.5 * wave) * (0.007 + 0.013 * kick * Math.sin(q * Math.PI))]); }
  const body: P[] = [[tail + 0.1, 0.935], [tail + 0.24, 0.89], [Math.max(tail + 0.36, sx - 0.36), 0.835], [sx - 0.12, 0.79], [sx + 0.2, 0.78], [n - 0.08, 0.765], [lerp(n + 0.01, hx - 0.2, 0.3) , lerp(0.67, 0.71, b)], [hx - 0.155, hy + lerp(0.14, 0.04, b)], [hx - 0.115, hy - 0.015], [hx - 0.03, hy - 0.075], [hx + 0.075, hy - 0.055], [hx + 0.138, hy + 0.015], [hx + 0.14, hy + 0.075], [hx + 0.085, hy + 0.115], [hx + 0.035, hy + 0.15], [lerp(n + 0.235, hx, b), lerp(0.66, hy + 0.175, b)], [lerp(n + 0.25, n + 0.31, b), lerp(0.8, 0.9, b)], [front - 0.01, 0.925]];
  g.beginPath(); through(g, [...body, ...sole], true, 1); g.fillStyle = SKIN; g.fill();
  g.save(); g.clip();
  // the shaded underside of throat and foot
  blob(g, [[hx + 0.16, hy + 0.09], [hx + 0.05, hy + 0.1], [hx - 0.015, hy + 0.15], [n + 0.15, lerp(0.68, 0.86, b)], [n + 0.16, 0.82], [n + 0.24, 0.915], [front + 0.06, 0.93], [front + 0.06, 0.6]], SKIN_SHADE);
  blob(g, [...Array.from({ length: 15 }, (_, i) => { const q = i / 14, x = lerp(tail - 0.03, front + 0.04, q); return [x, 0.935 - 0.012 * Math.sin(x * 9.5) - 0.006 * Math.sin(x * 23)] as P; }), [front + 0.1, 1.02], [tail - 0.1, 1.02]], SKIN_SHADE);
  // soft pebbled skin, larger towards the belly
  for (let i = 0; i < 34; i++) { const q = rnd(i, 500), up = i < 15; const x = up ? lerp(n + 0.03, hx - 0.02, q) + 0.1 * rnd(i, 501) : lerp(tail + 0.3, front - 0.05, q), y = up ? lerp(0.8, hy + 0.12, q) + 0.05 * rnd(i, 502) : 0.875 + 0.045 * rnd(i, 502), z = 0.006 + 0.009 * rnd(i, 503); blob(g, lump(x, y, z * 1.4, z, (k) => rnd(k + i, 504), 6), alpha(SKIN_DEEP, 0.34)); }
  g.restore();
  // face
  const sleepy = clamp(ease(s.bow * 1.3) + (s.still ? 0 : Math.pow(Math.max(0, Math.sin(t * 0.83)), 90)));
  stroke(g, [[hx - 0.004, hy + 0.048], [hx + 0.02, hy + 0.074], [hx + 0.056, hy + 0.081], [hx + 0.088, hy + 0.062]], '#7C5A42', 0.0062, 0.6);
  blob(g, lump(hx - 0.025, hy + 0.036, 0.02, 0.013, (i) => rnd(i, 505), 7), alpha('#DD8963', 0.55), 0.6);
  const nod = s.still ? 0 : Math.sin(t * 0.9) * 0.004;
  for (const [ox, oy, l, c] of [[0.112, 0.076, 0.036, SKIN_SHADE], [0.118, 0.034, 0.056, SKIN]] as const) ribbon(g, [[hx + ox - 0.012, hy + oy], [hx + ox + l * 0.36, hy + oy + l * 0.04], [hx + ox + l * 0.78, hy + oy + l * 0.3 + nod * 0.5], [hx + ox + l, hy + oy + l * 0.72 + nod]], (q) => 0.026 - 0.012 * q, c);
  // eye stalks: turn towards whoever has the tune and rise with it
  const he = s.on.heron > 0.5 ? Math.max(s.pulse.heron.hit, s.pulse.heron.hold) : 0, fr = s.on.frog > 0.5 ? Math.max(s.pulse.frog.hit, s.pulse.frog.hold) : 0, sum = he + fr;
  const listen = clamp(sum) * (1 - b), lift = sum > 0 ? (he * s.pulse.heron.pitch + fr * s.pulse.frog.pitch) / sum : 0.4;
  [[-0.052, 0.21, 0], [0.034, 0.225, 1]].forEach(([ox, len, i]) => {
    const l = (len + (lift - 0.4) * 0.07 * listen) * lerp(1, 0.86, b), idle = s.still ? 0 : Math.sin(t * 0.55 + i * 1.9) * 0.012, bend = lerp(i ? 0.075 : 0.015, i ? 0.02 : -0.05, listen) + idle + b * (i ? 0.03 : 0.02);
    const x0 = hx + ox, y0 = hy - 0.045, tip: P = [x0 + bend, y0 - l], mid: P = [x0 + bend * 0.25, y0 - l * 0.52];
    g.beginPath(); through(g, [[x0 - 0.028, y0 + 0.02], [mid[0] - 0.0155, mid[1]], [tip[0] - 0.0135, tip[1] + 0.01], [tip[0] + 0.0135, tip[1] + 0.01], [mid[0] + 0.0155, mid[1]], [x0 + 0.03, y0 + 0.02]], true, 1); g.fillStyle = i ? SKIN : '#DDBD8C'; g.fill();
    blob(g, lump(tip[0], tip[1], 0.036, 0.038, (k) => 0.5 + 0.2 * (rnd(k, 506 + i) - 0.5), 9), i ? SKIN : '#DDBD8C', 0.55);
    const look = lerp(0.008, -0.011, listen), dn = lerp(0.002, 0.01, listen), open = 1 - sleepy;
    if (open > 0.25) {
      blob(g, [[tip[0] + look - 0.018, tip[1] + dn + 0.001], [tip[0] + look - 0.012, tip[1] + dn - 0.019 * open], [tip[0] + look + 0.007, tip[1] + dn - 0.021 * open], [tip[0] + look + 0.0175, tip[1] + dn - 0.004], [tip[0] + look + 0.012, tip[1] + dn + 0.018 * open], [tip[0] + look - 0.008, tip[1] + dn + 0.019 * open]], K.ink, 0.6);
      blob(g, lump(tip[0] + look + 0.005, tip[1] + dn - 0.008 * open, 0.0054, 0.0048, (k) => rnd(k, 508), 5), '#FBF5E3', 0.6);
      stroke(g, [[tip[0] - 0.028, tip[1] - 0.012], [tip[0] - 0.004, tip[1] - 0.0275], [tip[0] + 0.026, tip[1] - 0.012]], '#C9A06D', 0.005, 0.6);
    } else stroke(g, [[tip[0] - 0.021, tip[1] + 0.001], [tip[0] - 0.002, tip[1] + 0.011], [tip[0] + 0.02, tip[1]]], '#5F4636', 0.0062);
  });
  // a tuft of moss it has never shaken off
  for (const [ox, oy, h] of [[-0.112, -0.03, 0.05], [-0.092, -0.052, 0.066], [-0.128, -0.004, 0.04]]) { stroke(g, [[hx + ox, hy + oy + 0.01], [hx + ox - h * 0.2, hy + oy - h * 0.5], [hx + ox - h * 0.34, hy + oy - h]], MOSS_DEEP, 0.0055, 0.6); blob(g, lump(hx + ox - h * 0.36, hy + oy - h, 0.0125, 0.0105, (k) => rnd(k, Math.round(h * 1000)), 6), '#F0C97A', 0.7); }
  blob(g, [[hx - 0.15, hy + 0.055], [hx - 0.146, hy + 0.0], [hx - 0.122, hy - 0.042], [hx - 0.078, hy - 0.072], [hx - 0.042, hy - 0.074], [hx - 0.058, hy - 0.046], [hx - 0.084, hy - 0.04], [hx - 0.088, hy - 0.012], [hx - 0.114, hy - 0.004], [hx - 0.12, hy + 0.034]], MOSS, 0.7);
}

function terrace(g: G, p: Plan, s: Stage, t: number): void {
  const [l, r] = p.moss, w = r - l, y = 0.752, xs = (q: number) => l + w * q;
  // thick turf with long uneven beards of moss
  const fringe: P[] = []; const n = Math.round(w / 0.052);
  for (let i = n; i >= 0; i--) { const q = i / n, edge = 0.858 - 0.012 * Math.pow(Math.abs(q * 2 - 1), 3), d = (i % 2 ? 0.012 : 0.026 + 0.05 * Math.pow(rnd(i, 520), 1.6)) * Math.sin(clamp(q * 1.06 - 0.03) * Math.PI) ** 0.4; fringe.push([xs(q) + (rnd(i, 521) - 0.5) * 0.02, edge + d]); }
  g.beginPath(); through(g, [[l - 0.008, y + 0.074], [l + 0.026, y + 0.034], [xs(0.09), y + 0.008], [xs(0.3), y - 0.008], [xs(0.62), y - 0.004], [xs(0.92), y - 0.006], [r + 0.012, y + 0.036], ...fringe], true, 1); g.fillStyle = MOSS_DEEP; g.fill();
  const top: P[] = [[l - 0.006, y + 0.068], [l + 0.026, y + 0.032], [xs(0.09), y + 0.006], [xs(0.3), y - 0.01], [xs(0.62), y - 0.006], [xs(0.93), y - 0.008], [r + 0.01, y + 0.034], [r - 0.012, y + 0.074], [xs(0.93), y + 0.098], [xs(0.7), y + 0.104], [xs(0.42), y + 0.1], [xs(0.16), y + 0.104], [l + 0.05, y + 0.096]];
  blob(g, top, MOSS); g.save(); g.beginPath(); through(g, top, true, 1); g.clip();
  for (let i = 0; i < 16; i++) { const x = xs(0.04 + 0.92 * rnd(i, 522)), yy = y + 0.01 + 0.085 * rnd(i, 523), z = 0.018 + 0.04 * rnd(i, 524); blob(g, lump(x, yy, z * 1.7, z * 0.32, (k) => rnd(k + i, 525), 7), i % 3 ? MOSS_LIGHT : '#8C9F5E'); }
  g.restore();
  // a woven mat and stumps to sit on, waiting; stumps step aside when the player arrives
  const mx = (p.spots.bear.x + p.spots.cat.x) / 2 + 0.03, my = 0.808, mw = 0.27;
  blob(g, [[mx - mw, my + 0.004], [mx - mw * 0.7, my - 0.024], [mx, my - 0.031], [mx + mw * 0.74, my - 0.023], [mx + mw, my + 0.002], [mx + mw * 0.7, my + 0.03], [mx - mw * 0.05, my + 0.036], [mx - mw * 0.75, my + 0.029]], '#D9774F');
  blob(g, [[mx - mw * 0.82, my + 0.003], [mx - mw * 0.56, my - 0.017], [mx, my - 0.022], [mx + mw * 0.6, my - 0.016], [mx + mw * 0.82, my + 0.002], [mx + mw * 0.55, my + 0.021], [mx - mw * 0.05, my + 0.026], [mx - mw * 0.6, my + 0.021]], '#F1DDB4');
  blob(g, [[mx - mw * 0.42, my + 0.002], [mx - mw * 0.05, my - 0.012], [mx + mw * 0.4, my], [mx, my + 0.015]], '#7FA79B');
  ACTORS.forEach((who, i) => { const e = 1 - ease(s.on[who] * 3); if (e < 0.02) return; const q = p.spots[who], z = 0.043 * (0.9 + 0.3 * rnd(i, 530)) * e, h = z * (1.1 + 0.5 * rnd(i, 531)); 
    cut(g, [[q.x - z * 0.92, q.y - h], [q.x + z * 0.94, q.y - h], [q.x + z * 1.08, q.y], [q.x + z * 0.5, q.y + z * 0.2], [q.x - z * 0.56, q.y + z * 0.18], [q.x - z * 1.1, q.y]], '#8D6C48');
    blob(g, lump(q.x, q.y - h, z * 1.02, z * 0.36, (k) => rnd(k + i, 532), 8), '#E3C998'); stroke(g, [[q.x - z * 0.5, q.y - h], [q.x, q.y - h - z * 0.14], [q.x + z * 0.46, q.y - h + z * 0.02], [q.x - z * 0.05, q.y - h + z * 0.13]], '#BC9762', z * 0.08); });
  void t;
}

/** Paper lanterns strung from the town to a post beside the neck. */
function strings(g: G, p: Plan, s: Stage, t: number, lit: number): void {
  const a: P = [p.shell[0] + 0.24, 0.33], b: P = [p.neck + 0.035, 0.36], w = b[0] - a[0]; 
  stroke(g, [[b[0] + 0.006, 0.8], [b[0] - 0.003, 0.6], [b[0] + 0.004, 0.345]], '#7A5B43', 0.0105);
  const line: P[] = Array.from({ length: 9 }, (_, i) => { const q = i / 8; return [a[0] + w * q, lerp(a[1], b[1], q) + Math.sin(q * Math.PI) * 0.05 + (s.still ? 0 : Math.sin(t * 0.7 + q * 3) * 0.002)]; });
  stroke(g, line, '#5C4B40', 0.0034);
  const n = Math.max(3, Math.round(w / 0.085));
  for (let i = 0; i < n; i++) { const q = (i + 0.6) / (n + 0.2), x = a[0] + w * q, y = lerp(a[1], b[1], q) + Math.sin(q * Math.PI) * 0.05, z = 0.017 + 0.007 * rnd(i, 540), sw = s.still ? 0 : (Math.sin(t * 0.8 + i) * 0.06 + (i % 2 ? 1 : -1) * s.drums.snare * 0.2) * z;
    if (lit > 0.02) blob(g, lump(x + sw, y + z * 1.5, z * 2.1, z * 2.2, (k) => rnd(k + i, 541), 8), alpha('#FFD98A', 0.34 * lit), 0.55);
    blob(g, [[x - z * 0.4 + sw * 0.4, y + z * 0.2], [x + z * 0.42 + sw * 0.4, y + z * 0.18], [x + z * 0.95 + sw, y + z * 1.25], [x + z * 0.5 + sw, y + z * 2.5], [x - z * 0.46 + sw, y + z * 2.52], [x - z * 0.98 + sw, y + z * 1.35]], lit > 0.5 ? '#FFDD8C' : [K.light, K.warm, '#F0D9A4'][i % 3]);
  }
}

export const drawIsekai: DrawScene = (g, f, s) => {
  const visible = Math.max(60, f.h - f.top - f.bottom), U = Math.min(visible, f.w / 1.26), y0 = f.h - f.bottom - U, a = f.w / U;
  const m = walk(g.canvas, s), t = s.still ? 0 : s.time, dpr = Math.hypot(g.getTransform().a, g.getTransform().b) || 1;
  const v: View = { l: -0.02, r: a + 0.02, t: -y0 / U - 0.01, b: (f.h - y0) / U + 0.01, px: U };
  const p = layout(a, s.bow), walkBob = s.still ? 0 : Math.sin(m.scroll * 23) * 0.003 * (1 - ease(s.bow)), kick = s.still ? 0 : s.drums.kick * 0.007;
  const evening = ease((s.progress - 0.62) / 0.34), beat = s.beat ?? t * 0.3;
  g.save(); g.translate(0, y0); g.scale(U, U);
  drawSky(g, v, s, m.scroll, layout(a, 0).head[0]);
  drawLand(g, v, s, m.scroll);
  drawGround(g, v, m.scroll);
  // the snail, carrying everything
  blob(g, [[p.tail + 0.06, 0.972], [p.shell[0], 0.958], [p.neck + 0.3, 0.965], [p.neck + 0.42, 0.98], [p.neck + 0.1, 0.996], [p.shell[0] - 0.1, 0.998], [p.tail - 0.02, 0.985]], alpha('#6F7A4E', 0.55));
  snail(g, p, s, m.scroll, t);
  g.save(); g.translate(0, walkBob + kick);
  g.save(); g.translate(p.shell[0], p.shell[1]); drawShell(g, U * dpr); drawTownLife(g, s, m.wind); g.restore();
  terrace(g, p, s, t);
  g.restore();
  drawNear(g, v, s, m.scroll);
  // evening falls on the land and the town, not on the lamps
  const tint = along([[0, '#FBEBD6'], [0.3, '#FFFFFF'], [0.55, '#FFFAEC'], [0.78, '#FBE2BC'], [0.9, '#ECD2C2'], [1, '#BDB3CC']], s.progress);
  g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(v.l, v.t, v.r - v.l, v.b - v.t); g.restore();
  g.save(); g.translate(0, walkBob + kick);
  g.save(); g.translate(p.shell[0], p.shell[1]); drawWindows(g, s, evening); drawFolk(g, s, beat); g.restore();
  strings(g, p, s, t, Math.max(evening, ease(s.bow)));
  // the last bow: seeds of light leave the grass and climb past the town
  if (s.bow > 0.12) for (let i = 0; i < 30; i++) {
    const e = ease((s.bow - 0.12 - rnd(i, 570) * 0.34) / 0.54); if (e <= 0) continue;
    const x = lerp(v.l, v.r, (i + rnd(i, 571)) / 30) + Math.sin(t * 0.4 + i) * 0.008, y = lerp(0.98, -0.02 + 0.78 * rnd(i, 572), e) + Math.sin(t * 0.5 + i * 2) * 0.007, z = 0.008 + 0.012 * rnd(i, 573);
    blob(g, lump(x, y, z * 2.3, z * 2.5, (k) => rnd(k + i, 574), 8), alpha('#FFD98A', 0.24 * e), 0.55); blob(g, [[x - z * 0.62, y - z], [x + z * 0.6, y - z * 1.05], [x + z * 0.86, y + z * 0.3], [x + z * 0.4, y + z], [x - z * 0.42, y + z * 0.98], [x - z * 0.84, y + z * 0.2]], alpha('#FFE9AE', Math.min(1, e * 2)));
  }
  // the band, back row first; each one comes out of the town and grows as it walks forward
  const order: Actor[] = ['bear', 'cat', 'tanuki', 'heron', 'frog'];
  for (const who of order) {
    const on = s.on[who]; if (on <= 0) continue;
    const q = p.spots[who], e = ease(on), gate: P = [p.shell[0] + 0.12, 0.778], hop = s.still ? 0 : Math.abs(Math.sin(e * Math.PI * 3)) * 0.05 * (1 - e);
    const x = lerp(gate[0], q.x, e), y = lerp(gate[1], q.y, e) - hop, size = q.size * lerp(0.3, 1, e);
    blob(g, lump(x, y + 0.002, size * 0.33, size * 0.05, (i) => rnd(i, 550), 9), alpha('#55683C', 0.5));
    g.save(); g.scale(1 / U, 1 / U); drawPlayer(g, who, 'isekai', { x: x * U, y: y * U, size: size * U, flip: q.flip }, s); g.restore();
  }
  // leaves and seeds asleep on the moss: the hi-hat tosses them
  const hat = s.still ? 0 : s.drums.hat;
  for (let i = 0; i < 26; i++) { const q = rnd(i, 560), x = lerp(p.moss[0] + 0.04, p.moss[1] - 0.04, q), up = hat * (0.04 + 0.15 * rnd(i, 561)), y = 0.846 + 0.016 * rnd(i, 562) - up, z = 0.006 + 0.006 * rnd(i, 563), r = rnd(i, 564) * 6 + up * 16, c = Math.cos(r), d = Math.sin(r); 
    leaf(g, [x - c * z * 1.9, y - d * z * 1.9], [x + c * z * 1.9, y + d * z * 1.9], 0.34, ['#F3E6BF', '#E08B62', '#6F8650', '#F0C97A'][i % 4]); }
  g.restore();
  if (evening > 0) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.22 * evening; g.fillStyle = tint; g.fillRect(v.l, v.t, v.r - v.l, v.b - v.t); g.restore(); }
  g.restore();
};
