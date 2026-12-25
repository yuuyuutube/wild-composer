/**
 * The listening engine (§06): what is really in the notes. Rules and counting, no mind reading: every result names the notes it was
 * read from, says why and how sure it is, and yields to the person's own correction. Pure.
 */
import { BAR, BEAT, mod, tones, weight, type Key } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { end, flat, harmonyAt, hash, ideaOf, mean, median, mono, rungOf, snap, voiceOf, type Dot, type Idea } from './pen';
import type { Ask, Heard, Listening, Motif, Phrase, Range, Voice } from './types';

export interface Corrections { phrases: Record<string, Phrase[]>; motifs: Motif[] }
const beatsOf = (t: number) => Math.round((t / BEAT) * 100) / 100;
const phraseOf = (voice: string, ns: Note[], g: Ground, why: string, sure: number, byYou = false): Phrase => {
  const l = ns.at(-1)!, c = harmonyAt(g, l.t + 1), pc = mod(Math.round(l.p)), firm = l.d >= 0.8 * BEAT || weight(flat(l.t, g.feel)) >= 2;
  const ending = pc === g.key.root && firm && (!c || tones(c).includes(pc)) ? 'closed' : !c && [2, 4].some((i) => mod(g.key.root + (g.key.scale[i] ?? 0)) === pc) ? 'unknown' : 'open';
  return { id: `p-${voice}-${ns[0].id}`, a: ns[0].t, b: Math.max(...ns.map(end)), notes: ns.map((n) => n.id), why, sure: Math.round(sure * 100) / 100, ending, ...(byYou ? { byYou } : {}) };
};

