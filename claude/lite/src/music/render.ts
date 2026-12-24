/** The six choices → eight sections of concrete music. Pure and repeatable: same choices, same notes. */
import { BAR, BEAT, chordAt, core, mod, progression, scaleOver, sour, tones, type Chord, type Key } from './theory';
import { bed, isKick, playDrums, withFill } from './play';
import { idea, pitchOf, solve } from './solve';
import { again, develop, head, sparse, tailOf, tidy } from './develop';
import type { Bed, CompDef, EndingDef, FormDef, H, LaneId, MelodyDef, N, Part, RhythmDef, SceneId, SecDef, SecondDef, SectionMusic, Tok } from './types';

/** Who plays the tunes: patch, level, place and comfortable range. */
export const PLAYERS: Record<SceneId, Record<'lead' | 'second', { patch: string; gain: number; pan: number; lo: number; hi: number; center: number; name: string }>> = {
  bistro: { lead: { patch: 'lite-reed', gain: 0.62, pan: 0.05, lo: 58, hi: 82, center: 68, name: '主旋律' }, second: { patch: 'lite-mutehorn', gain: 0.72, pan: -0.18, lo: 57, hi: 82, center: 68, name: '第二段旋律' } },
  fest: { lead: { patch: 'lite-sing', gain: 0.6, pan: 0.04, lo: 57, hi: 85, center: 67, name: '主旋律' }, second: { patch: 'l1-brass', gain: 0.64, pan: -0.14, lo: 57, hi: 84, center: 67, name: '第二段旋律' } },
  isekai: { lead: { patch: 'lite-wind', gain: 0.82, pan: 0.05, lo: 62, hi: 88, center: 71, name: '主旋律' }, second: { patch: 'l1-solo-string', gain: 0.66, pan: -0.18, lo: 59, hi: 86, center: 70, name: '第二段旋律' } },
};

export interface Choice { scene: SceneId; shift: number; seed: number; comp: CompDef; rhythm?: RhythmDef; melody?: MelodyDef; second?: SecondDef; form?: FormDef; ending?: EndingDef }

export const toksA = (c: Choice): Tok[] => (c.melody ? idea(c.melody.idea) : []);
export const toksB = (c: Choice): Tok[] => (c.melody && c.second ? develop(toksA(c), c.second.dev) : []);
const kicksOf = (hs: H[]) => [...new Set(hs.filter((h) => isKick(h.s) && h.v >= 0.5).map((h) => h.t))].sort((a, b) => a - b);
/** In rock and in the bright pop the bass locks to the kick; in jazz the bass leads and the kick only feathers. */
const locks = (s: SceneId) => s !== 'bistro';
const colour = (s: SceneId) => s === 'bistro';

function bedOf(c: Choice, on: 'A' | 'B' | string, d: Pick<SecDef, 'chords' | 'bass'>, drums: H[], after?: Chord): Bed {
  const kicks = locks(c.scene) && d.bass === 'full' ? kicksOf(drums) : [];
  return bed(c.comp, on === 'B' ? 'B' : 'A', c.shift, { chords: d.chords, bass: d.bass, kicks, prog: on === 'A' || on === 'B' ? undefined : on, after });
}
const heard = (b: Bed) => b.layers.flatMap((l) => l.notes);

