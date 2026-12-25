/** Small pieces used all over: a line of notes as a picture, tabs, people to choose from. */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { IconButton } from '@core/ui/controls';
import { Offers } from '@kit/ui/parts';
import type { Seat } from '@kit/profile';
import type { Note } from '@kit/types';
import { PLAYERS } from '../model/players';
import type { Range } from '../model/types';
import { store, type Idea } from '../app/store';
import { inside } from '../app/work';
import { INKS } from './room/scene';
import { Player } from './Player';

/** The shape of a phrase. Heights are kept true to each other; more than one voice can share the picture. */
export function Glyph({ notes, range, under, h = 40, w = 120, faint }: { notes: Note[]; range?: Range; under?: Note[]; h?: number; w?: number; faint?: boolean }) {
  const d = useMemo(() => { const all = [...notes, ...(under ?? [])].filter((n) => !range || (n.t < range.b && n.t + n.d > range.a)); if (!all.length) return null; const a = range?.a ?? Math.min(...all.map((n) => n.t)), b = range?.b ?? Math.max(...all.map((n) => n.t + n.d)), lo = Math.min(...all.map((n) => n.p)), hi = Math.max(...all.map((n) => n.p)), sp = Math.max(8, hi - lo), mid = (hi + lo) / 2, x = (t: number) => 3 + ((t - a) / Math.max(1, b - a)) * (w - 6), y = (p: number) => h / 2 - ((p - mid) / sp) * (h - 12), seg = (ns: Note[]) => ns.filter((n) => n.t < b && n.t + n.d > a).map((n) => `M${x(n.t).toFixed(1)} ${y(n.p).toFixed(1)}H${Math.max(x(n.t) + 2, x(Math.min(b, n.t + n.d)) - 2).toFixed(1)}`).join(''); return { top: seg(notes), low: under ? seg(under) : '' }; }, [notes, under, range?.a, range?.b, h, w]);
  return <svg class={`md-glyph${faint ? ' is-faint' : ''}`} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">{d ? <>{d.low && <path class="is-under" d={d.low} />}<path d={d.top} /></> : <path class="is-none" d={`M${w * 0.35} ${h / 2}H${w * 0.65}`} />}</svg>;
}
/** The same ink a voice has in the room. */
const own = (id: string | null) => INKS[1 + (Math.max(0, PLAYERS.findIndex((p) => p.id === id)) % (INKS.length - 1))];
/** People keep their colour from room to room; two with the same one do not sit together. */
export function inksOf(vs: Array<{ id: string; player: string | null }>): Record<string, string> { const used = new Set<string>(); return Object.fromEntries(vs.map((v) => { if (v.player === null) return [v.id, INKS[0]]; const c = own(v.player), k = used.has(c) ? INKS.slice(1).find((x) => !used.has(x)) ?? c : c; used.add(k); return [v.id, k]; })); }
export const inkOf = (voice: string | null | undefined, player: string) => (voice ? inksOf(store.w.voices)[voice] : undefined) ?? own(player);
export const Row = (p: { name?: string; children: ComponentChildren; class?: string }) => <div class={`md-row ${p.class ?? ''}`}>{p.name && <span class="md-name">{p.name}</span>}{p.children}</div>;

