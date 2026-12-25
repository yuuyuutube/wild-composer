/**
 * Relationships (§10): a second voice for a whole stretch of melody. Each relation is a different plan for when to speak, how long,
 * where and with whose material. The words are artistic directions, not rules of harmony. Pure and seeded.
 */
import { BAR, BEAT, mod, noteName, swing, tones, weight } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { apart, leadOf, phrasesOf, saidOf, type Said } from './listen';
import { make, mirror, rebase, stretch } from './motif';
import { cannot, centre, clamp, end, enrich, harmonyAt, ideaOf, mean, mono, othersOf, pitchAt, rungOf, settle, takeOf, thin, topAt, touch, wantedDensity, type Bent, type Close, type Dot, type Idea, type Room } from './pen';
import { answers, type Answers } from './reply';
import type { Ask, Relation, Reply, Take, Voice } from './types';

export interface RelationDef { id: Relation; name: string; what: string }
export const RELATIONS: RelationDef[] = [
  { id: 'accompany', name: '陪伴', what: '長音、少說話，待在主角下方走小步' }, { id: 'echo', name: '附和', what: '每句說完，輕輕重複最後幾個音' }, { id: 'answer', name: '回答', what: '等對方停下來，再完整回一句' },
  { id: 'complete', name: '補充', what: '在長音和空檔裡補上走向下一句的路' }, { id: 'chase', name: '追逐', what: '晚兩拍跟著說同樣的話，和對方重疊' }, { id: 'contrast', name: '對比', what: '對方忙就慢，對方停就動，方向也相反' },
  { id: 'interlock', name: '交錯', what: '只落在對方沒有起音的位置' }, { id: 'support', name: '支撐', what: '在對方的重音上放下和弦的底' }, { id: 'challenge', name: '挑戰', what: '對方還沒說完就進來，用反拍和寬的音程' },
  { id: 'together', name: '共同前進', what: '同樣的節奏，隔著三度或六度一起走' }, { id: 'trade', name: '輪流成為主角', what: '一句讓對方說，一句自己帶頭' }, { id: 'distance', name: '保持距離', what: '隔很遠的音域，偶爾出現一個音' }, { id: 'silence', name: '沉默', what: '整段不出聲，把空間讓出來' },
];

/** The voice being followed, as seen from inside the asked range (all times are written ticks of the song). */
export interface Along { a: Ask; g: Ground; lead: Voice; /** Their notes in the range, absolute times. */ dots: Dot[]; phrases: Said[]; from: number; to: number; /** Steps per octave. */ n: number; mid: number; notes: Note[] }
export function along(a: Ask): Along | string {
  const no = cannot(a); if (no) return no; const lead = leadOf(a); if (!lead) return '還沒有另一個聲部可以搭配'; const g = a.ground, ns = mono(lead.notes.filter((n) => n.t >= a.range.a - 20 && n.t < a.range.b)); if (!ns.length) return `「${lead.name}」在這一段沒有聲音`;
  const i = ideaOf(ns, g), dots = i.dots.map((d) => ({ ...d, t: d.t + i.at })), phrases = phrasesOf(lead, g).flatMap((p) => { const r = { a: Math.max(p.a, a.range.a), b: Math.min(p.b, a.range.b) }; return r.b - r.a > 200 ? saidOf(lead, g, r) ?? [] : []; });
  return { a, g, lead, dots, phrases, from: Math.ceil(a.range.a / 240) * 240, to: Math.min(a.range.b, g.len), n: g.key.scale.length, mid: centre(i), notes: ns };
}
/** Where this voice should live (height in steps): the magnet first, then what the plan wants, then the player's home. */
export function seat(x: Along, want?: 'above' | 'below' | 'near' | 'apart'): { h: number; side?: 'above' | 'below'; lo: number; hi: number } {
  const p = x.a.player, k = x.g.key, w = x.a.magnet ? x.a.magnet.place : want, homeH = mean(p.home.map((q) => rungOf(k, q))), [lo, hi] = p.range, up = homeH >= x.mid;
  let h = w === 'above' ? x.mid + 5 : w === 'below' ? x.mid - 5 : w === 'near' || w === 'cross' ? x.mid - 1 : w === 'apart' ? x.mid + (up ? 1 : -1) * Math.max(9, Math.abs(homeH - x.mid)) : homeH;
  const a = rungOf(k, lo) + 3, b = rungOf(k, hi) - 3; if (h < a && w === 'below') h = a; if (h > b && w === 'above') h = b; h = clamp(h, a, Math.max(a, b)); return { h: Math.round(h), side: w === 'above' && h > x.mid ? 'above' : w === 'below' && h < x.mid ? 'below' : undefined, lo, hi };
}
/** Is anyone in the followed voice starting here / still sounding here? */
export const starts = (x: Along, t: number, w = 100) => x.dots.some((d) => Math.abs(d.t - t) < w);
export const busyIn = (x: Along, a: number, b: number) => x.dots.filter((d) => d.t >= a - 40 && d.t < b - 40).length;
export const topOf = (x: Along, t: number): Dot | null => x.dots.filter((d) => d.t <= t + 20 && d.t + d.d > t + 20).at(-1) ?? null;
export const nearDot = (x: Along, t: number): Dot => x.dots.reduce((m, d) => (d.t <= t + 20 ? d : m), x.dots[0]);

