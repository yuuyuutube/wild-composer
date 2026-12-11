/** Studio 花園: nursery + family tree │ the specimen, its candidates │ genes, evolve, grow, crossbreed, toolbox; journey below. */
import { useMemo, useState } from 'preact/hooks';
import { Segmented } from '@core/ui/controls';
import { useGarden } from '../app/store';
import { AMPLITUDES, DIRECTIONS, type Candidate, type Direction } from '../engine/evolve';
import { GROW_DIRS, type GrowDir } from '../engine/grow';
import { CROSS_METHODS, COUNT_RULES, cutPoints, type CountRule, type CrossMethod } from '../engine/cross';
import { describeLocks } from '../engine/locks';
import { CATEGORIES, seedById, seedMel } from '../engine/seeds';
import { childrenOf, revById } from '../engine/garden';
import { ORIGIN_NAMES, BAR, type Mel, type Revision } from '../engine/types';
import { Btn, HandTools, Ico, NoteView, Plant, PlayBtn, barsText } from './parts';
import { JourneyStrip } from './Journey';
import { STAMPS } from '@core/domain/stamps';

export type Side = 'nursery' | 'family';
export type Tool = 'genes' | 'evolve' | 'grow' | 'cross' | 'craft';

export function Studio({ mobileTab }: { mobileTab: 'left' | 'center' | 'right' }) {
  const s = useGarden();
  const [side, setSide] = useState<Side>(s.garden.revisions.length ? 'family' : 'nursery');
  const [tool, setTool] = useState<Tool>('evolve');
  return (
    <div class={`studio show-${mobileTab}`}>
      <aside class="st-left" aria-label="育苗室與家族樹">
        <Segmented label="左側" value={side} onChange={setSide} options={[{ value: 'family', label: '家族樹' }, { value: 'nursery', label: '育苗室' }]} />
        {side === 'nursery' ? <Nursery onPlanted={() => setSide('family')} /> : <Family />}
      </aside>
      <main class="st-center" aria-label="目前的種子">
        <Specimen />
        <Candidates />
        <JourneyStrip />
      </main>
      <aside class="st-right" aria-label="工具">
        <div class="tool-tabs" role="tablist">
          {([['evolve', '演化', 'sparkle'], ['genes', '基因鎖', 'lock'], ['grow', '生長', 'grow'], ['cross', '雜交', 'cross'], ['craft', '技法', 'sliders']] as Array<[Tool, string, string]>).map(([id, name, icon]) => (
            <button type="button" role="tab" aria-selected={tool === id} class={`tool-tab ${tool === id ? 'is-active' : ''}`} onClick={() => setTool(id)}><Ico name={icon} size={16} />{name}</button>
          ))}
        </div>
        <div class="tool-body">
          {tool === 'evolve' && <EvolvePanel />}
          {tool === 'genes' && <GenesPanel />}
          {tool === 'grow' && <GrowPanel />}
          {tool === 'cross' && <CrossPanel />}
          {tool === 'craft' && <CraftPanel />}
        </div>
      </aside>
    </div>
  );
}

// ── left: nursery ──