export function sing(c: Choice, toks: Tok[], b: { chords: Chord[]; key: Key }, under: N[], who: 'lead' | 'second', o: { from?: number; end?: 'home' | 'open'; oct?: number; salt?: number; /** take the octave of this phrase */ like?: Tok[] } = {}): N[] {
  const p = PLAYERS[c.scene][who];
  // the octave in which the whole phrase fits the player's range
  const hs = (o.like ?? toks).map((t) => t.h), over = (ctr: number) => Math.max(0, pitchOf(Math.max(...hs), b.key, ctr) - p.hi + 1) + Math.max(0, p.lo - pitchOf(Math.min(...hs), b.key, ctr));
  const fit = [0, -12, 12].reduce((m, x) => (over(p.center + x) < over(p.center + m) ? x : m), 0);
  const oct = (o.oct ?? 0) * 12 + (toks.length ? fit : 0);
  return solve(toks, { chords: b.chords, key: b.key, feel: c.comp.feel, lo: p.lo + Math.min(0, oct), hi: p.hi, center: p.center + oct, bed: under, from: o.from, end: o.end ?? 'open', seed: c.seed + (o.salt ?? 0), colour: colour(c.scene) });
}
const part = (c: Choice, who: 'lead' | 'second', notes: N[], k = 1): Part & { lane: LaneId } => { const p = PLAYERS[c.scene][who]; return { notes, patch: p.patch, gain: Math.round(p.gain * k * 1000) / 1000, pan: p.pan, name: p.name, role: who === 'lead' ? 'melody' : 'response', lane: who }; };
const bedParts = (b: Bed): Array<Part & { lane: LaneId }> => [...b.layers.map((l, i) => ({ ...l, lane: (['chords', 'chords2', 'chords3'] as const)[i] })), { ...b.bass, lane: 'bass' as const }].filter((p) => p.notes.length);

/** What the other player adds while someone leads. */
function company(c: Choice, kind: NonNullable<SecDef['other']>, lead: N[], b: Bed, toks: Tok[], who: 'lead' | 'second'): N[] {
  const p = PLAYERS[c.scene][who], under = heard(b);
  const legal = (n: { t: number; d: number }, x: number, strong: boolean) => { const ch = chordAt(b.chords, n.t + 1), pc = mod(x); return strong ? tones(ch).includes(pc) : scaleOver(b.key, ch).includes(pc); };
  /** A note that would sour in the next chord lets go when the harmony turns. */
  const trim = (ns: N[]) => ns.map((n) => { const ch = chordAt(b.chords, n.t + 1), end = ch.start + ch.dur; if (n.t + n.d <= end + 200 || end >= 4 * BAR) return n; const c2 = chordAt(b.chords, end + 1); return sour(c2, mod(n.p)) || !scaleOver(b.key, c2).includes(mod(n.p)) ? { ...n, d: end - n.t } : n; });
  if (kind === 'octave') { const lo = Math.min(...lead.map((n) => n.p)), hi = Math.max(...lead.map((n) => n.p)), by = lo - 12 >= p.lo - 5 ? -12 : hi + 12 <= p.hi ? 12 : 0; return lead.map((n) => ({ ...n, p: n.p + by, v: n.v * 0.8 })); }
  if (kind === 'third') {
    const out: N[] = [];
    for (const n of lead) {
      const strong = n.d >= 800 || n.t % 1920 === 0, prev = out[out.length - 1];
      const ok = [3, 4, 5, 8, 9, 7].map((g, i) => ({ q: n.p - g, c: (i < 2 ? 0 : i < 3 ? 1.5 : 4) + (prev ? Math.max(0, Math.abs(prev.p - n.p + g) - 5) : 0) })).filter(({ q }) => q >= p.lo - 5 && legal(n, q, strong) && !under.some((u) => Math.abs(u.p - q) === 1 && u.t < n.t + n.d && u.t + u.d > n.t));
      if (ok.length) out.push({ ...n, p: ok.reduce((m, x) => (x.c < m.c ? x : m)).q, v: n.v * 0.78 });
    }
    return trim(out);
  }
  if (kind === 'long') {
    let last = p.center - 5;
    return b.chords.map((ch) => {
      const t = ch.start, d = ch.dur - 60, against = [...lead, ...under].filter((n) => n.t < t + d && n.t + n.d > t);
      let best = last, bc = Infinity;
      for (let x = p.center - 13; x <= p.center + 4; x++) { if (!core(ch).includes(mod(x)) || x < p.lo - 3) continue; const c = Math.abs(x - last) + (mod(x) === ch.root ? 2 : 0) + against.reduce((m, n) => m + ([1, 2, 13].includes(Math.abs(n.p - x)) ? Math.min(n.t + n.d, t + d) - Math.max(n.t, t) : 0), 0) / 200; if (c < bc) { bc = c; best = x; } }
      last = best; return { t, d, p: best, v: 0.5 };
    });
  }
  // answer: an echo of the end of the phrase, only where the leader rests at least a beat and a half
  const out: Tok[] = [];
  const ls = [...lead, { t: 4 * BAR, d: 0, p: 0, v: 0 }];
  for (let i = 0; i + 1 < ls.length; i++) {
    const a = Math.ceil((ls[i].t + ls[i].d) / 480) * 480, room = ls[i + 1].t - a;
    if (room < 1.4 * BEAT) continue;
    const say = toks.filter((t) => t.b * BEAT <= ls[i].t + 10).slice(-3), n = Math.min(3, Math.floor(room / 480) - 1, say.length);
    for (let k = 0; k < n; k++) out.push({ b: a / BEAT + 0.5 * k, d: k === n - 1 ? 0.9 : 0.45, h: say[say.length - n + k].h - 2, k: k === n - 1 ? 'c' : '', v: 0.55 });
  }
  return out.length ? sing(c, tidy(out, true), b, [...under, ...lead], who, { salt: 7 }) : [];
}