/** Where one sentence stops and the next begins: silence, a long note, a returning opening, a leap, the bar line. */
export function phrasesOf(v: Pick<Voice, 'id' | 'notes'>, g: Ground): Phrase[] {
  const ns = mono(v.notes); if (!ns.length) return []; const ds = ideaOf(ns, g).dots, at = snap(flat(ns[0].t, g.feel)); if (ds.length !== ns.length) return [phraseOf(v.id, ns, g, '太短，當成一句', 0.4)];
  const ioi = median(ds.slice(1).map((d, i) => d.t - ds[i].t)) || BEAT;
  const like = (i: number, j: number) => { if (i + 2 >= ds.length || j + 2 >= ds.length || i === j) return false; const f = (k: number) => [1, 2].map((x) => [ds[k + x].t - ds[k + x - 1].t, Math.sign(ds[k + x].h - ds[k + x - 1].h)]); const a = f(i), b = f(j); return mod(at + ds[i].t, BEAT) === mod(at + ds[j].t, BEAT) && a.every((x, k) => Math.abs(x[0] - b[k][0]) < 60 && x[1] === b[k][1]); };
  const score = ds.map((d, i) => {
    const n = ds[i + 1]; if (!n) return { s: 0.95, why: '後面沒有音了' }; const gap = n.t - d.t - d.d, r: Array<[number, string]> = [];
    if (gap >= 0.5 * BEAT) r.push([0.3 + Math.min(0.5, (gap / BEAT) * 0.25), `後面空了 ${beatsOf(gap)} 拍`]);
    if (n.t - d.t >= BEAT && n.t - d.t >= 1.8 * ioi) r.push([n.t - d.t >= 2 * BEAT && n.t - d.t >= 2.5 * ioi ? 0.42 : 0.32, gap > 0.5 * BEAT ? '停下來的時間比平常長' : '最後一個音拉長了']);
    if (like(0, i + 1)) r.push([0.3, '接著又用同樣的開頭開始']); if (Math.abs(ns[i + 1].p - ns[i].p) >= 7) r.push([0.1, '接著跳得很遠']);
    if (weight(at + n.t) === 3) r.push([0.1, '下一個音在小節開頭']); if (Math.round(ns[i].p) % 12 === g.key.root && d.d >= BEAT) r.push([0.1, '停在主音']);
    return { s: r.reduce((x, y) => x + y[0], 0), why: r.sort((a, b) => b[0] - a[0]).slice(0, 2).map((x) => x[1]).join('，') };
  });
  const cut = new Set(score.flatMap((s, i) => (i === ds.length - 1 || s.s >= 0.5 ? [i] : [])));
  // nobody holds their breath for five bars: take the best place inside
  for (let again = true; again;) { again = false; let from = 0; for (const c of [...cut].sort((a, b) => a - b)) { if (ds[c].t + ds[c].d - ds[from].t > 4.6 * BAR && c - from > 4) { let b = -1; for (let i = from + 1; i < c - 1; i++) if (score[i].s >= 0.2 && (b < 0 || score[i].s > score[b].s)) b = i; if (b >= 0) { cut.add(b); again = true; break; } } from = c + 1; } }
  // one note is rarely a sentence of its own unless it stands far from both sides
  let from = 0; const groups: Array<{ a: number; b: number }> = []; for (const c of [...cut].sort((a, b) => a - b)) { groups.push({ a: from, b: c }); from = c + 1; }
  for (let i = 0; i < groups.length; i++) { const x = groups[i]; if (x.a !== x.b || groups.length < 2) continue; const l = i ? ds[x.a].t - ds[x.a - 1].t - ds[x.a - 1].d : Infinity, r = i + 1 < groups.length ? ds[x.b + 1].t - ds[x.b].t - ds[x.b].d : Infinity; if (Math.min(l, r) >= 2 * BEAT || (ds[x.a].d >= 2 * BEAT)) continue; if (l <= r) groups.splice(i - 1, 2, { a: groups[i - 1].a, b: x.b }); else groups.splice(i, 2, { a: x.a, b: groups[i + 1].b }); i = -1; }
  return groups.map((x) => phraseOf(v.id, ns.slice(x.a, x.b + 1), g, score[x.b].why || '長度到了可以換氣的地方', Math.min(0.95, Math.max(0.3, score[x.b].s))));
}
/** Your phrases, put on the notes as they are now. */
function keepYours(v: Voice, g: Ground, own: Phrase[]): Phrase[] {
  const ns = mono(v.notes), left = new Set(ns.map((n) => n.id)), out = own.map((p) => { const mine = ns.filter((n) => left.has(n.id) && p.notes.includes(n.id)); mine.forEach((n) => left.delete(n.id)); return { p, mine }; });
  for (const n of ns) if (left.has(n.id)) { const o = out.reduce((m, x) => (Math.max(x.p.a - n.t, n.t - x.p.b, 0) < Math.max(m.p.a - n.t, n.t - m.p.b, 0) ? x : m), out[0]); o?.mine.push(n); }
  return out.filter((x) => x.mine.length).map((x) => { const s = [...x.mine].sort((a, b) => a.t - b.t), q = phraseOf(v.id, s, g, x.p.why, x.p.sure, x.p.byYou); return { ...q, id: x.p.id }; });
}

