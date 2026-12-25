/** Experiments (§19, §23): one thing changes at a time, everything else stays the same, and you may listen before you know the names. */
import { note } from '@kit/ground';
import type { Relation, Reply } from '@kit/profile';
import { BAR } from '@kit/theory';
import type { Lane } from '@kit/types';
import { harmonize } from '@bass/model/hero';
import { EXCHANGES, KINDS } from '../library';
import { EVOLVES, roundOf, type Branch, type EvolveId } from '../model/evolve';
import { GARDEN } from '../model/garden';
import { MAGNET, MAGNETS } from '../model/magnet';
import { PLAYERS } from '../model/players';
import { RELATIONS } from '../model/relate';
import { REPLIES } from '../model/reply';
import { makeVoice, Session, type Request } from '../model/session';
import { SPACE_WAYS } from '../model/space';
import type { GardenId, Magnet, Take } from '../model/types';
import { proposals } from '../model/band';
import { store, type Idea } from './store';
import { fromPiece, guest, sound, whole, type Work } from './work';

export { EVOLVES, KINDS };
export type LabId = 'parallel' | 'garden' | 'shelf' | 'space' | 'evolve';
export const LABS: Array<{ id: LabId; name: string; icon: string }> = [{ id: 'parallel', name: '平行對話', icon: 'twin' }, { id: 'garden', name: '對位花園', icon: 'vine' }, { id: 'shelf', name: '素材館', icon: 'library' }, { id: 'space', name: '留白實驗', icon: 'thin' }, { id: 'evolve', name: '對話演化', icon: 'extend' }];
export type Dim = 'player' | 'sound' | 'reply' | 'place' | 'time' | 'count' | 'chords' | 'rhythm' | 'density';
export const DIMS: Array<{ id: Dim; name: string; hint: string }> = [{ id: 'player', name: '樂手', hint: '同一句話，十個人各自怎麼接' }, { id: 'reply', name: '回應方式', hint: '同一位樂手，換一種接法' }, { id: 'sound', name: '樂器', hint: '同樣的音，換一種聲音' }, { id: 'place', name: '音域', hint: '同一個要求，站在不同的高度' }, { id: 'time', name: '時機', hint: '早一點開口，或多等一下' }, { id: 'count', name: '聲部數', hint: '從一個人到四個人' }, { id: 'chords', name: '和聲', hint: '同一句話，底下換一組和弦' }, { id: 'rhythm', name: '節奏', hint: '一起落下，或只落在縫裡' }, { id: 'density', name: '疏密', hint: '說得少，或說得多' }];
export const desk: { lab: LabId; dim: Dim; blind: boolean; kind: string; piece: string | null; garden: GardenId | null; turn: number } = { lab: 'parallel', dim: 'player', blind: false, kind: 'answer', piece: null, garden: null, turn: 0 };