export function Nursery({ onPlanted, compact }: { onPlanted?: (r: Revision) => void; compact?: boolean }) {
  const s = useGarden();
  const [cat, setCat] = useState<string>('all');
  const [more, setMore] = useState(false);
  const seeds = s.seeds().filter((d) => cat === 'all' || d.category === cat);
  const shown = compact && !more ? seeds.slice(0, 6) : seeds;
  const plant = (r: Revision | null) => { if (r) onPlanted?.(r); };
  return (
    <div class="nursery">
      <div class="chips" role="group" aria-label="種子用途">
        <button type="button" class={`g-chip ${cat === 'all' ? 'is-active' : ''}`} onClick={() => setCat('all')}>全部</button>
        {CATEGORIES.map((c) => <button type="button" class={`g-chip ${cat === c.id ? 'is-active' : ''}`} title={c.hint} onClick={() => setCat(c.id)}>{c.name}</button>)}
      </div>
      <ul class="seed-list">
        {shown.map((d) => {
          const mel = useMemoSeed(d.id);
          return (
            <li class="seed-card">
              <PlayBtn target={{ kind: 'mel', key: `seed:${d.id}`, mel, label: d.name }} label={d.name} sm />
              <div class="seed-txt"><b>{d.name}</b><small>{d.hint}・{d.bars} 小節・{mel.notes.length} 音</small></div>
              <Btn sm kind="leaf" icon="seed" onClick={() => plant(s.plantSeed(d))}>種下</Btn>
            </li>
          );
        })}
      </ul>
      {compact && seeds.length > 6 && <Btn sm kind="ghost" onClick={() => setMore(!more)}>{more ? '少一點' : `看更多（${seeds.length - 6}）`}</Btn>}
      {!compact && <>
        <div class="sub-h">也可以這樣開始</div>
        <div class="row-wrap">
          <Btn sm icon="pencil" onClick={() => plant(s.plantBlank(1, '我的三個音'))}>空白（自己畫）</Btn>
          <Btn sm icon="dice" onClick={() => plant(s.plantDice())}>擲一次 01 的骰子</Btn>
        </div>
        <details class="more">
          <summary>01 的印章</summary>
          <ul class="stamp-list">{STAMPS.filter((x) => x.role === 'lead').slice(0, 24).map((st) => <li><button type="button" class="g-chip" onClick={() => plant(s.plantStamp(st.id))} title={st.hint}>{st.name}</button></li>)}</ul>
        </details>
      </>}
    </div>
  );
}
export const melCache = new Map<string, Mel>();
export function useMemoSeed(id: string): Mel {
  let m = melCache.get(id);
  if (!m) { m = seedMel(seedById(id)!); melCache.set(id, m); }
  return m;
}

// ── left: family tree (a DAG drawn by first parent; other parents are named) ──

export function Family({ onPick }: { onPick?: (id: string) => void }) {
  const s = useGarden();
  const g = s.garden;
  const [showArchived, setShowArchived] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const roots = g.revisions.filter((r) => !r.parentIds.length || !g.revisions.some((x) => x.id === r.parentIds[0]));
  if (!g.revisions.length) return <p class="empty">花園還是空的：到「育苗室」挑一顆種子，或畫幾個音。</p>;
  const node = (r: Revision, depth: number): preact.JSX.Element | null => {
    if (r.archived && !showArchived) return null;
    const kids = g.revisions.filter((x) => x.parentIds[0] === r.id);
    const closed = open[r.id] === false;
    const other = r.parentIds.slice(1).map((p) => revById(g, p)?.name).filter(Boolean);
    return (
      <li>
        <div class={`fam-row ${g.selectedId === r.id ? 'is-sel' : ''} ${r.archived ? 'is-archived' : ''}`} style={{ paddingLeft: `${4 + Math.min(depth, 8) * 14}px` }}>
          {kids.length ? <button type="button" class="fam-tog" aria-label={closed ? '展開' : '收起'} aria-expanded={!closed} onClick={() => setOpen({ ...open, [r.id]: closed })}>{closed ? '▸' : '▾'}</button> : <span class="fam-tog" />}
          <PlayBtn target={{ kind: 'rev', id: r.id }} label={r.name} sm />
          <button type="button" class="fam-name" onClick={() => (onPick ? onPick(r.id) : s.select(r.id))} title={`${ORIGIN_NAMES[r.origin]}・${r.op.label}`}>
            <span class={`origin o-${r.origin}`}>{ORIGIN_NAMES[r.origin]}</span>
            <span class="fam-t">{r.name}</span>
            {r.collected && <Ico name="starfill" size={13} />}
            {other.length > 0 && <small class="fam-x">＋{other.join('、')}</small>}
          </button>
        </div>
        {kids.length > 0 && !closed && <ul>{kids.map((k) => node(k, depth + 1))}</ul>}
      </li>
    );
  };
  return (
    <div class="family">
      <ul class="fam-tree">{roots.map((r) => node(r, 0))}</ul>
      {g.revisions.some((r) => r.archived) && <button type="button" class="link" onClick={() => setShowArchived(!showArchived)}>{showArchived ? '隱藏收起來的' : '顯示收起來的'}</button>}
    </div>
  );
}