// ── correcting what was heard ──
const redo = (v: Voice, g: Ground, groups: string[][], why: string): Phrase[] => { const by = new Map(v.notes.map((n) => [n.id, n])); return groups.map((ids) => ids.flatMap((i) => by.get(i) ?? [])).filter((x) => x.length).map((ns) => phraseOf(v.id, ns, g, why, 1, true)); };
/** A new sentence starts at this note. */
export const splitPhrase = (v: Voice, g: Ground, ps: Phrase[], note: string): Phrase[] => redo(v, g, ps.flatMap((p) => { const i = p.notes.indexOf(note); return i > 0 ? [p.notes.slice(0, i), p.notes.slice(i)] : [p.notes]; }), '你切的');
/** This phrase and the one after it are one sentence. */
export const joinPhrases = (v: Voice, g: Ground, ps: Phrase[], id: string): Phrase[] => { const i = ps.findIndex((p) => p.id === id); return i < 0 || i + 1 >= ps.length ? ps : redo(v, g, [...ps.slice(0, i).map((p) => p.notes), [...ps[i].notes, ...ps[i + 1].notes], ...ps.slice(i + 2).map((p) => p.notes)], '你接起來的'); };
/** Moves the border after phrase `id`: the next sentence starts at `note`. */
export const moveCut = (v: Voice, g: Ground, ps: Phrase[], id: string, note: string): Phrase[] => { const i = ps.findIndex((p) => p.id === id); if (i < 0 || i + 1 >= ps.length) return ps; const all = [...ps[i].notes, ...ps[i + 1].notes], k = all.indexOf(note); return k < 1 ? ps : redo(v, g, [...ps.slice(0, i).map((p) => p.notes), all.slice(0, k), all.slice(k), ...ps.slice(i + 2).map((p) => p.notes)], '你移的'); };
export const nameMotif = (ms: Motif[], m: Motif, name: string): Motif[] => { const x = { ...m, name: name.trim().slice(0, 40) || m.name, byYou: true, sure: 1 }; return ms.some((y) => y.id === m.id) ? ms.map((y) => (y.id === m.id ? x : y)) : [...ms, x]; };

