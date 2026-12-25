/** Taking turns (§12): who speaks when. Applying a turn line returns SUGGESTED voices; the originals are untouched until you accept them. Pure and seeded. */
import { BAR, BEAT, mod, nearestOf, tones } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { end, harmonyAt, ideaOf, isHeld, merge, mono, sum, worth } from './pen';
import { PLAYERS, reactAs } from './players';
import { relations } from './relate';
import { solos } from './orders';
import type { Ask, Profile, Range, Turn, Voice } from './types';

export interface TurnPreset { id: string; name: string; what: string; /** Bars per turn: 0 = the first voice, 1 = the second, 'both'. The last entry fills what is left. */ plan: Array<[bars: number, who: 0 | 1 | 'both']> }
export const TURN_PRESETS: TurnPreset[] = [
  { id: 'twotwo', name: '兩小節換人', what: '各說兩小節，最後一起結尾', plan: [[2, 0], [2, 1], [2, 0], [2, 'both']] }, { id: 'fourfour', name: '四小節換人', what: '各說四小節，最後四小節一起', plan: [[4, 0], [4, 1], [4, 'both']] },
  { id: 'closer', name: '越換越快', what: '四小節、兩小節、一小節，最後疊在一起', plan: [[4, 0], [4, 1], [2, 0], [2, 1], [1, 0], [1, 1], [2, 'both']] }, { id: 'question', name: '長問短答', what: '一個人說三小節，另一個人只用一小節回', plan: [[3, 0], [1, 1], [3, 0], [1, 'both']] },
  { id: 'theyfirst', name: '對方先開口', what: '樂手先說四小節，你再接', plan: [[4, 1], [4, 0]] }, { id: 'solo', name: '獨奏之後再合', what: '一個人先說一半，另一個人接，最後兩小節一起', plan: [[4, 0], [2, 1], [2, 'both']] },
];
/** Fits a preset to the length there is: whole bars, scaled when it is too long, repeated when it is short, always ending together when the preset does. */
export function turnsFor(id: string, len: number, who: [string, string], from = 0): Turn[] {
  const p = TURN_PRESETS.find((x) => x.id === id); if (!p) return []; const bars = Math.floor((len - from) / BAR), total = sum(p.plan.map((x) => x[0])), tail = p.plan.at(-1)![1] === 'both' ? p.plan.at(-1)! : null; if (bars < 1) return []; let plan = p.plan.map((x) => [...x] as [number, 0 | 1 | 'both']);
  if (bars < total) { const k = bars / total; let left = bars; plan = plan.map(([n, w], i) => { const m = i === plan.length - 1 ? left : Math.min(left, Math.max(1, Math.round(n * k))); left -= m; return [m, w] as [number, 0 | 1 | 'both']; }).filter((x) => x[0] > 0); if (tail && plan.at(-1)![1] !== 'both' && plan.length > 1) plan[plan.length - 1][1] = 'both'; }
  else if (bars > total) { const body = tail ? p.plan.slice(0, -1) : p.plan, end2 = tail ? tail[0] : 0; plan = []; let left = bars - end2; for (let i = 0; left > 0; i++) { const [n, w] = body[i % body.length], m = Math.min(left, n); const l = plan.at(-1); if (l && l[1] === w) l[0] += m; else plan.push([m, w]); left -= m; } if (tail) plan.push([end2, 'both']); }
  let t = from; return plan.map(([n, w]) => { const a = t; t += n * BAR; return { a, b: t, lead: w === 'both' ? 'both' : who[w], quiet: w === 'both' ? [] : [who[1 - w]].filter((x) => x !== who[w]) }; });
}
export interface TurnInput { ground: Ground; voices: Voice[]; players?: Record<string, Profile>; seed: number }
export interface TurnChange { voice: string; range: Range; what: 'speaks' | 'rests' | 'steps back' | 'joins' | 'ends together'; why: string }
export interface Applied { voices: Voice[]; changes: TurnChange[]; notes: string[] }
const put = (v: Voice, notes: Note[], r: Range) => merge(v, { notes }, r);
/** Takes notes away, but never a locked or kept one; a note that began earlier stops at the door. */
const rest = (v: Voice, r: Range): Voice => ({ ...v, notes: v.notes.flatMap((n) => (isHeld(v, n) || n.t >= r.b || end(n) <= r.a ? [n] : n.t >= r.a ? [] : [{ ...n, d: r.a - n.t }])) });