const LEAD: Record<string, (a: Tok[], b: Tok[]) => Tok[]> = { A: (a) => a, A2: (a) => again(a), B: (_a, b) => b, B2: (_a, b) => again(b), C: (a) => sparse(a), head: (a) => head(a), tail: (a) => tailOf(a), '-': () => [] };

export function section(c: Choice, d: SecDef, o: { after?: Chord; from?: number; crash?: boolean; salt?: number } = {}): SectionMusic {
  let drums = c.rhythm ? playDrums(c.rhythm, d.drums) : [];
  if (d.fill && d.drums !== '-' ) drums = withFill(drums, d.fill, c.comp.feel, c.scene === 'fest');
  if (o.crash && d.drums === 'full' && c.scene !== 'bistro') drums = [{ t: 0, s: 'crash', v: c.scene === 'fest' ? 0.75 : 0.55 }, ...drums];
  const b = bedOf(c, d.on, d, c.rhythm ? playDrums(c.rhythm, d.drums) : [], o.after);
  const src = d.lead === 'C' && d.on === 'B' ? toksB(c) : toksA(c);
  const toks = LEAD[d.lead](d.lead === 'C' ? src : toksA(c), toksB(c));
  const who = d.by ?? 'lead';
  const lead = toks.length ? sing(c, toks, b, heard(b), who, { from: o.from, oct: d.oct, end: d.lead === 'A2' || d.lead === 'B2' ? 'home' : 'open', ...(c.second?.dev === 'higher' && (d.lead === 'B' || d.lead === 'B2') ? { like: toksA(c) } : {}) }) : [];
  const parts = bedParts(b);
  if (lead.length) parts.unshift(part(c, who, lead));
  const mate = who === 'lead' ? 'second' : 'lead';
  if (d.other && lead.length) { const x = company(c, d.other, lead, b, toks, mate); if (x.length) parts.splice(1, 0, part(c, mate, x, 0.72)); }
  const soft = d.chords === 'hold' || d.drums === '-';
  return { name: d.name, chords: b.chords, parts, drums, gain: d.gain ?? (soft ? 0.88 : 1) };
}

// ── endings ───────────────────────────────────────────────────────────────

const clip = (ns: N[], end: number): N[] => ns.filter((n) => n.t < end).map((n) => ({ ...n, d: Math.min(n.d, end - n.t) }));
const from = (ns: N[], a: number): N[] => ns.filter((n) => n.t >= a);