// ── motifs ──
interface Win { voice: string; t: number; ids: string[]; beats: number[]; hs: number[]; lens: number[] }
const winOf = (voice: string, at: number, ids: string[], ds: Dot[]): Win => ({ voice, t: at + ds[0].t, ids, beats: ds.map((d) => (d.t - ds[0].t) / BEAT), hs: ds.map((d) => d.h), lens: ds.map((d) => d.d / BEAT) });
const stepsOf = (hs: number[]) => hs.slice(1).map((h, i) => h - hs[i]);
/** How B says what A said, or null. */
export function sameWords(a: Pick<Win, 'beats' | 'hs'>, b: Pick<Win, 'beats' | 'hs'>): Motif['seen'][0]['how'] | null {
  if (a.beats.length !== b.beats.length) return null; const s = stepsOf(a.hs), z = stepsOf(b.hs), r = a.beats.every((x, i) => Math.abs(x - b.beats[i]) < 0.13), off = s.filter((x, i) => Math.abs(x - z[i]) > 0.6).length, dir = s.every((x, i) => Math.sign(x) === Math.sign(z[i]));
  if (r && off === 0) return Math.abs(a.hs[0] - b.hs[0]) < 0.6 ? 'same' : 'moved'; if (r && dir && off <= 1) return 'moved';
  if (r && s.some((x) => x) && s.every((x, i) => Math.abs(x + z[i]) < 1.1 && Math.sign(x) === -Math.sign(z[i]))) return 'turned';
  const plain = new Set(a.beats.slice(1).map((x, i) => Math.round((x - a.beats[i]) * 8))).size < 2; if (r && !plain) return 'rhythm'; if (off === 0 && s.filter((x) => x).length > 1) return 'shape'; return null;
}
const PTS = { same: 1, moved: 1, turned: 0.7, rhythm: 0.4, shape: 0.35 };
export function motifsOf(voices: Voice[], g: Ground, heard: Heard[]): Motif[] {
  const seeds: Win[] = [], all: Win[] = [];
  for (const h of heard) { const v = voices.find((x) => x.id === h.voice)!; for (const p of h.phrases) {
    const ns = mono(v.notes.filter((n) => p.notes.includes(n.id))), i = ideaOf(ns, g), ids = i.dots.map((d) => d.src!);
    for (let a = 0; a < ids.length; a++) for (let n = 3; n <= 6 && a + n <= ids.length; n++) { const ds = i.dots.slice(a, a + n); if (ds.at(-1)!.t - ds[0].t > 2 * BAR || ds.some((d, k) => k && d.t - ds[k - 1].t > 2.5 * BEAT)) break; const w = winOf(v.id, i.at, ids.slice(a, a + n), ds); all.push(w); if (a < 2 || weight(w.t) === 3) seeds.push(w); }
  } }
  const scored = seeds.filter((s) => stepsOf(s.hs).some((x) => x)).map((s) => {
    const seen: Array<{ w: Win; how: Motif['seen'][0]['how'] }> = []; for (const w of all) { const how = sameWords(s, w); if (how && !seen.some((x) => x.w.voice === w.voice && x.w.ids.some((i) => w.ids.includes(i)))) seen.push({ w, how }); else if (how) { const k = seen.findIndex((x) => x.w.voice === w.voice && x.w.ids.some((i) => w.ids.includes(i))); if (PTS[how] > PTS[seen[k].how]) seen[k] = { w, how }; } }
    const pts = seen.reduce((x, y) => x + PTS[y.how], 0); return { s, seen, pts, rank: (pts - 1) * (s.ids.length - 1.2) };
  }).filter((x) => x.pts >= 1.65).sort((a, b) => b.rank - a.rank || a.s.t - b.s.t);
  const used = new Set<string>(), out: Motif[] = [];
  for (const x of scored) { if (out.length >= 4) break; if (x.s.ids.some((i) => used.has(i))) continue; x.seen.forEach((y) => y.w.ids.forEach((i) => used.add(i))); const first = [...x.seen].sort((a, b) => a.w.t - b.w.t).find((y) => y.how === 'same' || y.how === 'moved') ?? x.seen[0]; out.push(motifFrom(x.s, x.seen.map((y) => ({ voice: y.w.voice, t: y.w.t, how: y.how })), Math.min(0.95, 0.35 + 0.18 * x.pts), out.length, first.w)); }
  if (!out.length) { const s = seeds.sort((a, b) => a.t - b.t).find((x) => x.ids.length === Math.min(4, Math.max(...seeds.map((y) => y.ids.length)))); if (s) out.push(motifFrom(s, [{ voice: s.voice, t: s.t, how: 'same' }], 0.25, 0)); }
  return out;
}
const NUM = ['一', '二', '三', '四', '五', '六'];
const motifFrom = (s: Win, seen: Motif['seen'], sure: number, k: number, first: Win = s): Motif => ({ id: `m-${hash(first.voice, first.ids)}`, name: `動機${NUM[k] ?? k + 1}`, voice: first.voice, notes: first.ids, beats: s.beats, steps: stepsOf(s.hs), lens: s.lens, seen: [...seen].sort((a, b) => a.t - b.t), sure: Math.round(sure * 100) / 100 });
/** A motif made from chosen notes: the person's own pick, or a small group a generator wants to keep. */
export function motifOf(v: Pick<Voice, 'id' | 'notes'>, g: Ground, ids: string[], name = '我的動機'): Motif | null { const i = ideaOf(v.notes.filter((n) => ids.includes(n.id)), g); return i.dots.length < 2 ? null : { ...motifFrom(winOf(v.id, i.at, i.dots.map((d) => d.src!), i.dots), [{ voice: v.id, t: i.at, how: 'same' }], 1, 0), name, byYou: true }; }
/** The motif as an idea again, starting at height `h`. */
export const motifIdea = (m: Motif, h: number, v = 0.75): Idea => { let x = h; const dots = m.beats.map((b, i): Dot => { if (i) x += m.steps[i - 1]; return { t: Math.round(b * BEAT), d: Math.max(120, Math.round((m.lens[i] ?? 0.5) * BEAT)), h: x, v, src: m.notes[i] }; }), l = dots.at(-1)!; return { at: 0, len: l.t + l.d, dots }; };

