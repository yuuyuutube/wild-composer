/** Three ways to end up with a sound of your own. Every step works on the real thing, so you can leave at any moment and keep it. */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Segmented, Slider } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { makeRng } from '@core/domain/rng';
import type { Instrument } from '@kit/instrument';
import { SONGS } from '@kit/songs';
import { Act, Chips, TOOL_NAMES } from '@kit/ui/parts';
import * as carry from '../app/carry';
import { ANSWER_SONGS } from '../app/listen';
import { store } from '../app/store';
import { FAMILIES, soundById, SPECIMENS, specimenById } from '../library';
import { distance, printOf } from '../model/acoustics';
import { inherit, layerTogether } from '../model/breed';
import { evolve } from '../model/evolve';
import { PARTS, type Choice } from '../model/impossible';
import { withHuman, withMotion } from '../model/motion';
import { Art, SoundCard, useStore } from './bits';
import { OfferRow, tell } from './Change';
import { InventRows, makeOne } from './Lab';
import { Feel, Harm, Life } from './panels';
import { Ears, Wheel } from './Stage';

type Route = 'tune' | 'invent' | 'lost';
interface Step { q: string; body: () => ComponentChildren; /** Runs when the step opens. */ enter?: () => void; wheel?: boolean; ears?: boolean }
const DOORS: Array<{ id: Route; name: string; what: string; art: string }> = [{ id: 'tune', name: '替我的旋律找聲音', what: '同一句話，換一個人來說。', art: 'snd-solo-string' }, { id: 'invent', name: '做一件不存在的樂器', what: '從材料開始，最後替它取名字。', art: 'snd-creature-voice' }, { id: 'lost', name: '還沒有想法', what: '兩個選一個，選著選著就知道了。', art: 'snd-mist' }];
const go = (route: Route | null, step = 0) => { store.special = null; store.guest = null; store.close(); store.setting({ route, step }); };

export function Guide() {
  const s = useStore(), r = s.settings.route;
  if (!r) return <main class="doors workspace">{DOORS.map((d) => <button type="button" key={d.id} class="door" data-route={d.id} onClick={() => go(d.id)}><Art inst={soundById(d.art)!} size={196} /><b>{d.name}</b><span>{d.what}</span></button>)}</main>;
  const steps = ROUTES[r], k = Math.min(s.settings.step, steps.length - 1), st = steps[k];
  return <GuideStep key={`${r}${k}`} st={st} k={k} n={steps.length} r={r} />;
}
function GuideStep({ st, k, n, r }: { st: Step; k: number; n: number; r: Route }) {
  const s = useStore(); useEffect(() => { st.enter?.(); document.querySelector<HTMLElement>('.guide h2')?.focus({ preventScroll: true }); }, []);
  return <main class="guide workspace">
    <div class="guide-head"><button type="button" class="ibtn ibtn-md" aria-label="上一步" onClick={() => (k ? go(r, k - 1) : go(null))}><Icon name="left" size={20} /></button><h2 tabIndex={-1}>{st.q}</h2><div class="dots" aria-label={`${n} 步裡的第 ${k + 1} 步`}>{Array.from({ length: n }, (_, j) => <i key={j} class={j === k ? 'is-on' : j < k ? 'is-past' : ''} />)}</div></div>
    <div class={`guide-main${st.wheel === false ? ' is-flat' : ''}`}>{st.wheel !== false && <div class="guide-wheel">{st.ears !== false && <Ears />}<Wheel plain /></div>}<div class="guide-body">{st.body()}</div></div>
    {s.batch && <OfferRow />}
    <div class="guide-foot"><Act id="to-studio" onClick={() => { go(null); s.setting({ mode: 'studio' }); }}>自己來</Act>{k < n - 1 && <Act ink id="next" onClick={() => { if (s.batch && s.idea) s.take(s.idea); go(r, k + 1); }}>{r === 'lost' && k < 4 ? '跳過' : '好了，下一個'}</Act>}</div>
  </main>;
}
const pickList = (ids: string[]) => ids.map((id) => soundById(id)).filter((x): x is Instrument => !!x);
function Cards(p: { list: Instrument[]; size?: number }) { const s = useStore(); return <div class="grid-big is-guide">{p.list.map((i) => <SoundCard key={i.id} inst={i} size={p.size ?? 96} on={s.now.id === i.id || s.doc.origin.id === i.id} onHear={() => { if (s.now.id === i.id) s.sing(); else s.put(i); }} />)}</div>; }