export function applyTurns(s: TurnInput, turns: Turn[]): Applied {
  let vs = s.voices.map((v) => ({ ...v })); const changes: TurnChange[] = [], notes: string[] = [], get = (id: string) => vs.find((v) => v.id === id), set = (v: Voice) => { vs = vs.map((x) => (x.id === v.id ? v : x)); }, who = (v: Voice): Profile => (v.player && (s.players?.[v.player] ?? PLAYERS.find((p) => p.id === v.player))) || PLAYERS[0], count = (v: Voice, r: Range) => v.notes.filter((n) => n.t >= r.a && n.t < r.b).length;
  const line = [...turns].sort((x, y) => x.a - y.a);
  for (const [k, t] of line.entries()) {
    const r = { a: t.a, b: Math.min(t.b, s.ground.len) }; if (r.b - r.a < BEAT) continue; const duo = t.lead === 'both' || t.lead === 'all';
    for (const id of t.quiet) { const v = get(id); if (!v || !v.notes.some((n) => n.t < r.b && end(n) > r.a)) continue; const w = rest(v, r); if (w.notes.length === v.notes.length && w.notes.every((n, i) => n.d === v.notes[i].d)) notes.push(`「${v.name}」在這一段的音被鎖住了，沒辦法安靜下來`); else { set(w); changes.push({ voice: id, range: r, what: 'rests', why: `第 ${k + 1} 段輪到別人說話，「${v.name}」停下來聽` }); } }
    const mk = (v: Voice, x: Partial<Ask> = {}): Ask => ({ ground: s.ground, voices: vs, who: v.id, range: r, player: who(v), seed: s.seed + k * 13, ...x });
    if (!duo) { const v = get(t.lead); if (!v) { notes.push('這一段的主角已經不在了'); continue; } if (!count(v, r)) { if (v.player === null) notes.push(`第 ${k + 1} 段留給你，還沒有音`); else { const prev = line[k - 1], heard = prev && prev.lead !== v.id ? prev.lead === 'both' ? vs.find((x) => x.id !== v.id && x.player === null)?.id : prev.lead : undefined, src = heard ? get(heard) : undefined, had = src && count(src, prev!) > 0; const z = had ? reactAs({ ...who(v), reply: { ...who(v).reply, likes: { ...who(v).reply.likes, rest: 0 } } }, mk(v, { to: { voice: src!.id, range: prev! }, wait: 0, length: Math.min(8, (r.b - r.a) / BEAT) }), { n: 1 }).takes : []; let made = z[0]?.silent ? undefined : z[0];
          // a long turn needs more than one sentence
          if (!made || made.range.b < r.b - 1.5 * BAR) { const own = solos(mk(v, had ? { to: { voice: src!.id, range: prev! } } : {}), [], 2), so = own[0]; if (so) made = made ? { ...made, notes: [...made.notes, ...so.notes.filter((n) => n.t >= Math.ceil((made!.range.b + 1) / BAR) * BAR)] } : so; }
          if (made) { set(put(v, made.notes, r)); changes.push({ voice: v.id, range: r, what: 'speaks', why: made.why }); } } }
      // everyone who is neither leading nor silent keeps out of the way: fewer notes than the leader, softer
      const front = get(t.lead)!, n = count(front, r); for (const v of vs) { if (v.id === t.lead || t.quiet.includes(v.id) || v.role === 'bass' || v.role === 'harmony' || v.role === 'pad' || v.player === null || v.muted) continue; const mine = v.notes.filter((x) => x.t >= r.a && x.t < r.b && !isHeld(v, x)); if (mine.length <= Math.max(1, Math.floor(n / 2))) continue; const m = mono(mine), w = worth(ideaOf(m, s.ground)), keep = Math.max(1, Math.floor(n / 2)), on = new Set([...w.keys()].sort((x, y) => w[y] - w[x]).slice(0, keep)), ns = m.filter((_, i) => on.has(i)).map((x) => ({ ...x, v: Math.round(x.v * 0.75 * 1000) / 1000 })); set(put(v, ns, r)); changes.push({ voice: v.id, range: r, what: 'steps back', why: `從 ${mine.length} 個音退到 ${ns.length} 個，也小聲一點` }); } }
    else { const you = vs.find((v) => v.player === null && !v.muted && (v.role === 'melody' || v.role === 'answer')); if (you && !count(you, r)) notes.push(`第 ${k + 1} 段大家一起，你的部分還沒有音`); const talk = vs.filter((v) => !v.muted && v.role !== 'bass' && v.role !== 'harmony' && v.role !== 'pad'), base = talk.find((v) => count(v, r)) ?? talk.find((v) => v.player !== null); if (!base) continue; if (!count(base, r)) { const so = solos(mk(base), [], 1)[0]; if (so) { set(put(base, so.notes, r)); changes.push({ voice: base.id, range: r, what: 'speaks', why: so.why }); } }
      for (const v of talk) { if (v.id === base.id || v.player === null || v.lock || count(v, r)) continue; const z = relations(mk(v, { relation: 'together', to: { voice: base.id, range: r } })).takes[0]; if (z) { set(put(v, z.notes, r)); changes.push({ voice: v.id, range: r, what: 'joins', why: z.why }); } } }
  }
  const last = line.at(-1); if (last && (last.lead === 'both' || last.lead === 'all')) { const r = { a: Math.max(last.a, last.b - BAR), b: Math.min(last.b, s.ground.len) }, home = harmonyAt(s.ground, r.b - 10); const at = r.b - r.a >= BAR ? r.a + 2 * BEAT : r.a; for (const v of vs.filter((x) => x.role !== 'bass' && x.role !== 'harmony' && x.role !== 'pad' && x.player !== null && !x.lock && !x.muted)) { const prev = [...v.notes].filter((n) => n.t < at && !isHeld(v, n)).at(-1), own = v.notes.filter((n) => n.t >= at && n.t < r.b); if (!prev || own.some((n) => isHeld(v, n)) || (own.length === 1 && Math.abs(own[0].t - at) < 30 && home && tones(home).includes(mod(own[0].p)))) continue; if (!home) continue; const p = nearestOf(prev.p, home.root === s.ground.key.root ? [home.root, tones(home)[1] ?? home.root] : tones(home)); set(put({ ...v, notes: v.notes.map((n) => (n.id === prev.id && end(n) > at ? { ...n, d: at - n.t } : n)) }, [{ id: `end-${v.id}-${at}`, t: at, d: Math.round((r.b - at) * 0.96), p, v: prev.v }], { a: at, b: r.b })); changes.push({ voice: v.id, range: { a: at, b: r.b }, what: 'ends together', why: '最後兩拍一起停在同一個和弦上' }); } }
  return { voices: vs, changes, notes };
}
/** For 04 MUSIC COLLAGE: one section per turn, with who is in front and which voices are off. 04 can turn this into its own sections and clips. */
export interface TurnSection { title: string; at: number; lengthTicks: number; lead: string | null; rest: string[]; /** Gain per voice id, 1 = as is. */ gain: Record<string, number> }
export function sectionsOf(turns: Turn[], voices: Voice[], len: number): TurnSection[] {
  const name = (id: string) => voices.find((v) => v.id === id)?.name ?? id, line = [...turns].filter((t) => t.a < len).sort((x, y) => x.a - y.a), out: TurnSection[] = []; let t = 0;
  for (const q of line) { if (q.a > t) out.push({ title: '自由', at: t, lengthTicks: q.a - t, lead: null, rest: [], gain: {} }); const b = Math.min(q.b, len), duo = q.lead === 'both' || q.lead === 'all'; out.push({ title: duo ? '一起' : `${name(q.lead)}帶頭`, at: Math.max(t, q.a), lengthTicks: b - Math.max(t, q.a), lead: duo ? null : q.lead, rest: [...q.quiet], gain: Object.fromEntries(voices.map((v) => [v.id, q.quiet.includes(v.id) ? 0 : duo || v.id === q.lead ? 1 : 0.8])) }); t = b; } if (t < len) out.push({ title: '自由', at: t, lengthTicks: len - t, lead: null, rest: [], gain: {} }); return out.filter((x) => x.lengthTicks > 0);
}