// ── center: the specimen ──

export function Specimen({ editable = true, compact }: { editable?: boolean; compact?: boolean }) {
  const s = useGarden();
  const r = s.current;
  const [protectMode, setProtectMode] = useState(false);
  if (!r) return <section class="specimen is-empty"><Ico name="sprout" size={40} /><p>選一顆種子開始。也可以先什麼都不選，到育苗室聽聽看。</p></section>;
  const blind = !!s.settings.blind;
  const parents = r.parentIds.map((p) => revById(s.garden, p)).filter(Boolean) as Revision[];
  const kids = childrenOf(s.garden, r.id).length;
  return (
    <section class="specimen" aria-label={`標本：${r.name}`}>
      <div class="sp-plant">
        <Plant mel={r.mel} seedKey={r.id} blind={blind} label={r.name} home={0} sel={s.noteSel} onLeaf={(id) => s.selectNote(id)} width={compact ? 120 : 150} height={compact ? 180 : 220} />
        <div class="sp-label">
          <input class="sp-name" value={r.name} aria-label="名字" onChange={(e) => s.renameRev(r.id, (e.target as HTMLInputElement).value)} />
          <small>{ORIGIN_NAMES[r.origin]}・{r.op.label}・{barsText(r.mel.lengthTicks)}・{r.mel.notes.length} 音{kids ? `・${kids} 個後代` : ''}</small>
          {parents.length > 0 && <small>來自 {parents.map((p) => <button type="button" class="link" onClick={() => s.select(p.id)}>{p.name}</button>)}</small>}
          {r.summary && r.summary.changed.length > 0 && <small class="sp-sum">改了：{r.summary.changed.slice(0, 3).join('；')}</small>}
        </div>
      </div>
      <div class="sp-main">
        <div class="sp-bar">
          <PlayBtn target={{ kind: 'rev', id: r.id }} label={r.name} text="聽" />
          <Btn sm kind={r.collected ? 'leaf' : undefined} icon={r.collected ? 'starfill' : 'star'} pressed={r.collected} onClick={() => s.collect(r.id, !r.collected)}>{r.collected ? '在標本館' : '收藏'}</Btn>
          <Btn sm icon="journey" onClick={() => s.addToJourney(r.id)}>放進旅程</Btn>
          <button type="button" class={`g-chip ${blind ? 'is-active' : ''}`} aria-pressed={blind} onClick={() => s.setSetting({ blind: !blind })} title="隱藏植物，只用耳朵聽"><Ico name={blind ? 'eyeoff' : 'eye'} size={15} /> 盲聽</button>
          {editable && <button type="button" class={`g-chip ${protectMode ? 'is-active' : ''}`} aria-pressed={protectMode} onClick={() => setProtectMode(!protectMode)} title="點音符把它保護起來（演化時不會動）"><Ico name="lock" size={15} /> 點音保護</button>}
        </div>
        <NoteView mel={r.mel} editable={editable && !protectMode} sel={s.noteSel} onSelect={(id) => s.selectNote(id)} onAdd={(t, p) => s.addNoteAt(t, p)} protectIds={s.locks.protectIds} protectMode={protectMode} onProtect={(id) => s.toggleProtect(id)} target={{ kind: 'rev', id: r.id }}
          shade={s.locks.protect.map((p) => ({ a: p.startTick, b: p.endTick, kind: 'protect' as const }))} />
        {editable && <HandTools compact={compact} />}
        {editable && !compact && (
          <div class="row-wrap sp-len">
            <span class="muted">長度</span>
            <Btn sm onClick={() => s.setLength(Math.round(r.mel.lengthTicks / BAR) + 1)}>＋1 小節</Btn>
            <Btn sm disabled={r.mel.lengthTicks <= BAR} onClick={() => s.setLength(Math.max(1, Math.ceil(r.mel.lengthTicks / BAR) - 1))}>−1 小節</Btn>
            <Btn sm kind="ghost" icon="undo" disabled={!s.canUndo} onClick={() => s.undo()}>復原</Btn>
            <Btn sm kind="ghost" icon="redo" disabled={!s.canRedo} onClick={() => s.redo()}>重做</Btn>
          </div>
        )}
      </div>
    </section>
  );
}

