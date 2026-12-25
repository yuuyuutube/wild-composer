/** Ways to get from this sound to another: grow it, roll it, cross it, keep or give back single genes, walk its family. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { IconButton, Segmented, Slider } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import type { Instrument } from '@kit/instrument';
import { Act, Chips, Offers } from '@kit/ui/parts';
import { SEATS } from '../app/listen';
import { store, type Verb } from '../app/store';
import { FAMILIES, SPECIMENS } from '../library';
import { compat, inherit, layerTogether, morph } from '../model/breed';
import { DICE, roll } from '../model/dice';
import { DIRECTIONS, evolve, mutate } from '../model/evolve';
import { GENES, genesOf, takeGene } from '../model/genes';
import { movedGenes, resetAll, resetGene } from '../model/project';
import type { GeneId } from '../model/types';
import { Art, useStore } from './bits';
import { lineageOf, Tree } from './Tree';

export const VERBS: Array<{ id: Verb; name: string; icon: string }> = [{ id: 'evolve', name: '演化', icon: 'sparkle' }, { id: 'dice', name: '骰子', icon: 'dice' }, { id: 'cross', name: '雜交', icon: 'twin' }, { id: 'genes', name: '基因', icon: 'layers' }, { id: 'family', name: '家譜', icon: 'reply' }];
const pool = () => [...SPECIMENS.map((x) => x.inst), ...store.cards.map((c) => c.inst)];

/** What was adapted or left out belongs to the description. */
export const tell = (what: string, notes: string[] = []) => `${[what, ...notes].filter(Boolean).map((t) => t.replace(/。$/, '')).join('。')}。`;
export function OfferRow() {
  const s = useStore(), b = s.batch, box = useRef<HTMLDivElement>(null); useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, [!!b]); if (!b) return null;
  return <div class="offerbox" ref={box}><Offers items={b.items} current={s.cur} sounding={s.playing} blind={b.blind} onHear={(id) => s.hear(id)} onTake={(x) => s.take(x)} onPass={(x) => s.pass(x)} onClose={() => s.close()} onMore={b.again} mine={<Art inst={s.now} size={52} />} art={(x) => <Art inst={x.inst} size={52} />} />{b.few && <p class="say is-few">{b.few}</p>}</div>;
}
export function Change() {
  const s = useStore(), v = s.settings.verb;
  return (
    <div class="change" data-verb={v ?? ''}>
      <div class="verbs"><Chips row label="變化" value={v} again options={VERBS} onChange={(x) => { s.close(); s.morphTo(null); s.setting({ verb: v === x ? null : x }); }} />{s.doc.locks.length > 0 && <span class="locked"><Icon name="pin" size={14} />鎖住{s.doc.locks.length > 3 ? ` ${s.doc.locks.length} 項` : s.doc.locks.map((g) => GENES.find((x) => x.id === g)!.name).join('、')}</span>}</div>
      {!s.batch && s.none && v !== 'family' && <p class="say is-warn">{s.none}</p>}
      {s.batch ? <OfferRow /> : v === 'evolve' ? <Evolve /> : v === 'dice' ? <Dice /> : v === 'cross' ? <Cross /> : v === 'genes' ? <Genes /> : v === 'family' ? <Family /> : null}
    </div>
  );
}
const FAR = [{ value: 0.3, label: '一點點' }, { value: 0.6, label: '一代' }, { value: 1, label: '很遠' }];
function Evolve() { const s = useStore(), [far, setFar] = useState(0.6); return <div class="evo"><Segmented label="走多遠" value={far} options={FAR} onChange={setFar} /><Chips label="往哪裡長" value={null} again options={DIRECTIONS.map((d) => ({ id: d.id, name: d.name, hint: d.about }))} onChange={(d) => s.offer(`演化：${DIRECTIONS.find((x) => x.id === d)!.name}`, () => evolve(s.now, d, { seed: s.seed, locks: s.doc.locks, strength: far, n: 4 }), { want: 3 })} /></div>; }
function Dice() {
  const s = useStore(), [need, setNeed] = useState<string | null>(null), d = DICE.find((x) => x.id === need), go = (id: string, x: { family?: string; seat?: 'melody' | 'harmony' | 'bass' | 'answer' } = {}) => s.offer(`骰子：${DICE.find((y) => y.id === id)!.name}`, () => roll(s.now, id, { seed: s.seed, locks: s.doc.locks, pool: pool(), n: 4, ...x }), { want: 3 });
  return <div class="evo"><Chips label="為了什麼" value={need} again options={DICE.map((x) => ({ id: x.id, name: x.name, hint: x.about }))} onChange={(id) => { if (DICE.find((x) => x.id === id)!.needs) setNeed(need === id ? null : id); else { setNeed(null); go(id); } }} />{d?.needs === 'family' && <Chips row label="哪一種材質" value={null} again options={FAMILIES.filter((f) => f.kind === 'material').map((f) => ({ id: f.id, name: f.name }))} onChange={(family) => go(d.id, { family })} />}{d?.needs === 'seat' && <Chips row label="哪一個位置" value={null} again options={SEATS.filter((x) => ['melody', 'harmony', 'bass', 'answer'].includes(x.id)).map((x) => ({ id: x.id as 'melody', name: x.name }))} onChange={(seat) => go(d.id, { seat })} />}</div>;
}