// ── the three ways ──
function Tunes() { const s = useStore(), pick = (id: string) => { s.setting({ ear: 'phrase' }); s.context({ song: id, work: undefined }); s.sing(); }; return <><ul class="k-list">{[...ANSWER_SONGS, 'song-one-lamp', 'song-stairs', 'song-stay-a-while'].map((id) => { const x = SONGS.find((y) => y.id === id)!; return <li key={id} class={s.ctx.song === id ? 'is-now' : ''}><button type="button" class="k-list-main" data-tune={id} onClick={() => pick(id)}><b>{x.title}</b><span>{x.style}</span></button></li>; })}</ul><Act icon="folder" id="my-tune" onClick={() => s.show('source')}>用我自己的旋律</Act>{s.ctx.work && <p class="say">現在是「{s.ground?.title}」。</p>}</>; }
const FIRST_SIX = ['snd-felt-piano', 'snd-solo-string', 'snd-flute', 'snd-nylon', 'snd-square-lead', 'snd-glass-bowl', 'snd-choir', 'snd-tape-memory'];
const familyOf = () => specimenById(store.now.id)?.family ?? specimenById(store.doc.origin.id)?.family ?? store.now.family;
function Kin() { const s = useStore(), [f, setF] = useState(familyOf), kin = SPECIMENS.filter((x) => x.family === f).map((x) => x.inst); return <><Chips row label="哪一家" value={f} options={FAMILIES.map((x) => ({ id: x.id, name: x.name }))} onChange={setF} /><Cards list={kin} /><p class="say">{specimenById(s.now.id)?.inst.feel ?? FAMILIES.find((x) => x.id === f)?.about}</p></>; }
const MOODS: Array<{ id: string; name: string; do: (i: Instrument) => Instrument }> = [
  { id: 'still', name: '站著不動', do: (i) => withHuman(withMotion(withMotion(i, 'vibrato', null), 'tremolo', null), 0) }, { id: 'hand', name: '像人在彈', do: (i) => withHuman(i, 0.45) }, { id: 'sing', name: '長音會唱', do: (i) => withHuman(withMotion(i, 'vibrato', { rate: 5.2, depth: 22, delay: 0.35 }), 0.35) }, { id: 'breathe', name: '慢慢呼吸', do: (i) => withMotion(i, 'tremolo', { rate: 0.5, depth: 0.3, delay: 0 }) }, { id: 'nervous', name: '有點緊張', do: (i) => withHuman(withMotion(i, 'vibrato', { rate: 7.5, depth: 32, delay: 0 }), 0.6) }];
