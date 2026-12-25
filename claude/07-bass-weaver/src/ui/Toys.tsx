/** 小實驗: nine questions small enough to answer with one hand. What comes out is a real line that can go into the song. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Segmented, Slider } from '@core/ui/controls';
import { BAR, BEAT, mod } from '@kit/theory';
import type { Note } from '@kit/types';
import { Act, Chips, useNarrow } from '@kit/ui/parts';
import { harmAt } from '../model/core';
import { togetherness } from '../model/lock';
import { inversions } from '../model/read';
import { pathToNext } from '../model/walk';
import type { Range } from '../model/types';
import { fromPaths } from '../app/makers';
import { store } from '../app/store';
import { answers, breaths, fewer, floor, gate, grid, heights, kickCells, low, onsets } from '../app/toys';
import { ask, whole, within } from '../app/work';
import { chordName } from './loom/paint';
import { inKey } from '../app/names';
import { useStore } from './bits';
import { Now } from './Strands';
import { Thread } from './Thread';

const TOYS: Array<{ id: string; name: string }> = [{ id: 'gate', name: '少了低音' }, { id: 'floor', name: '和弦換個底' }, { id: 'heights', name: '節奏不變' }, { id: 'one', name: '只用一個音' }, { id: 'kick', name: '踩著大鼓' }, { id: 'answer', name: '等旋律換氣' }, { id: 'walk', name: '走到下一個' }, { id: 'fewer', name: '越少越好' }, { id: 'hero', name: '低音先來' }];
export function Toys() {
  const s = useStore(), id = s.toy, w = s.w, bars4 = useMemo<Range>(() => s.range ?? { a: 0, b: Math.min(w.ground.len, 4 * BAR) }, [s.range, w.ground.len]);
  const p = { r: bars4 }; return <><Chips label="小實驗" row value={id} options={TOYS} onChange={(x) => { s.close(false); s.set({ toy: x }); }} />
    <div class="bw-toy" key={id}>{id === 'gate' ? <Gate /> : id === 'floor' ? <Floor /> : id === 'heights' ? <Heights {...p} /> : id === 'one' ? <Grid {...p} one /> : id === 'kick' ? <Grid {...p} /> : id === 'answer' ? <Answer /> : id === 'walk' ? <Walk /> : id === 'fewer' ? <Fewer /> : <Hero />}</div></>;
}
/** The real line of the experiment, always heard in a loop of its own stretch, and three ways to end: use it, keep it, start over. */
function Bench({ r, notes, name, ask: q, why, children, reset, touched }: { r: Range; notes: Note[]; name: string; ask: string; why?: string; children: ComponentChildren; reset: () => void; touched: boolean }) {
  const phone = useNarrow(), box = useRef<HTMLDivElement>(null), idea = useMemo(() => ({ id: 'toy', name, why: why ?? q, notes }), [notes, name]), tall = phone ? 124 : Math.min(360, Math.max(200, innerHeight - 560));
  useEffect(() => { store.focus(r); return () => { store.focus(null); store.close(false); }; }, [r.a, r.b]);
  useEffect(() => { if (!touched) { if (store.batch?.key === 'toy') store.close(); return; } store.batch = { key: 'toy', items: [idea], range: r, how: `小實驗：${name}` }; store.listen('toy'); }, [idea, touched]);
  return <><p class="bw-q">{q}</p><div class="bw-toyline" ref={box}><Thread g={store.w.ground} line={touched ? notes : store.w.line} range={r} h={tall} rich tune on={touched} /><Now box={box} range={r} /></div><div class="bw-toyhand">{children}</div>
    <div class="k-verdict bw-verdict"><p>{why ? inKey(why, store.g.key) : ''}</p><Act small id="reset" disabled={!touched} onClick={() => { store.close(); reset(); }}>重來</Act><Act small id="store" icon="heart" disabled={!touched} onClick={() => store.store(idea)}>收著</Act><Act ink small id="take" disabled={!touched} onClick={() => { if (!store.batch) store.batch = { key: 'toy', items: [idea], range: r, how: `小實驗：${name}` }; store.take(idea, null); reset(); }}>放進歌裡</Act></div></>;
}
const barsOf = (r: Range) => Array.from({ length: Math.ceil((r.b - r.a) / BAR) }, (_, i) => r.a / BAR + i);
const count = (ns: Note[], r: Range) => ns.filter((n) => within(n.t, r)).length;

