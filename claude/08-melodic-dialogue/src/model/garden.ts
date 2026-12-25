/**
 * The counterpoint garden (§08): twelve ways two lines can move together, and an honest look at any two lines. Counterpoint, parallel
 * harmony, countermelody and filling are kept apart, and the rules of one historic style are only checked when that style was chosen.
 */
import { BAR, BEAT, mod, noteName, scaleOver, sour, swing, tones, weight } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { ownLine } from './counter';
import { apart } from './listen';
import { make } from './motif';
import { clamp, end, flat, harmonyAt, mean, mono, pitchAt, takeOf, topAt, touch, type Dot } from './pen';
import { along, bed, bestShift, dotsAt, pauses, seat, sweet, turnsOf, write, WAYS, type Along, type Line } from './relate';
import type { Answers } from './reply';
import type { Ask, GardenDef, GardenId, StyleRule, Take } from './types';

export const GARDEN: GardenDef[] = [
  { id: 'similar', name: '同向進行', what: '一起往上、一起往下，但步伐大小不同', kind: 'counterpoint', note: '方向相同、距離一直在變，所以仍聽得出兩條線' },
  { id: 'contrary', name: '反向進行', what: '一個往上，另一個就往下', kind: 'counterpoint', note: '最容易聽出兩個聲部各走各的' },
  { id: 'oblique', name: '斜向進行', what: '一個動的時候，另一個停著', kind: 'counterpoint', note: '你動我停，你停我動，不搶同一個瞬間' },
  { id: 'parallel', name: '平行進行', what: '隔著固定的距離一起走', kind: 'harmony', note: '這是平行和聲：像同一條旋律變厚，不是兩條獨立的線' },
  { id: 'rhythm', name: '節奏互補', what: '兩個聲部輪流起音，合起來才完整', kind: 'counterpoint', note: '重點在時間，不在音程' },
  { id: 'register', name: '音域分離', what: '各住在相隔很遠的高度', kind: 'counterline', note: '距離拉開後，節奏相近也不容易混在一起' },
  { id: 'independent', name: '旋律獨立', what: '有自己的動機、句子和換氣', kind: 'counterline', note: '句頭和最高點都和主旋律錯開，單獨拿出來也像一條旋律' },
  { id: 'imitation', name: '模仿', what: '對方說完開頭，這裡馬上照著說', kind: 'counterpoint', note: '只模仿開頭，後面自由' },
  { id: 'delayed', name: '延遲模仿', what: '隔一段時間才把整句說回來', kind: 'counterpoint', note: '隔得越久，越像回想起來' },
  { id: 'canon', name: '卡農', what: '一個音不改，只晚一點進來', kind: 'counterpoint', note: '嚴格照抄；疊不起來時會直接說' },
  { id: 'sustained', name: '持續聲部', what: '一個音撐很久，讓別人在上面走', kind: 'filling', note: '這是填補與襯底，幾乎沒有旋律' },
  { id: 'contrast', name: '對比動機', what: '用性格相反的短句和對方並排', kind: 'counterline', note: '兩個動機輪廓、長短、觸感都不同' },
];