function Mood() { const s = useStore(), [on, setOn] = useState<string | null>(null), base = useMemo(() => s.now, []); return <><Chips label="它是什麼樣的演奏者" value={on} again options={MOODS.map((m) => ({ id: m.id, name: m.name }))} onChange={(id) => { setOn(id); const m = MOODS.find((x) => x.id === id)!; s.edit(m.name, (i) => ({ ...m.do({ ...i, layers: base.layers, play: base.play }) })); if (!s.playing) s.sing(); }} /><p class="say">音符一樣，只是每個音的力道、音準和時間不再一模一樣。</p></>; }
function InSong() { const s = useStore(); return <><Segmented label="聽誰" value={s.solo ? 'solo' : 'all'} options={[{ value: 'all', label: '大家一起' }, { value: 'solo', label: '只有它' }]} onChange={(v) => s.mix({ solo: v === 'solo' })} /><Slider label="它多大聲" min={0.2} max={1.6} step={0.02} value={s.ctx.gain} valueText={`${Math.round(s.ctx.gain * 100)}%`} onInput={(gain) => s.context({ gain })} /><p class="say">單獨聽很滿的聲音，放進歌裡常常剛好相反。</p><Act small icon="wave" onClick={() => s.show('source')}>換一首</Act></>; }
export function NameIt() { const s = useStore(), [name, setName] = useState(specimenById(s.now.id) ? `我的${s.now.name}` : s.now.name.replace(/ 改$/, '')), [note, setNote] = useState(''), kept = s.cards.find((c) => c.inst.id === s.now.id); return <div class="saveform is-guide"><div><label>名字<input id="guide-name" type="text" maxLength={40} value={name} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} /></label><label>想記住什麼<textarea rows={2} maxLength={400} value={note} onInput={(e) => setNote((e.currentTarget as HTMLTextAreaElement).value)} /></label><Act ink id="guide-keep" icon={kept ? 'check' : 'save'} onClick={() => void s.keep({ name: name.trim() || s.now.name, note, ...(kept ? { key: kept.key } : {}) })}>{kept ? '再存一次' : '收起來'}</Act></div></div>; }
function TakeIt() { const s = useStore(), h = s.home, tools = [...new Set([...(h?.tool && h.tool !== '03' ? [h.tool] : []), '01', '04', '05', '07', '08'])] as Array<'01' | '04' | '05' | '07' | '08'>; return <><p class="say">「{s.now.name}」是你的了。</p><div class="btns is-col">{tools.map((t) => <Act key={t} id={`go-${t}`} ink={t === h?.tool} onClick={() => void carry.goOn(t)}>{t === h?.tool ? `帶回「${h.title}」` : `帶去${TOOL_NAMES[t]}`}</Act>)}<Act icon="download" id="go-file" onClick={() => carry.takeInst()}>存成樂器檔</Act><Act icon="wave" onClick={() => void carry.takeWav(s.settings.ear === 'song' ? 'song' : 'phrase')}>存成 WAV</Act></div></>; }

