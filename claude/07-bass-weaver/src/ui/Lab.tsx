/** 實驗室: one thing changes, everything else stays. */
import { spoken } from '../app/names';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { Act } from '@kit/ui/parts';
import { differs, family, type Kin } from '../model/breed';
import { togetherness } from '../model/lock';
import { relation } from '../model/melody';
import type { Range } from '../model/types';
import { everyLock, everyPlayer, everyWay, grounds } from '../app/makers';
import { store, type Batch, type LabId } from '../app/store';
import { SCENES, whole, type Idea } from '../app/work';
import { useNarrow } from '@kit/ui/parts';
import { useStore } from './bits';
import { Strands } from './Strands';
import { Thread } from './Thread';
import { Toys } from './Toys';

const NAV: Array<{ id: LabId; name: string }> = [{ id: 'parallel', name: '七種地基' }, { id: 'players', name: '不同的手' }, { id: 'drums', name: '跟鼓' }, { id: 'melody', name: '跟旋律' }, { id: 'play', name: '小實驗' }, { id: 'family', name: '家族樹' }];
export function Lab() {
  const s = useStore(), at = s.lab, go = (id: LabId) => { s.close(false); s.hear = { ...s.hear, who: 'mine' }; s.focus(null); s.set({ lab: id }); };
  return <section class="bw-lab" aria-label="實驗室">
    <div class="bw-labhead"><div class="bw-tabs" role="tablist" aria-label="實驗">{NAV.map((x) => <button type="button" key={x.id} role="tab" data-lab={x.id} aria-selected={at === x.id} class={at === x.id ? 'is-on' : ''} onClick={() => go(x.id)}>{x.name}</button>)}</div>
      <div class="bw-scenes" role="group" aria-label="放在什麼背景裡聽">{SCENES.map((x) => <button type="button" key={x.id} data-scene={x.id} class={s.hear.scene === x.id ? 'is-on' : ''} aria-pressed={s.hear.scene === x.id} title={x.hint} disabled={(x.id === 'drums' && !s.g.drums.length) || (x.id === 'harmony' && !s.g.backing.length) || (x.id === 'melody' && !s.g.melody)} onClick={() => s.scene(x.id)}>{x.name}</button>)}</div></div>
    <div class={`bw-labbody is-${at}`}>{at === 'family' ? <Tree /> : at === 'play' ? <Toys /> : <Compare key={at} what={at} />}</div>
  </section>;
}
const pc = (x: number) => `${Math.round(x * 100)}%`;
/** Rows are made once and stay while one of them is taken, so the comparison can go on. */
function Compare({ what }: { what: Exclude<LabId, 'family' | 'play'> }) {
  const w = store.w, g = w.ground, r = useMemo<Range>(() => store.range ?? whole(g), [store.range, g]), [b, set] = useState<Batch | null>(null), [n, more] = useState(1);
  useEffect(() => { let on = true; set(null); const t = setTimeout(() => { const v = store.w, items: Idea[] = what === 'parallel' ? grounds(v, r, n, v.player ?? 'bass-traveler') : what === 'players' ? everyPlayer(v, r, n) : what === 'drums' ? everyLock(v, r, n) : everyWay(v, r, n); if (on) set({ key: `lab-${what}`, items: spoken(items, g.key), range: r, how: `實驗室：${NAV.find((x) => x.id === what)!.name}` }); }, 30); return () => { on = false; clearTimeout(t); }; }, [what, n, g, r]);
  const part = (l: Idea['notes']) => l.filter((x) => x.t >= r.a && x.t < r.b);
  return <Strands batch={b} range={r} more={() => { store.close(); more(n + 1); }} meter={what === 'drums' && g.drums.length ? (l) => `跟鼓同時 ${pc(togetherness(part(l), g.drums).together)}` : what === 'melody' && g.melody ? (l) => { const x = relation(part(l), g.melody); return `反向 ${pc(x.contrary)}`; } : undefined} />;
}

