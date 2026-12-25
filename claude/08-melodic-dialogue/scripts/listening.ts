/** The ten sets of §32, played by the same engine the site uses. Runs in Chrome; scripts/listening-pack.mjs starts it and writes the files. */
import { exportWild, parseWild } from '@core/storage/wmf';
import { wav } from '@kit/io';
import { line, spell } from '@kit/line';
import { measure } from '@kit/loud';
import type { Seat } from '@kit/profile';
import { songGround, useSounds } from '@kit/songs';
import { sliceGround } from '@kit/ground';
import { BAR, chordAt, degreeOf } from '@kit/theory';
import type { Ground, Note } from '@kit/types';
import { soundById } from '@sound/library';
import { chain, guest, opening, planOf, projectOf, roleOf, sound, workOn, type Work } from '../src/app/work';
import { check, GARDEN } from '../src/model/garden';
import { PLAYERS } from '../src/model/players';
import { RELATIONS } from '../src/model/relate';
import { REPLIES } from '../src/model/reply';
import { Session, type Answered, type Request } from '../src/model/session';
import type { GardenId, OrderId, Relation, Reply } from '../src/model/types';
useSounds(soundById);

interface Item { file: string; name: string; hear: string; facts: string; notes: string; bpm: number; bars: number; seconds: number; want: number; peak: number; peakDb: number; lufs: number; sounding: number; voices: Array<{ name: string; n: number }>; readable: boolean; intact: boolean; wav: string; work: string }
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const words = (g: Ground, ns: Note[]) => (ns.length ? spell(ns, (t) => { const c = chordAt(g.chords, t); return c ? { sym: c.sym, deg: (p) => degreeOf(c, p) } : null; }).split('\n').map((x) => `  ${x}`).join('\n') : '  （沒有聲音）');
const flat = (ns: Note[]) => ns.map((n) => [n.t, n.d, n.p].join()).join('|');
let clock = 0; const tick = () => ++clock;
const out: Item[] = [];
/** `was`: what the person said first; it must still be there, note for note. */
async function put(file: string, name: string, hear: string, w: Work, o: { facts?: string; was?: { id: string; notes: Note[] } } = {}) {
  const x = await wav(planOf(w)), b = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(x.bytes.slice().buffer as ArrayBuffer), m = await measure(b), d = [b.getChannelData(0), b.getChannelData(b.numberOfChannels - 1)]; let on = 0; for (let i = 0; i < b.length; i++) if (Math.abs(d[0][i]) > 1e-4 || Math.abs(d[1][i]) > 1e-4) on++;
  const { project } = projectOf({ ...w, title: name }), text = exportWild(project), again = parseWild(text), g = w.ground;
  out.push({ file, name, hear, facts: o.facts ?? '', bpm: g.bpm, bars: g.len / BAR, seconds: b.duration, want: (g.len / 960) * (60 / g.bpm), peak: x.peak, peakDb: 20 * Math.log10(Math.max(1e-6, x.peak)), lufs: m.lufs, sounding: on / b.length, voices: w.voices.map((v) => ({ name: v.name, n: v.notes.length })), readable: again.ok, intact: !o.was || flat(w.voices.find((v) => v.id === o.was!.id)?.notes ?? []) === flat(o.was.notes),
    notes: [`${name}`, `${g.title}，${g.bpm} BPM，${g.len / BAR} 小節`, `和弦：${g.chords.map((c) => `${(c.start / BAR + 1).toFixed(2).replace(/\.?0+$/, '')} ${c.sym}`).join('、')}`, '', ...w.voices.flatMap((v) => [`${v.name}（${v.inst.name}）`, words(g, v.notes), '']), ...(g.bass ? ['歌裡的低音', words(g, g.bass.notes), ''] : []), ...(g.drums.length ? [`鼓：${g.drums.length} 下`, ''] : [])].join('\n'), wav: b64(x.bytes), work: text });
}
/** Ask, and take the first idea. Throws when there is none, so nothing empty gets into the pack. */
function take(w: Work, ask: (s: Session) => Answered): { w: Work; name: string; why: string; proof: string } {
  const s = new Session(structuredClone(w), tick), z = ask(s), t = z.takes[0]; if (!t) throw new Error(`沒有結果：${z.note ?? ''}`); const done = s.accept(t.id); if (!done.ok) throw new Error(done.note); const q = z.proof?.[0];
  return { w: { ...w, ...s.project } as Work, name: t.name, why: t.why, proof: q ? `${q.what} ${Math.round(q.before * 10) / 10} → ${Math.round(q.after * 10) / 10} ${q.unit}` : '' };
}
const ask = (r: Request) => (s: Session) => s.ask({ n: 1, seed: 7, ...r });
const lead = (w: Work) => w.voices[0], as = (w: Work, player: string, inst = PLAYERS.find((p) => p.id === player)!.sounds[0]): Work => { const p = PLAYERS.find((x) => x.id === player)!; return { ...w, voices: w.voices.map((v, i) => (i === 1 ? { ...v, player, name: p.name, inst: sound(inst) } : v)) }; };
/** Four notes over two chords, then room for somebody else. */
const four = (): Work => { const w = opening(), notes = line('B4:.5 C5:.5 D5:1 A4:1.8', { id: 'you' }); return { ...w, title: '四個音', memory: [], voices: w.voices.map((v, i) => (i ? v : { ...v, notes })) }; };
const tune = (id: string, bars: number, who = 'listener'): Work => workOn(sliceGround(songGround(id), 0, bars * BAR), { more: [guest(who)] });
const pct = (c: ReturnType<typeof check>) => `反向 ${c.contrary}%，斜向 ${c.oblique}%，同向 ${c.similar}%，平行 ${c.parallel}%`;
const BAND: Array<[Seat, string, string]> = [['answer', 'storyteller', 'snd-clarinet'], ['keys', 'listener', 'snd-tine-ep'], ['bass', 'guardian', 'snd-fretless'], ['guitar', 'trickster', 'snd-muted-gtr']];
function sit(w: Work, seats = BAND): Work { const s = new Session(structuredClone({ ...w, ground: { ...w.ground, backing: [], bass: null, drums: [] } }), tick); for (const [i, [seat, player, inst]] of seats.entries()) s.addVoice({ id: `jam-${seat}`, name: PLAYERS.find((p) => p.id === player)!.name, role: roleOf(seat), player, inst: soundById(inst) ? sound(inst) : sound(PLAYERS.find((p) => p.id === player)!.sounds[0]), gain: { answer: 0.72, keys: 0.5, bass: 0.72, guitar: 0.45 }[seat as 'answer'] ?? 0.6, pan: seat === 'bass' ? 0 : i % 2 ? 0.25 : -0.25 }); return { ...w, ...s.project } as Work; }
const seat = (w: Work, x: Seat, player: string, seed = 7) => take(w, ask({ who: x === 'drums' ? lead(w).id : `jam-${x}`, seat: x, player, seed, to: { voice: lead(w).id } }));
const order = (w: Work, id: OrderId, who: string) => take(w, (s) => s.order(id, { who, seed: 7 }));
const keep = (w: Work, name: string): Work => { const s = new Session(structuredClone(w), tick); s.saveRound(name); return { ...w, ...s.project } as Work; };