/** Somebody has to answer: when the room has nobody, a guest sits in for the experiment only. */
function room(): { w: Work; who: string; heard: string | null } { const w = store.w, who = store.who; if (who) return { w, who: who.id, heard: store.heard?.id ?? null }; const v = makeVoice(guest('storyteller')); return { w: { ...w, voices: [...w.voices, v] }, who: v.id, heard: w.voices.find((x) => x.notes.length)?.id ?? null }; }
const one = (_id: string, name: string, take: Take | undefined, who: string, x: Partial<Idea> = {}): Idea[] => (take ? [{ id: take.id, name, why: take.why, who, range: store.scope, take, ...x }] : []);
export function compareBy(dim: Dim = desk.dim) {
  desk.dim = dim; const go = () => {
    const z = room(), s = new Session(z.w), g = z.w.ground, seed = store.seed * 101, range = store.scope, p = store.target(), h = z.heard; if (!h) { store.say('先說一句，才有東西可以比較', 'warn', { label: '換你說', run: () => { store.mode('talk'); store.speak(); } }); return; }
    const to = p ? { voice: h, range: { a: p.a, b: p.b } } : { voice: h }, along = { voice: h }, reply = (x: Request) => s.ask({ who: z.who, to, range: { a: p?.a ?? 0, b: g.len }, seed, n: 1, ...x }).takes.find((t) => !t.silent), wide = (x: Request) => s.ask({ who: z.who, to: along, range, seed, n: 1, ...x }).takes[0]; let items: Idea[] = [];
    const fit = (i: Idea): Idea => { const t = i.take!, v = z.w.voices.find((q) => q.id === z.who); if (!t.notes.length) return i; const a = Math.floor(Math.min(...t.notes.map((n) => n.t)) / 960) * 960; let b = Math.ceil(Math.max(...t.notes.map((n) => n.t + n.d)) / 960) * 960; for (const n of v?.notes ?? []) if (n.t >= a && n.t < b + 960) b = Math.max(b, n.t + n.d); return { ...i, range: { a, b: Math.min(g.len, b) } }; };
    if (dim === 'player') items = PLAYERS.flatMap((q) => one('', q.name, reply({ player: q.id }), z.who, { as: q.id, inst: sound(q.sounds[0]) }).map(fit)).map((i) => ({ ...i, why: `${i.take!.name}：${i.take!.why}` }));
    else if (dim === 'reply') items = REPLIES.filter((r) => r.id !== 'rest').flatMap((r) => one('', r.name, reply({ reply: r.id as Reply }), z.who).map(fit));
    else if (dim === 'time') items = ([[-0.5, '搶先半拍'], [0, '馬上接'], [1, '等一拍'], [2, '等兩拍'], [4, '等一小節']] as const).flatMap(([wait, name]) => one('', name, reply({ wait, reply: 'continue' }), z.who).map(fit));
    else if (dim === 'place' || dim === 'density') { const m = MAGNETS.find((x) => x.id === dim)!; items = m.options.filter((o) => o.id !== 'custom').flatMap((o) => one('', o.name, wide({ magnet: { ...MAGNET, time: 'free', [dim]: o.id } as Magnet }), z.who)); }
    else if (dim === 'rhythm') items = (['together', 'interlock', 'support', 'trade', 'chase'] as Relation[]).flatMap((r) => one('', RELATIONS.find((x) => x.id === r)!.name, wide({ relation: r }), z.who));
    else if (dim === 'sound') { const v = z.w.voices.find((q) => q.id === z.who)!, t = v.notes.length ? undefined : reply({}); items = ['snd-felt-piano', 'snd-clarinet', 'snd-solo-string', 'snd-kalimba', 'snd-square-lead', 'snd-glass-breath', 'snd-nylon'].map((id) => sound(id)).filter((i) => i.id !== v.inst.id).map((inst) => ({ id: `snd-${inst.id}`, name: inst.name, why: '音一個都沒有變，只換了聲音。', who: z.who, range, inst, ...(t ? { world: { ground: g, voices: z.w.voices.map((q) => (q.id === z.who ? { ...q, inst, notes: t.notes } : q)) } } : {}) })); }
    else if (dim === 'count') {
      const lead = z.w.voices.find((v) => v.id === h)!, cast: Array<[string, Relation]> = [['storyteller', 'answer'], ['romantic', 'accompany'], ['minimalist', 'interlock']], t = new Session({ ...z.w, voices: [lead], offers: [] }); const put = (n: number, why: string) => items.push({ id: `count-${n}`, name: `${n} 個聲部`, why, who: h, range: whole(g), world: { ground: g, voices: t.project.voices } }); put(1, '只有這一句，空的地方就是空的。');
      cast.forEach(([id, rel], i) => { const v = t.addVoice({ ...guest(id), pan: [0.25, -0.25, 0.4][i] }), k = t.ask({ who: v.id, relation: rel, to: { voice: h }, range: whole(g), seed, n: 1 }).takes[0]; if (!k) return; t.accept(k.id); put(i + 2, `${v.name}加進來，負責${RELATIONS.find((x) => x.id === rel)!.name}：${k.why}`); });
    } else if (dim === 'chords') {
      const lead = z.w.voices.find((v) => v.id === h)!; items = harmonize(lead.notes, g.key, { len: g.len, feel: g.feel }).map((c) => { const g2 = { ...g, chords: c.chords, backing: [], bass: null }, vs = z.w.voices.filter((v) => v.id === h || v.player === null), jam = { ground: g2, voices: vs, range: whole(g), seed }, k = proposals('keys', PLAYERS.find((q) => q.id === 'listener')!, jam, { n: 1 }).takes[0], b = proposals('bass', PLAYERS.find((q) => q.id === 'guardian')!, jam, { n: 1 }).takes[0], lane = (id: string, name: string, role: Lane['role'], snd: string, t: Take | undefined, gain: number): Lane[] => (t ? [{ id, name, role, inst: sound(snd), notes: t.notes.map((n) => ({ ...n, id: `${id}-${n.id}` })), gain, pan: 0 }] : []); const ground = { ...g2, backing: lane('new-chords', '新的和弦', 'harmony', 'snd-tine-ep', k, 0.45), bass: lane('new-bass', '新的低音', 'bass', 'snd-finger-bass', b, 0.7)[0] ?? null }; const t = new Session({ ...z.w, ground, offers: [] }), r = t.ask({ who: z.who, to, range: { a: p?.a ?? 0, b: g.len }, seed, n: 1 }).takes.find((q) => !q.silent); if (r) t.accept(r.id); return { id: `chd-${c.id}`, name: c.name, why: c.why, who: z.who, range: whole(g), world: { ground, voices: t.project.voices } }; });
    }
    const ids = new Set<string>(); items = items.map((i, k) => { let id = i.take?.id ?? (i.id || `i${k}`); if (ids.has(id)) id = `${id}~${k}`; ids.add(id); return { ...i, id }; });
    if (z.w === store.w) { const os = s.project.offers ?? []; store.hist.now = { ...store.w, offers: [...(store.w.offers ?? []).filter((o) => !ids.has(o.take.id)), ...items.flatMap((i) => { const o = os.find((q) => q.take.id === i.id); return o ? [{ ...o, range: i.range }] : []; })].slice(-24) }; } else items = items.map((i) => (i.take ? { ...i, world: { ground: g, voices: z.w.voices.map((v) => (v.id === z.who ? { ...v, ...(i.as ? { player: i.as, name: i.name } : {}), ...(i.inst ? { inst: i.inst } : {}), notes: i.take!.notes } : v)) }, take: undefined, inst: undefined } : i));
    if (desk.blind) items = items.map((x, i) => ({ x, k: Math.sin((i + 1) * 97.1 + store.seed * 13.7) })).sort((a, b) => a.k - b.k).map((q) => q.x);
    store.offer({ key: `lab-${dim}`, items, range, blind: desk.blind, ...(items.length ? {} : { note: '這一句比不出差別，換一句試試' }), again: () => { store.seed++; go(); } });
  }; go();
}