// ── center: candidates ──

export function Candidates({ onKept, max }: { onKept?: (id: string) => void; max?: number }) {
  const s = useGarden();
  const b = s.batch;
  if (!b) return null;
  const parent = revById(s.garden, b.parentIds[0]);
  const list = max ? b.candidates.slice(0, max) : b.candidates;
  const title = b.kind === 'grow' ? '原句＋下一句' : b.kind === 'cross' ? '雜交的子代' : b.kind === 'tool' ? '技法的結果' : '子代';
  return (
    <section class="cands" aria-label={title}>
      <div class="cands-head">
        <h3>{title}<small>{list.length} 個・都還沒有改變花園</small></h3>
        {parent && <PlayBtn target={{ kind: 'rev', id: parent.id }} label={`親代 ${parent.name}`} sm text="親代 A" />}
        <span class="grow-sp" />
        <Btn sm kind="ghost" icon="close" onClick={() => s.dismissBatch()}>都不要</Btn>
      </div>
      {b.locks.length > 0 && <p class="locks-line"><Ico name="lock" size={14} /> {b.locks.join('；')}</p>}
      <ul class="cand-grid">
        {list.map((c, i) => <CandCard c={c} n={i + 1} onKept={onKept} />)}
      </ul>
      {b.skipped.length > 0 && <details class="skipped"><summary>{b.skipped.length} 個方向這次沒有結果</summary><ul>{b.skipped.map((x) => <li><b>{x.label}</b>：{x.reason}</li>)}</ul></details>}
    </section>
  );
}

function CandCard({ c, n, onKept }: { c: Candidate; n: number; onKept?: (id: string) => void }) {
  const s = useGarden();
  const focus = s.focus === c.id;
  const blind = !!s.settings.blind;
  const [name, setName] = useState('');
  return (
    <li class={`cand ${focus ? 'is-focus' : ''}`} onClick={() => s.focusCand(c.id)}>
      <div class="cand-top">
        <PlayBtn target={{ kind: 'cand', id: c.id }} label={`子代 ${n}`} sm />
        <b>{blind ? `第 ${n} 個` : c.op.label}</b>
        <span class="grow-sp" />
        <span class="cand-n">B{n}</span>
      </div>
      <div class="cand-body">
        <Plant mel={c.mel} seedKey={c.id} blind={blind} changed={c.changedIds} small width={70} height={104} />
        <NoteView mel={c.mel} height={84} changed={c.changedIds} target={{ kind: 'cand', id: c.id }} label={`子代 ${n} 的音符`} />
      </div>
      {!blind && <ul class="cand-sum">{c.summary.changed.slice(0, 3).map((x) => <li>{x}</li>)}{c.summary.kept.slice(0, 2).map((x) => <li class="kept">保留：{x}</li>)}</ul>}
      <div class="cand-act">
        <input class="cand-name" placeholder="命名（可不填）" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} onClick={(e) => e.stopPropagation()} aria-label="幫它命名" />
        <Btn sm kind="leaf" icon="check" onClick={() => { const r = s.keep(c.id, name || undefined); if (r) onKept?.(r.id); }}>保留</Btn>
      </div>
    </li>
  );
}

// ── right: tools ──