// ── 家族樹 ──
const H = 82, GY = 16;
/** Children stand to the right of the parent they came from first; a second parent reaches them with a dashed thread. */
function layout(ks: Kin[]) { const by = new Map(ks.map((k) => [k.branch.id, k])), at = new Map<string, { x: number; y: number }>(); let row = 0; const walk = (k: Kin, x: number): number => { const own = k.kids.map((id) => by.get(id)!).filter((c) => c && c.parents[0] === k.branch.id && !at.has(c.branch.id)); at.set(k.branch.id, { x, y: 0 }); const ys = own.map((c) => walk(c, x + 1)), y = ys.length ? ys[0] : row++; at.set(k.branch.id, { x, y }); return y; }; for (const k of ks) if (!at.has(k.branch.id) && !(k.parents[0] && by.has(k.parents[0]))) walk(k, 0); for (const k of ks) if (!at.has(k.branch.id)) walk(k, 0); return at; }
function Tree() {
  const phone = useNarrow(), W = phone ? 146 : 164, GX = phone ? 30 : 46;
  const w = store.w, ks = useMemo(() => family(w.branches), [w.branches]), at = useMemo(() => layout(ks), [ks]), r = useMemo<Range>(() => ({ a: 0, b: Math.min(w.ground.len, 4 * 3840) }), [w.ground.len]), box = useRef<HTMLDivElement>(null), [pick, set] = useState<string | null>(w.head), k = ks.find((x) => x.branch.id === pick)?.branch;
  useEffect(() => { box.current?.querySelector(`[data-kin="${w.head}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [w.head]);
  if (!ks.length) return <div class="bw-empty"><p class="bw-note">還沒有家族。換一種低音，用了它，這裡就會長出第一代。</p><Act ink onClick={() => { store.mode('studio'); store.fresh(); }}>換一種低音</Act></div>;
  const hear = (id: string) => { set(id); store.batch = { key: 'family', range: whole(w.ground), how: '', items: ks.map((x) => ({ id: x.branch.id, name: x.branch.name, why: x.branch.how, notes: x.branch.notes, inst: x.branch.inst })) }; store.listen(id); }, X = (id: string) => at.get(id)!.x * (W + GX) + 8, Y = (id: string) => at.get(id)!.y * (H + GY) + 8, mx = Math.max(...[...at.values()].map((p) => p.x)), my = Math.max(...[...at.values()].map((p) => p.y));
  return <><div class="bw-tree" ref={box}><div style={{ width: `${(mx + 1) * (W + GX)}px`, height: `${(my + 1) * (H + GY) + 8}px` }}>
    <svg width={(mx + 1) * (W + GX)} height={(my + 1) * (H + GY) + 8} aria-hidden="true">{ks.flatMap((x) => x.parents.filter((p) => at.has(p)).map((p, i) => { const a = X(p) + W, b = Y(p) + H / 2, c = X(x.branch.id), d = Y(x.branch.id) + H / 2; return <path key={`${p}-${x.branch.id}`} d={`M${a} ${b}C${a + 26} ${b} ${c - 26} ${d} ${c} ${d}`} fill="none" stroke={i ? '#8e2f4a' : '#262b3d'} stroke-width={i ? 1.6 : 3} stroke-dasharray={i ? '4 5' : undefined} stroke-linecap="round" />; }))}</svg>
    {ks.map(({ branch: b }) => <button type="button" key={b.id} data-kin={b.id} class={`${b.id === w.head ? 'is-now ' : ''}${store.cur === b.id || (store.cur === null && b.id === pick) ? 'is-on' : ''}`} aria-pressed={b.id === pick} style={{ left: `${X(b.id)}px`, top: `${Y(b.id)}px`, width: `${W}px`, height: `${H}px` }} onClick={() => hear(b.id)}><Thread g={w.ground} line={b.notes} range={r} h={44} on={store.cur === b.id} /><span>{b.fav && <Icon name="heart" size={13} />}{b.name}</span></button>)}
  </div></div>
    <div class="k-verdict bw-verdict"><p>{k ? `${k.how ? `${k.how}。` : ''}${k.id === w.head ? '現在用的就是這一條。' : differs(w.line, k.notes, whole(w.ground))}` : '點一條聽聽看。'}</p>{k && <><Act small icon="heart" id="fav" on={k.fav} onClick={() => store.favour(k.id)}>{k.fav ? '喜歡' : '記住'}</Act><Act small icon="dice" id="kids" onClick={() => { if (k.id !== w.head) store.back(k.id); store.mode('studio'); store.setting({ tab: 'change' }); }}>從它再變</Act><Act ink small id="return" disabled={k.id === w.head} onClick={() => store.back(k.id)}>回到這條</Act></>}</div></>;
}
