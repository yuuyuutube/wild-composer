/**
 * The other seats of the band (§16). Everyone listens first: where the melody is busy they step back, where it stops they fill.
 * Chords move with voice leading, drums start from the shared grooves, bass comes from BASS WEAVER's players. Pure and seeded.
 */
import { grooveHits, sortNotes } from '@kit/ground';
import { GROOVES, type DrumVoice } from '@core/domain/grooves';
import { makeRng } from '@core/domain/rng';
import { BAR, BEAT, mod, scaleOver, sour, swing, tones, type Chord } from '@kit/theory';
import type { Seat } from '@kit/profile';
import type { Art, Ground, Hit, Note } from '@kit/types';
import { BASSISTS, bassistById, perform } from '@bass/model/players';
import type { Ask as BassAsk } from '@bass/model/types';
import { fromTimbre } from '@kit/instrument';
import { leadOf, saidOf } from './listen';
import { make, rebase, stretch } from './motif';
import { cannot, clamp, end, harmonyAt, isHeld, mean, othersOf, rungOf, settle, sum, takeOf, touch, voiceOf } from './pen';
import { reactAs } from './players';
import { relations } from './relate';
import { solos } from './orders';
import type { Ask, Magnet, Profile, Range, Take, Voice } from './types';

export const SEATS: Array<{ id: Seat; name: string; what: string }> = [
  { id: 'melody', name: '主旋律', what: '帶頭說話' }, { id: 'answer', name: '回答', what: '聽完一句再開口' }, { id: 'keys', name: '鍵盤', what: '用和弦托著，旋律停下來才補一點' }, { id: 'guitar', name: '吉他', what: '分解和弦或刷奏，負責中間的律動' },
  { id: 'bass', name: '低音', what: '站穩最低的地方，和大鼓一起走' }, { id: 'drums', name: '鼓', what: '決定步伐，句子之間過門' }, { id: 'extra', name: '實驗樂器', what: '少少幾個音，放在別人沒用到的高度' },
];
/** What the band knows when a seat is asked. `who` is the seat's voice id; without one the seat is written as if it were new. */
export interface Jam { ground: Ground; voices: Voice[]; range: Range; seed: number; who?: string; /** Drums playing now (ground.drums when absent). */ drums?: Hit[]; magnet?: Magnet; lead?: string }
export interface Proposal { takes: Take[]; note?: string }

/** Per half bar: how many notes the front voice starts, and whether it is silent. */
interface Half { a: number; b: number; busy: number; rest: boolean }
function halves(lead: Note[], r: Range, feel: Ground['feel']): Half[] { const out: Half[] = []; for (let t = Math.floor(r.a / (2 * BEAT)) * 2 * BEAT; t < r.b; t += 2 * BEAT) { const a = swing(t, feel), b = a + 2 * BEAT, on = lead.filter((n) => n.t >= a - 20 && n.t < b - 20), s = sum(lead.map((n) => Math.max(0, Math.min(b, end(n)) - Math.max(a, n.t)))); out.push({ a, b, busy: on.length, rest: s < BEAT * 0.5 }); } return out; }
function seatVoice(j: Jam, seat: Seat, p: Profile): { ask: Ask; made: boolean } {
  const role = seat === 'bass' ? 'bass' : seat === 'keys' || seat === 'guitar' ? 'harmony' : seat === 'melody' ? 'melody' : seat === 'extra' ? 'pad' : 'answer', had = j.voices.find((v) => v.id === (j.who ?? seat)), id = j.who ?? seat;
  const v: Voice = had ?? { id, name: SEATS.find((s) => s.id === seat)!.name, role, inst: fromTimbre('amber')!, notes: [], gain: 0.7, pan: 0, player: p.id, lock: false, held: [], muted: false, solo: false };
  const lead = j.lead ? { voice: j.lead, range: { ...j.range } } : undefined; return { made: !had, ask: { ground: j.ground, voices: had ? j.voices : [...j.voices, v], who: id, range: j.range, player: p, seed: j.seed, magnet: j.magnet, ...(lead ? { to: lead } : {}) } };
}
const front = (a: Ask): Note[] => { const l = leadOf(a); return l ? l.notes : []; };
const plays = (n: number) => (n ? `你忙的時候半小節最多一下，你停下來的 ${n} 個半小節才多彈` : '你一直在說話，所以半小節最多一下');