export function ending(c: Choice, e: EndingDef, o: { from?: number } = {}): SectionMusic {
  const z = c.comp.z, A = toksA(c), chords = progression(z, c.shift), key: Key = { root: mod(c.comp.key + c.shift), scale: c.comp.scale };
  const full = c.rhythm ? playDrums(c.rhythm, 'full') : [], light = c.rhythm ? playDrums(c.rhythm, 'light') : [];
  const jazz = c.scene === 'bistro';
  const home = chords[chords.length - 1];
  const cym = (t: number, v = 0.7): H[] => (jazz ? [{ t, s: 'ride', v: v * 0.9 }, { t, s: 'kickSoft', v: 0.6 }] : [{ t, s: 'crash', v }, { t, s: 'kick', v: 0.85 }]);
  const mk = (use: Pick<SecDef, 'chords' | 'bass'>, prog = z) => bedOf(c, prog, use, full);
  /** The closing chord, struck once by everyone at `t`. */
  const strike = (b: Bed, t: number, d: number, v = 0.8): Bed => {
    const hold = bedOf(c, z, { chords: 'hold', bass: 'root' }, []);
    const put = (ns: N[], cut: N[]) => [...clip(cut, t), ...ns.filter((n) => n.t === 3 * BAR).map((n) => ({ ...n, t, d, v }))];
    return { ...b, layers: b.layers.map((l, i) => { const h = hold.layers[i].notes.filter((n) => n.t === 3 * BAR); return { ...l, notes: h.length ? put(hold.layers[i].notes, l.notes) : clip(l.notes, t) }; }), bass: { ...b.bass, notes: put(hold.bass.notes, b.bass.notes) } };
  };
  const T = (b: number, d: number, h: number, k: Tok['k'] = 'c', v?: number): Tok => ({ b, d, h, k, ...(v ? { v } : {}) });
  /** The tune's own opening, bent to land on the key note. */
  const open2 = (until = 6.5) => head(A).filter((t) => t.b < until);
  const lastH = open2().at(-1)?.h ?? 3, top = lastH > 3 ? 7 : 0;
  /** The way home: down from the fifth, or up through the leading note, whichever is nearer. */
  const [k5, k3, k2] = top ? [4, 5, 6] : [4, 2, 1];
  const tune = (toks: Tok[], b: Bed, home = true) => sing(c, toks, b, heard(b), 'lead', { from: o.from, end: home ? 'home' : 'open', salt: 3 });
  const done = (b: Bed, lead: N[], drums: H[], x: Partial<SectionMusic> = {}, mate?: N[]): SectionMusic => {
    const parts = bedParts(b); if (mate?.length) parts.unshift(part(c, 'second', mate, 0.75)); if (lead.length) parts.unshift(part(c, 'lead', lead));
    return { name: '結尾', chords: b.chords, parts, drums: drums.sort((p, q) => p.t - q.t), gain: 1, ...x };
  };
  const upTo = (hs: H[], t: number) => hs.filter((h) => h.t < t);
  switch (e.how) {
    case 'fade': {
      const b = bedOf(c, 'A', { chords: 'full', bass: 'full' }, full, undefined);
      return done(b, tune(A, b, false), full, { fade: 16 });
    }
    case 'stop': {
      const b = strike(mk({ chords: 'full', bass: 'full' }), 3 * BAR, 420, 0.95);
      const l = tune([...open2(), T(8, 1.5, k5), T(9.5, 0.5, k3, ''), T(10, 2, k2, 'c'), T(12, 0.45, top, 'c', 0.95)], b);
      return done(b, l, [...withFill(clipH(full, 3 * BAR), 1, c.comp.feel, true).filter((h) => h.t < 3 * BAR), ...fillAt(c, 11, 1), ...cym(3 * BAR, 0.6).map((h) => (h.s === 'crash' ? { ...h, s: 'snare' as const, v: 0.9 } : h))]);
    }
    case 'echo': {
      const b = strike(mk({ chords: 'soft', bass: 'two' }), 3 * BAR, 3 * BEAT, 0.6);
      const m = A.filter((t) => t.k !== 't').slice(0, 3); const say = (i: number, v: number) => m.map((t, k) => T(i * 4 + k * 0.5, k === m.length - 1 ? 1.8 : 0.5, t.h, k === m.length - 1 ? 'c' : '', v));
      return done(b, tune([...say(0, 0.8), ...say(1, 0.6), ...say(2, 0.42), T(12, 3, top, 'c', 0.5)], b), [...upTo(light, 2 * BAR), ...cym(3 * BAR, 0.35)]);
    }
    case 'hold': {
      const b = strike(mk({ chords: 'soft', bass: 'two' }), 3 * BAR, 3.6 * BEAT, 0.55);
      return done(b, tune([...open2(7), T(8, 7.6, top, 'c', 0.8)], b), [...upTo(light, 2 * BAR), ...cym(2 * BAR, 0.4)]);
    }
    case 'solo': {
      const b0 = mk({ chords: 'hold', bass: 'root' });
      const b: Bed = { ...b0, layers: b0.layers.map((l) => ({ ...l, notes: [...clip(l.notes, BAR), ...from(l.notes, 3 * BAR).map((n) => ({ ...n, t: n.t + BEAT, d: 2.9 * BEAT, v: 0.45 }))] })), bass: { ...b0.bass, notes: [...clip(b0.bass.notes, BAR), ...from(b0.bass.notes, 3 * BAR).map((n) => ({ ...n, t: n.t + BEAT, d: 2.8 * BEAT, v: 0.5 }))] } };
      return done(b, tune([...open2(), T(8, 1, k5), T(9, 1, k3, ''), T(10, 1.8, k2), T(12, 3.6, top, 'c', 0.7)], b), upTo(light, BEAT));
    }
    case 'again': {
      const b = strike(mk({ chords: 'full', bass: 'full' }), 3 * BAR, 3.4 * BEAT, 0.85);
      const l = tune([...head(A).filter((t) => t.b < 8), T(8, 2, top ? 4 : 2), T(10, 1, top ? 5 : 3, ''), T(11, 1, top ? 6 : 4), T(12, 3.4, 7, 'c', 0.9)], b);
      return done(b, l, [...withoutLast(full), ...fillAt(c, 10, 2), ...cym(3 * BAR)], {}, company(c, 'octave', l, b, A, 'second'));
    }
    case 'pause': {
      const b1 = mk({ chords: 'full', bass: 'full' }), s = strike(b1, 3 * BAR, 3.4 * BEAT, 0.8);
      const quiet = (ns: N[]) => ns.filter((n) => n.t < 2 * BAR || n.t >= 3 * BAR).map((n) => (n.t < 2 * BAR ? { ...n, d: Math.min(n.d, 2 * BAR + 480 - n.t) } : n));
      const b: Bed = { ...s, layers: s.layers.map((l) => ({ ...l, notes: quiet(l.notes) })), bass: { ...s.bass, notes: quiet(s.bass.notes) } };
      return done(b, tune([...open2(6), T(6, 1.8, k2), T(12, 3.4, top, 'c')], b), [...upTo(full, 2 * BAR), ...cym(3 * BAR, 0.6)]);
    }
    case 'coda': {
      const b = strike(mk({ chords: 'full', bass: 'full' }), 3 * BAR, 700, 0.9);
      const run = (top ? [8, 7, 6, 5, 4, 3, 2, 1] : [0, 1, 2, 3, 4, 5, 6, 8]).map((h, i) => T(8 + i * 0.5, 0.45, h, i % 2 ? '' : 'c'));
      const l = tune([...open2(), ...run, T(12, 0.8, top ? 0 : 7, 'c', 0.95)], b);
      return done({ ...b, bass: { ...b.bass, notes: [...clip(b.bass.notes, 2 * BAR), ...from(b.bass.notes, 3 * BAR)] } }, l, [...upTo(full, 2 * BAR), ...fillAt(c, 11, 1), ...cym(3 * BAR, 0.5)], {}, company(c, 'octave', l.filter((n) => n.t >= 2 * BAR), b, A, 'second'));
    }
    case 'tag': {
      const [x, y] = z.split('|').map((s) => s.trim()), w = `${x.split(' ')[0]} ${y.split(' ')[0]} | ${x.split(' ')[0]} ${y.split(' ')[0]} | ${x.split(' ')[0]} ${y.split(' ')[0]} | ${z.split('|')[3].trim()}`;
      const b0 = bedOf(c, w, { chords: 'soft', bass: 'two' }, []); const h = bedOf(c, w, { chords: 'hold', bass: 'root' }, []);
      const b: Bed = { ...b0, layers: b0.layers.map((l, i) => ({ ...l, notes: h.layers[i].notes.map((n) => ({ ...n, d: n.t < 3 * BAR ? Math.min(n.d, 1.6 * BEAT) : 3.5 * BEAT, v: 0.62 })) })), bass: { ...b0.bass, notes: [...clip(b0.bass.notes, 3 * BAR), ...from(h.bass.notes, 3 * BAR)] } };
      const m = A.filter((t) => t.k !== 't').slice(0, 3); const say = (i: number, dh: number) => m.map((t, k) => T(i * 4 + k * 0.5, k === m.length - 1 ? 2 : 0.5, t.h + dh, k === m.length - 1 ? 'c' : ''));
      return done(b, tune([...say(0, 0), ...say(1, 1), ...say(2, 2), T(12, 3.4, top, 'c')], b), [...upTo(light, 3 * BAR), ...cym(3 * BAR, 0.45)]);
    }
    case 'bass': {
      const b0 = strike(mk({ chords: 'soft', bass: 'two' }), 3 * BAR + BEAT, 2.8 * BEAT, 0.5);
      const root = 28 + mod(home.bass - 28) + (28 + mod(home.bass - 28) < 34 ? 12 : 0), sc = scaleOver(key, home);
      const line: N[] = []; let p = root; const back: number[] = []; for (let i = 0; i < 4; i++) { do p++; while (!sc.includes(mod(p))); back.unshift(p); }
      [...back, back[1], back[2], back[3]].slice(0, 7).forEach((q, i) => line.push({ t: 2 * BAR + i * 480 + (c.comp.feel === 'swing' && i % 2 ? 160 : 0), d: 420, p: q, v: 0.75 }));
      line.push({ t: 3 * BAR, d: 3.6 * BEAT, p: root, v: 0.8 });
      const b: Bed = { ...b0, layers: b0.layers.map((l) => ({ ...l, notes: [...clip(l.notes, 2 * BAR), ...from(l.notes, 3 * BAR)] })), bass: { ...b0.bass, notes: [...clip(b0.bass.notes, 2 * BAR), ...line] } };
      return done(b, tune([...open2(), T(6.5, 1.4, top, 'c')], b), [...upTo(light, 2 * BAR), ...cym(3 * BAR + BEAT, 0.3)]);
    }
    case 'bang': {
      const b0 = strike(mk({ chords: 'full', bass: 'full' }), 2 * BAR, 5.5 * BEAT, 0.9), s = strike(mk({ chords: 'full', bass: 'full' }), 3 * BAR + 2 * BEAT, 1.8 * BEAT, 1);
      const j = (x: N[], y: N[]) => [...x, ...from(y, 3 * BAR + 2 * BEAT)];
      const b: Bed = { ...b0, layers: b0.layers.map((l, i) => ({ ...l, notes: j(l.notes, s.layers[i].notes) })), bass: { ...b0.bass, notes: j(b0.bass.notes, s.bass.notes) } };
      const roll: H[] = []; for (let i = 0; i < 22; i++) roll.push({ t: 2 * BAR + 240 + i * 240, s: (['snare', 'snare', 'tomHigh', 'tomMid', 'tomLow', 'kick'] as const)[Math.floor(i / 4) % 6], v: 0.4 + i * 0.024 });
      return done(b, tune([...open2(), T(8, 5.4, k5, 'c'), T(14, 1.8, top, 'c', 0.95)], b), [...upTo(full, 2 * BAR), ...cym(2 * BAR), ...roll, ...cym(3 * BAR + 2 * BEAT, 0.9)]);
    }
    case 'climb': {
      const b = strike(mk({ chords: 'soft', bass: 'two' }), 2 * BAR, 7.4 * BEAT, 0.55);
      const v0 = b.layers[0].notes.filter((n) => n.t === 2 * BAR).map((n) => n.p).filter((x) => core(home).includes(mod(x))).sort((p, q) => p - q);
      const arp: N[] = []; const stair = [...v0, ...v0.map((x) => x + 12), ...v0.map((x) => x + 24)].filter((x) => x <= 91);
      stair.slice(0, 9).forEach((x, i, arr) => arp.push({ t: 2 * BAR + BEAT + i * 480 + (c.comp.feel === 'swing' && i % 2 ? 160 : 0), d: i === arr.length - 1 ? 2 * BEAT : 900, p: x, v: 0.55 }));
      const layers = b.layers.map((l, i) => (i === 0 ? { ...l, notes: [...l.notes, ...arp].filter((n) => n.t + n.d <= 4 * BAR + 1) } : l));
      return done({ ...b, layers }, tune([...open2(), T(8, 6, top, 'c', 0.65)], b), [...upTo(light, 2 * BAR), ...cym(2 * BAR, 0.35)]);
    }
    default: { // land
      const b = strike(mk({ chords: 'full', bass: 'full' }), 2 * BAR, 7.4 * BEAT, 0.75);
      return done(b, tune([...open2(), T(8, 1, k3), T(9, 1, k2, ''), T(10, 5.4, top, 'c')], b), [...upTo(full, 2 * BAR), ...cym(2 * BAR, 0.55)], {}, company(c, 'long', [], { ...b, chords: b.chords.slice(2) }, A, 'second'));
    }
  }
}
const clipH = (hs: H[], t: number) => hs.filter((h) => h.t < t);
const withoutLast = (hs: H[]) => clipH(hs, 2.5 * BAR);
/** A fill that starts at beat `b` (from 0) and lasts `beats`. */
function fillAt(c: Choice, b: number, beats: 1 | 2): H[] {
  if (!c.rhythm) return [];
  const x = withFill([], beats, c.comp.feel, c.scene === 'fest'), base = 4 * BAR - beats * BEAT;
  return x.map((h) => ({ ...h, t: h.t - base + b * BEAT }));
}

