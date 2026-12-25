/** Small pieces every part of the workshop uses. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { IconButton, Slider } from '@core/ui/controls';
import type { Instrument } from '@kit/instrument';
import { Chips } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import { store } from '../app/store';
import { skinOf } from '../library';
import { describe, visible } from '../model/macros';
import type { Change } from '../model/types';
import { Thumb } from './Vessel';

export const useStore = () => useBase(store);
export type Phase = 'drag' | 'done';
export const Art = (p: { inst: Instrument; size?: number }) => <Thumb inst={p.inst} skin={skinOf(p.inst)} w={p.size ?? 86} h={p.size ?? 86} />;

const round = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.abs(v) >= 10 ? Math.round(v * 10) / 10 : Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000);
/** A value you can drag, nudge with the keyboard, or type. `scale` turns the stored value into the number shown. */
export function Dial(p: { label: string; value: number; min: number; max: number; log?: boolean; step?: number; unit?: string; scale?: number; disabled?: boolean; id?: string; onInput: (v: number, phase: Phase) => void; title?: string }) {
  const k = p.scale ?? 1, lo = p.min, hi = p.max, floor = Math.max(1e-4, lo), to = (v: number) => (p.log ? Math.log(Math.max(floor, v) / floor) / Math.log(hi / floor) : (v - lo) / (hi - lo)), from = (x: number) => (p.log ? floor * (hi / floor) ** x : lo + x * (hi - lo)), snap = (v: number) => (p.step ? Math.round(v / p.step) * p.step : v), clamp = (v: number) => Math.min(hi, Math.max(lo, v));
  const [text, setText] = useState<string | null>(null), shown = String(round(p.value * k)), live = useRef(p.value); live.current = p.value;
  const type = () => { if (text === null) return; const v = Number(text.replace(/[^\d.+-]/g, '')); setText(null); if (text.trim() && Number.isFinite(v) && v !== round(p.value * k)) p.onInput(clamp(v / k), 'done'); };
  const nudge = (d: number) => { const v = clamp(p.log ? live.current * 2 ** (d / 12) : live.current + d * (p.step ?? (hi - lo) / 100)); live.current = v; setText(null); p.onInput(v, 'done'); };
  return (
    <div class={`dial${p.disabled ? ' is-off' : ''}`} id={p.id} title={p.title}>
      <span class="dial-name">{p.label}</span>
      <Slider label={p.label} showLabel={false} min={0} max={1} step={0.005} value={to(p.value)} valueText={`${shown}${p.unit ?? ''}`} onInput={(x) => p.onInput(clamp(snap(from(x))), 'drag')} onCommit={(x) => p.onInput(clamp(snap(from(x))), 'done')} />
      <label class="dial-num"><input type="text" inputMode="decimal" aria-label={`${p.label}的數值`} value={text ?? shown} onFocus={(e) => { setText(shown); (e.currentTarget as HTMLInputElement).select(); }} onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)} onBlur={type} onKeyDown={(e) => { if (e.key === 'Enter') { type(); (e.currentTarget as HTMLInputElement).blur(); } else if (e.key === 'Escape') { setText(null); (e.currentTarget as HTMLInputElement).blur(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1)); } }} />{p.unit && <i>{p.unit}</i>}</label>
    </div>
  );
}
/** An edit that always starts from the sound as it was when the hand came down, so a long drag never drifts. */
export function useDrag(label: string) {
  const base = useRef<Instrument | null>(null), from = useRef<Instrument | null>(null);
  return (make: (i: Instrument) => Instrument, phase: Phase, after?: (c: Change[]) => void) => { let out: Instrument | null = null; store.edit(label, (i) => { if (!base.current || from.current?.id !== i.id) { base.current = i; from.current = i; } return (out = make(base.current)); }, phase); if (after && base.current && out) after(visible(describe(base.current, out))); if (phase === 'done') { base.current = null; from.current = null; } };
}
/** What moved. Layers that did the same thing share one line; layers that did not are named. */
export function Changes({ list }: { list: Change[] }) {
  if (!list.length) return <p class="k-empty">還沒有動過。</p>;
  const rows = new Map<string, { name: string; from: string; to: string; who: string[] }>(); for (const c of list) { const k = `${c.name}|${c.from}|${c.to}`, r = rows.get(k); if (r) { if (c.layer) r.who.push(c.layer); } else rows.set(k, { name: c.name, from: c.from, to: c.to, who: c.layer ? [c.layer] : [] }); }
  const all = [...rows.values()], twice = (n: string) => all.filter((r) => r.name === n).length > 1, order = all.map((r, k) => ({ r, k, g: all.findIndex((x) => x.name === r.name) })).sort((a, b) => a.g - b.g || a.k - b.k).map((x) => x.r);
  return <ul class="changes">{order.slice(0, 9).map((r, k) => <li key={k}><b>{r.name}{twice(r.name) && r.who.length ? <small>{[...new Set(r.who)].join('、')}</small> : null}</b><span>{r.from} → {r.to}</span></li>)}{order.length > 9 && <li><span>還有 {order.length - 9} 項</span></li>}</ul>;
}

/** Which layer the controls work on. Only there when there is a choice. */
export function LayerPick(p: { all?: boolean }) {
  const ls = store.heard.layers; if (ls.length < 2) return null; const all = '*';
  return <Chips row label="哪一層" value={p.all && !store.layer ? all : store.layerId} options={[...(p.all ? [{ id: all, name: '全部一起' }] : []), ...ls.map((l, k) => ({ id: l.id, name: l.name || `第 ${k + 1} 層` }))]} onChange={(id) => store.set({ layer: id === all ? null : id })} />;
}
export const Row = (p: { title: string; children?: ComponentChildren; end?: ComponentChildren; id?: string }) => <section class="sect" id={p.id}><header><h3>{p.title}</h3>{p.end}</header>{p.children}</section>;
/** A sound to press. */
export function SoundCard(p: { inst: Instrument; name?: string; on?: boolean; size?: number; onHear: () => void; fav?: boolean; onFav?: () => void; id?: string; sub?: string }) {
  return <div class={`sc${p.on ? ' is-on' : ''}`}><button type="button" class="sc-main" data-sound={p.id ?? p.inst.id} aria-pressed={p.on} onClick={p.onHear}><Art inst={p.inst} size={p.size} /><span>{p.name ?? p.inst.name}</span>{p.sub && <i>{p.sub}</i>}</button>{p.onFav && <IconButton icon="heart" size="sm" class={`sc-fav${p.fav ? ' is-fav' : ''}`} label={p.fav ? `取消收藏${p.inst.name}` : `收藏${p.inst.name}`} pressed={!!p.fav} onClick={p.onFav} />}</div>;
}
/** Keeps the chosen one of a scrolling row in sight. */
export function useReveal<T extends HTMLElement>(dep: unknown) { const r = useRef<T>(null); useEffect(() => { const on = r.current?.querySelector<HTMLElement>('.is-on'), row = on?.parentElement; if (!on || !row || row.scrollWidth <= row.clientWidth) return; const a = on.getBoundingClientRect(), b = row.getBoundingClientRect(); if (a.left < b.left + 8 || a.right > b.right - 8) row.scrollLeft += a.left - b.left - (b.width - a.width) / 2; }, [dep]); return r; }
