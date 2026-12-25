/** Small shared pieces of 07: the store as a hook, the row of ideas, and a few drawings the icon set lacks. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { IconButton } from '@core/ui/controls';
import { Offers, reducedMotion } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import { store, type Batch } from '../app/store';
import { barsText, type Idea } from '../app/work';
import { spanOf, Thread } from './Thread';

export const useStore = () => useBase(store);
export const still = reducedMotion;
/** Every press of a source gives the next batch; the seed grows so nothing repeats by accident. */
export function propose(b: Omit<Batch, 'items' | 'again' | 'range'> & { make: (seed: number) => Idea[]; again?: boolean; first?: boolean; play?: boolean }) {
  const { make, again = true, first, play, ...x } = b, range = store.scope, go = (next: boolean) => { if (next) store.seed++; store.offer({ ...x, range, items: make(store.seed), ...(again ? { again: () => go(true) } : {}) }, { first, play }); }; go(false);
}
/** The ideas on the table. The first press plays one in the same place; only the last button changes the work. */
export function Ideas({ take = '用這個', onTake }: { take?: string; onTake?: (x: Idea) => void }) {
  useStore(); const b = store.batch; const span = useMemo(() => (b ? spanOf([store.w.line, ...b.items.map((x) => x.notes)].map((l) => l.filter((n) => n.t >= b.range.a && n.t < b.range.b))) : undefined), [b, store.w.line]); if (!b) return null; const part = store.part;
  return <Offers items={b.items} current={store.cur} sounding={store.playing} blind={b.blind} takeLabel={part ? `只換${barsText(part)}` : take}
    onHear={(id) => store.listen(id)} onTake={(x) => { store.take(x); onTake?.(x); }} onPass={(x) => store.pass(x)} onClose={() => store.close()} onMore={b.again}
    mine={<><Thread g={store.w.ground} line={store.w.line} range={b.range} span={span} /><span>現在的</span></>} art={(x, on) => (x.ground && x.notes === store.w.line ? <Tune x={x} on={on} /> : <Thread g={store.w.ground} line={x.notes} range={b.range} span={span} on={on} />)}
    extra={(x) => (x.notes === store.w.line ? null : <IconButton icon="heart" label="先收著，不換" size="sm" class="bw-keep" onClick={() => store.store(x)} />)} />;
}
/** Chords or a tune found for the bass: what is new is drawn, not the bass that stayed. */
function Tune({ x, on }: { x: Idea; on: boolean }) {
  const g = x.ground!, mel = g.melody && g.melody !== store.w.ground.melody; if (mel) return <Thread g={g} line={g.melody!.notes} range={store.batch!.range} on={on} />;
  return <span class="bw-syms">{g.chords.slice(0, 5).map((c) => c.sym).join(' ')}{g.chords.length > 5 ? ' …' : ''}</span>;
}
/** Work that takes a moment is done after the screen has answered. */
export function useSlow<T>(make: () => T, deps: unknown[]): T | null { const [v, set] = useState<T | null>(null); useEffect(() => { let on = true; set(null); const t = setTimeout(() => { const x = make(); if (on) set(() => x); }, 30); return () => { on = false; clearTimeout(t); }; }, deps); return v; }

const stroke = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
export const DRAWN: Record<string, ComponentChildren> = {
  slide: <g {...stroke}><path d="M4 17.5h4.5C13 17.5 11 7 15.5 7H20" /><circle cx="4.6" cy="17.5" r="1.9" fill="currentColor" stroke="none" /><circle cx="19.4" cy="7" r="1.9" fill="currentColor" stroke="none" /></g>,
  touch: <path d="M3.5 12c3-.6 4.5-1 7-3.6 1.6-1.6 3-1.9 4.4 0 1.6 2.2 3 3 5.6 3.6-2.6.6-4 1.400-5.600 3.600-1.400 1.900-2.800 1.600-4.400 0C8 13 6.500 12.600 3.500 12Z" fill="currentColor" />,
  yarn: <g {...stroke}><circle cx="12" cy="11" r="6.500" /><path d="M6.500 8.500c4-1 8 1 10.500 5M8.500 5.800c4 .4 7.400 2.800 9 6M6 13c3-.4 5.600.8 7.200 4M13 17.400c2 2 4.500 1.800 7 1" /></g>,
};
export function Tool(p: { id: string; draw: string; label: string; on: boolean; onClick: () => void }) { return <button type="button" data-tool={p.id} class={`ibtn ibtn-md${p.on ? ' is-active' : ''}`} aria-label={p.label} title={p.label} aria-pressed={p.on} onClick={p.onClick}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">{DRAWN[p.draw]}</svg></button>; }