export function EvolvePanel({ simple }: { simple?: boolean }) {
  const s = useGarden();
  const toggle = (d: Direction) => { s.dirs = s.dirs.includes(d) ? s.dirs.filter((x) => x !== d) : [...s.dirs, d]; s.emit(); };
  return (
    <div class="panel-stack">
      <p class="muted">每個方向是不同的作曲手法。不選就混合六種；選一種就給那個方向的幾種做法。</p>
      <div class="dir-grid">
        {DIRECTIONS.map((d) => <button type="button" class={`dir ${s.dirs.includes(d.id) ? 'is-active' : ''}`} aria-pressed={s.dirs.includes(d.id)} onClick={() => toggle(d.id)} title={`${d.hint}（會動到：${d.touches}）`}><b>{d.name}</b><small>{d.touches}</small></button>)}
      </div>
      <div class="sub-h">幅度</div>
      <Segmented label="演化幅度" value={s.amp} onChange={(v) => { s.amp = v; s.emit(); }} options={AMPLITUDES.map((a) => ({ value: a.id, label: a.name, hint: a.hint }))} />
      {!simple && s.current && <ScopePicker />}
      {describeLocks(s.locks).length > 0 && <p class="locks-line"><Ico name="lock" size={14} /> {describeLocks(s.locks).length} 個鎖：{describeLocks(s.locks).map((x) => x.split('：')[0]).join('、')}</p>}
      <Btn kind="ink" icon="sparkle" disabled={!s.current} onClick={() => s.evolve()}>看看它還可以變成什麼</Btn>
    </div>
  );
}

function ScopePicker() {
  const s = useGarden();
  const L = s.current!.mel.lengthTicks;
  const bars = Math.ceil(L / BAR);
  const opts = [{ value: 'all', label: '整段' }, ...Array.from({ length: Math.min(bars, 8) }, (_, i) => ({ value: String(i), label: `第 ${i + 1} 小節` }))];
  const v = s.scope ? String(Math.floor(s.scope.a / BAR)) : 'all';
  return (
    <>
      <div class="sub-h">只改哪裡</div>
      <Segmented label="只改的範圍" value={v} onChange={(x) => { s.scope = x === 'all' ? null : { a: Number(x) * BAR, b: (Number(x) + 1) * BAR }; s.emit(); }} options={opts} />
    </>
  );
}

export function GenesPanel() {
  const s = useGarden();
  const l = s.locks;
  const r = s.current;
  return (
    <div class="panel-stack">
      <p class="muted">鎖住喜歡的特質，其他的交給演化。每個鎖只有一種意思：</p>
      <Gene label="音高" value={l.pitch} onChange={(v) => s.setLocks({ pitch: v })} opts={[['free', '自由'], ['exact', '鎖住音高（含滑音）'], ['relative', '鎖住音和音的距離']]} />
      <Gene label="節奏" value={l.rhythm} onChange={(v) => s.setLocks({ rhythm: v })} opts={[['free', '自由'], ['exact', '鎖住每個起音'], ['ratio', '鎖住起音的比例']]} />
      <Gene label="時值與呼吸" value={l.duration} onChange={(v) => s.setLocks({ duration: v })} opts={[['free', '自由'], ['exact', '鎖住每個音長（休止也照舊）']]} />
      <Gene label="表情" value={l.expression} onChange={(v) => s.setLocks({ expression: v })} opts={[['free', '自由'], ['exact', '鎖住力度']]} />
      <Gene label="音域" value={l.range ? 'on' : 'off'} onChange={(v) => s.setLocks({ range: v === 'on' && r ? { low: Math.floor(Math.min(...r.mel.notes.map((n) => n.pitch), 60)) - 2, high: Math.ceil(Math.max(...r.mel.notes.map((n) => n.pitch), 72)) + 2 } : null })} opts={[['off', '不限'], ['on', '留在目前的音域附近']]} />
      {l.range && <p class="muted">音域：{l.range.low}–{l.range.high}（新的或改過的音都在裡面）</p>}
      <div class="sub-h">保護</div>
      <div class="row-wrap">
        <Btn sm disabled={!r} onClick={() => s.setLocks({ protect: l.protect.length ? [] : [{ startTick: 0, endTick: BAR }] })} pressed={l.protect.length > 0}>{l.protect.length ? '解除第 1 小節保護' : '保護第 1 小節'}</Btn>
        <Btn sm disabled={!r} onClick={() => { const first = r ? [...r.mel.notes].sort((a, b) => a.startTick - b.startTick).slice(0, 3).map((n) => n.id) : []; s.setLocks({ protectIds: l.protectIds.length ? [] : first }); }} pressed={l.protectIds.length > 0}>{l.protectIds.length ? `解除 ${l.protectIds.length} 個保護的音` : '保護開頭的動機（前 3 音）'}</Btn>
      </div>
      <p class="muted">也可以在音符上按「點音保護」逐個選。</p>
      {describeLocks(l).length > 0 ? <ul class="lock-list">{describeLocks(l).map((x) => <li>{x}</li>)}</ul> : <p class="muted">目前沒有鎖。</p>}
      <div class="row-wrap"><Btn sm kind="ghost" onClick={() => s.clearLocks()}>全部解開</Btn><Btn sm kind="ink" icon="sparkle" disabled={!r} onClick={() => s.evolve()}>帶著這些鎖演化</Btn></div>
    </div>
  );
}
function Gene<T extends string>({ label, value, onChange, opts }: { label: string; value: T; onChange: (v: T) => void; opts: Array<[T, string]> }) {
  return (
    <div class="gene">
      <span class="gene-l">{value === opts[0][0] ? <Ico name="unlock" size={15} /> : <Ico name="lock" size={15} />}{label}</span>
      <Segmented label={label} value={value} onChange={onChange} options={opts.map(([v, l]) => ({ value: v, label: l }))} />
    </div>
  );
}