// ── chords under the hands ──
/** Colours and guide tones first, the root only when nobody else plays it. */
function grip(c: Chord, k: Ground['key'], size: number, rootless: boolean, colour: number): number[] {
  const ts = tones(c), third = ts.find((x) => [3, 4].includes(mod(x - c.root))) ?? ts.find((x) => [2, 5].includes(mod(x - c.root))), sev = ts.find((x) => [10, 11, 9].includes(mod(x - c.root)) && x !== third), fifth = ts.find((x) => [6, 7, 8].includes(mod(x - c.root))), nine = mod(c.root + 2), add = colour > 0.45 && scaleOver(k, c).includes(nine) && !sour(c, nine) ? nine : undefined;
  const order = [third, sev, ...(rootless ? [fifth, add, c.root] : [c.root, fifth, add]), ...ts].filter((x): x is number => x !== undefined); return [...new Set(order)].slice(0, size);
}
/** The closest placing of these tones to the last hand: small moves, no semitone rubs, top voice under the melody. */
export function lead4(pcs: number[], last: number[] | null, lo: number, hi: number, top: number | null): number[] {
  let sets: number[][] = [[]]; for (const pc of pcs) sets = sets.flatMap((s) => { const out: number[][] = []; for (let p = lo; p <= hi; p++) if (mod(p) === pc && !s.includes(p)) out.push([...s, p]); return out; });
  const mid = (lo + hi) / 2, cost = (s: number[]) => { const v = [...s].sort((a, b) => a - b), span = v.at(-1)! - v[0]; let c = span > 16 ? (span - 16) * 2 : 0; for (let i = 1; i < v.length; i++) { const d = v[i] - v[i - 1]; if (d === 1) c += 5; if (d < 3 && v[i] < 52) c += 4; if (d > 9) c += 2; }
    c += Math.abs(mean(v) - mid) * (last ? 0.35 : 1.2); if (last) { const l = last; c += sum(v.map((p) => Math.min(...l.map((q) => Math.abs(q - p))))) + sum(l.map((q) => Math.min(...v.map((p) => Math.abs(q - p))))) * 0.6; } if (top !== null) { if (v.at(-1)! >= top) c += 6 + (v.at(-1)! - top); if (v.some((p) => Math.abs(p - top) === 1)) c += 6; } return c; };
  let best = sets[0] ?? [], bc = Infinity; for (const s of sets) if (s.length === pcs.length) { const c = cost(s); if (c < bc) { bc = c; best = s; } } return [...best].sort((a, b) => a - b);
}
type Blow = { t: number; d: number; v: number; art?: Art; spread?: number; up?: boolean };
/** Blows → notes: chords fetched where they sound, a hand that moves as little as possible. */
function hands(a: Ask, blows: Blow[], o: { size: (t: number) => number; colour: number; lo: number; hi: number; arp?: boolean }): Note[] {
  const g = a.ground, low = a.voices.some((v) => v.role === 'bass' && !v.muted && v.notes.length) || !!g.bass, tops = front(a); let last: number[] | null = null; const memo = new Map<string, number[]>(), out: Note[] = []; 
  for (const b of blows.sort((x, y) => x.t - y.t)) { const c = harmonyAt(g, b.t + 30); if (!c) continue; const key = `${c.start}-${o.size(b.t)}`; let hand = memo.get(key); if (!hand) { const over = tops.filter((n) => n.t < c.start + c.dur && end(n) > c.start).map((n) => Math.round(n.p)), top = over.length ? Math.min(...over) : null; hand = lead4(grip(c, g.key, o.size(b.t), low, o.colour), last, o.lo, o.hi, top !== null && top > o.lo + 5 ? top : null); memo.set(key, hand); last = hand; }
    const stop = Math.min(b.t + b.d, c.start + c.dur, a.range.b), ps = b.up ? [...hand].reverse() : hand; ps.forEach((p, i) => { const t = b.t + Math.round(i * (b.spread ?? 0)); if (stop - t > 100) out.push({ id: '', t, d: stop - t, p, v: clamp(b.v * (p === hand!.at(-1) ? 1 : 0.88), 0.05, 1), ...(b.art ? { art: b.art } : {}) }); }); }
  // the same key can only be pressed once at a time
  const s = sortNotes(out); return s.map((n) => { const next = s.find((m) => m.p === n.p && m.t > n.t); return next && end(n) > next.t ? { ...n, d: Math.max(80, next.t - n.t) } : n; }).filter((n, i, all) => all.findIndex((m) => m.t === n.t && m.p === n.p) === i);
}
const loudness = (p: Profile, x: number) => clamp(p.dyn.lo + (p.dyn.hi - p.dyn.lo) * x, 0.05, 1);
function wordsAt(p: Profile, g: Ground, bar: number, k: number, rng: { next(): number }, last: { w: number[] }) { const ws = p.rhythm.words; if (rng.next() > p.rhythm.repeat || !last.w.length) last.w = ws[Math.floor(rng.next() * ws.length + k) % ws.length]; return (g.feel === 'swing' ? [...new Set(last.w.map((x) => Math.round(x * 2) / 2))] : last.w).map((x) => swing(bar + x * BEAT, g.feel)); }