const made: { c: Choice } = { c: { body: 'ceramic', touch: 'struck', life: 'still', room: 'ear' } };
function Body1() { const [c, set] = useState(made.c), on = (x: Choice) => { made.c = x; set(x); makeOne(x, (i) => store.put(i, '發明樂器')); }; return <><InventRows c={c} on={on} only={['body']} /><p class="say">{PARTS.body.find((o) => o.id === c.body)!.about}</p></>; }
function Body2() { const [c, set] = useState(made.c), on = (x: Choice) => { made.c = x; set(x); makeOne(x, (i) => store.put(i, '發明樂器')); }; return <><InventRows c={c} on={on} only={['touch']} /><p class="say">{PARTS.touch.find((o) => o.id === c.touch)!.about}</p><details class="more"><summary>親手畫泛音</summary><Harm plain /></details></>; }
const SECOND = ['snd-paper-flick', 'snd-sand', 'snd-mist', 'snd-bent-metal', 'snd-hollow-wood', 'snd-cricket', 'snd-choir', 'snd-liquid-drop'];
function Second() { const s = useStore(), [b, setB] = useState<Instrument | null>(null); return <><div class="grid-big is-guide">{pickList(SECOND).map((i) => <SoundCard key={i.id} inst={i} size={84} on={b === i} onHear={() => { setB(i); s.listen(i); }} />)}</div>{b && <div class="btns"><Act id="mix-in" onClick={() => { s.guest = null; const a = s.now; s.offer(`加進${b.name}`, () => [{ ...layerTogether(a, b), name: '疊在一起', why: '兩個聲音同時響，各自完整。' }, { ...inherit(a, b, 'attack-tail'), name: '借它的尾巴', why: `開頭是${a.name}，後面由${b.name}接手。` }, { ...inherit(a, b, 'body-grain'), name: '借它的表面', why: `${a.name}的身體，加上${b.name}的摩擦和碰撞。` }, { ...inherit(a, b, 'voice-place'), name: '借它的房間', why: `${a.name}被放進${b.name}待的地方。` }].map((x) => ({ ...x, why: tell(x.why, x.notes) }))); }}>把{b.name}加進來</Act></div>}</>; }
function Versions() { const s = useStore(), mine = [...s.versions].reverse().filter((v) => v.inst.id !== s.now.id).slice(0, 7); return <><div class="grid-big is-guide"><SoundCard inst={s.now} size={96} name="現在這個" on={!s.guest} onHear={() => s.listen(null)} />{mine.map((v) => <SoundCard key={v.id} inst={v.inst} size={96} on={s.guest === v.inst} onHear={() => s.listen(v.inst)} />)}</div>{s.guest ? <Act ink id="back-to" onClick={() => { const g = s.guest!; s.put(g, `回到${g.name}`); }}>回到這一個</Act> : <p class="say">{mine.length ? '每一個走過的樣子都還在。' : '還只有這一個版本。'}</p>}</>; }
function Persona() { const s = useStore(), p = s.now.play; return <><Segmented label="同時幾個音" value={p.voices} options={[{ value: 'poly', label: '可以彈和弦' }, { value: 'mono', label: '一次一個音' }]} onChange={(voices) => { s.edit('彈法', (i) => ({ ...i, play: { ...i.play, voices, glide: voices === 'mono' ? Math.max(0.06, i.play.glide) : i.play.glide } })); s.setting({ ear: voices === 'mono' ? 'legato' : 'chords' }); s.again(); }} /><Segmented label="輕彈和重彈" value={p.touch > 0.6 ? 'big' : 'small'} options={[{ value: 'big', label: '差很多' }, { value: 'small', label: '差不多' }]} onChange={(v) => { s.edit('力度反應', (i) => ({ ...i, play: { ...i.play, touch: v === 'big' ? 0.9 : 0.25 } })); s.setting({ ear: 'one', one: { len: 'short', touch: 'grow' } }); s.again(); }} /><Mood /></>; }

/** Two sounds, one question. What you keep choosing decides what you are shown next. */
const taste = { yes: [] as Instrument[], no: [] as Instrument[] };
function Duel({ n }: { n: number }) {
  const s = useStore(), pair = useMemo(() => { const seen = new Set([...taste.yes, ...taste.no].map((i) => i.id)), pool = SPECIMENS.map((x) => x.inst).filter((i) => !seen.has(i.id) && i.play.pitched && !i.roles.includes('bass')), r = makeRng(97 * (n + 1) + taste.yes.length * 13 + s.seed), score = (i: Instrument) => like(i) + r.range(0, 2), a = [...pool].sort((x, y) => score(x) - score(y))[0], b = [...pool].filter((x) => x.family !== a.family).sort((x, y) => distance(printOf(y), printOf(a)) + r.range(0, 4) - distance(printOf(x), printOf(a)))[0]; return [a, b]; }, []);
  const [heard, setHeard] = useState<Instrument[]>([]), hear = (i: Instrument) => { setHeard((h) => (h.includes(i) ? h : [...h, i])); s.listen(i); };
  return <div class="duel">{pair.map((i, k) => <div key={i.id} class="duelist"><button type="button" class={`sc-main${s.guest === i ? ' is-on' : ''}`} data-duel={k} aria-label={k ? '聽右邊的' : '聽左邊的'} aria-pressed={s.guest === i} onClick={() => hear(i)}><Art inst={i} size={168} /></button><Act id={`pick-${k}`} ink={s.guest === i} disabled={!heard.includes(i)} onClick={() => { taste.yes.push(i); taste.no.push(pair[1 - k]); go('lost', n + 1); }}>比較想聽這個</Act></div>)}</div>;
}
const like = (i: Instrument) => { const p = printOf(i); return taste.yes.reduce((a, y) => a + distance(p, printOf(y)), 0) / Math.max(1, taste.yes.length) - 0.5 * (taste.no.reduce((a, y) => a + distance(p, printOf(y)), 0) / Math.max(1, taste.no.length)); };
function Three() { const list = useMemo(() => { const seen = new Set([...taste.yes, ...taste.no].map((i) => i.id)), rest = SPECIMENS.map((x) => x.inst).filter((i) => !seen.has(i.id) && i.play.pitched).sort((a, b) => like(a) - like(b)), out: Instrument[] = taste.yes.length ? [taste.yes.at(-1)!] : []; for (const i of rest) { if (out.length >= 4) break; if (!out.some((o) => o.family === i.family)) out.push(i); } return out; }, []); return <><Cards list={list} size={120} /><p class="say">{taste.yes.length ? `你留下了${taste.yes.map((i) => i.name).join('、')}，這幾個跟它們最靠近。` : '從這幾個開始也很好。'}</p></>; }
function Grow() { const s = useStore(); return <Chips label="往哪裡長" value={null} again options={[['softer', '更柔和'], ['creature', '更像生物'], ['floating', '更漂浮'], ['grainier', '更有顆粒'], ['singing', '更會唱歌'], ['stranger', '更陌生']].map(([id, name]) => ({ id, name }))} onChange={(d) => s.offer('演化', () => evolve(s.now, d, { seed: s.seed, locks: s.doc.locks, strength: 0.6, n: 4 }), { want: 3 })} />; }