const SETS: Record<string, () => Promise<void>> = {
  async '01'() {
    const w = four(), was = { id: lead(w).id, notes: lead(w).notes }, range = { a: BAR, b: w.ground.len }, who = w.voices[1].id; await put('01-00-four-notes', '只有四個音', '先記住這四個音，後面每一段都從它開始。這也是第十一種回答「留白」：沒有人接話，聽空下來的地方。', w, { was }); let k = 1;
    for (const r of REPLIES) { if (r.id === 'rest') continue; const x = take(w, ask({ who, range, reply: r.id as Reply })); await put(`01-${String(k++).padStart(2, '0')}-${r.id}`, `${r.name}：${x.name}`, r.what, x.w, { was, facts: x.why }); }
  },
  async '02'() {
    const w = tune('song-clothesline', 8), was = { id: lead(w).id, notes: lead(w).notes }, who = w.voices[1].id; await put('02-0-original', '原本的旋律', '先聽主旋律在哪裡換氣。', w, { was }); let k = 1;
    for (const id of ['accompany', 'echo', 'answer', 'complete', 'contrast', 'interlock', 'support', 'together'] as Relation[]) { const d = RELATIONS.find((r) => r.id === id)!, x = take(w, ask({ who, relation: id })); await put(`02-${k++}-${id}`, `${d.name}：${x.name}`, `${d.what}。主旋律還聽得清楚嗎？`, x.w, { was, facts: x.why }); }
  },
  async '03'() {
    const w0 = opening(), was = { id: lead(w0).id, notes: lead(w0).notes }; let k = 1;
    for (const p of PLAYERS) { const w = as(w0, p.id), x = take(w, ask({ who: w.voices[1].id, range: { a: 2 * BAR, b: w.ground.len } })), n = x.w.voices[1].notes; await put(`03-${String(k++).padStart(2, '0')}-${p.id}`, `${p.name}：${x.name}`, p.about, x.w, { was, facts: `${x.why}。${n.length} 個音，音高 ${n.length ? `${Math.min(...n.map((q) => q.p))}–${Math.max(...n.map((q) => q.p))}` : '無'}` }); }
  },
  async '04'() {
    const w = tune('song-one-lamp', 4), was = { id: lead(w).id, notes: lead(w).notes }, who = w.voices[1].id; let k = 1;
    for (const d of GARDEN) { const x = take(w, ask({ who, garden: d.id as GardenId })); await put(`04-${String(k++).padStart(2, '0')}-${d.id}`, d.name, `${d.what}。${{ counterpoint: '聽兩條線是不是各自說得通。', harmony: '這是平行和聲，聽起來像同一條線變厚。', counterline: '這是副旋律，聽誰是主角。', filling: '這是填補，拿掉它歌仍然完整。' }[d.kind] ?? ''}`, x.w, { was, facts: `${pct(check(lead(x.w).notes, x.w.voices[1].notes, 'open', w.ground))}；${x.why}` }); }
  },
  async '05'() {
    const w = tune('song-clothesline', 8, 'dancer'), who = w.voices[1].id, full = take(w, ask({ who, relation: 'interlock' })), a = full.w.voices[1].notes.length; await put('05-1-full', '沒有留白', '第二個聲部幾乎一直在說話。', full.w, { facts: `${a} 個音` });
    const less = order(full.w, 'less', who); await put('05-2-less', '少彈一點', '同一個聲部，拿掉一部分音。', less.w, { facts: `${less.proof}；留下的音都沒有移動` }); const space = order(full.w, 'space', who); await put('05-3-space', '多留一些空間', '整段空出來，不只是音變少。', space.w, { facts: space.proof });
    const hush = take(w, ask({ who, relation: 'answer' })); await put('05-4-wait', '對方停下來才說', '主旋律說話的時候完全安靜。', hush.w, { facts: hush.why });
  },
  async '06'() {
    const w = tune('song-stairs', 8, 'explorer'), who = w.voices[1].id, base = take(w, ask({ who, relation: 'accompany' })); await put('06-0-before', '換主角之前', '主旋律一直在前面，另一位陪著。', base.w); let k = 1;
    for (const [id, name, hear] of [['twotwo', '兩小節換人', '每兩小節換一次主角，最後一起。'], ['closer', '越換越快', '換人的間隔越來越短。'], ['theyfirst', '對方先開口', '樂手先說，主旋律後來才進。']]) { const s = new Session(structuredClone(base.w), tick), t = s.planTurns(id, [lead(base.w).id, who]), z = s.useTurns(t); await put(`06-${k++}-${id}`, name, hear, { ...base.w, ...s.project } as Work, { facts: `${s.sections().map((x) => `${x.at / BAR + 1} 起「${x.title}」`).join('，')}${z.note ? `；${z.note}` : ''}` }); }
  },
  async '07'() {
    const g = sliceGround(songGround('song-under-moon'), 0, 8 * BAR), w: Work = workOn({ ...g, bass: null }, { more: [{ ...guest('guardian'), id: 'low', role: 'bass', inst: sound('snd-fretless'), pan: 0 }] }), was = { id: lead(w).id, notes: lead(w).notes }; await put('07-0-song', '歌原本的低音', '低音只負責托著和弦。', workOn(g), { was }); let k = 1;
    for (const [id, name] of [['answer', '低音等旋律停下來才回答'], ['contrast', '低音和旋律反著走'], ['support', '低音在重音上放下根']] as Array<[Relation, string]>) { const x = take(w, ask({ who: 'low', relation: id })); await put(`07-${k++}-${id}`, name, '同一條旋律，低音換一種說話的方式。', x.w, { was, facts: `${x.why}；音高 ${Math.min(...x.w.voices[1].notes.map((n) => n.p))}–${Math.max(...x.w.voices[1].notes.map((n) => n.p))}` }); }
  },
  async '08'() {
    const g = sliceGround(songGround('song-one-lamp'), 0, 8 * BAR), said = line('B4:.5 C5:.5 D5:1 A4:1.8', { id: 'you' }); let w = workOn({ ...g, melody: null, drums: [] }, { more: [guest('storyteller', { pan: -0.3 }), guest('romantic', { pan: 0.3 }), guest('echo')] }); w = { ...w, title: '傳下去', voices: w.voices.map((v, i) => (i ? v : { ...v, notes: said })) }; const was = { id: lead(w).id, notes: said }, how: string[] = [];
    let from = lead(w).id, at = 0; for (const [i, reply] of (['imitate', 'invert', 'vary'] as Reply[]).entries()) { const who = w.voices[i + 1].id, a = at + BAR * (i ? 2 : 1), x = take(w, ask({ who, reply, to: { voice: from, range: { a: at, b: a } }, range: { a, b: a + 2 * BAR } })); how.push(`${w.voices[i + 1].name}在第 ${a / BAR + 1} 小節：${x.why}`); w = x.w; from = who; at = a; }
    await put('08-1-passing', '四個音傳過三個人', '同一個動機先照著說，再反過來，最後變一個樣子。還認得出來嗎？', w, { was, facts: how.join('；') });
  },
  async '09'() {
    let w = sit(opening()); w = { ...w, title: '三輪排練' }; const was = { id: lead(w).id, notes: lead(w).notes }, said: string[] = [], act = (x: { w: Work; name: string }, who: string) => { w = x.w; said.push(`${who}：${x.name}`); };
    act(seat(w, 'answer', 'storyteller'), '說書人'); act(seat(w, 'keys', 'listener'), '傾聽者'); w = keep(w, '第 1 輪'); await put('09-1-round', '第 1 輪', '只有回答和鍵盤。', w, { was, facts: said.splice(0).join('，') });
    act(seat(w, 'bass', 'guardian'), '守護者'); act(seat(w, 'drums', 'dancer'), '舞者'); w = keep(w, '第 2 輪'); await put('09-2-round', '第 2 輪', '低音和鼓進來，前一輪的音沒有變。', w, { was, facts: said.splice(0).join('，') });
    act(seat(w, 'guitar', 'trickster'), '搗蛋鬼'); const l = order(w, 'less', 'jam-keys'); act(l, `對傾聽者說「少彈一點」（${l.proof}）`); w = keep(w, '第 3 輪'); await put('09-3-round', '第 3 輪', '吉他進來，鍵盤讓出位置。', w, { was, facts: said.splice(0).join('，') });
    await put('09-4-whole', '三輪接起來', '從安靜到熱鬧，中間不停。', chain(w, w.rounds.map((r) => r.id)), { facts: `${w.rounds.length} 輪` });
  },
  async '10'() {
    const g = sliceGround(songGround('song-second-cup'), 0, 8 * BAR); let w = sit({ ...workOn(g), title: '一起寫的一段' }); const own = structuredClone(w), was = { id: lead(w).id, notes: lead(w).notes };
    w = seat(w, 'keys', 'listener').w; w = keep(w, '開頭'); w = seat(w, 'bass', 'guardian').w; w = take(w, ask({ who: 'jam-answer', relation: 'complete' })).w; w = keep(w, '有人回答'); w = seat(w, 'drums', 'dancer').w; w = seat(w, 'guitar', 'trickster').w; w = take(w, ask({ who: 'jam-answer', relation: 'together' })).w; w = keep(w, '一起'); const s = new Session(structuredClone(w), tick); s.rest(['jam-guitar', 'jam-answer'], { a: 0, b: w.ground.len }); w = { ...w, ...s.project, ground: { ...w.ground, drums: [] } } as Work; w = keep(w, '只剩原本的人');
    const all = chain(w, w.rounds.filter((r) => ['開頭', '有人回答', '一起', '只剩原本的人'].includes(r.name)).map((r) => r.id)); await put('10-1-seed', '出發點', '只有主旋律。', own, { was }); await put('10-2-whole', '一起寫的一段', '同一條旋律走四次，每次身邊的人不同。聽第三次最滿、第四次又安靜下來。', all, { facts: `四段：開頭、有人回答、一起、只剩原本的人；主旋律每次都相同` });
  },
};
(window as unknown as { go: unknown }).go = async (id: string) => { out.length = 0; await SETS[id](); return out; };