function keys(a: Ask, n: number): Take[] {
  const g = a.ground, r = a.range, p = a.player, ld = front(a), hs = halves(ld, r, g.feel), rests = hs.filter((h) => h.rest).length, out: Take[] = []; const lo = clamp(Math.min(p.home[0], 57) - 5, 45, 60), hi = clamp(Math.max(lo + 19, Math.min(p.home[1], 76)), lo + 16, 79);
  const styles: Array<{ name: string; blows: () => Blow[]; why: string; size: number }> = [
    { name: '用長和弦托著', size: p.density[1] > 5 ? 4 : 3, why: `和弦換的時候才換手，每次盡量只動一點`, blows: () => g.chords.filter((c) => c.start < r.b && c.start + c.dur > r.a).map((c) => ({ t: Math.max(c.start, r.a), d: Math.min(c.start + c.dur, r.b) - Math.max(c.start, r.a) - 40, v: loudness(p, 0.35) })) },
    { name: '有自己的節奏型', size: 3, why: `${p.rhythm.hold < 0.6 ? '用自己的節奏短短地點' : '照自己的節奏換和弦，每一下都留著'}，${plays(rests)}`, blows: () => { const rng = makeRng((a.seed * 31 + p.seed) >>> 0), last = { w: [] as number[] }, bs: Blow[] = []; for (let b = Math.floor(r.a / BAR) * BAR, k = 0; b < r.b; b += BAR, k++) { const w = wordsAt(p, g, b, k, rng, last); w.forEach((t, i) => { const h = hs.find((x) => t >= x.a - 5 && t < x.b - 5); if (t < r.a || t >= r.b - 200) return; const firstIn = !w.some((q) => q < t && q >= (h?.a ?? 0) - 5); if (h && !h.rest && !firstIn && h.busy >= 2) return; bs.push({ t, d: Math.max(200, ((w[i + 1] ?? b + BAR) - t) * clamp(p.rhythm.hold, 0.3, 0.95)), v: loudness(p, h?.rest ? 0.6 : 0.3), ...(p.rhythm.hold < 0.6 ? { art: 'staccato' as const } : {}) }); }); } return bs; } },
    { name: '你停我才彈', size: 3, why: rests ? `你說話時完全不出聲，${rests} 個安靜的半小節才放和弦` : '', blows: () => hs.filter((h) => h.rest && h.a >= r.a - 5).flatMap((h) => [{ t: Math.max(r.a, h.a), d: BEAT * 1.4, v: loudness(p, 0.55) }, ...(p.density[1] >= 4 ? [{ t: h.a + swing(1.5 * BEAT, g.feel), d: BEAT * 0.45, v: loudness(p, 0.4), art: 'staccato' as const }] : [])]) },
    { name: '一個一個放下來', size: 4, why: '同一個和弦由下往上輪流出現，像慢慢打開', blows: () => [] },
  ];
  const lean = p.silence > 0.55 ? [2, 0, 1, 3] : mean(p.density) >= 5 ? [1, 0, 3, 2] : p.rhythm.hold > 0.9 ? [0, 3, 1, 2] : [1, 2, 0, 3];
  for (const k of lean) { if (out.length >= n) break; const s = styles[k]; const ns = k === 3 ? arpeggio(a, lo, hi, 4, 1) : hands(a, s.blows(), { size: () => s.size, colour: p.harmony.color, lo, hi }); if (!ns.length || !s.why) continue; out.push(takeOf(a, `keys-${k}`, out.length, lay(ns, p), { name: s.name, why: s.why })); }
  return out;
}
/** Later hands lean evenly, like their single notes do. */
const lay = (ns: Note[], p: Profile) => ns.map((n) => ({ ...n, t: Math.max(0, n.t + p.rhythm.lean) }));
function arpeggio(a: Ask, lo: number, hi: number, size: number, step: number): Note[] {
  const g = a.ground, r = a.range, p = a.player, hs = halves(front(a), r, g.feel), out: Note[] = [], order = p.line.leap > 0.55 ? [0, 2, 1, 3, 2, 1] : [0, 1, 2, 3, 2, 1]; let last: number[] | null = null; const low = a.voices.some((v) => v.role === 'bass' && v.notes.length) || !!g.bass, ld = front(a);
  for (const c of g.chords) { const A = Math.max(c.start, r.a), B = Math.min(c.start + c.dur, r.b); if (B - A < BEAT / 2) continue; const over = ld.filter((x) => x.t < B && end(x) > A).map((x) => Math.round(x.p)), top = over.length ? Math.min(...over) : null; const hand = lead4(grip(c, g.key, size, low, p.harmony.color), last, lo, hi, top !== null && top > lo + 5 ? top : null); last = hand; let k = 0;
    for (let t = Math.ceil(A / (step * BEAT)) * step * BEAT; t < B - 100; t += step * BEAT, k++) { const s = swing(t, g.feel), h = hs.find((x) => s >= x.a - 5 && s < x.b - 5); if (h && !h.rest && h.busy >= 3 && k % 2) continue; const q = hand[order[k % order.length] % hand.length]; out.push({ id: '', t: Math.round(s), d: Math.round(Math.min(B - s, Math.max(step * 2 * BEAT, 1.5 * BEAT))), p: q, v: loudness(p, h?.rest ? 0.5 : 0.32) * (k % 4 ? 0.9 : 1) }); } }
  return sortNotes(out).map((n, i, all) => { const next = all.find((m, j) => j > i && m.p === n.p); return next && end(n) > next.t ? { ...n, d: Math.max(80, next.t - n.t) } : n; });
}
function guitar(a: Ask, n: number): Take[] {
  const g = a.ground, r = a.range, p = a.player, rng = makeRng((a.seed * 17 + p.seed) >>> 0), hs = halves(front(a), r, g.feel), rests = hs.filter((h) => h.rest).length, lo = 47, hi = 71, out: Take[] = [];
  const strum = (): Note[] => { const last = { w: [] as number[] }, bs: Blow[] = []; for (let b = Math.floor(r.a / BAR) * BAR, k = 0; b < r.b; b += BAR, k++) { const w = wordsAt(p, g, b, k, rng, last); w.forEach((t, i) => { if (t < r.a || t >= r.b - 200) return; const h = hs.find((x) => t >= x.a - 5 && t < x.b - 5), off = mod(t, BEAT) > 60 && mod(t, BEAT) < BEAT - 60; if (h && !h.rest && h.busy >= 3 && off) return; bs.push({ t, d: Math.max(160, ((w[i + 1] ?? b + BAR) - t) * clamp(p.rhythm.hold, 0.35, 0.95)), v: loudness(p, off ? 0.35 : 0.55), spread: 14, up: off }); }); } return hands(a, bs, { size: () => 4, colour: p.harmony.color * 0.7, lo, hi }); };
  const chop = (): Note[] => { const bs: Blow[] = []; for (let t = Math.ceil(r.a / BEAT) * BEAT; t < r.b - 100; t += BEAT) if ((t / BEAT) % 2 === 1) bs.push({ t, d: BEAT * 0.3, v: loudness(p, 0.5), art: 'mute', spread: 6 }); return hands(a, bs, { size: () => 3, colour: 0, lo: lo + 5, hi: hi + 2 }); };
  const ways: Array<[string, () => Note[], string]> = [['分解和弦', () => arpeggio(a, lo, hi, 4, mean(p.density) >= 3.5 ? 0.5 : 1), `一次一根弦，讓和弦慢慢亮起來。你的音多的地方少撥一半`], ['刷奏', strum, `往下刷在拍上、往上刷在反拍${rests ? `，你停下來的 ${rests} 個半小節刷得比較滿` : ''}`], ['二四拍悶音', chop, '只在第二、四拍切一下，把其他地方空出來']];
  const lean = p.rhythm.sync > 0.45 ? [1, 2, 0] : p.silence > 0.55 ? [2, 0, 1] : p.rhythm.hold > 0.8 ? [0, 1, 2] : [1, 0, 2]; for (const k of lean) { if (out.length >= n) break; const [name, make, why] = ways[k], ns = make(); if (ns.length) out.push(takeOf(a, `guitar-${k}`, out.length, lay(ns, p), { name, why })); } return out;
}

