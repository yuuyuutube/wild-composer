/** The controls of one sound: seven ways in, the same instrument underneath. */
import { useMemo, useRef, useState } from 'preact/hooks';
import { IconButton, Segmented, Slider, Switch } from '@core/ui/controls';
import { FX, fxDef, makeFx, type Fx, type FxKind, type Instrument, type InstLayer } from '@kit/instrument';
import { Act, Chips, Scope, useFrame } from '@kit/ui/parts';
import type { Tab } from '../app/store';
import { ENVELOPES, specimenById } from '../library';
import { MAX_LAYERS } from '../model/breed';
import { curveOf, LIMITS, PHASE_NAME, phaseOf, withEnv, type Env } from '../model/envelope';
import { baseFor, cutoffOf, FILTERS, logFreqs, responseOf, type Filter } from '../model/filter';
import { aliasOf, BARS, barsOf, inharmonicOf, SHAPES, spectrumOf, waveOf, withBars } from '../model/harmonics';
import { applyMacro, macroReach, MACROS, readMacros } from '../model/macros';
import { HUMAN, humanOf, MOTIONS, motionDiffers, motionOf, motionText, nextSeed, withHuman, withMotion } from '../model/motion';
import type { Bars, Change, MacroId } from '../model/types';
import { Changes, Dial, LayerPick, Row, useDrag, useStore, type Phase } from './bits';

export const TABS: Array<{ id: Tab; name: string }> = [{ id: 'feel', name: '手感' }, { id: 'life', name: '一生' }, { id: 'harm', name: '泛音' }, { id: 'filter', name: '濾鏡' }, { id: 'alive', name: '活著' }, { id: 'fx', name: '效果' }, { id: 'layers', name: '層' }];
export function Panel() { const t = useStore().settings.tab; return <>{t === 'feel' ? <Feel /> : t === 'life' ? <Life /> : t === 'harm' ? <Harm /> : t === 'filter' ? <FilterPanel /> : t === 'alive' ? <Alive /> : t === 'fx' ? <Effects /> : <Layers />}</>; }
const patch = (i: Instrument, id: string, f: (l: InstLayer) => InstLayer): Instrument => ({ ...i, layers: i.layers.map((l) => (l.id === id ? f(l) : l)) });

// ── how it feels ──
const USUAL: MacroId[] = ['bright', 'soft', 'long', 'thick', 'move', 'warm'];
export function Feel(p: { only?: MacroId[]; few?: boolean }) {
  const s = useStore(), i = s.heard, vals = useMemo(() => readMacros(i), [i]), [more, setMore] = useState(false), [open, setOpen] = useState<MacroId | null>(null), [did, setDid] = useState<Partial<Record<MacroId, Change[]>>>({}), drag = useDrag('手感'), [last, setLast] = useState<MacroId | null>(null), live = useRef(false);
  const root = specimenById(i.id) ?? specimenById(s.doc.origin.id), first = [...new Set([...(root?.knobs ?? []).filter((k): k is MacroId => MACROS.some((m) => m.id === k)), ...USUAL])].slice(0, 6), order = p.only ?? (more ? MACROS.map((m) => m.id) : first);
  const key = order.join(), reach = useMemo(() => Object.fromEntries(order.map((id) => [id, macroReach(i, id)])) as Record<MacroId, { lo: boolean; hi: boolean }>, [i, key]), locked = useMemo(() => Object.fromEntries(order.map((id) => [id, s.doc.locks.length > 0 && [-1, 1].every((x) => !applyMacro(i, id, x, s.doc.locks).changes.length)])) as Record<MacroId, boolean>, [i, key, s.doc.locks]);
  return (
    <div class="feel">
      {order.map((id) => {
        const m = MACROS.find((x) => x.id === id)!, v = vals[id], can = reach[id]!, at = v ?? 0, stuck = !can.lo && !can.hi, shut = locked[id], set = (x0: number, ph: Phase) => { const x = (x0 < at && !can.lo) || (x0 > at && !can.hi) ? at : x0; if (x === at && !live.current) return; live.current = ph !== 'done'; drag((b) => applyMacro(b, id, x, s.doc.locks).inst, ph, (c) => { setDid((d) => ({ ...d, [id]: c })); setLast(id); }); };
        return <div class={`macro${stuck || shut ? ' is-off' : ''}`} key={id} data-macro={id}>
          <button type="button" class="macro-end" aria-label={can.lo ? `${m.lo}一點` : `${m.lo}：到底了`} disabled={!can.lo || shut} onClick={() => { live.current = true; set(Math.max(-1, at - 0.1), 'done'); }}>{m.lo}{!can.lo && !shut && <small>到底了</small>}</button>
          <Slider label={m.name} showLabel={false} min={-1} max={1} step={0.02} value={v ?? 0} valueText={v === null ? '自訂' : `${m.lo} ${m.hi} ${Math.round(v * 100)}`} onInput={(x) => set(x, 'drag')} onCommit={(x) => set(x, 'done')} />
          <button type="button" class="macro-end" aria-label={can.hi ? `${m.hi}一點` : `${m.hi}：到底了`} disabled={!can.hi || shut} onClick={() => { live.current = true; set(Math.min(1, at + 0.1), 'done'); }}>{m.hi}{!can.hi && !shut && <small>到底了</small>}</button>
          <button type="button" class={`macro-num${open === id ? ' is-on' : ''}`} aria-expanded={open === id} aria-label={`${m.name}動了什麼`} title="動了什麼" onClick={() => setOpen(open === id ? null : id)}>{shut ? '鎖住' : v === null ? '自訂' : Math.round(v * 100)}</button>
          {open === id && <div class="macro-more"><p>{m.how}</p><Changes list={did[id] ?? []} /></div>}
        </div>;
      })}
      {!p.only && <Act small class="wide" icon={more ? 'up' : 'down'} onClick={() => setMore(!more)}>{more ? '少一點' : `其他 ${MACROS.length - first.length} 種`}</Act>}
      {last && open !== last && !p.few && <div class="lately"><Changes list={did[last] ?? []} /></div>}
    </div>
  );
}