// ── the whole song and what each step lets you hear ────────────────────────

const lastPitch = (s?: SectionMusic) => { const n = s?.parts.find((p) => p.role === 'melody' || p.role === 'response')?.notes; return n?.length ? n[n.length - 1].p : undefined; };
const firstChord = (c: Choice, on: string) => progression(on === 'A' ? c.comp.a : on === 'B' ? c.comp.b : on, c.shift)[0];

export function firstSeven(c: Choice): SectionMusic[] {
  const out: SectionMusic[] = [];
  const secs = c.form!.secs;
  secs.forEach((d, i) => out.push(section(c, d, { after: firstChord(c, secs[i + 1]?.on ?? c.comp.z), from: lastPitch(out[i - 1]), crash: i > 0 && !!secs[i - 1].fill })));
  return out;
}
export const wholeSong = (c: Choice): SectionMusic[] => { const s = firstSeven(c); return [...s, ending(c, c.ending!, { from: lastPitch(s[6]) })]; };

/** One bar range of a section, moved to the front. */
export function cut(s: SectionMusic, a: number, b: number): SectionMusic {
  const A = a * BAR, B = b * BAR;
  return {
    ...s, chords: s.chords.filter((c) => c.start + c.dur > A && c.start < B).map((c) => ({ ...c, start: Math.max(0, c.start - A), dur: Math.min(B, c.start + c.dur) - Math.max(A, c.start) })),
    parts: s.parts.map((p) => ({ ...p, notes: p.notes.filter((n) => n.t >= A && n.t < B).map((n) => ({ ...n, t: n.t - A, d: Math.min(n.d, B - n.t) })) })).filter((p) => p.notes.length),
    drums: s.drums.filter((h) => h.t >= A && h.t < B).map((h) => ({ ...h, t: h.t - A })),
  };
}
export const basic = (c: Choice, on: 'A' | 'B', lead: 'A' | 'B' | '-', by?: 'second', from?: number): SectionMusic => section(c, { name: '', on, lead, chords: 'full', bass: 'full', drums: 'full', by }, { from });
export { sour };