// ── drums ──
const title = (q: { name: string; feel: string }) => { const s = q.feel.split(/[：，。；]/)[0]; return s.length > 1 && s.length <= 12 ? s : q.name; };
const BIG = new Set<DrumVoice>(['kick', 'kickSoft', 'chipKick', 'taiko', 'snare', 'snareSoft', 'clap', 'rim', 'chipSnare', 'brush']), LOW = new Set<DrumVoice>(['kick', 'kickSoft', 'chipKick', 'taiko']);
const GRID = new Map<string, { per: number; off: number; loud: number }>();
function character(id: string, v: number) { const k = `${id}-${v}`; let c = GRID.get(k); if (!c) { const hs = grooveHits(id, 4 * BAR, v); c = { per: hs.length / 4, off: mean(hs.map((h) => (mod(h.t, BEAT) > 160 && mod(h.t, BEAT) < 800 ? 1 : 0))), loud: mean(hs.map((h) => h.v)) }; GRID.set(k, c); } return c; }
function drums(a: Ask, n: number): Take[] {
  const g = a.ground, r = a.range, p = a.player, ld = front(a), hs = halves(ld, r, g.feel), rng = makeRng((a.seed * 53 + p.seed) >>> 0), want = 4 + mean(p.density) * 2.2, jit = GROOVES.map(() => rng.next());
  const ranked = GROOVES.flatMap((q, i) => q.variants.slice(0, 2).map((_, v) => { const c = character(q.id, v); return { q, v, c, s: Math.abs(Math.log2(Math.max(1, c.per) / want)) * 1.4 + Math.abs(c.off - (0.2 + p.rhythm.sync * 0.5)) * 1.6 + Math.abs(c.loud - (p.dyn.lo + p.dyn.hi) / 2) + Math.abs(q.suggestedBpm - g.bpm) / 60 + ((q.swing >= 0.28 && q.swingGrid === 480) !== (g.feel === 'swing') ? 1.6 : 0) + jit[i] * 0.15 * p.variation }; })).sort((x, y) => x.s - y.s);
  const picks = ranked.filter((x, i) => ranked.findIndex((y) => y.q.id === x.q.id) === i).slice(0, n), phraseEnds = hs.filter((h, i) => h.rest && i > 0 && !hs[i - 1].rest).map((h) => h.a);
  return picks.map(({ q, v, c }, k) => { const base = grooveHits(q.id, r.b, v).filter((h) => h.t >= r.a), quietly = p.silence > 0.55;
    let hits = base.filter((h) => { const x = hs.find((y) => h.t >= y.a - 30 && h.t < y.b - 30); if (BIG.has(h.s) && (h.v > 0.3 || !x || x.busy < 3)) return !quietly || LOW.has(h.s) || h.v > 0.5; if (!x) return true; return x.busy >= 3 ? h.v > 0.42 || mod(h.t, BEAT) < 60 : true; }); const dropped = base.length - hits.length, fills: number[] = [];
    if (p.reply.initiative > 0.3 || p.motif.extend > 0.6) for (const e of phraseEnds.slice(0, 1 + Math.floor((r.b - r.a) / (4 * BAR)))) { const bar = Math.floor((e + 1) / BAR) * BAR + BAR, from = bar - (p.density[1] >= 6 ? 2 : 1) * BEAT; if (bar > r.b + 5 || from < r.a || fills.includes(bar) || ld.some((n) => n.t >= from && n.t < bar)) continue; fills.push(bar); const tom: DrumVoice[] = ['tomHigh', 'tomHigh', 'tomMid', 'tomMid', 'tomLow', 'tomLow', 'snare', 'snare'], step = g.feel === 'swing' ? 320 : p.density[1] >= 6 ? 240 : 480, count = Math.round((bar - from) / step); hits = hits.filter((h) => h.t < from - 30 || h.t >= bar - 30 || LOW.has(h.s)); for (let i = 0; i < count; i++) if (step !== 320 || i % 3 !== 1) hits.push({ t: from + i * step, s: tom[Math.floor((i / count) * tom.length)], v: loudness(p, 0.35 + (0.5 * i) / count) }); }
    const f = clamp((0.55 + p.dyn.hi * 0.6) / 1.05, 0.35, 1.1); hits = hits.filter((h) => h.t >= r.a && h.t < r.b).map((h) => ({ ...h, t: Math.round(clamp(h.t, r.a, r.b - 1)), v: Math.round(clamp(h.v * f, 0.04, 1) * 1000) / 1000 })).sort((x, y) => x.t - y.t || x.s.localeCompare(y.s));
    const t = takeOf(a, `drums-${q.id}-${v}`, k, [], { name: title(q), why: `從「${q.name}」開始，原型每小節 ${Math.round(c.per)} 下${dropped ? `；你說得密的地方收掉 ${dropped} 下輕的` : ''}${fills.length ? `；你停下來以後在第 ${fills.map((b) => Math.round(b / BAR)).join('、')} 小節末過門` : ''}` }); return { ...t, silent: undefined, range: { ...r }, hits }; }).map((t) => { const { silent, ...x } = t; void silent; return x; });
}