const LAST: Step[] = [{ q: '它叫什麼名字？', body: () => <NameIt />, ears: false }, { q: '接下來帶它去哪裡？', body: () => <TakeIt />, ears: false }];
const duel = (n: number): Step => ({ q: ['左邊還是右邊？', '這兩個呢？', '哪一個你會想再按一次？', '最後一次，憑直覺'][n], wheel: false, body: () => <Duel n={n} key={n} />, enter: () => { if (!n) { taste.yes = []; taste.no = []; } store.earTo('phrase'); } });
const ROUTES: Record<Route, Step[]> = {
  tune: [
    { q: '要替哪一段旋律找聲音？', body: () => <Tunes />, ears: false, enter: () => { if (!store.ctx.song && !store.ctx.work) store.context({ song: ANSWER_SONGS[0] }); store.earTo('phrase'); } },
    { q: '誰來唱，最像你想說的？', body: () => <Cards list={pickList(FIRST_SIX)} />, ears: false }, { q: '這一家裡，還有更像的嗎？', body: () => <Kin />, ears: false }, { q: '捏一捏，它該往哪裡去？', body: () => <Feel few />, ears: false }, { q: '它怎麼開始，怎麼離開？', body: () => <Life presets />, ears: false }, { q: '它是什麼樣的演奏者？', body: () => <Mood />, ears: false },
    { q: '回到歌裡，它站得住嗎？', body: () => <InSong />, ears: false, enter: () => store.earTo('song') }, ...LAST],
  invent: [
    { q: '它是什麼做的？', body: () => <Body1 />, enter: () => { store.earTo('phrase'); makeOne(made.c, (i) => store.put(i, '發明樂器')); } }, { q: '要怎麼讓它出聲？', body: () => <Body2 /> }, { q: '它怎麼活著？', body: () => <Life presets /> }, { q: '再加一種東西進去？', body: () => <Second /> }, { q: '走到現在，哪一個最像它？', body: () => <Versions /> }, { q: '它彈起來是什麼脾氣？', body: () => <Persona />, ears: false },
    { q: '請它唱一段', body: () => <Tunes />, enter: () => store.earTo('phrase') }, LAST[0], LAST[1]],
  lost: [duel(0), duel(1), duel(2), duel(3), { q: '你好像喜歡這一帶', body: () => <Three />, ears: true }, { q: '再往前走一點？', body: () => <Grow /> }, { q: '親手捏最後一下', body: () => <Feel few /> }, ...LAST],
};