// ── one life ──
const curve = (e: Env, w: number, h: number, hold = Math.max(0.5, e.a + e.d * 0.8)) => { const c = curveOf({ env: e } as never, hold, 60), end = c[c.length - 1].t; return c.map((q, k) => `${k ? 'L' : 'M'}${((q.t / end) * w).toFixed(1)} ${(h - 2 - q.v * (h - 5)).toFixed(1)}`).join(''); };
/** Shape one layer and let the others keep their relation to it. */
export function moveEnv(i: Instrument, id: string, env: Env, together: boolean): Instrument {
  const was = i.layers.find((l) => l.id === id)?.recipe.env; if (!together || !was) return withEnv(i, env, id); const k = (a: number, b: number) => b / Math.max(0.001, a);
  return { ...i, layers: i.layers.map((l) => { if (l.id === id) return withEnv({ ...i, layers: [l] }, env).layers[0]; const e = l.recipe.env, x = k(was.a, env.a), y = k(was.d, env.d), z = k(was.r, env.r); return withEnv({ ...i, layers: [l] }, { a: was.a === env.a ? e.a : e.a * x, d: was.d === env.d ? e.d : e.d * y, r: was.r === env.r ? e.r : e.r * z, s: e.s + env.s - was.s }).layers[0]; }) };
}
export function Phases() {
  const s = useStore(), el = useRef<HTMLDivElement>(null), ids = ['attack', 'decay', 'sustain', 'release'] as const;
  useFrame(s.band.awake, () => { const n = s.notes().sort((a, b) => a.age - b.age)[0], ph = n ? phaseOf(s.voice, n.age, n.held ? 1e9 : n.age - n.released, s.basePitch).id : 'over'; el.current?.querySelectorAll<HTMLElement>('[data-phase]').forEach((x) => x.classList.toggle('is-on', x.dataset.phase === ph)); });
  return <div class="phases" ref={el} aria-hidden="true">{ids.map((x) => <span key={x} data-phase={x}>{PHASE_NAME[x]}</span>)}</div>;
}
export function Life(p: { presets?: boolean }) {
  const s = useStore(), i = s.heard, id = s.layerId, e = i.layers.find((l) => l.id === id)!.recipe.env, drag = useDrag('一生'), set = (k: keyof Env) => (v: number, ph: Phase) => drag((b) => moveEnv(b, id, { ...b.layers.find((l) => l.id === id)!.recipe.env, [k]: v }, !s.layer), ph);
  const near = ENVELOPES.find((x) => (['a', 'd', 's', 'r'] as const).every((k) => Math.abs(x.env[k] - e[k]) < 0.002))?.id;
  return (
    <div class="life">
      <LayerPick all />
      <Phases />
      {!p.presets && <><Dial label="起音" value={e.a} min={LIMITS.a[0]} max={LIMITS.a[1]} log unit="毫秒" scale={1000} onInput={set('a')} /><Dial label="衰減" value={e.d} min={LIMITS.d[0]} max={LIMITS.d[1]} log unit="秒" onInput={set('d')} /><Dial label="持續" value={e.s} min={0} max={1} unit="%" scale={100} onInput={set('s')} /><Dial label="放開" value={e.r} min={LIMITS.r[0]} max={LIMITS.r[1]} log unit="秒" onInput={set('r')} /></>}
      <div class="lives">{ENVELOPES.map((x) => <button type="button" key={x.id} data-env={x.id} class={`lifebtn${near === x.id ? ' is-on' : ''}`} aria-pressed={near === x.id} title={x.about} onClick={() => { s.edit(x.name, (b) => moveEnv(b, id, x.env, !s.layer)); if (!s.playing) s.sing(); }}><svg viewBox="0 0 92 34" aria-hidden="true"><path d={curve(x.env, 92, 34)} /></svg><span>{x.name}</span></button>)}</div>
      <p class="say">{near ? ENVELOPES.find((x) => x.id === near)!.about : '拉器皿側邊的四個把手，也是在改這裡。'}</p>
    </div>
  );
}