export interface Line { idea: Idea; at: number; room?: Partial<Room>; soft?: number; end?: Close }
export interface Told { ns: Note[]; bent: Bent[]; count: number }
/** Several short ideas become one voice: settled one after another, each knowing where the last one stopped. */
export function write(x: Along, kind: string, k: number, lines: Line[], o: { name: string; why: (t: Told) => string; from?: Dot[]; how?: string; keepAll?: boolean; place?: ReturnType<typeof seat> }): Take | null {
  const a = x.a, p = a.player, [, dmax] = wantedDensity(a), ns: Note[] = [], bent: Bent[] = []; let before: number | undefined; const others = othersOf(a), st = o.place ?? seat(x);
  for (const [j, l] of lines.filter((q) => q.idea.dots.length).sort((m, n) => m.at - n.at).entries()) {
    let i = l.idea; const bars = Math.max(1, i.len / BAR), cap = Math.max(1, Math.round(dmax * (a.magnet ? 1 : 1.5) * bars)); if (!o.keepAll && i.dots.length > cap) i = thin(i, cap, l.at); if (!o.keepAll && a.magnet && i.dots.length > 1) { const min = Math.round(wantedDensity(a)[0] * bars); if (i.dots.length < min) i = enrich(i, min); } if (l.soft) i = { ...i, dots: i.dots.map((d) => ({ ...d, v: d.v * l.soft! })) };
    const free = i.dots.filter((d) => l.at + d.t >= x.from - 5 && l.at + d.t < x.to - 100); if (!free.length) continue; const s = settle({ ...i, dots: free }, l.at, { ground: x.g, others, lo: st.lo, hi: st.hi, side: st.side, seed: a.seed * 13 + k * 101 + j * 7 + 3, harmony: a.magnet?.harmony ?? (p.harmony.color > 0.4 ? 'color' : 'scale'), hold: 0.6 + 0.38 * p.rhythm.hold, maxLeap: p.limits?.maxLeap, before, end: l.end, ...l.room });
    const first = s.notes[0]; while (first && ns.length && ns.at(-1)!.t >= first.t - 90) ns.pop(); const last = ns.at(-1); /* the newer sentence wins where two would overlap */ if (last && first && end(last) > first.t) last.d = Math.max(60, first.t - last.t); ns.push(...s.notes); bent.push(...s.bent); before = ns.at(-1)?.p;
  }
  if (!ns.length) return null; const t = touch(ns, p, x.g, a.range, a.seed + k); const cross = st.side ? t.filter((n) => x.lead.notes.some((q) => q.t < end(n) - 60 && end(q) > n.t + 60 && (st.side === 'above' ? q.p > n.p : q.p < n.p))).length : 0;
  return takeOf(a, kind, k, t, { name: o.name, why: `${o.why({ ns: t, bent, count: t.length })}${cross ? `；有 ${cross} 個音越過了你` : ''}`, ...(o.from?.length ? { from: { voice: x.lead.id, notes: [...new Set(o.from.flatMap((d) => d.src ?? []))], how: o.how ?? '' } } : {}) });
}
export const dotsAt = (at: number, dots: Dot[]): Line => { const s = [...dots].sort((p, q) => p.t - q.t), t0 = s[0]?.t ?? at; return { at: t0, idea: make(t0, s.map((d) => ({ ...d, t: d.t - t0 }))) }; };
/** The turning points of the harmony inside the range, at least one per bar. */
export function turnsOf(x: Along, unit = BAR): number[] { const s = new Set<number>([x.from]); for (let t = Math.ceil(x.from / unit) * unit; t < x.to; t += unit) s.add(t); for (const c of x.g.chords) if (c.start > x.from && c.start < x.to) s.add(c.start); return [...s].sort((p, q) => p - q); }
const pcsAt = (g: Ground, t: number) => { const h = harmonyAt(g, swing(t, g.feel) + 1); return h ? tones(h) : null; };
/** Free time after each phrase, in written ticks. */
export const pauses = (x: Along) => x.phrases.map((p, i) => ({ p, a: Math.ceil((p.at + p.len) / 240) * 240, b: Math.min(x.to, x.phrases[i + 1]?.at ?? x.to) }));
/** The step shift under which a shape meets the chords best. */
export function bestShift(x: Along, ds: Dot[], at: number, opts: number[]): number { return opts.map((s, i) => ({ s, f: mean(ds.map((d) => { const c = pcsAt(x.g, at + d.t), hard = weight(at + d.t) >= 2 || d.d >= BEAT; return !c || c.includes(mod(pitchAt(x.g.key, d.h + s))) ? 1 : hard ? -1 : 0.2; })) - i * 0.04 })).sort((p, q) => q.f - p.f)[0].s; }
const octaveTo = (x: Along, h: number, ds: Dot[]) => Math.round((h - mean(ds.map((d) => d.h))) / x.n) * x.n;