// ── bass, from 07 ──
const MIX: BassAsk['gravity'] = { heavy: 0.5, moving: 0.5, pushing: 0.5, tight: 0.5, dense: 0.5, singing: 0.5, bouncing: 0.5, tense: 0.5 };
/** Relatives with another name over there; the rest share their id. */
const KIN: Record<string, string> = { dancer: 'bass-dancefloor', listener: 'bass-shade', explorer: 'bass-creature', echo: 'bass-traveler' };
/** A bass player for this seat: 07's own people as they are, others through their nearest relative there. */
export function bassistFor(p: Profile): { player: Profile; via: string | null } {
  const own = bassistById(p.id), kin = bassistById(KIN[p.id] ?? `bass-${p.id}`); if (own) return { player: own, via: null }; if (p.range[0] <= 36 && p.range[1] <= 67) return { player: p, via: null }; if (kin) return { player: kin, via: kin.name };
  const d = (q: Profile) => Math.abs(mean(q.density) - mean(p.density) * 0.6) / 4 + Math.abs(q.rhythm.sync - p.rhythm.sync) + Math.abs(q.silence - p.silence) + Math.abs(q.rhythm.hold - p.rhythm.hold) * 0.6 + Math.abs(q.line.leap - p.line.leap) * 0.6 + Math.abs(q.harmony.chromatic - p.harmony.chromatic) * 0.5; const q = [...BASSISTS].sort((x, y) => d(x) - d(y))[0]; return { player: q, via: q.name };
}
function bass(a: Ask, j: Jam, n: number): Proposal {
  const v = voiceOf(a, a.who)!, { player, via } = bassistFor(a.player), ld = leadOf(a), g: Ground = { ...a.ground, drums: j.drums ?? a.ground.drums, melody: ld ? { id: ld.id, name: ld.name, role: 'melody', inst: ld.inst, notes: ld.notes, gain: 1, pan: 0 } : a.ground.melody };
  if (!g.chords.length) return { takes: [], note: '還不知道和弦，低音沒有地方站' }; const line = v.notes.map((x) => (isHeld(v, x) ? { ...x, lock: true } : x)), was = new Set(v.notes.map((x) => x.id));
  const takes = perform(player, { ground: g, line, range: { ...a.range }, gravity: MIX, magnet: { harmony: 'scale', rhythm: 'free', line: 'free', reach: 'low', range: [28, 55], target: null }, seed: a.seed }, { n }).map((t, k) => { const fresh = t.notes.filter((x) => x.t >= a.range.a && x.t < a.range.b && !(was.has(x.id) && line.find((l) => l.id === x.id)?.lock)); return { ...takeOf(a, `bass-${player.id}`, k, fresh, { name: t.name, why: `${via ? `用低音手「${via}」的方式彈。` : ''}${t.why}` }), ...(t.sound ? { sound: t.sound } : {}) }; }); return { takes };
}