// ── harmonics ──
const seen = (a: number) => Math.sqrt(Math.min(1, Math.max(0, a))), unseen = (y: number) => Math.min(1, Math.max(0, y)) ** 2;
const DEC = [0.05, 8] as const, dseen = (d: number) => (d ? Math.log(Math.max(DEC[0], d) / DEC[0]) / Math.log(DEC[1] / DEC[0]) : 1), dunseen = (y: number) => (y > 0.97 ? 0 : DEC[0] * (DEC[1] / DEC[0]) ** Math.max(0, y));
export function BarsField(p: { bars: Bars; kind: 'amp' | 'decay'; onDraw: (b: Bars, ph: Phase) => void }) {
  const el = useRef<HTMLDivElement>(null), last = useRef<{ k: number; y: number } | null>(null), draft = useRef<Bars | null>(null), dec = p.bars.decay ?? new Array<number>(BARS).fill(0), y = p.kind === 'amp' ? p.bars.amp.map(seen) : dec.map(dseen);
  const put = (b: Bars, k: number, v: number): Bars => (p.kind === 'amp' ? { ...b, amp: b.amp.map((x, n) => (n === k ? unseen(v) : x)) } : { ...b, decay: (b.decay ?? dec).map((x, n) => (n === k ? dunseen(v) : x)) });
  const move = (e: PointerEvent, ph: Phase) => { const r = el.current!.getBoundingClientRect(), k = Math.min(BARS - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * BARS))), v = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height)), a = last.current ?? { k, y: v }; let b = draft.current ?? p.bars; const n = Math.abs(k - a.k); for (let j = 0; j <= n; j++) b = put(b, a.k + Math.sign(k - a.k) * j, n ? a.y + ((v - a.y) * j) / n : v); last.current = { k, y: v }; draft.current = b; p.onDraw(b, ph); };
  const end = (e: PointerEvent) => { if (!last.current) return; move(e, 'done'); last.current = null; draft.current = null; };
  return <div class={`bars is-${p.kind}`} ref={el} role="group" aria-label={p.kind === 'amp' ? '十六根泛音的大小' : '每根泛音留多久'} onPointerDown={(e) => { if (e.button > 0) return; e.preventDefault(); el.current!.setPointerCapture(e.pointerId); last.current = null; draft.current = p.bars; move(e, 'drag'); }} onPointerMove={(e) => { if (last.current) move(e, 'drag'); }} onPointerUp={end} onPointerCancel={end}>
    {y.map((v, k) => <div key={k} class="bar" role="slider" tabIndex={k ? -1 : 0} aria-orientation="vertical" aria-label={`第 ${k + 1} 根`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={p.kind === 'amp' ? `${Math.round(p.bars.amp[k] * 100)}%` : dec[k] ? `${dec[k].toFixed(2)} 秒` : '跟著整個聲音'} onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? 0.04 : e.key === 'ArrowDown' ? -0.04 : 0; if (d) { e.preventDefault(); e.stopPropagation(); p.onDraw(put(p.bars, k, Math.min(1, Math.max(0, v + d))), 'done'); } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); (el.current!.children[k + (e.key === 'ArrowRight' ? 1 : -1)] as HTMLElement | undefined)?.focus(); } }}><i style={{ height: `${v * 100}%` }} /><span>{k + 1}</span></div>)}
  </div>;
}
export const Wave = ({ of, w = 160, h = 46 }: { of: number[]; w?: number; h?: number }) => <svg class="wave" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true"><path d={[...of, ...of].map((v, k, a) => `${k ? 'L' : 'M'}${((k / (a.length - 1)) * w).toFixed(1)} ${(h / 2 - v * (h / 2 - 3)).toFixed(1)}`).join('')} /></svg>;
const at = (hz: number) => Math.log(hz / 30) / Math.log(16000 / 30);
export function Lines({ inst, pitch, h = 56 }: { inst: Instrument; pitch: number; h?: number }) { const sp = useMemo(() => spectrumOf(inst, pitch), [inst, pitch]), Y = (d: number) => h - Math.max(0, Math.min(1, (d + 78) / 78)) * (h - 3); return <svg class="lines" viewBox={`0 0 300 ${h}`} preserveAspectRatio="none" role="img" aria-label="算出來的頻譜">{sp.floor.length > 1 && <path class="floor" d={`M${sp.floor.map((q) => `${(at(q.hz) * 300).toFixed(1)} ${Y(q.db).toFixed(1)}`).join('L')}L300 ${h}L0 ${h}Z`} />}{sp.lines.filter((q) => q.hz < 16000 && q.db > -78).map((q, k) => <path key={k} d={`M${(at(q.hz) * 300).toFixed(1)} ${h}V${Y(q.db).toFixed(1)}`} />)}</svg>; }
export function Spectra({ pitch }: { pitch?: number }) { const s = useStore(), i = s.voice; return <div class="spectra"><figure><Lines inst={i} pitch={pitch ?? s.basePitch} /><figcaption>算出來的</figcaption></figure><figure><Scope band={s.band} on={s.band.awake} kind="spectrum" label="現在喇叭裡的頻譜" /><figcaption>現在聽到的</figcaption></figure></div>; }
export function Harm(p: { plain?: boolean }) {
  const s = useStore(), i = s.heard, id = s.layerId, bars = useMemo(() => barsOf(i, id), [i, id]), rest = useMemo(() => inharmonicOf(i, id), [i, id]), warn = useMemo(() => aliasOf(i, s.basePitch), [i, s.basePitch]), [kind, setKind] = useState<'amp' | 'decay'>('amp'), drag = useDrag('泛音'), [note, setNote] = useState('');
  const draw = (b: Bars, ph: Phase) => drag((x) => withBars(x, id, b), ph);
  return (
    <div class="harm">
      <LayerPick />
      {!p.plain && <Segmented label="畫什麼" value={kind} options={[{ value: 'amp', label: '多大聲' }, { value: 'decay', label: '留多久' }]} onChange={setKind} />}
      <BarsField bars={bars} kind={kind} onDraw={(b, ph) => { setNote(''); draw(b, ph); }} />
      <div class="harm-wave"><Wave of={waveOf(bars)} /></div>
      <Chips row label="從一個形狀開始" value={null} again options={SHAPES.map((x) => ({ id: x.id, name: x.name, hint: x.about }))} onChange={(x) => { const sh = SHAPES.find((y) => y.id === x)!; setNote(sh.about); draw(sh.bars, 'drag'); draw(sh.bars, 'done'); }} />
      <Spectra />
      <p class="say">{note || rest.text || warn.text}</p>
    </div>
  );
}

