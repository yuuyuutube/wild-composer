/** Ten small experiments. Each one works on real sounds, and whatever comes out can go back on the wheel. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { IconButton, Segmented, Slider } from '@core/ui/controls';
import type { Instrument } from '@kit/instrument';
import { Act, Chips, Scope } from '@kit/ui/parts';
import { makeRng } from '@core/domain/rng';
import { onePlan, SEATS, seatLane, type Seat } from '../app/listen';
import { store } from '../app/store';
import { soundById, SPECIMENS, specimenById } from '../library';
import { evolve } from '../model/evolve';
import { aliasOf } from '../model/harmonics';
import { anyChoice, inventor, PARTS, type Choice } from '../model/impossible';
import { applyMacro, describe, MACROS, readMacros, visible } from '../model/macros';
import type { MacroId } from '../model/types';
import { Art, Changes, SoundCard, useDrag, useReveal, useStore } from './bits';
import { OfferRow } from './Change';
import { Harm, Life, Lines } from './panels';
import { EarMore, Ears, Wheel } from './Stage';

export const LABS = [{ id: 'worlds', name: '平行樂器' }, { id: 'same', name: '同一個音' }, { id: 'life', name: '聲音的一生' }, { id: 'paint', name: '畫泛音' }, { id: 'strange', name: '從溫柔到陌生' }, { id: 'single', name: '一次只動一個' }, { id: 'blind', name: '沒有名字的聲音' }, { id: 'place', name: '找到位置' }, { id: 'invent', name: '發明樂器' }, { id: 'spectrum', name: '看頻譜' }] as const;
/** Sounds as different from each other as this shelf has. */
export const CONTRAST = ['snd-felt-piano', 'snd-glass-bowl', 'snd-whistle', 'snd-creature-voice', 'snd-marimba', 'snd-tape-memory', 'snd-paper-reed', 'snd-square-lead', 'snd-choir', 'snd-nylon'];
const known = (ids: string[], n: number): Instrument[] => { const a = ids.map(soundById).filter((x): x is Instrument => !!x), seen = new Set(a.map((x) => x.id)), fam = new Set(SPECIMENS.filter((x) => seen.has(x.id)).map((x) => x.family)); for (const x of SPECIMENS) { if (a.length >= n) break; if (!seen.has(x.id) && !fam.has(x.family)) { fam.add(x.family); a.push(x.inst); } } return a.slice(0, n); };
const contrast = (n: number) => known(CONTRAST, n);
export const keepIt = (i: Instrument) => { store.guest = null; store.special = null; if (i === store.now) { store.setting({ mode: 'studio' }); return; } store.put(i, `從實驗室拿來${i.name}`, { sing: false }); store.setting({ mode: 'studio' }); store.say(`${i.name}放上陶輪了`); };

/** One experiment. What it changed about listening is put back when it closes, before the next one opens. */
function Bench({ id }: { id: string }) {
  const s = store, Body = BODIES[id] ?? Worlds, ear = useMemo(() => s.settings.ear, []);
  useEffect(() => () => { s.secret = false; s.special = null; s.guest = null; s.batch = null; s.cur = null; s.solo = false; if (s.settings.ear !== ear) s.setting({ ear }); if (s.playing) s.again(); else s.emit(); }, []);
  return <section class="bench" data-bench={id}><Body /></section>;
}
export function Lab() {
  const s = useStore(), id = s.settings.lab, nav = useReveal<HTMLElement>(id);
  return <main class="lab workspace"><nav class="labs" aria-label="實驗" ref={nav}>{LABS.map((x) => <button type="button" key={x.id} data-lab={x.id} class={`labdoor${x.id === id ? ' is-on' : ''}`} aria-pressed={x.id === id} onClick={() => s.setting({ lab: x.id })}>{x.name}</button>)}</nav><Bench key={id} id={id} /></main>;
}
const take = (i: Instrument, id = 'lab-take') => <Act ink small id={id} onClick={() => keepIt(i)}>拿去雕</Act>;