// ── one voice, and all of them ──
function contourOf(ns: Note[], k: Key): Heard['contour'] {
  if (ns.length < 2) return 'level'; const h = ns.map((n) => rungOf(k, n.p)), hi = Math.max(...h), lo = Math.min(...h), a = h[0], z = h.at(-1)!, w = hi - lo; if (w < 2) return 'level';
  const top = h.indexOf(hi) / (h.length - 1), low = h.indexOf(lo) / (h.length - 1); let turns = 0, dir = 0; h.slice(1).forEach((x, i) => { const s = Math.sign(x - h[i]); if (s && dir && s !== dir) turns++; if (s) dir = s; });
  if (z - a >= w * 0.6) return 'rises'; if (a - z >= w * 0.6) return 'falls'; if (turns > 4 && h.length > 8) return 'waves'; if (hi - Math.max(a, z) >= w * 0.4 && top > 0.1 && top < 0.9) return 'arch'; if (Math.min(a, z) - lo >= w * 0.4 && low > 0.1 && low < 0.9) return 'valley'; return 'waves';
}
export function gapsOf(ns: Note[], len: number, min = BEAT): Range[] { const out: Range[] = []; let t = 0; for (const n of [...ns].sort((a, b) => a.t - b.t)) { if (n.t - t >= min) out.push({ a: t, b: n.t }); t = Math.max(t, end(n)); } if (len - t >= min) out.push({ a: t, b: len }); return out; }
export function hear(v: Voice, g: Ground, own?: Phrase[]): Heard {
  const ns = mono(v.notes), ps = ns.map((n) => n.p), bars = Math.max(1, Math.ceil(g.len / BAR)), density = Array.from({ length: bars }, (_, i) => ns.filter((n) => Math.floor((n.t + 40) / BAR) === i).length), mv = mean(ns.map((n) => n.v)), m = mean(ps);
  const accents = ns.filter((n) => n.v >= mv + 0.08 || (weight(flat(n.t, g.feel)) >= 2 && n.d >= 0.9 * BEAT) || (weight(flat(n.t, g.feel)) === 0 && n.d >= BEAT)).map((n) => n.id), chordal = v.notes.length > ns.length * 1.5;
  const long = mean(ns.map((n) => n.d)) > 1.8 * BEAT, [role, roleSure]: [Heard['role'], number] = !ns.length ? ['support', 0.2] : v.role === 'bass' || m < 50 ? ['bass', v.role === 'bass' ? 0.95 : 0.7] : chordal || v.role === 'pad' ? ['texture', 0.8] : v.role === 'melody' ? ['lead', 0.85] : long ? ['support', 0.65] : ['support', 0.45];
  return { voice: v.id, range: ns.length ? [Math.min(...ps), Math.max(...ps)] : [0, 0], mean: Math.round(m * 10) / 10, density, accents, phrases: own?.length ? keepYours(v, g, own) : phrasesOf(v, g), gaps: gapsOf(ns, g.len), contour: contourOf(ns, g.key), busiest: density.indexOf(Math.max(...density)), role, roleSure };
}
export function listen(ground: Ground, voices: Voice[], corrections?: Partial<Corrections>): Listening {
  const heard = voices.map((v) => hear(v, ground, corrections?.phrases?.[v.id])), auto = motifsOf(voices, ground, heard), mine = corrections?.motifs ?? [], ids = new Set(mine.flatMap((m) => m.notes));
  const motifs = [...mine, ...auto.filter((m) => !mine.some((x) => x.id === m.id) && !m.notes.every((n) => ids.has(n)))], half = BEAT / 2, on = voices.filter((v) => !v.muted);
  const together = Array.from({ length: Math.ceil(ground.len / half) }, (_, i) => on.filter((v) => v.notes.some((n) => n.t < (i + 1) * half - 60 && end(n) > i * half + 60)).length), open: Range[] = [];
  together.forEach((n, i) => { if (n) return; const l = open.at(-1); if (l && l.b === i * half) l.b = (i + 1) * half; else open.push({ a: i * half, b: (i + 1) * half }); });
  // a lone melody leads even when nothing says so
  const singers = heard.filter((h) => h.role !== 'bass' && h.role !== 'texture' && h.phrases.length); if (singers.length && !singers.some((h) => h.role === 'lead')) { const l = singers.reduce((a, b) => (b.density.reduce((x, y) => x + y, 0) + b.mean / 12 > a.density.reduce((x, y) => x + y, 0) + a.mean / 12 ? b : a)); l.role = 'lead'; l.roleSure = 0.5; }
  const name = (id: string) => voices.find((v) => v.id === id)?.name ?? id, notes: string[] = [];
  for (const h of heard) if (h.phrases.length) notes.push(`「${name(h.voice)}」有 ${h.phrases.length} 句，停頓超過一拍的地方有 ${h.gaps.length} 處`);
  if (motifs[0] && motifs[0].seen.length > 1) notes.push(`「${motifs[0].name}」出現了 ${motifs[0].seen.length} 次`); const both = together.filter((n) => n > 1).length; if (on.length > 1) notes.push(`有 ${Math.round((both / Math.max(1, together.length)) * 100)}% 的時間不只一個聲部在發聲`); if (ground.chordsFrom === 'guess') notes.push('和弦是從聲音猜的，不一定對'); if (ground.chordsFrom === 'none') notes.push('不知道和弦，只照調性與其他聲部判斷');
  return { voices: heard, motifs, together, open: open.filter((r) => r.b - r.a >= BEAT), notes };
}