/** What came back, to hear one after another at the same place. */
export function Ideas({ takeLabel, mineNotes }: { takeLabel?: string; mineNotes?: Note[] }) {
  const b = store.batch, box = useRef<HTMLDivElement>(null); useEffect(() => { box.current?.closest('.md-pane')?.scrollTo(0, 0); }, [b?.items]); if (!b) return null; const cur = store.idea, who = b.items[0].who, mine = mineNotes ?? store.voice(who)?.notes ?? [], lead = store.w.voices.find((v) => v.id !== who && v.notes.length)?.notes, view = (x: Idea): Range => { const r = x.range, bars = Math.max(1920, r.b - r.a); return { a: r.a, b: r.a + bars }; };
  const ns = (x: Idea) => (x.take ? x.take.notes : x.world?.voices.find((v) => v.id === x.who)?.notes ?? mine);
  return (
    <div class="md-ideas" ref={box}>
      <Offers items={b.items} current={store.cur} sounding={store.playing} blind={b.blind} takeLabel={takeLabel ?? (b.blind ? '選這個' : '用這個')} onHear={(id) => store.listen(id)} onTake={(x) => store.take(x)} onPass={(x) => store.pass(x)} onClose={() => store.close()} onMore={b.again}
        mine={<Glyph notes={mine.filter((n) => inside(n, b.items[0].range))} range={b.items[0].range} />}
        art={(x) => (x.take?.hits ? <Beats hits={x.take.hits} range={x.range} /> : x.take?.silent ? <Glyph notes={[]} /> : <Glyph notes={ns(x)} range={view(x)} under={x.world ? lead : undefined} />)}
        extra={(x) => <Facts x={x} />} />
      {cur && !b.blind && b.note && <p class="md-note">{b.note}</p>}
    </div>
  );
}
/** What an instruction measurably changed, and what was quoted. */
function Facts({ x }: { x: Idea }) { const p = x.proof, f = x.take?.from, kept = store.w.memory.some((m) => m.kind === 'liked' && m.name === x.name && JSON.stringify(m.notes.map((n) => [n.t, n.p])) === JSON.stringify(x.take?.notes.map((n) => [n.t, n.p]))); if (!x.take) return null; return <span class="md-facts">{p && <span class="md-proof" data-proof>{p.what} <b>{fmt(p.before)}</b><Icon name="right" size={14} /><b>{fmt(p.after)}</b> {p.unit}</span>}{f && f.notes.length > 0 && <span class="md-from" data-from={f.notes.length}>{f.memory ? `引用「${store.w.memory.find((m) => m.id === f.memory)?.name ?? '記得的句子'}」` : `借了${store.voice(f.voice)?.name ?? ''} ${f.notes.length} 個音`}</span>}{!x.take.hits && !x.take.silent && <IconButton size="sm" icon="heart" label={kept ? '收藏了' : '收藏這個想法'} active={kept} pressed={kept} onClick={() => !kept && store.like(x)} />}</span>; }
const fmt = (n: number) => String(Math.round(n * 10) / 10);
export function Beats({ hits, range }: { hits: Array<{ t: number; v: number; s: string }>; range: Range }) { const b = { a: range.a, b: Math.min(range.b, range.a + 3840 * 2) }; return <svg class="md-glyph is-beats" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true">{hits.filter((h) => inside(h, b)).map((h, i) => { const y = /kick|taiko|tomLow/i.test(h.s) ? 32 : /snare|clap|rim|brush|snap/i.test(h.s) ? 20 : 9, x = 3 + ((h.t - b.a) / (b.b - b.a)) * 114; return <path key={i} d={`M${x.toFixed(1)} ${y + 1 + h.v * 4}V${y - 1 - h.v * 4}`} />; })}</svg>; }

/** Ten people and whoever came as a file. */
export function People({ value, seat = 'answer', onPick, size = 74, only }: { value: string | null; seat?: Seat; onPick: (id: string) => void; size?: number; only?: string[] }) {
  const all = [...PLAYERS, ...Object.values(store.w.players).filter((p) => !PLAYERS.some((q) => q.id === p.id))].filter((p) => !only || only.includes(p.id));
  return <div class="md-people" role="group" aria-label="樂手">{all.map((p) => <button type="button" key={p.id} class={`md-person${p.id === value ? ' is-on' : ''}`} aria-pressed={p.id === value} data-player={p.id} title={p.about} onClick={() => onPick(p.id)}><Player id={p.id} seat={seat} size={size} ink={own(p.id)} state={p.id === value ? 'offer' : 'listen'} /><span>{p.name}</span></button>)}</div>;
}
export function Tabs<T extends string>({ value, items, onChange, label }: { value: T; items: Array<{ id: T; name: string; icon: string }>; onChange: (t: T) => void; label: string }) {
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = (items.findIndex((x) => x.id === value) + d + items.length) % items.length; onChange(items[i].id); (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=tab]')[i]?.focus(); };
  return <div class="md-tabs" role="tablist" aria-label={label} onKeyDown={key}>{items.map((x) => <button type="button" role="tab" key={x.id} id={`tab-${x.id}`} aria-selected={x.id === value} tabIndex={x.id === value ? 0 : -1} class={`md-tab${x.id === value ? ' is-on' : ''}`} onClick={() => onChange(x.id)}><Icon name={x.icon} size={19} /><span>{x.name}</span></button>)}</div>;
}