function Gate() {
  const w = store.w, r = useMemo<Range>(() => store.range ?? { a: 0, b: Math.min(w.ground.len, 8 * BAR) }, [store.range, w.ground.len]), [off, set] = useState<ReadonlySet<number>>(new Set()), notes = useMemo(() => gate(w, r, off), [w, r, off]);
  return <Bench r={r} notes={notes} name="少了低音" ask="關掉幾個小節的低音，聽它回來的那一刻。" touched={off.size > 0} reset={() => set(new Set())}><div class="bw-cells" role="group" aria-label="哪些小節有低音">{barsOf(r).map((b) => <button type="button" key={b} data-bar={b} class={off.has(b) ? '' : 'is-on'} aria-pressed={!off.has(b)} aria-label={`第 ${b + 1} 小節${off.has(b) ? '沒有低音' : '有低音'}`} onClick={() => { const n = new Set(off); if (n.has(b)) n.delete(b); else n.add(b); set(n); }}>{b + 1}</button>)}</div></Bench>;
}
function Floor() {
  const w = store.w, g = w.ground, cs = g.chords.filter((c, i, l) => c.dur >= BEAT * 2 && l.findIndex((x) => x.sym === c.sym) === i).slice(0, 8), [i, setI] = useState(0), [deg, setDeg] = useState<number | null>(null), [up, setUp] = useState(false), c = cs[i], r = useMemo<Range>(() => (c ? { a: c.start, b: Math.min(g.len, c.start + c.dur) } : { a: 0, b: BAR }), [c?.start, g.len]), h = harmAt(g, r.a), notes = useMemo(() => (deg === null ? w.line : floor(w, r, deg, up)), [w, r, deg, up]), turn = deg === null ? undefined : inversions(notes, g).find((x) => within(x.t, r)) ?? null;
  if (!c) return <p class="bw-note">這首還不知道和弦。先換一首有和弦的歌。</p>; const names = [['根音', h.root], ['三音', h.third], ['五音', h.fifth], ['七音', h.seventh]] as const, opts = names.map(([name, pc]) => ({ id: mod(pc - h.root), name })).filter((o, k, l) => l.findIndex((x) => x.id === o.id) === k);
  return <Bench r={r} notes={notes} name="和弦換個底" ask="和弦一個音都不動，只換最下面那個。" why={turn ? turn.text : deg === 0 ? '根音在下面，和弦站得最穩。' : undefined} touched={deg !== null} reset={() => setDeg(null)}><Chips label="哪個和弦" value={i} options={cs.map((x, k) => ({ id: k, name: chordName(x.sym) }))} onChange={setI} /><div class="bw-line"><Chips label="最下面放哪個音" value={deg} options={opts} onChange={setDeg} /><Segmented label="高低" value={up ? 'u' : 'd'} options={[{ value: 'd', label: '低' }, { value: 'u', label: '高' }]} onChange={(v) => setUp(v === 'u')} /></div></Bench>;
}
const RUNGS = ['低八', '根', '三', '五', '七', '高八'];
function Heights({ r }: { r: Range }) {
  const w = store.w, base = useRef(w.line), on = useMemo(() => onsets({ ...w, line: base.current }, r), [r]), [hs, set] = useState<number[] | null>(null), v = hs ?? on.map(() => 1), notes = useMemo(() => heights(w, r, on, v), [w, r, on, hs]), el = useRef<HTMLDivElement>(null), put = (i: number, y: number) => { const n = [...v]; n[i] = Math.min(5, Math.max(0, y)); if (n[i] !== v[i] || !hs) set(n); };
  const at = (e: PointerEvent) => { const b = el.current!.getBoundingClientRect(); put(Math.min(on.length - 1, Math.max(0, Math.floor(((e.clientX - b.left) / b.width) * on.length))), Math.floor((1 - (e.clientY - b.top) / b.height) * 6)); };
  return <Bench r={r} notes={notes} name="節奏不變" ask="節奏固定，用手把每個音拉到不同的高度。" touched={!!hs} reset={() => set(null)}><div class="bw-heights" ref={el} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); }}>{on.map((_, i) => <div key={i} role="slider" tabIndex={0} data-col={i} aria-label={`第 ${i + 1} 個音的高度`} aria-valuemin={0} aria-valuemax={5} aria-valuenow={v[i]} aria-valuetext={RUNGS[v[i]]} onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); put(i, v[i] + d); } }}><i style={{ bottom: `${(v[i] / 6) * 100}%` }}>{RUNGS[v[i]]}</i></div>)}</div></Bench>;
}
function Grid({ r, one }: { r: Range; one?: boolean }) {
  const w = store.w, g = w.ground, k = useMemo(() => kickCells(g), [g]), blank = useMemo(() => Array(16).fill(0) as number[], []), [cells, set] = useState<number[]>(blank), [long, setLong] = useState(false), notes = useMemo(() => grid(w, r, cells, long, one ? 'one' : 'kick', one ? low(g.key.root) : undefined), [w, r, cells, long]), touched = cells.some(Boolean), pocket = useMemo(() => togetherness(notes.filter((n) => within(n.t, r)), g.drums), [notes]);
  const tap = (i: number) => set(cells.map((c, j) => (j === i ? (c === 0 ? 2 : c === 2 ? 1 : c === 1 ? 3 : 0) : c))), WORD = ['空', '輕', '重', '悶'];
  return <Bench r={r} notes={notes} name={one ? '只用一個音' : '踩著大鼓'} ask={one ? '只有一個音高。靠空白、輕重和長短，讓它動起來。' : '下面是大鼓的位置。跟它一起，還是躲開它？'} why={!one && touched && g.drums.length ? `${Math.round(pocket.together * 100)}% 跟鼓同時，${Math.round(pocket.fill * 100)}% 在空隙裡。` : undefined} touched={touched} reset={() => set(blank)}>
    <div class="bw-steps" role="group" aria-label="一小節十六格">{cells.map((c, i) => <button type="button" key={i} data-step={i} class={`v${c}${i % 4 === 0 ? ' is-beat' : ''}`} aria-label={`第 ${Math.floor(i / 4) + 1} 拍第 ${(i % 4) + 1} 格，${WORD[c]}${k[i] ? '，有大鼓' : ''}`} onClick={() => tap(i)}><i />{k[i] ? <em /> : null}</button>)}</div>
    <div class="bw-line"><Segmented label="長短" value={long ? 'l' : 's'} options={[{ value: 's', label: '短' }, { value: 'l', label: '連到下一個' }]} onChange={(v) => setLong(v === 'l')} />{!one && g.drums.length > 0 && <><Act small id="on-kick" onClick={() => set(k.map((x) => (x ? 2 : 0)))}>跟大鼓一起</Act><Act small id="off-kick" onClick={() => set(k.map((x, i) => (!x && i % 2 === 0 && (k[(i + 15) % 16] || k[(i + 14) % 16]) ? 2 : 0)))}>跟在後面</Act></>}</div></Bench>;
}
/** Where a gap starts, to the nearest half beat: a note that ends a hair early still means the next beat. */
const spot = (t: number) => { const h = Math.round(t / (BEAT / 2)) * (BEAT / 2); return `第 ${Math.floor(h / BAR) + 1} 小節第 ${(h % BAR) / BEAT + 1} 拍`; };
function Answer() {
  const w = store.w, g = w.ground, r = useMemo<Range>(() => store.range ?? { a: 0, b: Math.min(g.len, 8 * BAR) }, [store.range, g.len]), gaps = useMemo(() => breaths(g, r).slice(0, 12), [g, r]), [on, set] = useState<ReadonlySet<number>>(new Set()), notes = useMemo(() => answers(w, r, on), [w, r, on]);
  if (!gaps.length) return <p class="bw-note">{g.melody ? '這段旋律一直沒停，低音插不上話。換一段試試。' : '這首沒有旋律。先換一首有旋律的歌。'}</p>;
  return <Bench r={r} notes={notes} name="等旋律換氣" ask="旋律停下來的地方，讓低音說一句。" why={on.size ? `${on.size} 個地方有回應，其他時候只有長音。` : undefined} touched={on.size > 0} reset={() => set(new Set())}><div class="k-chips" role="group" aria-label="旋律停下來的地方">{gaps.map((q, i) => <button type="button" key={q.a} data-gap={i} class={`k-chip${on.has(i) ? ' is-on' : ''}`} aria-pressed={on.has(i)} onClick={() => { const n = new Set(on); if (n.has(i)) n.delete(i); else n.add(i); set(n); }}>{spot(q.a)}，停 {+((q.b - q.a) / BEAT).toFixed(1)} 拍</button>)}</div></Bench>;
}
function Walk() {
  const w = store.w, g = w.ground, turns = g.chords.slice(0, -1).filter((c, i, all) => g.chords[i + 1].sym !== c.sym && all.findIndex((x, k) => x.sym === c.sym && g.chords[k + 1].sym === g.chords[i + 1].sym) === i).slice(0, 7), [i, setI] = useState(0), [dens, setD] = useState(1), [k, setK] = useState<string | null>(null), c = turns[i], q = useMemo(() => (c ? pathToNext(ask(w, whole(g), 1), c.start) : null), [w.line, c?.start]), r = useMemo<Range>(() => (q ? { a: q.from.t, b: Math.min(g.len, q.to.t + 2 * BEAT) } : { a: 0, b: BAR }), [q?.from.t, q?.to.t]), ways = useMemo(() => (q ? fromPaths(w, r, 1, { ...q, density: dens }) : []), [w, q, dens]), x = ways.find((y) => y.id === k || y.path === k) ?? null;
  if (!c || !q) return <p class="bw-note">這首只有一個和弦，沒有下一個可以走過去。</p>; const next = g.chords[g.chords.indexOf(c) + 1];
  return <Bench r={r} notes={x?.notes ?? w.line} name="走到下一個" ask={`從 ${chordName(c.sym)} 走到 ${chordName(next.sym)}，路有很多條。`} why={x?.why} touched={!!x} reset={() => setK(null)}><Chips label="從哪個和弦出發" value={i} options={turns.map((t, n) => ({ id: n, name: `${chordName(t.sym)} 到 ${chordName(g.chords[g.chords.indexOf(t) + 1].sym)}` }))} onChange={(n) => { setK(null); setI(n); }} /><div class="bw-line"><Chips<string> label="怎麼走" value={x?.path ?? null} options={ways.map((y) => ({ id: y.path, name: y.name }))} onChange={setK} /><Segmented label="一拍走幾步" value={dens} options={[{ value: 1, label: '一拍一步' }, { value: 2, label: '兩步' }]} onChange={setD} /></div></Bench>;
}
function Fewer() {
  const w = store.w, r = store.scope, [v, set] = useState(1), notes = useMemo(() => fewer(w, r, v), [w, r.a, r.b, v]), n = count(w.line, r), m = count(notes, r);
  return <Bench r={r} notes={notes} name="越少越好" ask="慢慢拿走，停在再少一個就不成立的地方。" why={`${n} 個音，留下 ${m} 個。`} touched={v < 1} reset={() => set(1)}><Slider label="留下多少" min={0.05} max={1} step={0.05} value={v} valueText={`${m} 個音`} left="一個" right="全部" onInput={set} /></Bench>;
}
function Hero() { return <div class="bw-empty"><p class="bw-q">先有一句低音，再替它找和弦和旋律。</p><Act ink id="hero" onClick={() => { store.mode('guide'); store.set({ guide: { route: 'hero', at: 0 } }); }}>從低音開始一首歌</Act></div>; }
