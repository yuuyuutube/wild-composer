/** INDEPENDENT BASS: a bass that is a second voice. Every way is a relation to the melody (direction, moments, register), written as costs and onsets. */
import { BAR, BEAT, mod } from '@kit/theory';
import type { Lane } from '@kit/types';
import { bars, clock, compose, distinct, E8, gaps, grid, harms, melAt, pulse, room, S16, take, taste, unclock, type Slot, type Taste } from './core';
import { echo, shuffled, type Beat } from './motif';
import type { Ask, MelodyWay, Take } from './types';

export const WAYS: Array<{ id: MelodyWay; name: string; how: string; /** Has no meaning without a melody. */ needs: boolean }> = [
  { id: 'follow', name: '跟著主旋律', how: '低音跟旋律往同一個方向走。', needs: true }, { id: 'oppose', name: '往反方向', how: '旋律往上，低音就往下。', needs: true }, { id: 'fill', name: '旋律停下才說話', how: '旋律唱的時候低音守著，換氣時才開口。', needs: true },
  { id: 'motif', name: '自己的動機', how: '低音有一小句自己的話，一直講下去。', needs: false }, { id: 'distance', name: '保持距離', how: '待在很低的地方，也不跟旋律同時起音。', needs: false }, { id: 'free', name: '完全自由', how: '低音自己唱一條旋律。', needs: false },
];
/** Where the melody starts a note in a bar, in beats on the eighth grid. */
function sung(m: Lane | null, a: Ask, b: number): number[] { return [...new Set((m?.notes ?? []).map((n) => grid(unclock(n.t, a.ground.feel), E8)).filter((t) => t >= b * BAR && t < (b + 1) * BAR).map((t) => (t - b * BAR) / BEAT))].sort((x, y) => x - y); }
/** Where chords start inside a bar, in beats. */
const heads = (a: Ask, b: number) => harms(a.ground).map((h) => h.start).filter((t) => t >= b * BAR && t < (b + 1) * BAR).map((t) => (t - b * BAR) / BEAT);
const withHeads = (a: Ask, b: number, xs: number[]) => [...new Set([...xs, ...heads(a, b).filter((h) => !xs.some((x) => Math.abs(x - h) < 0.6))])].sort((x, y) => x - y);

/**
 * Relation cost between two voices. `dir` 1 = same direction, −1 = opposite. Fifths and octaves that move in parallel make two voices melt
 * into one, so they cost extra unless melting is the point (`melt`).
 */
export function motion(m: Lane | null, feel: Ask['ground']['feel'], dir: -1 | 0 | 1, k: number, melt = false) {
  const last = (t: number) => melAt(m, t) ?? [...(m?.notes ?? [])].reverse().find((n) => n.t <= t && t - n.t - n.d < BEAT)?.p ?? null;
  return (s: Slot, before: Slot | undefined, q: number, p: number): number => {
    if (!m || !before) return 0; const x = last(clock(before.t, feel)), y = last(clock(s.t, feel)); if (x === null || y === null) return 0; const dm = Math.sign(y - x), db = Math.sign(p - q); let c = 0;
    if (dir && dm) c += db === dm * dir ? 0 : db === 0 ? 0.5 * k : k; if (!melt && dm && db === dm) { const i = mod(Math.round(x) - q), j = mod(Math.round(y) - p); if (i === j && (i === 0 || i === 7)) c += 3; }
    return c;
  };
}