// ── what is being answered ──
export interface Said extends Idea { voice: Voice; phrase: Phrase; notes: Note[]; /** First words: until the first breath or long note, at most a bar. */ head: Dot[]; /** Last words. */ tail: Dot[]; last: Dot; peak: Dot; low: Dot; /** −1 falls, 0, 1 rises. */ dir: number; open: boolean; perBar: number; /** The voice speaks again here (written tick), or null. */ next: number | null }
export function saidOf(v: Voice, g: Ground, r: Range): Said | null {
  const ns = mono(v.notes.filter((n) => n.t >= r.a - 20 && n.t < r.b)); if (!ns.length) return null; const i = ideaOf(ns, g), ds = i.dots, later = v.notes.filter((n) => n.t >= r.b - 20 && !ns.includes(n)).sort((a, b) => a.t - b.t)[0];
  let k = ds.findIndex((d, j) => j >= 2 && (d.d >= 1.5 * BEAT || (ds[j + 1] && ds[j + 1].t - d.t - d.d >= BEAT / 2) || (ds[j + 1] && ds[j + 1].t >= BAR && j >= 2))); if (k < 0) k = ds.length - 1; const head = ds.slice(0, Math.min(k + 1, 6)), tail = ds.slice(-Math.min(3, ds.length));
  const last = ds.at(-1)!, by = (f: (a: Dot, b: Dot) => boolean) => ds.reduce((m, d) => (f(d, m) ? d : m), ds[0]), ph = phraseOf(v.id, ns, g, '', 1);
  return { ...i, voice: v, phrase: ph, notes: ns, head, tail, last, peak: by((a, b) => a.h > b.h), low: by((a, b) => a.h < b.h), dir: Math.sign(last.h - ds[0].h), open: ph.ending !== 'closed', perBar: ds.length / Math.max(0.5, i.len / BAR), next: later ? snap(flat(later.t, g.feel)) : null };
}
/** The phrase this request answers: the one asked for, else the last one another melodic voice said before (or in) the range. */
export function said(a: Ask): Said | null {
  if (a.to) { const v = voiceOf(a, a.to.voice); return v ? saidOf(v, a.ground, a.to.range) : null; }
  const vs = a.voices.filter((v) => v.id !== a.who && !v.muted && v.notes.length && v.role !== 'bass' && v.role !== 'pad'); let best: { v: Voice; p: Phrase; s: number } | null = null;
  for (const v of vs) for (const p of phrasesOf(v, a.ground)) { if (p.a >= a.range.b) continue; const s = (p.b <= a.range.a + BEAT ? 2e6 : 1e6) + p.b - (v.role === 'melody' ? 0 : 200); if (!best || s > best.s) best = { v, p, s }; }
  return best ? saidOf(best.v, a.ground, best.p) : null;
}
/** The voice this one plays along with: the one asked for, else the main melody. */
export const leadOf = (a: Pick<Ask, 'voices' | 'who' | 'to'>): Voice | null => { const vs = a.voices.filter((v) => v.id !== a.who && !v.muted && v.notes.length); return (a.to && vs.find((v) => v.id === a.to!.voice)) || vs.find((v) => v.role === 'melody') || vs.filter((v) => v.role !== 'bass' && v.role !== 'pad').sort((x, y) => y.notes.length - x.notes.length)[0] || vs[0] || null; };