// ── filter ──
const F = logFreqs(140, 30, 16000);
export function FilterPanel() {
  const s = useStore(), id = s.layerId, src = s.guest ?? s.idea?.inst ?? s.now, l = src.layers.find((x) => x.id === id) ?? src.layers[0], f = l.recipe.filter, pitch = s.basePitch, drag = useDrag('濾鏡'), box = useRef<SVGSVGElement>(null), held = useRef(false);
  const set = (x: Partial<Filter>, ph: Phase) => drag((b) => patch(b, l.id, (y) => ({ ...y, recipe: { ...y.recipe, filter: { ...(y.recipe.filter ?? { type: 'lowpass', base: 6, q: 0.7, keytrack: 0.8 }), ...x } } })), ph), type = (t: string) => { if (t === 'none') s.edit('拿掉濾鏡', (b) => patch(b, l.id, (y) => { const { filter: _f, filterLfo: _l, ...r } = y.recipe; return { ...y, recipe: r }; })); else s.edit(FILTERS.find((x) => x.type === t)!.name, (b) => patch(b, l.id, (y) => { const was = y.recipe.filter, def = t === 'lowpass' ? 5 : t === 'highpass' ? 2 : 3; return { ...y, recipe: { ...y.recipe, filter: { keytrack: 0.8, ...was, type: t as Filter['type'], base: was?.type === t ? was.base : def, q: t === 'bandpass' ? 1.4 : was && was.type !== 'bandpass' ? was.q : 1 } } }; })); };
  const hz = f ? cutoffOf(f, pitch) : 0, W = 300, H = 120, X = (q: number) => (Math.log(q / 30) / Math.log(16000 / 30)) * W, Y = (d: number) => 38 - Math.max(-48, Math.min(20, d)) * 1.6, resp = f ? responseOf(f, pitch, F) : F.map(() => 0), path = resp.map((d, k) => `${k ? 'L' : 'M'}${X(F[k]).toFixed(1)} ${Y(d).toFixed(1)}`).join(''), qmax = 18, qmin = f?.type === 'bandpass' ? 0.3 : 0;
  const move = (e: PointerEvent, ph: Phase) => { if (!f) return; const r = box.current!.getBoundingClientRect(), x = Math.min(1, Math.max(0.02, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), to = 30 * (16000 / 30) ** x; set({ base: baseFor(f, to, pitch), q: Math.round((qmin + (1 - Math.min(1, y / 0.8)) * (qmax - qmin)) * 100) / 100 }, ph); };
  const dot = f ? { x: X(Math.min(16000, Math.max(30, hz))), y: (1 - (Math.min(qmax, f.q) - qmin) / (qmax - qmin)) * 0.8 * H } : null;
  return (
    <div class="filt">
      <LayerPick />
      <Segmented label="濾波器" value={f?.type ?? 'none'} options={[{ value: 'none', label: '沒有' }, ...FILTERS.map((x) => ({ value: x.type as string, label: x.name }))]} onChange={type} />
      <svg ref={box} class={`resp${f ? '' : ' is-off'}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={f ? `切點 ${Math.round(hz)} Hz` : '沒有濾波器'} onPointerDown={(e) => { if (!f || e.button > 0) return; e.preventDefault(); box.current!.setPointerCapture(e.pointerId); held.current = true; move(e, 'drag'); }} onPointerMove={(e) => { if (held.current) move(e, 'drag'); }} onPointerUp={(e) => { if (held.current) { held.current = false; move(e, 'done'); } }} onPointerCancel={(e) => { if (held.current) { held.current = false; move(e, 'done'); } }}>
        {[100, 1000, 10000].map((q) => <path key={q} class="grid" d={`M${X(q)} 0V${H}`} />)}<path class="fill" d={`${path}L${W} ${H}L0 ${H}Z`} /><path class="edge" d={path} />{dot && <path class="cut" d={`M${dot.x} 0V${H}`} />}
      </svg>
      <div class="resp-foot"><span>100</span><span>1000</span><span>10000 Hz</span>{dot && <i style={{ left: `${(dot.x / W) * 100}%`, top: `${(dot.y / H) * 100}%` }} />}</div>
      {f && <><Dial id="cutoff" label="切點" value={hz} min={30} max={16000} log unit="Hz" onInput={(v, ph) => set({ base: baseFor(f, v, pitch) }, ph)} /><Dial label="共鳴" value={f.q} min={qmin} max={qmax} unit={f.type === 'bandpass' ? '' : 'dB'} onInput={(v, ph) => set({ q: v }, ph)} /><Dial label="一開始多開" value={f.env ?? 0} min={0} max={12} onInput={(v, ph) => set({ env: v }, ph)} /><Dial label="多久關上" value={f.envDecay ?? 0.3} min={0.02} max={4} log unit="秒" onInput={(v, ph) => set({ envDecay: v }, ph)} /><Dial label="跟著音高" value={f.keytrack ?? 1} min={0} max={1} unit="%" scale={100} onInput={(v, ph) => set({ keytrack: v }, ph)} /><Act small icon="ear" id="filter-ab" on={s.peek === 'filter'} onClick={() => s.setPeek(s.peek === 'filter' ? null : 'filter')}>{s.peek === 'filter' ? '正在聽沒有濾波的' : '聽沒有濾波的'}</Act></>}
      <Spectra />
      <p class="say">{f ? FILTERS.find((x) => x.type === f.type)!.about : '所有頻率都直接通過。'}</p>
    </div>
  );
}

// ── alive ──
export function Alive(p: { few?: boolean }) {
  const s = useStore(), i = s.heard, m = motionOf(i, s.layer ?? undefined), drag = useDrag('活著'), man = useMemo(() => humanOf(i), [i]);
  return (
    <div class="alive">
      <LayerPick all />
      {MOTIONS.map((d) => { const v = m[d.id], set = (k: 'rate' | 'depth' | 'delay') => (x: number, ph: Phase) => drag((b) => withMotion(b, d.id, { [k]: x }, s.layer ?? undefined), ph); return <Row key={d.id} id={`m-${d.id}`} title={`${d.name}`} end={<Switch label={d.moves} checked={!!v} onChange={(on) => s.edit(d.name, (b) => withMotion(b, d.id, on ? d.def : null, s.layer ?? undefined))} />}>
        {v && <><Dial label="速度" value={v.rate} min={d.rate[0]} max={d.rate[1]} log unit="Hz" onInput={set('rate')} /><Dial label="深度" value={v.depth} min={0} max={d.depth[1]} unit={d.unit || '%'} scale={d.unit ? 1 : 100} onInput={set('depth')} />{!p.few && <Dial label="晚點才開始" value={v.delay} min={0} max={d.delay[1]} unit="秒" onInput={set('delay')} />}<p class="say">{motionText(d.id, v)}{!s.layer && motionDiffers(i, d.id) ? '每一層不一樣。' : ''}</p></>}{!v && <p class="say">{d.about}</p>}
      </Row>; })}
      <Row id="m-human" title={HUMAN.name} end={<Act small icon="dice" onClick={() => s.edit('換一位演奏者', (b) => withHuman(b, Math.max(0.15, b.play.human), nextSeed(b.play.seed)))}>換一位演奏者</Act>}>
        <Dial label="多少" value={i.play.human} min={0} max={1} unit="%" scale={100} onInput={(v, ph) => drag((b) => withHuman(b, v), ph)} />
        <svg class="human" viewBox="0 0 280 44" aria-hidden="true">{man.map((q, k) => <ellipse key={k} cx={18 + k * 35 + q.ms * 0.35} cy={22 - q.cents * 0.8} rx={5 + q.db * 0.7} ry={4 + q.db * 0.6} />)}</svg><p class="say">{HUMAN.about}</p>
      </Row>
    </div>
  );
}

// ── effects ──
export function Effects() {
  const s = useStore(), i = s.guest ?? s.idea?.inst ?? s.now, [open, setOpen] = useState<FxKind | null>(null), drag = useDrag('效果'), free = FX.filter((d) => !i.fx.some((f) => f.kind === d.kind)), root = specimenById(i.id) ?? specimenById(s.doc.origin.id), hint = free.filter((d) => root?.knobs.includes(d.kind));
  const at = (k: FxKind, f: (x: Fx) => Fx) => (b: Instrument): Instrument => ({ ...b, fx: b.fx.map((x) => (x.kind === k ? f(x) : x)) }), shift = (k: number, d: number) => s.edit('換順序', (b) => { const fx = [...b.fx]; [fx[k], fx[k + d]] = [fx[k + d], fx[k]]; return { ...b, fx }; });
  return (
    <div class="fx">
      {i.fx.length > 0 && <Act small icon="ear" id="fx-ab" on={s.peek === 'fx'} onClick={() => s.setPeek(s.peek === 'fx' ? null : 'fx')}>{s.peek === 'fx' ? '正在聽沒有效果的' : '聽沒有效果的'}</Act>}
      <ol class="fxlist">{i.fx.map((f, k) => { const d = fxDef(f.kind), on = open === f.kind; return <li key={f.kind} data-fx={f.kind} class={f.on ? '' : 'is-off'}>
        <div class="fxhead"><Switch label={d.name} checked={f.on} onChange={(v) => s.edit(v ? `打開${d.name}` : `關掉${d.name}`, at(f.kind, (x) => ({ ...x, on: v })))} /><IconButton icon="up" size="sm" label={`${d.name}往前`} disabled={!k} onClick={() => shift(k, -1)} /><IconButton icon="down" size="sm" label={`${d.name}往後`} disabled={k === i.fx.length - 1} onClick={() => shift(k, 1)} /><IconButton icon="sliders" size="sm" label={`${d.name}的細節`} pressed={on} active={on} onClick={() => setOpen(on ? null : f.kind)} /><IconButton icon="trash" size="sm" label={`拿掉${d.name}`} onClick={() => s.edit(`拿掉${d.name}`, (b) => ({ ...b, fx: b.fx.filter((x) => x.kind !== f.kind) }))} /></div>
        <Dial label="乾濕" value={f.wet} min={0} max={1} unit="%" scale={100} onInput={(v, ph) => drag(at(f.kind, (x) => ({ ...x, wet: v })), ph)} />
        {on && d.params.map((q) => <Dial key={q.id} label={q.name} value={f.p[q.id]} min={q.min} max={q.max} log={q.log} unit={q.unit} onInput={(v, ph) => drag(at(f.kind, (x) => ({ ...x, p: { ...x.p, [q.id]: v } })), ph)} />)}
      </li>; })}</ol>
      <Row title="加一個"><Chips label="加效果" value={null} again options={[...hint, ...free.filter((d) => !hint.includes(d))].map((d) => ({ id: d.kind, name: d.name }))} onChange={(k) => { s.edit(`加上${fxDef(k).name}`, (b) => ({ ...b, fx: [...b.fx, makeFx(k)].sort((x, y) => (x.kind === k || y.kind === k ? ORDER(x.kind) - ORDER(y.kind) : 0)) })); setOpen(k); }} /></Row>
      <Dial label="音量" value={i.trim} min={-24} max={12} unit="dB" step={0.1} onInput={(v, ph) => drag((b) => ({ ...b, trim: v }), ph)} />
      <p class="say">效果是聲音做好之後的房間和鏡子。先關掉聽聽看，本體站不站得住。</p>
    </div>
  );
}
const ORDER = (k: FxKind) => FX.findIndex((d) => d.kind === k);

// ── layers ──
const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], pn = (p: number) => `${names[((p % 12) + 12) % 12]}${Math.floor(p / 12) - 1}`;
/** Two ends of one range. */
function Span(p: { label: string; lo: number; hi: number; min: number; max: number; step: number; text: (v: number) => string; onInput: (lo: number, hi: number, ph: Phase) => void }) {
  return <div class="span"><span class="dial-name">{p.label}</span><div><Slider label={`${p.label}從`} showLabel={false} min={p.min} max={p.max} step={p.step} value={p.lo} valueText={p.text(p.lo)} onInput={(v) => p.onInput(Math.min(v, p.hi), p.hi, 'drag')} onCommit={(v) => p.onInput(Math.min(v, p.hi), p.hi, 'done')} /><Slider label={`${p.label}到`} showLabel={false} min={p.min} max={p.max} step={p.step} value={p.hi} valueText={p.text(p.hi)} onInput={(v) => p.onInput(p.lo, Math.max(v, p.lo), 'drag')} onCommit={(v) => p.onInput(p.lo, Math.max(v, p.lo), 'done')} /></div><b>{p.text(p.lo)}–{p.text(p.hi)}</b></div>;
}
/** The sounding layers of another sound, with ids this instrument does not use yet. */
export const layersFrom = (src: Instrument, into: Instrument, room: number): InstLayer[] => { const ids = new Set(into.layers.map((l) => l.id)); return src.layers.filter((l) => l.on).slice(0, room).map((l) => { let id = l.id, k = 2; while (ids.has(id)) id = `${l.id}-${k++}`; ids.add(id); return { ...structuredClone(l), id, name: src.layers.length > 1 ? `${src.name}・${l.name}`.slice(0, 40) : src.name }; }); };
export function Layers() {
  const s = useStore(), i = s.guest ?? s.idea?.inst ?? s.now, [open, setOpen] = useState<string | null>(null), drag = useDrag('層'), full = i.layers.length >= MAX_LAYERS, pl = i.play;
  const set = (id: string, x: Partial<InstLayer>, ph: Phase) => drag((b) => patch(b, id, (l) => ({ ...l, ...x })), ph);
  return (
    <div class="layers">
      <ol class="fxlist">{i.layers.map((l, k) => { const on = open === l.id, solo = typeof s.peek === 'object' && s.peek?.layer === l.id; return <li key={l.id} data-layer={l.id} class={l.on ? '' : 'is-off'}>
        <div class="fxhead"><Switch label={l.name || `第 ${k + 1} 層`} checked={l.on} onChange={(v) => { if (!v && i.layers.filter((x) => x.on).length < 2) { s.say('至少要留一層有聲音', 'warn'); return; } s.edit(v ? '打開一層' : '關掉一層', (b) => patch(b, l.id, (x) => ({ ...x, on: v }))); }} />{i.layers.length > 1 && <IconButton icon="solo" size="sm" label={`只聽${l.name}`} pressed={solo} active={solo} onClick={() => s.setPeek(solo ? null : { layer: l.id })} />}<IconButton icon="sliders" size="sm" label={`${l.name}的細節`} pressed={on} active={on} onClick={() => setOpen(on ? null : l.id)} /><IconButton icon="trash" size="sm" label={`拿掉${l.name}`} disabled={i.layers.length < 2} onClick={() => { s.peek = null; s.layer = null; s.edit(`拿掉${l.name}`, (b) => { const ls = b.layers.filter((x) => x.id !== l.id); return { ...b, layers: ls.some((x) => x.on) ? ls : ls.map((x, n) => (n ? x : { ...x, on: true })) }; }); }} /></div>
        <Dial label="音量" value={l.gain} min={0} max={1.5} unit="%" scale={100} onInput={(v, ph) => set(l.id, { gain: v }, ph)} />
        {on && <><Dial label="左右" value={l.pan} min={-1} max={1} scale={100} onInput={(v, ph) => set(l.id, { pan: v }, ph)} /><Dial label="移調" value={l.semis} min={-24} max={24} step={1} unit="半音" onInput={(v, ph) => set(l.id, { semis: Math.round(v) }, ph)} /><Dial label="微調" value={l.cents} min={-50} max={50} unit="音分" onInput={(v, ph) => set(l.id, { cents: v }, ph)} /><Dial label="晚一點" value={l.delay} min={0} max={1} unit="毫秒" scale={1000} onInput={(v, ph) => set(l.id, { delay: v }, ph)} />
          <Span label="音域" lo={l.lo ?? 0} hi={l.hi ?? 127} min={0} max={127} step={1} text={pn} onInput={(lo, hi, ph) => set(l.id, { lo, hi }, ph)} /><Span label="力度" lo={l.velLo ?? 0} hi={l.velHi ?? 1} min={0} max={1} step={0.01} text={(v) => `${Math.round(v * 100)}`} onInput={(velLo, velHi, ph) => set(l.id, { velLo, velHi }, ph)} />
          <Act small icon="library" onClick={() => { s.picking = { title: `「${l.name}」換成`, take: (src) => { const n = layersFrom(src, { ...i, layers: [] }, 1)[0]; if (n) s.edit(`換成${src.name}`, (b) => patch(b, l.id, (x) => ({ ...x, name: n.name, recipe: n.recipe }))); } }; s.show('pick'); }}>換材料</Act></>}
      </li>; })}</ol>
      <Act icon="plus" id="add-layer" disabled={full} onClick={() => { s.picking = { title: '疊上哪一個聲音', take: (src) => { s.edit(`疊上${src.name}`, (b) => ({ ...b, layers: [...b.layers, ...layersFrom(src, b, 1).map((l) => ({ ...l, gain: l.gain * 0.8 }))] })); if (!s.playing) s.sing(); } }; s.show('pick'); }}>{full ? `最多 ${MAX_LAYERS} 層` : '疊一層'}</Act>
      <Row title="彈法">
        <Segmented label="同時幾個音" value={pl.voices} options={[{ value: 'poly', label: '可以彈和弦' }, { value: 'mono', label: '一次一個音' }]} onChange={(v) => s.edit('彈法', (b) => ({ ...b, play: { ...b.play, voices: v } }))} />
        {pl.voices === 'mono' && <Dial label="滑音" value={pl.glide} min={0} max={0.6} unit="毫秒" scale={1000} onInput={(v, ph) => drag((b) => ({ ...b, play: { ...b.play, glide: v } }), ph)} />}
        <Dial label="力度反應" value={pl.touch} min={0} max={1} unit="%" scale={100} onInput={(v, ph) => drag((b) => ({ ...b, play: { ...b.play, touch: v } }), ph)} />
        <Span label="音域" lo={pl.range[0]} hi={pl.range[1]} min={12} max={108} step={1} text={pn} onInput={(lo, hi, ph) => drag((b) => ({ ...b, play: { ...b.play, range: [Math.min(lo, hi - 7), Math.max(hi, lo + 7)] } }), ph)} />
      </Row>
    </div>
  );
}