export function GrowPanel({ dirs }: { dirs?: GrowDir[] }) {
  const s = useGarden();
  const r = s.current;
  const [dir, setDir] = useState<GrowDir>('answer');
  const [len, setLen] = useState<number>(0);
  const [gap, setGap] = useState(0);
  const add = len || (r ? r.mel.lengthTicks : BAR * 2);
  const list = GROW_DIRS.filter((d) => !dirs || dirs.includes(d.id));
  return (
    <div class="panel-stack">
      <p class="muted">原句不會被改動。下一句接在它後面，先聽再決定。</p>
      <div class="dir-grid">
        {list.map((d) => <button type="button" class={`dir ${dir === d.id ? 'is-active' : ''}`} aria-pressed={dir === d.id} onClick={() => setDir(d.id)} title={d.hint}><b>{d.name}</b><small>{d.hint}</small></button>)}
      </div>
      <div class="sub-h">下一句多長</div>
      <Segmented label="下一句的長度" value={len} onChange={setLen} options={[{ value: 0, label: '和原句一樣' }, { value: BAR, label: '1 小節' }, { value: 2 * BAR, label: '2 小節' }, { value: 4 * BAR, label: '4 小節' }]} />
      <div class="sub-h">開始前先留白</div>
      <Segmented label="下一句前的留白" value={gap} onChange={setGap} options={[{ value: 0, label: '不留' }, { value: 480, label: '半拍' }, { value: 960, label: '一拍' }, { value: 1920, label: '兩拍' }]} />
      <Btn kind="ink" icon="grow" disabled={!r} onClick={() => s.grow(dir, add, { startOffset: gap })}>聽 {GROW_DIRS.find((d) => d.id === dir)?.name} 的幾種接法</Btn>
      {r && <p class="muted">會變成 {barsText(r.mel.lengthTicks + add)}。也可以不聽候選：按「＋1 小節」在後面自己畫。</p>}
    </div>
  );
}