// ── two parents ──
/** 甲的起音＋乙的尾巴 → 留起音，借尾巴 */
const shortWay = (n: string) => { const m = /^甲的(.+)＋乙的(.+)$/.exec(n); return m ? `留${m[1]}，借${m[2]}` : n; };
export function Cross() {
  const s = useStore(), c = s.cross, b = c?.b ?? s.doc.other, can = useMemo(() => (b ? compat(s.now, b) : null), [s.now, b]), pick = () => { s.picking = { title: `和${s.now.name}配的是`, take: (i) => s.morphTo(i) }; s.show('pick'); };
  if (!b || !can) return <div class="evo"><Act icon="plus" id="mate" onClick={pick}>選另一個聲音</Act></div>;
  const names = (t: string) => t.replace(/甲/g, s.now.name).replace(/乙/g, b.name), bred = (way: string) => s.offer(names(can.ways.find((w) => w.id === way)!.name), () => (way === 'layer' ? [layerTogether(s.now, b), layerTogether(s.now, b, { mode: 'split' }), layerTogether(s.now, b, { mode: 'touch' }), layerTogether(s.now, b, { spread: 0.8, delayB: 0.03 })].map((x, k) => ({ inst: x.inst, name: ['疊在一起', '高低分開', '輕重分開', '一左一右'][k], why: tell(['兩個聲音同時響，各自完整', '', '', '兩邊各站一側，第二個晚一點點'][k], x.notes), changes: x.changes })) : [inherit(s.now, b, way), inherit(b, s.now, way)].map((x, k) => ({ inst: x.inst, name: k ? '角色對調' : '這樣配', why: tell((k ? names(can.ways.find((w) => w.id === way)!.name.replace('甲', '＃').replace('乙', '甲').replace('＃', '乙')) : names(can.ways.find((w) => w.id === way)!.name)), x.notes), changes: x.changes }))));
  const x = c?.x ?? null, m = x !== null ? morph(s.now, b, x) : null;
  return (
    <div class="cross">
      <button type="button" class="mate" onClick={pick} aria-label={`換掉${b.name}`}><Art inst={b} size={52} /><span>{b.name}</span></button>
      <div class="crossways">
        <Chips row label="怎麼配" value={null} again options={can.ways.filter((w) => w.id !== 'params' && w.id !== 'blend' && w.ok).map((w) => ({ id: w.id, name: shortWay(w.name), hint: names(w.why) }))} onChange={bred} />
        <div class="morph"><span>{s.now.name}</span><Slider label="變形" showLabel={false} min={0} max={1} step={0.01} value={x ?? 0} valueText={`${Math.round((x ?? 0) * 100)}%`} onInput={(v) => s.morphTo(b, v)} /><span>{b.name}</span><Act small disabled={x === null} onClick={() => s.morphTo(b)}>放回去</Act><Act small ink id="take-morph" disabled={x === null} onClick={() => s.takeMorph()}>停在這裡</Act></div>
        <p class="say">{m ? tell(m.how, m.notes) : can.text}</p>
      </div>
    </div>
  );
}

// ── genes ──
function Genes() {
  const s = useStore(), g = useMemo(() => genesOf(s.now), [s.now]), moved = useMemo(() => movedGenes(s.now, s.doc.origin), [s.now, s.doc.origin]), o = s.doc.other;
  return (
    <div class="genes">
      <Act small icon="undo" id="reset-all" disabled={!moved.length} onClick={() => s.edit('全部還原', (i) => resetAll(i, s.doc.origin).inst)}>全部還原</Act>
      <ul>{GENES.map((d) => { const locked = s.doc.locks.includes(d.id), m = moved.includes(d.id), id = d.id as GeneId; return <li key={d.id} data-gene={d.id} class={`${locked ? 'is-locked' : ''}${m ? ' is-moved' : ''}`}>
        <div><b title={d.about}>{d.name}</b><span>{g[id].text}</span></div>
        <IconButton icon="pin" size="sm" label={locked ? `解開${d.name}` : `鎖住${d.name}`} pressed={locked} active={locked} onClick={() => s.lock(id)} />
        <IconButton icon="dice" size="sm" label={`只變${d.name}`} disabled={locked} onClick={() => s.offer(`只變${d.name}`, () => mutate(s.now, { seed: s.seed, locks: s.doc.locks, n: 4, gene: id }), { none: `${d.name}在這個聲音裡沒有可以變的`, want: 3 })} />
        {o && <IconButton icon="hand" size="sm" label={`${d.name}換成${o.name}的`} disabled={locked} onClick={() => s.edit(`${d.name}來自${o.name}`, (i) => takeGene(o, i, id))} />}
        <IconButton icon="undo" size="sm" label={`${d.name}還原`} disabled={!m} onClick={() => s.edit(`${d.name}還原`, (i) => resetGene(i, s.doc.origin, id).inst)} />
      </li>; })}</ul>
    </div>
  );
}
function Family() {
  const s = useStore(), t = useMemo(() => lineageOf(s), [s.now, s.versions, s.cards]);
  if (t.length < 2) return <p class="say">現在只有{s.now.name}。每一次採用、雜交或另存，都會在這裡長出一枝。</p>;
  return <div class="famwrap"><Tree nodes={t} now={s.now.id} onPick={(i: Instrument) => s.put(i, `回到${i.name}`)} /><Act small icon="save" id="mark" onClick={() => s.mark(`${s.now.name.replace(/ \d+$/, '')} ${s.versions.length + 1}`)}>留住現在這個版本</Act></div>;
}