// ── how alike two lines are (for tests, orders and choosing different takes) ──
/** 0…1: how much of B's rhythm and movement can be found in A. Mirrored or reversed movement counts, a little less. */
export function likeness(a: Note[], b: Note[], g: Ground): number {
  const A = ideaOf(a, g).dots, B = ideaOf(b, g).dots; if (A.length < 2 || B.length < 2) return 0; const n = Math.min(3, A.length, B.length), step = (ds: Dot[], i: number) => ds.slice(i + 1, i + n).map((d, k) => [(d.t - ds[i + k].t) / BEAT, d.h - ds[i + k].h]);
  const scores: number[] = []; for (let j = 0; j + n <= B.length; j++) { const y = step(B, j); let m = 0; for (let i = 0; i + n <= A.length; i++) { const x = step(A, i), one = (z: number[][], f: number, scale: number) => mean(x.map((q, k) => { const r = q[0] / (z[k][0] * scale || 1), rh = Math.max(0, 1 - Math.abs(Math.log2(r || 1e-3)) * 1.2), st = Math.max(0, 1 - Math.abs(q[1] - z[k][1] * f) / 3); return 0.5 * rh + 0.5 * st; })); m = Math.max(m, one(y, 1, 1), 0.92 * one(y, -1, 1), 0.92 * one([...y].reverse(), -1, 1), 0.9 * one(y, 1, 2), 0.9 * one(y, 1, 0.5)); } scores.push(m); }
  return mean(scores);
}
/** 0 = the same music, 1 = nothing in common: rhythm, contour, register and density, equally. */
export function apart(a: Note[], b: Note[], g: Ground): number {
  if (!a.length || !b.length) return a.length === b.length ? 0 : 1; const A = ideaOf(a, g), B = ideaOf(b, g), q = (i: Idea) => new Set(i.dots.map((d) => Math.round((i.at + d.t) / 240))), x = q(A), y = q(B), both = [...x].filter((t) => y.has(t)).length, rhythm = 1 - both / Math.max(1, new Set([...x, ...y]).size);
  const at = (i: Idea, z: number) => { const t = i.at + z * i.len; return i.dots.reduce((m, d) => (i.at + d.t <= t + 1 ? d : m), i.dots[0]).h; }, ca = mean(A.dots.map((d) => d.h)), cb = mean(B.dots.map((d) => d.h)), pts = [0, 0.2, 0.4, 0.6, 0.8, 1], shape = Math.min(1, mean(pts.map((z) => Math.abs(at(A, z) - ca - at(B, z) + cb))) / 3);
  const exact = a.filter((n) => b.some((m) => Math.abs(n.t - m.t) < 60 && n.p === m.p)).length / Math.max(a.length, b.length); return (rhythm + shape + Math.min(1, Math.abs(ca - cb) / 7) + Math.min(1, Math.abs(Math.log2(A.dots.length / B.dots.length)))) / 4 * 0.75 + (1 - exact) * 0.25;
}