// ── canon ──
export interface CanonTry { delay: number; /** Steps of the key. */ steps: number; /** Share of strong notes on the chord; share of overlapping time that rubs. */ fits: number; rubs: number; ok: boolean; notes: Note[] }
/** Every delay and transposition, exactly copied: which ones really stack on this harmony. */
export function canons(x: Along): CanonTry[] {
  const g = x.g, k = g.key, out: CanonTry[] = [], n = x.n, [lo, hi] = x.a.player.range;
  for (const delay of [1, 2, 3, 4, 6, 8]) for (const steps of [0, n, -n, 2 - n, 2, -2, 3, -3, 4, -4]) {
    const ds = x.dots.map((d) => ({ ...d, t: d.t + delay * BEAT, h: d.h + steps })).filter((d) => d.t < x.to - BEAT / 4), notes = ds.map((d, i): Note => { const T = d.t, on = g.feel === 'straight' ? T : swingOf(x, T), off = Math.min(x.to, g.feel === 'straight' ? T + d.d : swingOf(x, T + d.d)); return { id: `c${i}`, t: on, d: Math.round((off - on) * 0.92), p: pitchAt(k, d.h), v: d.v * 0.85 }; });
    if (notes.length < Math.max(3, x.dots.length * 0.55) || notes.some((q) => q.p < lo || q.p > hi)) continue; let hard = 0, good = 0, over = 0, rub = 0;
    ds.forEach((d, i) => { const c = harmonyAt(g, notes[i].t + 1), pc = mod(notes[i].p); if (weight(d.t) >= 2 || d.d >= BEAT) { hard++; if (!c || tones(c).includes(pc)) good++; else if (sour(c, pc)) good--; } if (c && !scaleOver(k, c).includes(pc)) good -= 0.7;
      for (const o of x.notes) { const len = Math.min(end(o), end(notes[i])) - Math.max(o.t, notes[i].t); if (len < 120) continue; over += len; const iv = Math.abs(Math.round(o.p) - notes[i].p); if (iv === 0) rub += len * 0.35; else if ([1, 11].includes(mod(iv))) rub += len; else if (mod(iv) === 2 && len >= BEAT * 0.8 && iv < 12) rub += len * 0.6; else if (mod(iv) === 6 && len >= BEAT * 0.8) rub += len * 0.4; } });
    const fits = good / Math.max(1, hard), rubs = rub / Math.max(1, over); out.push({ delay, steps, fits: Math.round(fits * 100) / 100, rubs: Math.round(rubs * 100) / 100, ok: fits >= 0.72 && rubs <= 0.14 && over > BEAT * 2, notes });
  }
  return out.sort((a, b) => Number(b.ok) - Number(a.ok) || b.fits - b.rubs * 1.6 - (a.fits - a.rubs * 1.6));
}
const swingOf = (x: Along, t: number) => swing(t, x.g.feel);
const stepWord = (s: number, n: number) => (s === 0 ? '同樣的高度' : s % n === 0 ? `${s > 0 ? '高' : '低'}八度` : `${s > 0 ? '高' : '低'}${['', '二', '三', '四', '五', '六', '七'][Math.abs(s) % n]}度`);