// ── the counterpoint garden: a demonstration you can hear and change ──
const LEADS = ['counter', 'answer', 'contrary', 'solos'].flatMap((k) => EXCHANGES.filter((x) => x.kind === k && x.voices[0].role === 'melody').slice(0, 2));
export function showGarden(id: GardenId) {
  desk.garden = id; const x = LEADS[desk.turn % LEADS.length], base = fromPiece(x, [x.voices[0].id]), v = makeVoice({ ...guest('echo'), name: GARDEN.find((q) => q.id === id)!.name, inst: sound(id === 'sustained' ? 'snd-solo-string' : 'snd-clarinet'), gain: 0.75 }), s = new Session({ ...base, voices: [...base.voices, v], ties: [] } as Work), r = s.ask({ who: v.id, garden: id, rule: store.settings.rule, to: { voice: base.voices[0].id }, range: whole(base.ground), n: 1, seed: 11 + store.seed }), t = r.takes[0]; if (!t) { desk.turn++; if (desk.turn % LEADS.length) showGarden(id); else store.say(r.note ?? '這段旋律做不出這種寫法', 'warn'); return; }
  s.accept(t.id); const w = s.project as Work, ns = w.voices.find((q) => q.id === v.id)!.notes.map((n) => n.id), title = `${GARDEN.find((q) => q.id === id)!.name}`; store.beside(`garden-${id}`, { ...w, title, ground: { ...w.ground, title }, ties: t.from ? [{ from: { voice: t.from.voice, notes: t.from.notes }, to: { voice: v.id, notes: ns }, how: t.from.how }] : [] }); store.focus = v.id; if (!store.playing) void store.play(0);
}
/** The same technique, for the sentence in your own work. */
export function plantHere(id: GardenId) { store.beside('', null); store.mode('talk'); store.tab('garden'); store.grow(id); }

// ── the shelf ──
export function showPiece(id: string) { const x = EXCHANGES.find((q) => q.id === id); if (!x) return; desk.piece = id; store.beside(`piece-${id}`, fromPiece(x)); if (!store.playing) void store.play(0); }

// ── silence ──
export function emptier() { const w = store.voice(); if (!w?.notes.length) { store.say('先選一個有聲音的聲部', 'warn'); return; } const s = store.s, h = store.heardBy(w.id), range = store.scope; const items = SPACE_WAYS.flatMap((x): Idea[] => { const r = s.makeRoom(x.id, { who: w.id, range, seed: store.seed * 31, n: 1, ...(h ? { to: { voice: h } } : {}) }), t = r.takes[0]; if (t) return [{ id: t.id, name: x.name, why: t.why, who: w.id, range, take: t, ...(r.proof?.[0] ? { proof: r.proof[0] } : {}), ...(r.quiet?.length ? { quiet: r.quiet } : {}) }]; if (r.turns?.length) { const z = s.tryTurns(r.turns); return [{ id: `sp-${x.id}`, name: x.name, why: x.what, who: w.id, range: whole(w ? store.g : store.g), world: { ground: store.g, voices: z.voices, turns: r.turns } }]; } return []; }); store.hist.now = s.project as Work; store.offer({ key: 'lab-space', items, range, blind: desk.blind, again: () => { store.seed++; emptier(); } }); }

// ── evolution: branches that keep one side of the talk ──
export function branchOut(way: EvolveId) {
  const b = store.who, a = store.heard; if (!a || !b || !b.notes.length) { store.say('要先有一來一往，才長得出分支', 'info', { label: '請他們回答', run: () => store.respond() }); return; }
  const z = store.s.evolve(way, [a.id, b.id], store.scope); store.offer({ key: `evo-${way}`, range: store.scope, note: z.note, items: z.branches.map((x): Idea => ({ id: x.id, name: x.name, why: x.why, who: x.changed[0] ?? b.id, range: store.scope, world: { ground: store.g, voices: x.voices } })) }); made = z.branches;
}
let made: Branch[] = [];
/** Keeps every branch as a version of its own; the music now does not change. */
export function keepAll() { const s = store.s; if (!s.saved()) s.saveRound('分岔之前'); const parent = s.project.round; for (const b of made) s.addRound(roundOf({ ...b, id: `${b.id}-${s.project.rounds.length}`, parent }, { at: 0, turns: s.project.turns })); store.close(false); store.commit(s.project as Work, '留下分支'); store.say(`${made.length} 個分支都留下來了`); }
export { note, BAR };
