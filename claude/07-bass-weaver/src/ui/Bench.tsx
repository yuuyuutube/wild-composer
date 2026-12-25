/** 織法台: one way of thinking about the bass at a time. Every way ends in ideas to compare, never in a changed work. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { IconButton, Segmented, Slider } from '@core/ui/controls';
import { BEAT } from '@kit/theory';
import { nameIn } from '../app/names';
import type { Art } from '@kit/types';
import { Act, Chips } from '@kit/ui/parts';
import { ROLES, STYLES } from '../library';
import { BREED_LOCKS } from '../model/breed';
import { DICE } from '../model/dice';
import { GRAVITIES } from '../model/gravity';
import { LOCKS } from '../model/lock';
import { FREEDOMS, pullLine } from '../model/magnet';
import { WAYS } from '../model/melody';
import { METHODS } from '../model/methods';
import { BASSISTS } from '../model/players';
import type { BreedLock, CellRole, Gravity, Magnet, StyleId } from '../model/types';
import { childOf, everyPlayer, fromCells, fromLock, fromMethod, fromPaths, fromPlayer, fromWalk, fromWay, kids, newPitches, newRhythms, throwDice } from '../app/makers';
import { store, type Tab } from '../app/store';
import { ask, barsText, guard } from '../app/work';
import { Bobs } from './Bobs';
import { Ideas, propose, still, useSlow, useStore } from './bits';
import { spanOf, Thread } from './Thread';

const TABS: Array<{ id: Tab; name: string }> = [{ id: 'ways', name: '走法' }, { id: 'drums', name: '跟鼓' }, { id: 'players', name: '樂手' }, { id: 'cells', name: '素材' }, { id: 'feel', name: '手感' }, { id: 'change', name: '變化' }];
const none = (what: string) => `這一段${what}`;

export function Bench() {
  useStore(); const t = store.settings.tab, r = store.range, tabs = t === 'note' ? [...TABS, { id: 'note' as Tab, name: '這個音' }] : TABS; useEffect(() => { document.getElementById(`tab-${t}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [t]);
  return (
    <section class="bw-bench" aria-label="織法台">
      <div class="bw-head">
        <Act ink id="another" icon="dice" onClick={() => store.fresh()}>換一種低音</Act>
        <div class="bw-tabs" role="tablist" aria-label="怎麼織">{tabs.map((x) => <button type="button" key={x.id} role="tab" id={`tab-${x.id}`} data-tab={x.id} aria-selected={t === x.id} tabIndex={t === x.id ? 0 : -1} class={t === x.id ? 'is-on' : ''} onClick={() => store.tab(x.id)} onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = tabs.findIndex((y) => y.id === t), n = tabs[(i + d + tabs.length) % tabs.length]; store.tab(n.id); requestAnimationFrame(() => document.getElementById(`tab-${n.id}`)?.focus()); }}>{x.name}</button>)}</div>
        <div class="bw-scope">{r ? <><IconButton icon="pin" size="sm" id="keep" label={store.w.regions.some((k) => k.a < r.b && k.b > r.a) ? '解開這一段' : '鎖住這一段'} pressed={store.w.regions.some((k) => k.a < r.b && k.b > r.a)} onClick={() => (store.w.regions.some((k) => k.a < r.b && k.b > r.a) ? store.freeStretch(r) : store.keepStretch(r))} /><button type="button" class="k-chip" id="scope" title="改回整首" onClick={() => store.stretchTo(null)}>{barsText(r)}<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg></button></> : <span id="scope" title="在上面的小節刻度拖一段，就只換那一段">整首</span>}</div>
      </div>
      <div class={`bw-body is-${t}`} role="tabpanel" aria-labelledby={`tab-${t}`}>
        {t === 'ways' && <Ways />}{t === 'drums' && <Drums />}{t === 'players' && <Players />}{t === 'cells' && <Cells />}{t === 'feel' && <Feel />}{t === 'change' && <Change />}{t === 'note' && <OneNote />}
        <Ideas />
      </div>
    </section>
  );
}
const picked = (pre: string): string | null => { const k = store.batch?.key; return k?.startsWith(pre) ? k.slice(pre.length) : null; };

// ── 走法 ──
function Ways() {
  const [sub, set] = useState<'root' | 'tune' | 'path'>('root'), mel = !!store.w.ground.melody, go = (v: typeof sub) => { set(v); store.close(); store.set({ aim: v === 'path' ? { from: null, to: null, next: 'from' } : null }); }, row = !!store.batch;
  useEffect(() => () => { if (store.aim) store.set({ aim: null }); }, []);
  return <><Segmented label="從哪裡想" class="bw-sub" value={sub} options={[{ value: 'root', label: '從和弦' }, { value: 'tune', label: '跟旋律' }, { value: 'path', label: '指定路線' }]} onChange={go} />
    {sub === 'root' && <Chips label="低音的走法" row={row} again value={picked('m-') as never} options={METHODS.map((m) => ({ id: m.id, name: m.name, hint: `${m.use}${m.limits}` }))} onChange={(id) => { const m = METHODS.find((x) => x.id === id)!; propose({ key: `m-${id}`, how: m.name, note: none('做不出這種走法，換個範圍試試'), make: (s) => fromMethod(store.w, store.scope, s, id) }); }} />}
    {sub === 'tune' && (mel ? null : <p class="bw-note">這首沒有旋律，所以只剩下不需要旋律的走法。</p>)}
    {sub === 'tune' && <Chips label="低音跟旋律" row={row} again value={picked('w-') as never} options={WAYS.filter((w) => mel || !w.needs).map((w) => ({ id: w.id, name: w.name, hint: w.how }))} onChange={(id) => { const x = WAYS.find((w) => w.id === id)!; propose({ key: `w-${id}`, how: x.name, make: (s) => fromWay(store.w, store.scope, s, id) }); }} />}
    {sub === 'path' && <Path />}</>;
}
function Path() {
  const [dens, setD] = useState(1), [dir, setDir] = useState<'any' | 'up' | 'down'>('any'), a = store.aim, g = store.w.ground;
  const lay = () => { const q = store.aim; if (!q?.from || !q.to) return; const [from, to] = q.from.t < q.to.t ? [q.from, q.to] : [q.to, q.from], r = { a: from.t, b: Math.min(g.len, to.t + BEAT) }; const go = (next: boolean) => { if (next) store.seed++; store.offer({ key: 'path', how: '自己指定的路', range: r, note: '這兩點之間太近，走不出路來', again: () => go(true), items: fromPaths(store.w, r, store.seed, { ground: g, from, to, dir, density: dens, range: [28, 60], guide: store.w.magnet.harmony === 'root' ? 'chord' : store.w.magnet.harmony, seed: store.seed }) }); }; go(false); };
  useEffect(() => { if (a?.from && a.to) lay(); }, [a?.from?.t, a?.from?.p, a?.to?.t, a?.to?.p, dens, dir]);
  return <div class="bw-line"><p class="bw-note" id="aim">{!a || (!a.from && !a.to) ? '在織布台上點出發的地方' : !a.to ? '再點要走到哪裡' : `${nameIn(a.from!.p, g.key)} 到 ${nameIn(a.to.p, g.key)}`}</p>
    <Segmented label="往哪裡繞" value={dir} options={[{ value: 'any', label: '都可以' }, { value: 'up', label: '往上' }, { value: 'down', label: '往下' }]} onChange={setDir} />
    <Segmented label="一拍走幾步" value={dens} options={[{ value: 1, label: '一拍一步' }, { value: 2, label: '一拍兩步' }]} onChange={setD} />
    <Act small id="next-chord" onClick={() => store.aimNext()}>走到下一個和弦</Act>
    <Act small id="walking" onClick={() => propose({ key: 'walk', how: '每拍一步', make: (s) => fromWalk(store.w, store.scope, s) })}>整段每拍一步</Act></div>;
}

// ── 跟鼓 ──
function Drums() {
  const [keep, setKeep] = useState(true), g = store.w.ground;
  return <>{!g.drums.length && <p class="bw-note">這首沒有鼓，先當成大鼓在一三拍、小鼓在二四拍。</p>}
    <Chips label="低音跟鼓怎麼合作" row={!!store.batch} again value={picked('l-') as never} options={LOCKS.map((l) => ({ id: l.id, name: l.name, hint: l.how }))} onChange={(id) => { const l = LOCKS.find((x) => x.id === id)!; propose({ key: `l-${id}`, how: `跟鼓${l.name}`, make: (s) => fromLock(store.w, store.scope, s, id, keep ? 'pitch' : 'none') }); }} />
    <div class="bw-line"><Segmented label="換節奏時的音高" value={keep ? 'k' : 'n'} options={[{ value: 'k', label: '音高照舊' }, { value: 'n', label: '音高也換' }]} onChange={(v) => setKeep(v === 'k')} /><Act small id="only-rhythm" onClick={() => propose({ key: 'rhythm', how: '只換節奏', make: (s) => newRhythms(store.w, store.scope, s) })}>只換節奏</Act><Act small id="only-pitch" onClick={() => propose({ key: 'pitch', how: '只換音高', make: (s) => newPitches(store.w, store.scope, s) })}>只換音高</Act></div></>;
}

// ── 樂手 ──
export function playerIdea(id: string) { const p = [...BASSISTS, ...store.w.guests].find((x) => x.id === id)!; propose({ key: `p-${id}`, how: p.name, by: id, make: (s) => fromPlayer(store.w, store.scope, s, p) }); }
function Players() {
  const tall = store.batch ? 30 : 54, w = store.w, r = store.scope, all = useSlow(() => everyPlayer(w, r, 1), [w.ground, w.line, r.a, r.b, w.guests]), ps = [...BASSISTS, ...w.guests], at = picked('p-'), look = { a: r.a, b: Math.min(r.b, r.a + 4 * 3840) }, span = useMemo(() => (all ? spanOf(all.map((x) => x.notes.filter((n) => n.t < look.b && n.t >= look.a))) : undefined), [all]);
  return <div class="bw-people" role="group" aria-label="低音樂手">{ps.map((p) => { const x = all?.find((y) => y.id === `p-${p.id}`); return <button type="button" key={p.id} data-player={p.id} class={at === p.id ? 'is-on' : ''} aria-pressed={at === p.id} title={p.about} onClick={() => playerIdea(p.id)}>{x ? <Thread g={w.ground} line={x.notes} range={look} on={at === p.id} h={tall} span={span} /> : <span class="bw-thread" style={{ height: `${tall}px` }} />}<span>{p.name}</span></button>; })}</div>;
}

// ── 素材 ──
function Cells() {
  const [by, setBy] = useState<'role' | 'style'>('role');
  return <><Segmented label="怎麼找" class="bw-sub" value={by} options={[{ value: 'role', label: '依角色' }, { value: 'style', label: '依風格' }]} onChange={(v) => { setBy(v); store.close(); }} />
    <Chips<string> label={by === 'role' ? '低音的角色' : '風格'} row={!!store.batch} value={picked(`c-${by}-`)} options={(by === 'role' ? ROLES : STYLES).map((x) => ({ id: x.id as string, name: x.name, hint: x.about }))} onChange={(id) => { const n = (by === 'role' ? ROLES : STYLES).find((x) => x.id === id)!.name; propose({ key: `c-${by}-${id}`, how: `素材：${n}`, again: false, make: () => fromCells(store.w, store.scope, by === 'role' ? { role: id as CellRole } : { style: id as StyleId }) }); }} /></>;
}

// ── 手感：鉛錘與磁力 ──
const PULLS = { harmony: { name: '和聲', of: [['root', '根音'], ['chord', '和弦音'], ['scale', '音階'], ['chromatic', '半音也行'], ['free', '不吸']] }, rhythm: { name: '時間', of: [['beat', '拍子'], ['kick', '大鼓'], ['answer', '鼓的空隙'], ['sync', '反拍'], ['keep', '照原來'], ['free', '不吸']] }, line: { name: '線條', of: [['step', '走小步'], ['repeat', '停在原地'], ['leap', '跳開'], ['direction', '順著方向'], ['target', '朝一個音'], ['free', '不吸']] }, reach: { name: '高低', of: [['low', '低處'], ['range', '自訂'], ['octaves', '都可以'], ['high', '高處']] } } as const;
function Feel() {
  const [sub, set] = useState<'bobs' | 'pull'>('bobs'), m = store.w.magnet, now = useMemo(() => store.measured(), [store.sounding, store.scope.a, store.scope.b]);
  const pull = (g: Gravity, done: boolean) => store.pull(g, done), v = store.draft?.gravity ?? store.leaning.gravity, free = FREEDOMS.find((f) => f.magnet.harmony === m.harmony && f.magnet.rhythm === m.rhythm && f.magnet.line === m.line);
  return <><Segmented label="手感" class="bw-sub" value={sub} options={[{ value: 'bobs', label: '重量' }, { value: 'pull', label: '磁力' }]} onChange={(x) => { set(x); store.close(); }} />
    {sub === 'bobs' ? <div class="bw-bobs"><Bobs defs={GRAVITIES} value={v} now={now} onInput={(g) => pull(g, false)} onDone={(g) => pull(g, true)} reduced={still()} /></div> : <div class="bw-pulls">
      <div class="bw-line"><Segmented<string> label="自由程度" value={free?.id ?? 'own'} options={[...FREEDOMS.map((f) => ({ value: f.id as string, label: f.name, hint: f.how })), ...(free ? [] : [{ value: 'own', label: '自訂' }])]} onChange={(id) => { const f = FREEDOMS.find((x) => x.id === id); if (f) store.magnet(f.magnet); }} /><Act small id="pull-all" onClick={() => propose({ key: 'pull', how: '磁力', again: false, note: '每個音都已經在吸得到的位置上', make: () => { const w = store.w, a = ask(w, store.scope, 1), notes = guard(w.line, pullLine(a), w.regions); return JSON.stringify(notes) === JSON.stringify(w.line) ? [] : [{ id: 'pull', name: '吸過去', why: '現在的每個音，照這個磁力靠過去。', notes }]; } })}>整條吸過去</Act></div>
      {(Object.keys(PULLS) as Array<keyof typeof PULLS>).map((k) => <div class="bw-pull" key={k}><b>{PULLS[k].name}</b><Chips<string> label={`${PULLS[k].name}的磁力`} value={m[k]} options={PULLS[k].of.map(([id, name]) => ({ id: id as string, name }))} onChange={(id) => store.magnet({ [k]: id, ...(id === 'target' && m.target === null ? { target: 28 + ((store.w.ground.key.root - 4 + 24) % 12) } : {}) } as Partial<Magnet>)} /></div>)}
      {m.reach === 'range' && <><Slider label="最低" min={24} max={m.range[1] - 5} step={1} value={m.range[0]} valueText={nameIn(m.range[0], store.g.key)} onInput={(x) => store.magnet({ range: [x, m.range[1]] })} /><Slider label="最高" min={m.range[0] + 5} max={72} step={1} value={m.range[1]} valueText={nameIn(m.range[1], store.g.key)} onInput={(x) => store.magnet({ range: [m.range[0], x] })} /></>}
      {m.line === 'target' && m.target !== null && <Slider label="朝著" min={24} max={64} step={1} value={m.target} valueText={nameIn(m.target, store.g.key)} onInput={(x) => store.magnet({ target: x })} />}
    </div>}</>;
}

// ── 變化：骰子與育種 ──
function Change() {
  const [sub, set] = useState<'dice' | 'breed'>('dice'), [locks, setLocks] = useState<BreedLock[]>(['rhythm']), others = store.w.branches.filter((b) => b.notes.length && b.id !== store.w.head), [mate, setMate] = useState<string | null>(null), other = others.find((b) => b.id === mate) ?? null;
  const flip = (l: BreedLock) => setLocks((x) => (x.includes(l) ? x.filter((y) => y !== l) : [...x, l]));
  return <><Segmented label="怎麼變" class="bw-sub" value={sub} options={[{ value: 'dice', label: '丟骰子' }, { value: 'breed', label: '生孩子' }]} onChange={(x) => { set(x); store.close(); }} />
    {sub === 'dice' ? <Chips label="想要什麼" row={!!store.batch} again value={picked('d-') as never} options={DICE.map((d) => ({ id: d.id, name: d.name, hint: d.ask }))} onChange={(id) => { const d = DICE.find((x) => x.id === id)!; propose({ key: `d-${id}`, how: `骰子：${d.name}`, make: (s) => throwDice(store.w, store.scope, s, id) }); }} /> : <>
      <div class="bw-line"><b>留著</b><div class="k-chips">{BREED_LOCKS.map((l) => <button type="button" key={l.id} data-lock={l.id} class={`k-chip${locks.includes(l.id) ? ' is-on' : ''}`} aria-pressed={locks.includes(l.id)} title={l.how} onClick={() => flip(l.id)}>{l.name}</button>)}</div><Act small ink id="breed" onClick={() => propose({ key: 'breed', how: `變化${locks.length ? `，留著${locks.map((l) => BREED_LOCKS.find((x) => x.id === l)!.name).join('、')}` : ''}`, note: '全部都留著就沒有東西能變了，放開一項試試', make: (s) => kids(store.w, store.scope, s, locks) })}>變幾個</Act></div>
      {others.length > 0 && !store.batch && <div class="bw-line"><b>跟另一條混</b><Chips<string> label="另一條低音" row again value={other?.id ?? null} options={others.slice(-12).reverse().map((b) => ({ id: b.id, name: b.name }))} onChange={(id) => { setMate(id); const b = others.find((x) => x.id === id)!, x = childOf(store.w, store.scope, store.seed, b); propose({ key: 'cross', how: `跟${b.name}混`, note: x.why || undefined, make: (s) => childOf(store.w, store.scope, s, b).ideas }); }} /></div>}</>}</>;
}

// ── 這個音 ──
const ARTS: Array<{ id: Art | 'plain'; name: string; hint: string }> = [{ id: 'plain', name: '普通', hint: '照音色本來的樣子' }, { id: 'legato', name: '連著', hint: '接到下一個音' }, { id: 'staccato', name: '短', hint: '提早收' }, { id: 'accent', name: '重音', hint: '更用力' }, { id: 'ghost', name: '悶音', hint: '幾乎沒有音高的一下' }, { id: 'mute', name: '壓住', hint: '手掌靠著弦' }, { id: 'slap', name: '拍', hint: '用拇指打弦' }, { id: 'slide', name: '滑進來', hint: '從前一個音滑過來' }, { id: 'fall', name: '往下掉', hint: '結尾往下滑走' }];
function OneNote() {
  const ids = new Set(store.sel), ns = store.w.line.filter((n) => ids.has(n.id)), arts = new Set(ns.map((n) => n.art ?? 'plain')), locked = ns.length > 0 && ns.every((n) => n.lock); if (!ns.length) return <p class="bw-note">點一個音，看它在做什麼。</p>;
  return <><Chips label="演奏法" value={arts.size === 1 ? [...arts][0] : null} options={ARTS} onChange={(a) => store.art(a === 'plain' ? undefined : a)} />
    <div class="bw-line"><Act small icon="pin" id="lock" on={locked} onClick={() => store.lock(!locked)}>{locked ? '解開' : '鎖住'}</Act><Act small icon="copy" id="copy" onClick={() => store.copy()}>複製</Act><Act small icon="trash" id="del" onClick={() => store.del()}>刪掉</Act><Slider label="力度" min={0.05} max={1} step={0.01} value={ns[0].v} valueText={`${Math.round(ns[0].v * 100)}`} onInput={(v) => store.touch(v, false)} onCommit={(v) => store.touch(v, true)} /></div></>;
}