// ── a second melody and the odd instrument ──
function extra(a: Ask, n: number): Take[] {
  const g = a.ground, r = a.range, p = a.player, ld = leadOf(a), all = othersOf(a).filter((x) => x.t < r.b && end(x) > r.a), top = all.length ? Math.max(...all.map((x) => x.p)) : 72, high = Math.max(p.home[0], Math.min(84, Math.ceil(top) + 3)), out: Take[] = [], hs = halves(front(a), r, g.feel);
  const s = ld ? saidOf(ld, g, { a: 0, b: g.len }) : null;
  if (s && s.head.length > 1) { const cell = rebase(s.head.slice(0, 4)), w = stretch(make(0, cell), 2), spots = hs.filter((h) => h.rest && h.a >= r.a && h.a + w.len <= r.b).filter((h, i, x) => i === 0 || h.a - x[0].a >= 4 * BAR).slice(0, 2), up = Math.round((rungOf(g.key, high + 4) - mean(w.dots.map((d) => d.h))) / g.key.scale.length) * g.key.scale.length; const ns = spots.flatMap((h) => settle({ ...w, dots: w.dots.map((d) => ({ ...d, h: d.h + up, v: 0.5 })) }, Math.round(h.a / BEAT) * BEAT, { ground: g, others: all, lo: Math.min(high - 5, 96), hi: 103, seed: a.seed, keep: 1.4, harmony: a.magnet?.harmony ?? 'scale' }).notes); if (ns.length) out.push(takeOf(a, 'extra-far', 0, touch(ns, p, g, r, a.seed), { name: '很遠的回聲', why: `把你的動機放慢一倍，放到最高音上方，從你停下來的地方開始，出現 ${spots.length} 次`, from: { voice: ld!.id, notes: cell.flatMap((d) => d.src ?? []), how: '放慢一倍' } })); }
  // one pitch that belongs to as many chords in a row as possible
  const cs = g.chords.filter((c) => c.start < r.b && c.start + c.dur > r.a), holds: Note[] = []; for (let i = 0; i < cs.length;) { const pcs = Array.from({ length: 12 }, (_, x) => x), run = (x: number) => { let k = 0; while (i + k < cs.length && k < 4 && tones(cs[i + k]).includes(x)) k++; return k; }, best = pcs.map((x) => ({ x, k: run(x) })).sort((q, w) => w.k - q.k || Math.abs(mod(q.x - g.key.root) - 7) - Math.abs(mod(w.x - g.key.root) - 7))[0], k = Math.max(1, best.k), A = Math.max(r.a, cs[i].start), B = Math.min(r.b, cs[i + k - 1].start + cs[i + k - 1].dur); let q = high; while (mod(q) !== best.x) q++; if (B - A > BEAT) holds.push({ id: '', t: A, d: Math.round((B - A) * 0.97), p: q, v: loudness(p, 0.2) }); i += k; }
  if (holds.length) out.push(takeOf(a, 'extra-hold', 1, holds, { name: '懸在上面的一個音', why: `${holds.length} 個長音，每個都同時屬於它經過的所有和弦，待在別人上方` }));
  const dots = hs.filter((h) => h.rest && h.a >= r.a && h.a < r.b).flatMap((h, i): Note[] => { const t = Math.round(swing(Math.round(h.a / BEAT) * BEAT + BEAT / 2, g.feel)), c = harmonyAt(g, t); if (!c || (p.silence > 0.5 && i % 2)) return []; const sc = scaleOver(g.key, c).filter((x) => !tones(c).includes(x) && !sour(c, x)), pc = (p.harmony.color > 0.3 && sc.length ? sc : tones(c))[i % Math.max(1, (p.harmony.color > 0.3 && sc.length ? sc : tones(c)).length)]; let q = high; while (mod(q) !== pc) q++; return [{ id: '', t, d: BEAT / 2, p: q, v: loudness(p, 0.4), art: 'staccato' }]; });
  if (dots.length) out.push(takeOf(a, 'extra-dots', 2, dots, { name: '空位裡的小點', why: `你停下來的地方各點一下，共 ${dots.length} 下，${p.harmony.color > 0.3 ? '選和弦外緣的顏色音' : '選和弦裡的音'}` }));
  const order = p.silence > 0.5 ? ['extra-hold', 'extra-far', 'extra-dots'] : p.rhythm.sync > 0.45 ? ['extra-dots', 'extra-far', 'extra-hold'] : ['extra-far', 'extra-hold', 'extra-dots']; return out.sort((x, y) => order.findIndex((o) => x.id.startsWith(o)) - order.findIndex((o) => y.id.startsWith(o))).slice(0, n);
}
export function proposals(seat: Seat, p: Profile, j: Jam, o: { n?: number } = {}): Proposal {
  const n = clamp(o.n ?? 3, 1, 4), { ask: a } = seatVoice(j, seat, p), no = cannot(a); if (no) return { takes: [], note: no }; const sound = p.sounds[0], put = (ts: Take[], note?: string): Proposal => ({ takes: ts.map((t) => (sound && !t.sound && !t.hits ? { ...t, sound } : t)), ...(ts.length ? {} : { note: note ?? '這一段沒有找到適合的位置，先不彈' }) });
  if (seat === 'drums') return { takes: drums(a, n) }; if (seat === 'bass') return bass(a, j, n); if (!a.ground.chords.length && (seat === 'keys' || seat === 'guitar')) return { takes: [], note: '還不知道和弦，不能替你猜' };
  if (seat === 'keys') return put(keys(a, n)); if (seat === 'guitar') return put(guitar(a, n)); if (seat === 'extra') return put(extra(a, n));
  if (seat === 'answer') { const r = leadOf(a) ? relations({ ...a, relation: 'answer' }) : { takes: [], note: '前面還沒有人說話' }; if (r.takes.length) return put(r.takes.slice(0, n)); const z = reactAs(p, a, { n }); return put(z.takes, z.note ?? r.note); }
  return put(solos({ ...a, player: p }, voiceOf(a, a.who)!.notes.filter((x) => x.t >= j.range.a && x.t < j.range.b), n));
}
export const propose = (seat: Seat, p: Profile, j: Jam, o: { n?: number } = {}): Take[] => proposals(seat, p, j, o).takes;