export function CrossPanel() {
  const s = useGarden();
  const a = s.current;
  const others = s.garden.revisions.filter((r) => r.id !== a?.id && !r.archived && r.mel.notes.length);
  const [bId, setB] = useState<string>('');
  const [method, setMethod] = useState<CrossMethod>('rhythm');
  const [rule, setRule] = useState<CountRule | ''>('');
  const [cut, setCut] = useState<number>(0);
  const [crossing, setCrossing] = useState<'cut' | 'whole'>('cut');
  const b = revById(s.garden, bId || others[0]?.id);
  const cuts = useMemo(() => (a ? cutPoints(a.mel) : []), [a]);
  if (!a) return <p class="muted">先選一顆種子當 A。</p>;
  return (
    <div class="panel-stack">
      <p class="muted">A＝目前這顆「{a.name}」。兩顆親代都原封不動留著。</p>
      <div class="sub-h">B</div>
      {others.length ? <ul class="pick-list">{others.slice(-12).reverse().map((r) => <li><button type="button" class={`pick ${b?.id === r.id ? 'is-active' : ''}`} aria-pressed={b?.id === r.id} onClick={() => setB(r.id)}>{r.name}</button><PlayBtn target={{ kind: 'rev', id: r.id }} label={r.name} sm /></li>)}</ul> : <p class="muted">花園裡還要再一顆種子才能雜交。</p>}
      <div class="sub-h">方法</div>
      <div class="dir-grid">{CROSS_METHODS.map((m) => <button type="button" class={`dir ${method === m.id ? 'is-active' : ''}`} aria-pressed={method === m.id} onClick={() => setMethod(m.id)} title={m.hint}><b>{m.name}</b><small>{m.hint}</small></button>)}</div>
      {method === 'rhythm' && b && sortedCount(a) !== sortedCount(b) && (
        <><div class="sub-h">音數不同（A {sortedCount(a)}、B {sortedCount(b)}）</div>
          <Segmented label="音數不同時" value={rule || 'auto'} onChange={(v) => setRule(v === 'auto' ? '' : (v as CountRule))} options={[{ value: 'auto', label: '三種都試' }, ...COUNT_RULES.map((c) => ({ value: c.id, label: c.name }))]} /></>
      )}
      {method === 'headtail' && (
        <><div class="sub-h">A 在哪裡切</div>
          <Segmented label="切點" value={cut} onChange={setCut} options={[{ value: 0, label: '自動' }, ...cuts.filter((t) => t % 960 === 0).slice(0, 7).map((t) => ({ value: t, label: `第 ${t / 960 + 1} 拍` }))]} />
          <Segmented label="跨過切點的音" value={crossing} onChange={setCrossing} options={[{ value: 'cut', label: '在切點切開' }, { value: 'whole', label: '整顆保留' }]} /></>
      )}
      <Btn kind="ink" icon="cross" disabled={!b} onClick={() => b && s.cross(b.id, method, { countRule: rule || undefined, cutA: method === 'headtail' && cut ? cut : undefined, crossing })}>雜交</Btn>
    </div>
  );
}
const sortedCount = (r: Revision) => r.mel.notes.length;

export function CraftPanel() {
  const s = useGarden();
  const r = s.current;
  const sel = s.noteSel ? [s.noteSel] : undefined;
  const T = (k: Parameters<typeof s.tool>[0], label: string, hint: string) => <button type="button" class="craft" disabled={!r} onClick={() => s.tool(k, sel)} title={hint}><b>{label}</b><small>{hint}</small></button>;
  return (
    <div class="panel-stack">
      <p class="muted">本格的動機發展技法。每個結果都先給你聽，保留了才會長成新的一枝。{s.noteSel ? '目前只作用在選取的音。' : ''}</p>
      <div class="craft-grid">
        {T('repeat', '原樣再說一次', '整句重複，留白也照舊')}
        {T('seqUp', '模進・往上', '同一個動機，往上一級再說')}
        {T('seqDown', '模進・往下', '同一個動機，往下一級再說')}
        {T('invert', '上下顛倒', '以第一個音為中心倒影')}
        {T('retro', '倒著說', '從最後一個音說回來')}
        {T('aug', '慢慢說', '時值加倍（速度不變）')}
        {T('dim', '快一點說', '時值減半')}
        {T('up', '移高', '整段高一個全音')}
        {T('down', '移低', '整段低一個全音')}
        {T('octUp', '高八度', '')}
        {T('octDown', '低八度', '')}
        {T('breathe', '增加留白', '每個音後面留一點呼吸')}
        {T('pruneWeak', '修剪', '拿掉弱拍上的短音')}
        {T('endHome', '結尾回家', '最後一個音回到主音')}
        {T('endOpen', '結尾懸著', '最後一個音停在第五級')}
      </div>
    </div>
  );
}