/** Up to three basses that relate to the melody in one way. Ways that need a melody return nothing without one. */
export function counterBass(a: Ask, way: MelodyWay): Take[] {
  const { ground: g } = a, m = g.melody, bs = bars(a.range), end = Math.min(a.range.b, g.len), seed = a.seed * 11 + 3, rel = (dir: -1 | 0 | 1, k: number, melt = false) => motion(m, g.feel, dir, k, melt), out: Take[] = [];
  if (!m && WAYS.find((w) => w.id === way)!.needs) return [];
  const lay = (id: string, name: string, why: string, on: (b: number, i: number) => Array<number | Partial<Slot> & { t: number }>, w: Partial<Taste>, f: ReturnType<typeof motion>, o: { hold?: number; noise?: number; unary?: (s: Slot, p: number) => number } = {}) => {
    const slots = room(bs.flatMap((b, i) => on(b, i).map((x) => { const y = typeof x === 'number' ? { t: x } : x; return { ...y, t: b * BAR + y.t * BEAT }; })), end, o.hold ?? 0.95);
    out.push(take(`mel-${way}-${id}`, name, why, compose(a, slots, taste(w), { tag: `mel-${way}-${id}`, seed: seed + out.length, noise: o.noise ?? 0.3, extra: (i, q, p) => (i < 0 ? 0 : f(slots[i], slots[i - 1], q, p)), unary: o.unary && ((i, p) => (i < 0 ? 0 : o.unary!(slots[i], p))) })));
  };
  const idea = (id: string, name: string, why: string, plan: Beat[][], w: Partial<Taste>, o: { cycle: number; pull?: number; still?: boolean; hold?: number; loose?: (i: number) => number }) => out.push(take(`mel-${way}-${id}`, name, why, echo(a, plan, taste(w), { tag: `mel-${way}-${id}`, seed: seed + out.length, pull: 1.6, extra: rel(0, 0), ...o })));
  const sing: Partial<Taste> = { root: 0.35, chord: 0.85, scale: 0.9, step: 0.95, leap: 0.4, repeat: 0.1, octave: 0.1, lead: 0.8, home: [34, 50], range: [28, 57] };
  switch (way) {
    case 'follow': {
      lay('rhyme', '同節奏同方向', '跟旋律一起起音，方向也一樣，但走自己的音。', (b) => { const s = sung(m, a, b); return withHeads(a, b, s.length ? s : [0]); }, sing, rel(1, 2.2));
      lay('accent', '只跟重點', '只在旋律的拍點上跟，方向一樣，中間讓旋律自己走。', (b) => { const s = sung(m, a, b).filter((x) => x % 1 === 0); return withHeads(a, b, s.length ? s : [0]); }, { ...sing, home: [30, 44], leap: 0.6 }, rel(1, 2), { hold: 0.98 });
      // truly the melody, two octaves down, wherever the chord lets a bass stand on it
      lay('shadow', '低低地跟著唱', '把旋律的音放到低處一起唱；換和弦時先踩和弦的低音。', (b) => { const s = sung(m, a, b); return withHeads(a, b, s.length ? s : [0]); }, { ...sing, root: 0.2, leap: 0.7, home: [36, 52], range: [28, 60] }, rel(1, 0.4, true), { noise: 0, unary: (s, p) => { const x = melAt(m, clock(s.t, g.feel) + 40); return x === null ? 0 : mod(Math.round(x) - p) === 0 ? -1.4 : 0.6; } }); break;
    }
    case 'oppose': {
      lay('walk', '一步一步反著走', '每拍走一步，盡量跟旋律相反。', (b) => withHeads(a, b, [0, 1, 2, 3]), { ...sing, repeat: 0 }, rel(-1, 2));
      lay('long', '長音反著走', '兩拍一個長音，旋律上去它就下來。', (b) => withHeads(a, b, [0, 2]), { ...sing, root: 0.2, invert: 0.75, home: [30, 47], leap: 0.5 }, rel(-1, 2.4), { hold: 0.98 });
      lay('mirror', '同節奏反方向', '跟旋律一起起音，方向盡量相反，像照鏡子。', (b) => { const s = sung(m, a, b); return withHeads(a, b, s.length ? s : [0]); }, sing, rel(-1, 2.4)); break;
    }
    case 'fill': {
      const free = (b: number) => gaps(m, b * BAR, (b + 1) * BAR, BEAT * 0.9), hold = (b: number) => heads(a, b).length ? heads(a, b) : [0];
      const talk = (step: number, max: number, late = 0) => (b: number) => { const base = hold(b), add = free(b).flatMap((r) => { const s = Math.ceil(((unclock(r.a, g.feel) - b * BAR) / BEAT - 0.05) / step) * step + late, e = (unclock(r.b, g.feel) - b * BAR) / BEAT; return Array.from({ length: max }, (_, k) => s + k * step).filter((x) => x < Math.min(4, e) - 0.2 && !base.some((y) => Math.abs(y - x) < 0.2)); }); return [...base, ...add.map((t) => ({ t, v: 0.8 }))]; };
      const speak = { ...sing, home: [32, 47] as [number, number] }, open = (b: number) => free(b).length > 0;
      if (!bs.some(open)) { lay('hold', '先守著', '這段旋律沒有停下來，低音就留在根音上。', hold, { root: 1, lead: 0.4 }, rel(0, 0), { hold: 0.98 }); break; }
      lay('up', '換氣時往上走', '旋律唱的時候低音守住根音；一停，就往上走一小段。', talk(0.5, 4), { ...speak, drift: 1 }, rel(0, 0)); lay('few', '只補兩個音', '旋律停下來時，低音只補一兩個穩穩的音。', talk(1, 2), { ...speak, step: 0.6, leap: 0.8, chord: 1, home: [29, 43] }, rel(0, 0), { hold: 0.98 });
      // the answer speaks in the rhythm the melody has just used
      lay('echo', '學旋律剛唱的節奏', '低音用旋律剛唱過的節奏，在它停下來時回一句。', (b) => { const base = hold(b), said = sung(m, a, b).length > 1 ? sung(m, a, b) : sung(m, a, Math.max(0, b - 1)), rel0 = said.map((x) => x - (said[0] ?? 0)); return [...base, ...free(b).flatMap((r) => { const s = Math.ceil(((unclock(r.a, g.feel) - b * BAR) / BEAT - 0.05) * 2) / 2, e = Math.min(4, (unclock(r.b, g.feel) - b * BAR) / BEAT); return (rel0.length > 1 ? rel0 : [0, 0.5, 1.5]).map((x) => s + x).filter((x) => x < e - 0.2 && !base.some((y) => Math.abs(y - x) < 0.2)); }).slice(0, 4).map((t) => ({ t, v: 0.78 }))]; }, { ...speak, leap: 0.7 }, rel(0, 0), { noise: 0.8 }); break;
    }
    case 'motif': {
      // among several ideas, the one that speaks where the melody does not comes first
      const pool: number[][] = [[0, 0.5, 1.5, 3], [0, 1.5, 2, 3.5], [0, 1, 1.5, 2.5], [0, 2.5, 3, 3.5], [0, 0.5, 2, 2.5]], clash = (w: number[]) => bs.reduce((n, b) => n + w.filter((x) => x > 0 && sung(m, a, b).includes(x)).length, 0), best = shuffled(pool, a.seed).sort((x, y) => clash(x) - clash(y)), A = best[0], B = best[1], C = best[2];
      const w: Partial<Taste> = { root: 0.55, chord: 0.8, scale: 0.75, step: 0.7, leap: 0.6, repeat: 0.15, octave: 0.3, lead: 0.6, home: [31, 47], range: [28, 55] };
      idea('one', '一小節一句', '同一句每小節回來一次，跟著和弦換位置。', bs.map(() => A), w, { cycle: 1, loose: (i) => (i % 4 === 3 ? 0.6 : 0) });
      idea('two', '兩小節一句', '一句話講兩小節：前一小節問，後一小節答。', bs.map((_, i) => (i % 2 ? [0, 1.5, 2] : B)), { ...w, leap: 0.8 }, { cycle: 2 });
      idea('stay', '音盡量不換', '和弦換了，低音還是盡量講原來那幾個音。', bs.map(() => C), { ...w, invert: 0.6, home: [33, 48] }, { cycle: 1, still: true, pull: 2.4 }); break;
    }
    case 'distance': {
      const low: Partial<Taste> = { root: 0.85, chord: 0.6, step: 0.5, repeat: 0.6, octave: 0, lead: 0.5, home: [28, 38], range: [28, 43] }, clear = (b: number, xs: number[]) => { const s = sung(m, a, b); return xs.filter((x) => !s.some((y) => Math.abs(y - x) < 0.3)); };
      lay('deep', '又低又少', '只在換和弦時出聲，一直待在最低的地方。', (b) => (heads(a, b).length ? heads(a, b) : [0]), low, rel(0, 0), { hold: 0.98 });
      lay('between', '錯開起音', '換和弦的音照樣給，其他音都放在旋律沒有起音的地方。', (b) => { const c = clear(b, [2.5, 1.5, 3.5, 2, 3, 1]), hs = heads(a, b).length ? heads(a, b) : [0], add = c.filter((x) => hs.every((h) => Math.abs(h - x) >= 1)).slice(0, 2).filter((x, i, l) => !i || Math.abs(x - l[0]) >= 1); return [...hs, ...add].sort((x, y) => x - y); }, { ...low, octave: 0.2, chord: 0.8 }, rel(0, 0), { hold: 0.7 });
      lay('late', '晚一點才來', '讓旋律先開口，低音晚半拍才落下來。', (b) => { const hs = heads(a, b).length ? heads(a, b) : [0]; return hs.map((h) => h + 0.5); }, { ...low, home: [28, 40] }, rel(0, 0), { hold: 0.85 }); break;
    }
    case 'free': {
      const fine = pulse(g) === S16, arch = (lo: number, hi: number, len: number) => (s: Slot, p: number) => { const x = (s.t / BAR % len) / len, want = lo + (hi - lo) * Math.sin(Math.PI * Math.min(1, x * 1.05)); return Math.abs(p - want) * 0.16; };
      const L1: number[][] = [[0, 1.5, 2, 3], [0, 1, 2.5], [0, 0.5, 1, 2, 3.5], [0, 2]], L2: number[][] = fine ? [[0, 0.75, 1.5, 2, 2.75, 3.5], [0, 1.5, 1.75, 2.5, 3], [0.5, 1, 1.75, 2.5, 3.25], [0, 0.75, 1.5]] : [[0, 0.5, 1.5, 2, 3, 3.5], [0, 1.5, 2, 3], [0.5, 1, 2, 2.5, 3.5], [0, 0.5, 1.5]];
      lay('arch', '長句子', '四小節一口氣唱上去再回來，句尾留白。', (b, i) => (void b, L1[i % 4]), { ...sing, home: [33, 54], range: [29, 60] }, rel(-1, 0.6), { unary: arch(33, 53, 4), hold: 0.98 });
      lay('dance', '會跳舞的旋律', '音多一點，切分多一點，中間有大跳再走回來。', (b, i) => (void b, L2[i % 4]), { ...sing, leap: 0.95, octave: 0.5, step: 0.6, chromatic: 0.3, home: [31, 50] }, rel(0, 0), { hold: 0.75, noise: 0.8 });
      lay('high', '唱在高處', '整條低音移到高處唱，盡量跟旋律反著走。', (b, i) => (void b, [[0, 1, 2, 3], [0, 1.5, 2.5], [0.5, 1, 2, 3], [0, 1.5]][i % 4]), { ...sing, home: [44, 58], range: [38, 62], invert: 0.6, color: 0.3 }, rel(-1, 0.8), { noise: 0.5 }); break;
    }
  }
  return distinct(out, a.range, 0.08);
}
/** How a finished bass moves against the melody, as shares 0…1 of the places where the melody moves. */
export function relation(line: Array<{ t: number; p: number; art?: string }>, m: Lane | null): { similar: number; contrary: number; oblique: number; /** Parallel fifths and octaves. */ parallel: number; /** Bass notes that start while the melody rests. */ inRests: number } {
  const ns = line.filter((n) => n.art !== 'ghost').sort((x, y) => x.t - y.t); let s = 0, c = 0, o = 0, par = 0, rest = 0; ns.forEach((n, i) => { const y = melAt(m, n.t); if (y === null) rest++; if (!i) return; const x = melAt(m, ns[i - 1].t); if (x === null || y === null || x === y) return; const dm = Math.sign(y - x), db = Math.sign(n.p - ns[i - 1].p); if (!db) o++; else if (db === dm) { s++; const j = mod(Math.round(y - n.p)); if (j === mod(Math.round(x - ns[i - 1].p)) && (j === 0 || j === 7)) par++; } else c++; });
  const k = Math.max(1, s + c + o); return { similar: s / k, contrary: c / k, oblique: o / k, parallel: par / k, inRests: rest / Math.max(1, ns.length) };
}