const cover = (x: Along, every: 'all' | 'strong') => (every === 'all' ? x.dots : x.dots.filter((d) => weight(d.t) >= 2 || d.d >= 1.5 * BEAT));
const holdOn = (ds: Dot[], to: number): Dot[] => ds.map((d, i) => ({ ...d, d: Math.min((ds[i + 1]?.t ?? to) - d.t, BAR) }));
/** Percent of the moments where both move that go the same way. */
const together = (x: Along, ns: Note[]) => { const c = check(x.lead.notes, ns, 'open', x.g), same = c.similar + c.parallel; return same + c.contrary ? Math.round((same / (same + c.contrary)) * 100) : 0; };
const strict = (x: Along) => x.a.rule === 'species';
type Way = (x: Along, k: number) => Take | null;
const GROW: Record<GardenId, Way> = {
  similar: (x, k) => { const st = seat(x, k ? 'above' : 'below'), src = cover(x, k ? 'strong' : 'all').filter((d) => k || weight(d.t) >= 1 || d.d >= BEAT), m = x.mid; return write(x, 'similar', k, [{ ...dotsAt(x.from, holdOn(src.map((d) => ({ ...d, h: st.h + Math.round((d.h - m) * (k ? 1.4 : 0.6)), v: 0.68 })), x.to)), room: { against: x.lead.notes, motion: 'similar', strict: strict(x), keep: 0.7 }, end: 'chord' }], { name: k ? '在上面跨大步' : '在下面走小步', keepAll: true, place: st, from: src, how: '同方向，不同步伐', why: (t) => `你上這裡也上，你下這裡也下，但步伐${k ? '比較大' : '比較小'}。兩個聲部同時移動時，${together(x, t.ns)}% 同方向` }); },
  contrary: (x, k) => { const st = seat(x, k ? 'above' : 'below'), src = cover(x, k ? 'strong' : 'all').filter((d) => k || weight(d.t) >= 1 || d.d >= BEAT); return write(x, 'contrary', k, [{ ...dotsAt(x.from, holdOn(src.map((d) => ({ ...d, h: st.h - Math.round((d.h - x.mid) * 0.8), v: 0.68 })), x.to)), room: { against: x.lead.notes, motion: 'contrary', strict: strict(x), keep: 0.5 }, end: 'chord' }], { name: k ? '在上面照鏡子' : '在下面照鏡子', keepAll: true, place: st, from: src, how: '上下相反', why: (t) => `你往上這裡就往下。兩個聲部同時移動時，${100 - together(x, t.ns)}% 反方向` }); },
  oblique: (x, k) => { const st = seat(x, k ? 'above' : 'below'), ds: Dot[] = []; let h = st.h; const H = 2 * BEAT; for (let t = Math.floor(x.from / H) * H; t < x.to; t += H) { const move = x.dots.filter((d) => d.t >= t - 40 && d.t < t + H - 40).length >= 2, l = ds.at(-1), c = harmonyAt(x.g, swingOf(x, t) + 1), still = !!l && !!c && l.t + l.d === t && c.start < swingOf(x, t) - 10; if (move) { if (still && l!.d < 2 * BAR) l!.d += H; else ds.push({ t, d: H, h, v: 0.55 }); } else { const s = Math.floor(t / BAR) % 2 ? -1 : 1; [1, 2, 3].forEach((q, i) => ds.push({ t: t + 480 * q, d: 480, h: h + s * i, v: 0.68 })); h = clamp(h + s, st.h - 2, st.h + 2); } }
    return write(x, 'oblique', k, [{ ...dotsAt(x.from, ds), room: { keep: 0.7 }, end: 'chord' }], { name: k ? '高處停著等' : '你動我停', keepAll: true, place: st, why: (t) => `你走動時這裡停在長音上，你停下來時才換這裡動。斜向進行佔 ${check(x.lead.notes, t.ns, 'open', x.g).oblique}%` }); },
  parallel: (x, k) => { const d = [-2, -5, 2][k] ?? -2, w = d > 0 ? 'above' : 'below', st = seat(x, w); return write(x, 'parallel', k, [{ ...dotsAt(x.from, x.dots.map((q) => ({ ...q, h: q.h + d, v: q.v * 0.85 }))), room: { keep: 1.6, pull: 2.4, against: x.lead.notes, motion: 'similar', sweet: true } }], { name: ['低三度', '低六度', '高三度'][k], keepAll: true, place: { ...st, side: w, lo: x.a.player.range[0], hi: x.a.player.range[1] }, from: x.dots, how: `平行${Math.abs(d) === 2 ? '三' : '六'}度`, why: (t) => `每個音都跟著你，${t.count} 個音裡有 ${sweet(t.ns, x.lead.notes)} 個隔著三度或六度${t.bent.length ? '，其餘為了和弦換了距離' : ''}。這是把一條旋律變厚` }); },
  rhythm: (x, k) => { const t = WAYS.interlock(x, k); return t && { ...t, id: t.id.replace('interlock', 'rhythm'), notes: t.notes.map((n) => ({ ...n, id: n.id.replace('interlock', 'rhythm') })), name: k ? '反拍接力' : '補滿格子' }; },
  register: (x, k) => { const st0 = seat(x, 'apart'), up = k === 0, h = up ? x.mid + 9 : x.mid - 9, st = { ...st0, h, side: up ? ('above' as const) : ('below' as const), lo: x.a.player.range[0], hi: x.a.player.range[1] }, ds: Dot[] = []; let i = 0; for (let t = Math.floor(x.from / BAR) * BAR; t < x.to; t += BAR) { const cell = up ? [0.5, 2, 3] : [0, 2.5]; cell.forEach((b, j) => ds.push({ t: t + b * BEAT, d: ((cell[j + 1] ?? 4) - b) * BEAT, h: h + [0, 1, 2, 1, 3, 2, 1, 0, -1][i++ % 9], v: 0.6 })); }
    const pmid = mean([x.a.player.range[0], x.a.player.range[1]]); if (Math.abs(pitchAt(x.g.key, h) - pmid) > (x.a.player.range[1] - x.a.player.range[0]) / 2 + 2) return null; return write(x, 'register', k, [{ ...dotsAt(x.from, ds), room: { keep: 1 }, end: 'chord' }], { name: up ? '住在高處' : '住在低處', keepAll: true, place: st, why: (t) => `平均比你${up ? '高' : '低'} ${Math.abs(Math.round(mean(t.ns.map((n) => n.p)) - mean(x.notes.map((n) => n.p))))} 個半音，有自己的走法` }); },
  independent: ownLine,
  imitation: (x, k) => { const used: Dot[] = [], ls: Line[] = [], st = seat(x); x.phrases.forEach((p, i) => { const h = p.head.slice(0, 4), len = Math.max(BEAT, Math.ceil((h.at(-1)!.t + Math.min(h.at(-1)!.d, BEAT)) / BEAT) * BEAT), at = p.at + len, nx = (x.phrases[i + 1]?.at ?? x.to), o = Math.round((st.h - mean(h.map((d) => d.h))) / x.n) * x.n, s = bestShift(x, h, at, k ? [-4, 3, -3, 4] : [0, 4, -3]); used.push(...h); const ds: Dot[] = h.map((d) => ({ ...d, h: d.h + o + s, v: 0.76 })), e = len, room = nx - at; if (room >= e + 2 * BEAT) { const z = ds.at(-1)!; for (let q = 0, t = Math.ceil((at + e) / (2 * BEAT)) * 2 * BEAT - at; t + 2 * BEAT <= Math.min(room, e + BAR) && q < 2; q++, t += 2 * BEAT) ds.push({ t, d: 2 * BEAT, h: z.h - 1 - q, v: 0.6 }); } ls.push({ at, idea: make(at, ds.filter((d) => d.t < room)), room: { keep: 1.6 } }); });
    return write(x, 'imitation', k, ls, { name: k ? '隔四五度接話' : '馬上照說', keepAll: true, from: used, how: '緊接著模仿開頭', why: (t) => `你一說完開頭，這裡就照著說，之後改成長音讓路${t.bent.length ? `；${t.bent.length} 個音為了和弦讓位` : ''}` }); },
  delayed: (x, k) => { const w = k ? 4 : 1, used: Dot[] = [], ls = pauses(x).flatMap((q): Line[] => { const at0 = q.a + w * BEAT, at = at0 + mod(q.p.at - at0, BEAT * 2), ds = q.p.dots.filter((d) => at + d.t < x.to), st = seat(x), o = Math.round((st.h - mean(q.p.dots.map((d) => d.h))) / x.n) * x.n; if (ds.length < 2) return []; const s = bestShift(x, ds, at, k ? [2, -2, 1, -1, 3] : [0, 0, 2, -3]); used.push(...ds); return [{ at, idea: make(at, ds.map((d) => ({ ...d, h: d.h + o + s, v: 0.66 }))), room: { keep: 1.6 } }]; }); if (!ls.length) return null;
    return write(x, 'delayed', k, ls, { name: k ? '過很久才想起來' : '等一下再說回來', keepAll: true, from: used, how: '整句延遲模仿', why: (t) => `每句說完後至少再等 ${w} 拍，才把整句說回來${t.bent.length ? `，${t.bent.length} 個音依新的和弦調整` : ''}` }); },
  canon: (x, k) => { const all = canons(x), good = all.filter((c, i, a) => c.ok && a.findIndex((d) => d.ok && d.delay === c.delay) === i), c = good[k]; if (!c) { if (k) return null; const b = all[0]; return takeOf(x.a, 'canon', 0, [], { name: '這段疊不起來', silent: true, why: b ? `試了 ${all.length} 種晚幾拍、移幾度的組合，最接近的是晚 ${b.delay} 拍、${stepWord(b.steps, x.n)}，但重要位置只有 ${Math.round(Math.max(0, b.fits) * 100)}% 合和弦，${Math.round(b.rubs * 100)}% 的重疊時間會打架。可以改用「延遲模仿」，讓音為和弦讓位` : '這一段太短，或超出這位樂手的音域，沒辦法照抄一遍' }); }
    return takeOf(x.a, 'canon', k, touch(c.notes, { ...x.a.player, art: {}, rhythm: { ...x.a.player.rhythm, lean: 0, hold: 0.9 } }, x.g, x.a.range, x.a.seed), { name: `晚 ${c.delay} 拍的卡農`, why: `一個音都沒改，只晚 ${c.delay} 拍、${stepWord(c.steps, x.n)}進來；重要位置 ${Math.round(c.fits * 100)}% 合和弦`, from: { voice: x.lead.id, notes: x.dots.slice(0, c.notes.length).flatMap((d) => d.src ?? []), how: `嚴格卡農，晚 ${c.delay} 拍` } }); },
  sustained: (x, k) => { const st = seat(x, k ? 'above' : 'below'), g = x.g, ks = [g.key.root, mod(g.key.root + 7)], len = x.to - x.from; const pc = ks.map((q) => ({ q, bad: turnsOf(x).filter((t) => { const c = harmonyAt(g, t + 1); return c && sour(c, q); }).length })).sort((a, b) => a.bad - b.bad)[0].q, unit = k ? 2 * BAR : Math.min(len, 4 * BAR);
    if (!k) { const ds: Dot[] = []; for (let t = x.from; t < x.to; t += unit) ds.push({ t, d: Math.min(unit, x.to - t), h: st.h, v: 0.5, only: [pc], free: true }); return write(x, 'sustained', k, [{ ...dotsAt(x.from, ds), room: { keep: 0.2, pull: 1 } }], { name: '一個音撐到底', keepAll: true, place: st, why: (t) => `停在 ${noteName(t.ns[0].p)} 不動，和弦換了也不走，讓上面的音自己產生變化` }); }
    return write(x, 'sustained', k, [{ ...dotsAt(x.from, bed(x, 0, 2 * BAR, st, false)), room: { keep: 0.5 } }], { name: '換和弦才動', keepAll: true, place: st, why: (t) => `一直有聲音，但只在和弦換掉、原本的音不合時才移動，共 ${t.count} 個長音` }); },
  contrast: (x, k) => { const st = seat(x), long = mean(x.dots.map((d) => d.d)) >= 0.9 * BEAT, w = long ? (k ? [0.5, 1, 2.5, 3] : [0, 0.5, 1.5, 2]) : k ? [0, 3] : [0, 2], leaps = k ? [0, 4, 2, 5] : [0, 3, -1, 2], ds: Dot[] = []; for (let t = Math.floor(x.from / BAR) * BAR, i = 0; t < x.to; t += BAR, i++) w.forEach((b, j) => { if (long && i % 2 && j > 1) return; ds.push({ t: t + b * BEAT, d: Math.min(((w[j + 1] ?? 4) - b) * BEAT, long ? 480 : BAR), h: st.h + (long ? leaps[j] : [0, 2, 1, -1][(i * w.length + j) % 4] * 2), v: 0.72, ...(long ? { art: 'staccato' as const } : { art: 'legato' as const }) }); });
    return write(x, 'contrast2', k, [{ ...dotsAt(x.from, ds), room: { keep: 1.1, against: x.lead.notes, motion: 'contrary' }, end: 'chord' }], { name: long ? (k ? '反拍的短句' : '短促的小步') : k ? '一長一短地唱' : '寬而慢', keepAll: true, why: (t) => (long ? `你的音平均 ${beat1(mean(x.dots.map((d) => d.d)))} 拍，這裡用短促、會跳的動機` : `你的音平均只有 ${beat1(mean(x.dots.map((d) => d.d)))} 拍，這裡用 ${beat1(mean(t.ns.map((n) => n.d)))} 拍的寬音程長音`) }); },
};
const beat1 = (t: number) => Math.round((t / BEAT) * 10) / 10;
export function growths(a: Ask): Answers {
  const x = along(a); if (typeof x === 'string') return { takes: [], note: x }; const out: Take[] = []; for (const k of [0, 1, 2]) { if (k === 2 && a.garden !== 'parallel' && a.garden !== 'canon') break; const t = GROW[a.garden ?? 'contrary'](x, k); if (t?.silent) return { takes: [], note: `${t.name}：${t.why}` }; if (t && !out.some((q) => apart(q.notes, t.notes, a.ground) < 0.08)) out.push(t); }
  return { takes: out, ...(out.length ? {} : { note: '這位樂手的音域或這一段的長度，做不出這種關係' }) };
}
export const grow = (a: Ask): Take[] => growths(a).takes;