// ── one tune, many instruments ──
function Worlds() {
  const s = useStore(), [set, setSet] = useState<Instrument[]>(() => [s.now, ...contrast(6).filter((x) => x.id !== s.now.id)].slice(0, 6)), [blind, setBlind] = useState<number[] | null>(null), cur = s.guest ?? s.now, g = s.ground;
  useEffect(() => { if (!s.ctx.song && !s.ctx.work) s.ctx = { ...s.ctx, song: 'song-second-cup' }; if (s.settings.ear !== 'song') s.setting({ ear: 'song' }); s.emit(); }, []);
  const order = blind ?? set.map((_, k) => k), notes = g ? seatLane(g, s.ctx.place)?.notes.length ?? 0 : 0;
  return <>
    <div class="bench-top"><h2>音符完全沒有變，為什麼像不同的世界？</h2><EarMore /></div>
    <div class="grid-big" data-blind={!!blind}>{order.map((k, n) => { const i = set[k]; return <div class="world" key={i.id}>{blind ? <button type="button" class={`sc-main is-blind${cur === i ? ' is-on' : ''}`} data-world={n} aria-pressed={cur === i} onClick={() => s.listen(i)}><b>{n + 1}</b></button> : <SoundCard inst={i} size={156} on={cur === i} onHear={() => s.listen(i)} />}{!blind && set.length > 2 && <IconButton icon="close" size="sm" label={`拿掉${i.name}`} onClick={() => { setSet(set.filter((x) => x !== i)); if (cur === i) s.listen(null, false); }} />}</div>; })}{!blind && set.length < 10 && <button type="button" class="world-add" aria-label="加一件樂器" onClick={() => { s.picking = { title: '再請誰來演奏', take: (i) => { if (!set.includes(i)) setSet([...set, i]); s.listen(i); } }; s.show('pick'); }}>＋</button>}</div>
    <div class="bench-foot"><p class="say">{notes} 個音，音高、時間和力度都一樣。</p><Act small id="blind" on={!!blind} onClick={() => { s.secret = !blind; if (blind) { setBlind(null); s.emit(); } else { const r = makeRng(s.seed + 7), o = set.map((_, k) => k).sort(() => r.next() - 0.5); s.seed++; setBlind(o); s.listen(set[o[0]]); } }}>{blind ? '揭曉' : '遮起來聽'}</Act><Act small icon="heart" onClick={() => s.pair()}>記住這個搭配</Act>{!blind && take(cur)}</div>
  </>;
}
// ── A ──
function Same() {
  const s = useStore(), set = useMemo(() => contrast(12).filter((i) => i.play.range[0] <= 60 && i.play.range[1] >= 60).slice(0, 8), []), [p, setP] = useState(60), cur = s.guest ?? set[0];
  useEffect(() => { s.special = () => onePlan(s.voice, { pitch: p, len: 'long', touch: 'mid' }); s.emit(); }, [p]);
  return <><div class="bench-top"><h2>都是同一個音，哪裡不一樣？</h2><Chips row label="哪一個音" value={p} options={[{ id: 48, name: '低' }, { id: 60, name: '中' }, { id: 72, name: '高' }]} onChange={(v) => { setP(v); s.special = () => onePlan(s.voice, { pitch: v, len: 'long', touch: 'mid' }); s.again(); }} /></div>
    <div class="grid-big">{set.map((i) => <SoundCard key={i.id} inst={i} size={156} on={s.guest === i} onHear={() => { s.guest = i; s.sing(); s.emit(); }} />)}</div>
    <div class="bench-foot"><div class="pairwave"><Lines inst={cur} pitch={p} /></div><p class="say">{specimenById(cur.id)?.made}</p>{take(cur)}</div></>;
}
// ── B, C ──
const OnWheel = (p: { q: string; children: preact.ComponentChildren; ear?: boolean }) => { const s = useStore(); return <><div class="bench-top"><h2>{p.q}</h2>{p.ear !== false && <Ears />}</div><div class="bench-two"><Wheel /><div class="bench-side">{p.children}</div></div>{s.batch && <OfferRow />}</>; };
const LifeLab = () => <OnWheel q="材料不變，只換它活著的方式"><Life /></OnWheel>;
const Paint = () => <OnWheel q="親手畫出一個聲音"><Harm /></OnWheel>;
// ── D ──
function Strange() {
  const s = useStore(), [seed, setSeed] = useState(3), start = useMemo(() => s.now, []), chain = useMemo(() => { const out = [start]; for (let k = 0; k < 5; k++) { const c = evolve(out[k], k % 2 ? 'stranger' : 'wild', { seed: seed + k * 31, strength: 0.35 + k * 0.1, n: 1, locks: s.doc.locks })[0]; if (!c) break; out.push(c.inst); } return out; }, [start, seed]), [at, setAt] = useState(0), go = (k: number) => { setAt(k); s.listen(k ? chain[k] : start === s.now ? null : start); };
  return <><div class="bench-top"><h2>走到哪一步，你就認不出它了？</h2><Ears /></div><div class="bench-two is-wide"><Wheel plain /><div class="bench-side"><div class="steps">{chain.map((i, k) => <button type="button" key={i.id} data-step={k} class={`sc-main${k === at ? ' is-on' : ''}`} aria-pressed={k === at} onClick={() => go(k)}><Art inst={i} size={64} /></button>)}</div><Slider label="多陌生" min={0} max={chain.length - 1} step={1} value={at} onInput={go} /><p class="say">{at ? `${[...new Set(visible(describe(chain[at - 1], chain[at])).map((c) => c.name))].slice(0, 3).join('、')}不一樣了。` : `出發點是${start.name}。`}</p><div class="btns"><Act small icon="dice" onClick={() => { setSeed(seed + 101); setAt(0); s.listen(null, false); }}>換一條路</Act>{at > 0 && take(chain[at])}</div></div></div></>;
}
// ── E ──
function Single() {
  const s = useStore(), [id, setId] = useState<MacroId>('bright'), start = useMemo(() => s.now, [id]), [log, setLog] = useState<Array<{ v: number; i: Instrument }>>([]), m = MACROS.find((x) => x.id === id)!, v = readMacros(s.now)[id], drag = useDrag(m.name), set = (x: number, ph: 'drag' | 'done') => { drag((b) => applyMacro(b, id, x, s.doc.locks).inst, ph); if (ph === 'done') setLog((l) => [...l, { v: x, i: s.now }].slice(-6)); };
  useEffect(() => setLog([]), [id]);
  return <OnWheel q="只准動一個，聽它牽動了什麼"><Chips label="動哪一個" value={id} options={MACROS.map((x) => ({ id: x.id, name: x.name }))} onChange={setId} /><div class="single"><Slider label={m.name} showLabel={false} left={m.lo} right={m.hi} min={-1} max={1} step={0.02} value={v ?? 0} onInput={(x) => set(x, 'drag')} onCommit={(x) => set(x, 'done')} /></div><p class="say">{m.how}</p><div class="soundrow"><SoundCard inst={start} id="before" name="一開始" size={56} on={s.now === start} onHear={() => s.listen(start)} />{log.map((x, k) => <SoundCard key={k} id={`log-${k}`} inst={x.i} name={String(Math.round(x.v * 100))} size={56} onHear={() => s.listen(x.i)} />)}</div><Changes list={visible(describe(start, s.now))} /></OnWheel>;
}
// ── F ──
function Blind() {
  const s = useStore(), [round, setRound] = useState(1), [like, setLike] = useState<number | null>(null), set = useMemo(() => { const r = makeRng(round * 977 + s.now.id.length), pool = SPECIMENS.filter((x) => x.inst.roles.some((q) => q === 'lead' || q === 'harmony')).map((x) => x.inst), out: Instrument[] = []; while (out.length < 4) { const x = r.pick(pool); if (!out.includes(x) && !out.some((y) => y.family === x.family)) out.push(x); } return out; }, [round]), cur = set.indexOf(s.guest!); s.secret = like === null;
  return <><div class="bench-top"><h2>只用耳朵，哪一個你想再聽一次？</h2><Ears /></div>
    <div class="grid-big is-four">{set.map((i, k) => like !== null ? <SoundCard key={k} id={`blind-${k}`} inst={i} size={132} on={k === cur} onHear={() => s.listen(i)} /> : <button type="button" key={k} data-blind={k} class={`sc-main is-blind${k === cur ? ' is-on' : ''}`} aria-pressed={k === cur} onClick={() => s.listen(i)}><b>{k + 1}</b></button>)}</div>
    <div class="bench-foot"><p class="say">{like !== null ? `你選了${set[like].name}。${set[like].feel}` : '名字、材質和樣子都收起來了。'}</p>{like === null ? <Act ink small id="reveal" disabled={cur < 0} onClick={() => setLike(cur)}>就是這個</Act> : <><Act small onClick={() => { setLike(null); setRound(round + 1); s.listen(null, false); s.band.stop(); }}>再一輪</Act>{take(set[Math.max(0, cur)])}</>}</div></>;
}
// ── G ──
const NOTED: Record<string, Partial<Record<Seat, 'yes' | 'no'>>> = {};
function Place() {
  const s = useStore(), [, draw] = useState(0), g = s.ground, seats = g ? SEATS.filter((x) => seatLane(g, x.id)) : [], n = (NOTED[s.now.id] ??= {}); useEffect(() => { if (!s.ctx.song && !s.ctx.work) s.ctx = { ...s.ctx, song: 'song-under-moon' }; if (s.settings.ear !== 'song') s.setting({ ear: 'song' }); s.emit(); }, []);
  const mark = (id: Seat, v: 'yes' | 'no') => { n[id] = n[id] === v ? undefined : v; draw((x) => x + 1); };
  return <><div class="bench-top"><h2>它適合坐在哪裡？</h2><Act small icon="wave" onClick={() => s.show('source')}>{g?.title ?? '選一首歌'}</Act><Act small icon="solo" on={s.solo} onClick={() => s.mix({ solo: !s.solo })}>只聽它</Act></div>
    <div class="bench-two"><Wheel /><ul class="seats">{seats.map((x) => <li key={x.id} class={s.ctx.place === x.id ? 'is-on' : ''}><button type="button" data-seat={x.id} aria-pressed={s.ctx.place === x.id} onClick={() => { s.context({ place: x.id }); if (!s.playing) s.sing(); }}><b>{x.name}</b><span>{x.about}</span></button><IconButton icon="check" size="sm" label={`${x.name}適合`} pressed={n[x.id] === 'yes'} active={n[x.id] === 'yes'} onClick={() => mark(x.id, 'yes')} /><IconButton icon="close" size="sm" label={`${x.name}不適合`} pressed={n[x.id] === 'no'} active={n[x.id] === 'no'} onClick={() => mark(x.id, 'no')} /></li>)}</ul></div>
    <div class="bench-foot"><p class="say">{Object.values(n).some((v) => v === 'yes') ? `適合：${SEATS.filter((x) => n[x.id] === 'yes').map((x) => x.name).join('、')}` : '單獨聽最漂亮的，不一定是最適合這裡的。'}</p><Act small icon="heart" onClick={() => s.pair()}>記住這個位置</Act></div></>;
}
// ── H ──
const ROWS: Array<{ k: keyof Choice; q: string }> = [{ k: 'body', q: '身體' }, { k: 'touch', q: '發聲' }, { k: 'life', q: '活著' }, { k: 'room', q: '房間' }];
export function InventRows(p: { c: Choice; on: (c: Choice) => void; only?: Array<keyof Choice> }) { return <div class="invent">{ROWS.filter((r) => !p.only || p.only.includes(r.k)).map((r) => <div key={r.k} data-row={r.k}><h3>{r.q}</h3><Chips label={r.q} value={p.c[r.k]} options={PARTS[r.k].map((o) => ({ id: o.id, name: o.name, hint: o.about }))} onChange={(v) => p.on({ ...p.c, [r.k]: v })} /></div>)}</div>; }
export const makeOne = (c: Choice, take?: (i: Instrument) => void) => store.offer('發明樂器', () => inventor(c, store.seed, 4).map((x) => ({ ...x, name: x.inst.name })), { match: true, ...(take ? { take: (x) => { store.batch = null; store.cur = null; take(x.inst); } } : {}) });
function Invent() {
  const s = useStore(), [c, setC] = useState<Choice>({ body: 'glass', touch: 'blown', life: 'breathe', room: 'cave' }), go = (x: Choice) => { setC(x); makeOne(x, keepIt); }, about = (['body', 'touch'] as const).map((k) => PARTS[k].find((o) => o.id === c[k])!.about).join('');
  return <><div class="bench-top"><h2>什麼樣的東西，還沒有人演奏過？</h2><Ears /></div><div class="bench-two"><Wheel plain /><div class="bench-side"><InventRows c={c} on={(x) => { setC(x); if (s.batch) makeOne(x, keepIt); }} /><p class="say">{about}</p><div class="btns is-foot">{!s.batch && <Act ink id="make" onClick={() => go(c)}>做出來</Act>}<Act icon="dice" onClick={() => go(anyChoice(s.seed + 13))}>隨便配</Act></div></div></div>{s.batch && <OfferRow />}</>;
}
// ── spectrum ──
function Spectrum() {
  const s = useStore(), o = s.doc.other ?? s.doc.origin, [p, setP] = useState(() => s.basePitch), [view, setView] = useState<'spectrum' | 'wave'>('spectrum'), two = o !== s.now, hear = (i: Instrument) => { s.special = () => onePlan(s.fair(i), { pitch: p, len: 'long', touch: 'mid' }); s.guest = i === s.now ? null : i; s.sing(); s.emit(); };
  const fig = (i: Instrument, id: string) => <figure key={id}><button type="button" class="mate" data-spec={id} onClick={() => hear(i)} aria-label={`聽${i.name}`}><Art inst={i} size={52} /><span>{i.name}</span></button><Lines inst={i} pitch={p} h={110} /></figure>;
  return <><div class="bench-top"><h2>耳朵聽到的差別，長在哪裡？</h2>{!two && <Act small icon="plus" onClick={() => { s.picking = { title: '和誰比', take: (i) => s.hold(i) }; s.show('pick'); }}>找一個來比</Act>}</div>
    <div class="specs">{fig(s.now, 'now')}{two && fig(o, 'other')}<div class="specaxis"><span style={{ left: '19%' }}>100</span><span style={{ left: '56%' }}>1000</span><span style={{ left: '92%' }}>10000 Hz</span></div></div>
    <Slider label="音高" min={24} max={96} step={1} value={p} valueText={`${['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][p % 12]}${Math.floor(p / 12) - 1}`} onInput={setP} />
    <div class="live"><div class="livehead"><Segmented label="現在聽到的" value={view} options={[{ value: 'spectrum', label: '頻譜' }, { value: 'wave', label: '波形' }]} onChange={setView} /><span>現在聽到的</span></div><Scope band={s.band} on={s.band.awake} kind={view} label="現在喇叭裡的聲音" /></div>
    <p class="say">上面是從參數算出來的，下面是喇叭真的在響的。{aliasOf(s.now, p).text}</p></>;
}
const BODIES: Record<string, () => preact.JSX.Element> = { worlds: Worlds, same: Same, life: LifeLab, paint: Paint, strange: Strange, single: Single, blind: Blind, place: Place, invent: Invent, spectrum: Spectrum };