type Way = (x: Along, k: number) => Take | null;
/** Long notes that move as little as the chords allow. */
export function bed(x: Along, k: number, unit: number, st: ReturnType<typeof seat>, breathe = true): Dot[] {
  const ts = turnsOf(x, unit), out: Dot[] = []; let h = st.h; const step = k % 2 ? [0, 1, 1, -1] : [0, -1, 0, 1];
  ts.forEach((t, i) => { const e = ts[i + 1] ?? x.to, lead = topOf(x, t); h = clamp(h + step[i % 4] * (lead && i % 4 === 1 && lead.h > x.mid ? 1 : 1), st.h - 3, st.h + 3); const rest = breathe && (i + 1) % 4 === 0 && e - t >= 2 * BEAT ? BEAT : 0; out.push({ t, d: e - t - rest, h, v: 0.58 }); }); return out;
}
export const WAYS: Record<Relation, Way> = {
  accompany: (x, k) => { const st = seat(x, 'below'); return write(x, 'accompany', k, [{ ...dotsAt(x.from, bed(x, k, k ? 2 * BEAT : BAR, st)), room: { keep: k ? 1.3 : 0.6, pull: 0.7, maxLeap: k ? 4 : 7 }, end: 'chord' }], { name: k ? '走小步的陪伴' : '站在旁邊', place: st, why: (t) => `${k ? '每半小節' : '每小節'}放一個長音，共 ${t.count} 個，最大只跳 ${Math.max(0, ...t.ns.slice(1).map((n, i) => Math.abs(n.p - t.ns[i].p)))} 個半音，每四個音換一次氣` }); },
  echo: (x, k) => { const st = seat(x), ps = pauses(x).filter((q) => q.b - q.a >= 1.5 * BEAT || q.p.last.d >= 1.5 * BEAT); if (!ps.length) return null; const used: Dot[] = []; const ls = ps.map((q): Line => { const n = k ? 2 : 3, cell = q.p.dots.slice(-Math.min(n, q.p.dots.length)), gap = q.b - q.a >= 1.5 * BEAT, at = gap ? Math.ceil(q.a / BEAT) * BEAT : Math.ceil((q.p.at + q.p.last.t + BEAT / 2) / 480) * 480 + 480, r = rebase(cell).map((d, i, z) => ({ ...d, d: i === z.length - 1 ? Math.min(d.d, BEAT * 1.5) : d.d })), up = octaveTo(x, st.h, r); used.push(...cell); return { at, idea: make(at, r.filter((d) => at + d.t < Math.max(q.b, at + BEAT)).map((d) => ({ ...d, h: d.h + up }))), soft: 0.72, room: { keep: 1.6 } }; });
    return write(x, 'echo', k, ls, { name: k ? '點頭' : '附和', keepAll: true, from: used, how: '句尾重複，音量較小', why: () => `在你 ${ps.length} 個句尾之後，輕輕重複最後 ${k ? 2 : 3} 個音` }); },
  answer: (x, k) => { const ps = pauses(x).filter((q) => q.b - q.a >= 2 * BEAT); if (!ps.length) return null; const likes = Object.entries(x.a.player.reply.likes).sort((p, q) => q[1]! - p[1]!).map((e) => e[0] as Reply).filter((r) => r !== 'rest'), pool: Reply[] = [...new Set([...likes, 'continue', 'vary', 'complement'] as Reply[])]; const got: Take[] = [];
    ps.forEach((q, i) => { const last = i === ps.length - 1, t = answers({ ...x.a, relation: undefined, to: { voice: x.lead.id, range: { a: q.p.phrase.a, b: q.p.phrase.b } }, range: { a: swing(q.a, x.g.feel), b: swing(q.b, x.g.feel) }, reply: last && ps.length > 1 ? 'close' : pool[(i + k) % Math.min(3, pool.length)], seed: x.a.seed + i * 11 + k }).takes; const z = t[k % Math.max(1, t.length)]; if (z && !z.silent) got.push(z); });
    if (!got.length) return null; return takeOf(x.a, 'answer', k, got.flatMap((t) => t.notes), { name: k ? '換一種回法' : '一問一答', why: `你停了 ${ps.length} 次，這裡回了 ${got.length} 句：${got.map((t) => t.name).join('、')}`, from: { voice: x.lead.id, notes: [...new Set(got.flatMap((t) => t.from?.notes ?? []))], how: '逐句回答' } }); },
  complete: (x, k) => { const st = seat(x), up = octaveTo(x, st.h, x.dots), ls: Line[] = []; let runs = 0, inner = 0, tail = 0;
    pauses(x).forEach((q, i) => { const nx = x.phrases[i + 1]?.dots[0], gap = q.b - q.a; if (gap >= BEAT * 1.5) { const m = Math.min(k ? 3 : 5, Math.floor(gap / 480) - 1), a = q.p.last.h, b = nx ? nx.h : a - m - 1, dir = Math.sign(b - a) || 1, far = Math.abs(b - a) > m, at = q.b - m * 480 - (nx ? 0 : Math.max(0, gap - 4 * BEAT)); // too close to need a road: step back first and walk in, never tread water
      if (m >= 2) { if (nx) runs++; else tail = 1; ls.push({ at, ...(nx ? {} : { end: 'chord' as const }), idea: make(at, Array.from({ length: m }, (_, j) => ({ t: j * 480, d: 480, h: (far ? Math.round(a + ((b - a) * (j + 1)) / (m + 1)) : b - dir * (m - j)) + up, v: 0.62 + j * 0.03 }))) }); } }
      if (!k) q.p.dots.slice(0, -1).forEach((d) => { if (d.d >= 1.5 * BEAT) { inner++; const at = q.p.at + d.t + BEAT / 2; ls.push({ at, idea: make(at, [0, 1].map((j) => ({ t: j * 480, d: 480, h: d.h + up - 2 - j, v: 0.6 }))) }); } }); });
    return runs + inner + tail ? write(x, 'complete', k, ls, { name: k ? (runs ? '只在句子之間' : '只在最後收尾') : '補上縫隙', from: x.phrases.flatMap((p) => [p.last, p.dots[0]]), how: '從句尾走到下一句開頭', keepAll: true, why: () => [runs ? `在 ${runs} 個空檔裡從你的句尾走向下一句的開頭` : '', inner ? `在 ${inner} 個長音下面動一動` : '', tail ? '你全部說完後，往下收一小段' : ''].filter(Boolean).join('；') }) : null; },
  chase: (x, k) => { const st = seat(x), late = k ? BEAT : 2 * BEAT; const used: Dot[] = []; const ls = x.phrases.map((p, i): Line => { const at = p.at + late, stop = (x.phrases[i + 1]?.at ?? x.to) + late - BEAT, ds = p.dots.filter((d) => at + d.t < Math.min(stop, x.to)), o = octaveTo(x, st.h, ds.length ? ds : p.dots), s = bestShift(x, ds, at, [0, -3, 4, 3, -4, 2, -2]); used.push(...ds); return { at, idea: make(at, ds.map((d) => ({ ...d, h: d.h + o + s }))), room: { keep: 1.7 } }; });
    return write(x, 'chase', k, ls, { name: k ? '緊追一拍' : '晚兩拍追上', from: used, how: '延遲模仿，和原句重疊', keepAll: true, why: (t) => `晚你 ${late / BEAT} 拍說同樣的節奏，和你重疊${t.bent.length ? `；${t.bent.length} 個音為了和弦讓位` : ''}` }); },
  contrast: (x, k) => { const st = seat(x, k ? 'above' : undefined), ds: Dot[] = [], H = 2 * BEAT; let slow = 0, moving = 0, run = 0; for (let t = Math.floor(x.from / H) * H; t < x.to; t += H) { const nb = busyIn(x, t, t + H), l = nearDot(x, t + H), z = nearDot(x, t), s = Math.sign(l.h - z.h) || 1; if (nb >= 2) { slow++; run = 0; const p = ds.at(-1); if (p && p.d >= H && p.t + p.d === t && p.d < BAR) p.d += H; else ds.push({ t, d: H, h: st.h - s * 2, v: 0.62 }); } else { moving++; const pat = k ? [0.5, 1.5] : [0.5, 1, 1.5], up = run % 2 ? -1 : 1, lift = [0, 0, 2, -1][run++ % 4]; pat.forEach((b, i) => ds.push({ t: t + b * BEAT, d: ((pat[i + 1] ?? 2) - b) * BEAT, h: st.h + lift + up * i - s, v: 0.74 })); } }
    return write(x, 'contrast', k, [{ ...dotsAt(x.from, ds), room: { against: x.lead.notes, motion: 'contrary' }, end: 'chord' }], { name: k ? '在上面反著走' : '你忙我慢', place: st, keepAll: true, why: () => `你音多的 ${slow} 個半小節這裡只放長音，你停下來的 ${moving} 個半小節換這裡動` }); },
  interlock: (x, k) => { const st = seat(x), ds: Dot[] = [], p = x.a.player, sp = 480, per = clamp(Math.round(mean(wantedDensity(x.a))), 2, 5); for (let t = Math.ceil(x.from / BAR) * BAR; t < x.to; t += BAR) { const free = [1, 3, 5, 7, 2, 4, 6, 0].filter((i) => !starts(x, t + i * sp)), pick = (k ? free.filter((i) => i % 2 === 1).concat(free.filter((i) => i % 2 === 0)) : free).slice(0, per).sort((a, b) => a - b); pick.forEach((i, j) => ds.push({ t: t + i * sp, d: sp, h: st.h + ([0, 2, 1, 3][j % 4] + [0, 1, 2, 0][Math.floor(t / BAR) % 4]) * (k ? -1 : 1), v: 0.68, ...(p.rhythm.hold < 0.8 ? { art: 'staccato' as const } : {}) })); }
    return write(x, 'interlock', k, [dotsAt(x.from, ds)], { name: k ? '反拍交錯' : '補進你的空位', keepAll: true, why: (t) => `${t.count} 個音全部落在你沒有起音的位置` }); },
  support: (x, k) => { const st = seat(x, 'below'), hits = x.dots.filter((d) => (weight(d.t) >= (k ? 3 : 2)) || d.d >= 1.5 * BEAT), ts = hits.map((d) => d.t).filter((t, i, a) => !i || t - a[i - 1] >= BEAT); if (!ts.length) return null; const ds = ts.map((t, i): Dot => { const c = pcsAt(x.g, t); return { t, d: Math.min((ts[i + 1] ?? x.to) - t, BAR), h: st.h + (i % 2 ? 1 : 0), v: 0.72, ...(c ? { only: i % 2 && !k ? c.slice(0, 3) : [c[0], c[2] ?? c[0]] } : {}) }; });
    return write(x, 'support', k, [{ ...dotsAt(x.from, ds), room: { keep: 0.5 } }], { name: k ? '只撐大拍' : '踩在你的重音上', place: st, from: hits, how: '同時落在重音上', why: (t) => `你的重音或長音一到，下面就放一個和弦的${k ? '根音或五音' : '底'}，共 ${t.count} 次` }); },
  challenge: (x, k) => { const st = seat(x, 'near'), used: Dot[] = []; const ls = x.phrases.map((p, i): Line => { const h = p.head.slice(0, 5), stop = x.phrases[i + 1]?.at ?? x.to, last = p.at + p.last.t, at = Math.min(Math.ceil((last + BEAT / 2) / BEAT) * BEAT, Math.max(last, p.at + p.len - BEAT)) + BEAT / 2, m = mirror(make(0, rebase(h))); used.push(...h); const ds = m.dots.map((d) => ({ ...d, h: Math.round(st.h + (d.h - m.dots[0].h) * 1.6 + (k ? 3 : 0)), v: 0.86, d: Math.min(d.d, BEAT) })).filter((d) => at + d.t < Math.max(stop, at + 2 * BEAT)); return { at, idea: make(at, ds), room: { harmony: x.a.magnet?.harmony ?? 'color', keep: 1.2 } }; });
    return write(x, 'challenge', k, ls, { name: k ? '從上面頂回去' : '搶一句話', from: used, how: '上下翻轉、拉寬、提早進來', keepAll: true, why: () => `你最後一個音還在響就進來，把你的開頭翻過來、音程拉寬，落在反拍上` }); },
  together: (x, k) => { const w = x.a.magnet?.place ?? (k ? 'above' : 'below'), d = w === 'above' ? 2 : -2, st = seat(x, w === 'above' ? 'above' : 'below'), six = Math.abs(st.h - x.mid) > 4 && rungOf(x.g.key, st.lo) > x.mid - 4 ? -5 : d, all = x.dots.length / Math.max(1, (x.to - x.from) / BAR) <= wantedDensity(x.a)[1] * 1.6; const src = all ? x.dots : x.dots.filter((q) => weight(q.t) >= 1 || q.d >= BEAT);
    return write(x, 'together', k, [{ ...dotsAt(x.from, src.map((q) => ({ ...q, h: q.h + six, v: q.v * 0.85 }))), room: { keep: 1.4, pull: 2, against: x.lead.notes, motion: 'similar', sweet: true } }], { name: k ? '在上面並肩' : '在下面並肩', keepAll: true, place: { ...st, lo: x.a.player.range[0], hi: x.a.player.range[1], side: st.side ?? (d > 0 ? 'above' : 'below') }, from: src, how: '同節奏的平行和聲', why: (t) => `和你同時起音 ${t.count} 次，其中 ${sweet(t.ns, x.lead.notes)} 次隔著三度或六度。這是平行和聲，不是兩條獨立的旋律` }); },
  trade: (x, k) => { const st = seat(x), ds: Line[] = []; let led = 0; const cell = rebase(x.phrases[0].head); pauses(x).forEach((q, i) => { const mine = i % 2 === (k ? 0 : 1), at = mine ? q.p.at : q.p.at + (q.p.at % BEAT ? BEAT - (q.p.at % BEAT) : 0); if (!mine) { ds.push({ at, idea: make(at, [{ t: 0, d: Math.min(BAR, q.p.len), h: st.h - 1, v: 0.5 }]) }); } if (mine || q.b - q.a >= 3 * BEAT) { led++; const s0 = mine && q.b - q.a < 3 * BEAT ? at : q.a, s = s0 + mod(q.p.at - s0, BEAT), L = Math.min(q.b, x.to) - s, l = Math.max(BEAT, Math.ceil((cell.at(-1)!.t + cell.at(-1)!.d) / BEAT) * BEAT), o = octaveTo(x, st.h, cell), out: Dot[] = []; for (let r = 0; r * l + BEAT <= L && r < 4; r++) cell.forEach((d) => { if (r * l + d.t < L - 200) out.push({ ...d, t: r * l + d.t, h: d.h + o + [0, 1, 3, 0][r], v: 0.84, d: Math.min(d.d, L - r * l - d.t) }); }); ds.push({ at: s, idea: make(s, out), end: 'chord', room: { keep: 1.2 } }); } });
    return led ? write(x, 'trade', k, ds, { name: k ? '我先帶頭' : '你先，然後我', from: x.phrases[0].head, how: '拿你的開頭發展成自己的句子', keepAll: true, why: () => `有 ${led} 個地方換這裡帶頭：聲音較大、音較多，用的是你的開頭；其他時候只留一個輕的長音` }) : null; },
  distance: (x, k) => { const st = seat(x, 'apart'), ds: Dot[] = []; for (let t = Math.ceil(x.from / BAR) * BAR, i = 0; t < x.to; t += BAR * (k ? 2 : 1), i++) { const s = [2, 3, 1, 2.5, 3.5, 0.5].map((b) => t + b * BEAT).find((q) => !starts(x, q)) ?? t; ds.push({ t: s, d: 1.5 * BEAT, h: st.h + [0, 2, -1, 1][i % 4], v: 0.5 }); }
    return write(x, 'distance', k, [dotsAt(x.from, ds)], { name: k ? '兩小節一個音' : '遠遠地亮一下', place: st, why: (t) => { const m = mean(t.ns.map((n) => n.p)) - mean(x.notes.map((n) => n.p)); return `平均離你 ${Math.abs(Math.round(m))} 個半音，在${m > 0 ? '上' : '下'}面，只出現 ${t.count} 次，都避開你的起音`; } }); },
  silence: (x, k) => (k ? null : takeOf(x.a, 'silence', 0, [], { name: '沉默', why: `這 ${Math.round((x.to - x.from) / BAR)} 小節不出聲，讓「${x.lead.name}」自己說`, silent: true })),
};
/** Two different voices for the asked relation. */
export function relations(a: Ask): Answers {
  const x = along(a); if (typeof x === 'string') return { takes: [], note: x }; const w = WAYS[a.relation ?? 'accompany'], out: Take[] = []; for (const k of [0, 1]) { const t = w(x, k); if (t && !out.some((q) => apart(q.notes, t.notes, a.ground) < 0.1)) out.push(t); }
  return { takes: out, ...(out.length ? {} : { note: '對方沒有留下空檔，這種關係在這裡做不出來' }) };
}
export const relate = (a: Ask): Take[] => relations(a).takes;
/** How many notes lie a third or sixth from the other line. */
export const sweet = (a: Note[], b: Note[]) => a.filter((n) => { const p = topAt(b, n.t); return p !== null && [3, 4, 8, 9].includes(mod(Math.abs(Math.round(p) - n.p))); }).length;
/** For reading a take: how far it lies from the followed voice. */
export const gapWords = (a: Note[], b: Note[]) => (a.length && b.length ? `${noteName(Math.round(mean(a.map((n) => n.p))))} 對 ${noteName(Math.round(mean(b.map((n) => n.p))))}` : '');
export { stretch };