// ── reading two lines ──
export interface Tip { text: string; /** Where (tick). */ at?: number }
export interface Check { /** Percent of the moments when at least one voice moves while both sound; the four add up to 100. */ similar: number; contrary: number; oblique: number; parallel: number; /** Percent of all onsets that belong to only one voice. */ complement: number; /** Mean distance in semitones, and how often B crosses to the other side of A. */ distance: number; crossings: number; intervals: Array<{ name: string; share: number }>; tips: Tip[]; sure: string }
const IV = ['同音或八度', '小二度', '大二度', '小三度', '大三度', '四度', '增四度', '五度', '小六度', '大六度', '小七度', '大七度'];
export function check(a: Note[], b: Note[], rule: StyleRule, g?: Ground): Check {
  const A = mono(a), B = mono(b), feel = g?.feel ?? 'straight', near = (ns: Note[], t: number) => ns.some((n) => Math.abs(n.t - t) < 60), on = [...new Set([...A, ...B].map((n) => n.t))].sort((p, q) => p - q).filter((t, i, z) => !i || t - z[i - 1] >= 60);
  const at = on.map((t) => ({ t, a: topAt(A, t + 40), b: topAt(B, t + 40) })), n = { similar: 0, contrary: 0, oblique: 0, parallel: 0 }; let all = 0, cross = 0; const hist = new Map<string, number>(), tips: Tip[] = [], gaps: number[] = []; let side = 0;
  at.forEach((q, i) => {
    if (q.a === null || q.b === null) return; const iv = Math.abs(Math.round(q.a - q.b)), name = IV[mod(iv)]; hist.set(name, (hist.get(name) ?? 0) + 1); gaps.push(iv); const s = Math.sign(q.b - q.a); if (s && side && s !== side) cross++; if (s) side = s;
    const strong = weight(flat(q.t, feel)) >= 2; if (rule === 'species' && strong && [1, 2, 6, 10, 11].includes(mod(iv))) tips.push({ at: q.t, text: `這個風格的重拍喜歡協和音程，這裡是${name}` });
    const p = at[i - 1]; if (!p || p.a === null || p.b === null) return; const da = Math.sign(q.a - p.a), db = Math.sign(q.b - p.b); if (!da && !db) return; all++;
    if (!da || !db) n.oblique++; else if (da !== db) n.contrary++; else { const pv = Math.abs(Math.round(p.a - p.b)); if (Math.abs(pv - iv) <= 1) n.parallel++; else n.similar++; if (rule === 'species' && [0, 7].includes(mod(iv)) && mod(iv) === mod(pv)) tips.push({ at: q.t, text: `平行${mod(iv) ? '五' : '八'}度：這個風格會避開，因為兩條線會聽成一條` }); }
  });
  const pct = (v: number) => Math.round((v / Math.max(1, all)) * 100), shared = on.filter((t) => near(A, t) && near(B, t)).length, complement = Math.round(((on.length - shared) / Math.max(1, on.length)) * 100), distance = Math.round(mean(gaps) * 10) / 10, par = pct(n.parallel), total = Math.max(1, [...hist.values()].reduce((p, q) => p + q, 0));
  const held = A.flatMap((x) => B.filter((y) => Math.min(end(x), end(y)) - Math.max(x.t, y.t) >= 0.7 * BEAT && Math.abs(Math.round(x.p - y.p)) === 1).map((y) => Math.max(x.t, y.t)));
  if (par >= 60) tips.push({ text: `有 ${par}% 是平行移動：比較像一條旋律變厚，想聽出兩條線可以讓其中一個停下來或反著走` }); if (gaps.length > 3 && complement < 25) tips.push({ text: '兩個聲部幾乎同時起音，想聽出對話可以把其中一個晚一點放' }); if (gaps.length > 3 && distance < 3.5) tips.push({ text: '兩個聲部貼得很近，音色相似時不容易分辨' });
  if (cross > 2 && rule !== 'open') tips.push({ text: `兩條線互相穿過 ${cross} 次，音色不同時比較聽得清楚` }); if (rule === 'pop') held.slice(0, 3).forEach((t) => tips.push({ at: t, text: '半音摩擦拖得比較長，如果不是故意的可以縮短' })); if (rule === 'jazz') held.slice(0, 3).forEach((t) => tips.push({ at: t, text: '半音摩擦停了一陣子，低八度或拉開距離會更像和弦的顏色' }));
  if (rule === 'species') { B.slice(1).forEach((y, i) => { const l = Math.abs(y.p - B[i].p); if (l > 9 && l !== 12) tips.push({ at: y.t, text: '這個風格的旋律很少跳這麼遠' }); }); const f = at.find((q) => q.a !== null && q.b !== null), z = at.filter((q) => q.a !== null && q.b !== null).at(-1); for (const q of [f, z]) if (q && ![0, 7, 3, 4].includes(mod(Math.round(Math.abs(q.a! - q.b!))))) tips.push({ at: q.t, text: '這個風格習慣從穩定的音程開始，也停在穩定的音程' }); }
  return { similar: pct(n.similar), contrary: pct(n.contrary), oblique: all ? 100 - pct(n.similar) - pct(n.contrary) - par : 0, parallel: par, complement, distance, crossings: cross, intervals: [...hist].map(([name, v]) => ({ name, share: Math.round((v / total) * 100) })).sort((p, q) => q.share - p.share), tips, sure: all < 4 ? '兩個聲部很少同時移動，這些比例只供參考' : `依 ${all} 次移動計算` };
}
