/** Small pieces shared by the screens. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import type { Phrase } from '../music/model';
import type { Kind } from '../music/seeds';
import { now, store, useStore } from '../app/store';
import { Sprig } from './Sprig';

export function Act(p: { icon?: string; children?: ComponentChildren; label?: string; onClick: () => void; ink?: boolean; on?: boolean; disabled?: boolean; id?: string; small?: boolean }) {
  return <button type="button" id={p.id} class={`btn${p.ink ? ' btn-ink' : ''}${p.on ? ' is-on' : ''}${p.small ? ' btn-sm' : ''}${p.children ? '' : ' btn-round'}`} aria-label={p.label} title={p.label} aria-pressed={p.on} disabled={p.disabled} onClick={p.onClick}>{p.icon && <Icon name={p.icon} size={18} />}{p.children && <span>{p.children}</span>}</button>;
}
export function Chips<T extends string | number>(p: { value: T | null; options: Array<{ id: T; name: string; hint?: string; icon?: string }>; onChange: (v: T) => void; label: string; again?: boolean }) {
  return <div class="vg-chips" role="group" aria-label={p.label}>{p.options.map((o) => <button type="button" key={o.id} class={`vg-chip${o.id === p.value ? ' is-on' : ''}`} aria-pressed={o.id === p.value} title={o.hint} onClick={() => { if (p.again || o.id !== p.value) p.onChange(o.id); }}>{o.icon && <Icon name={o.icon} size={16} />}{o.name}</button>)}</div>;
}
/** A plant you press to hear. While it sounds, it sways and its leaves light up with the notes. */
export function Plant(p: { phrase: Phrase; kind?: Kind | 'plain'; name?: string; sub?: string; on?: boolean; sounding?: boolean; onPress: () => void; mark?: Set<string>; w?: number; h?: number; pot?: boolean; bars?: number; badge?: string; id?: string; shift?: number; label?: string }) {
  const ref = useRef<HTMLButtonElement>(null), s = useStore(), live = !!p.sounding && s.playing;
  useEffect(() => {
    if (!live) return;
    let id = 0, was = '';
    const off = p.shift ?? 0;
    const f = () => { id = requestAnimationFrame(f); const t = now() - off, el = ref.current; el?.classList.toggle('is-here', t >= 0 && t < p.phrase.len); const cur = p.phrase.notes.filter((n) => n.s <= t && n.s + n.d > t).map((n) => n.id), k = cur.join(); if (k === was) return; was = k; ref.current?.querySelectorAll<SVGGElement>('[data-n]').forEach((g) => g.classList.toggle('is-lit', cur.includes(g.dataset.n!))); };
    id = requestAnimationFrame(f);
    return () => { cancelAnimationFrame(id); ref.current?.classList.remove('is-here'); ref.current?.querySelectorAll('.is-lit').forEach((g) => g.classList.remove('is-lit')); };
  }, [live, p.phrase]);
  return (
    <button type="button" ref={ref} id={p.id} class={`vg-plant${p.on ? ' is-on' : ''}${live ? ' is-sounding' : ''}${p.name ? '' : ' is-bare'}`} aria-pressed={p.on} aria-label={p.label ?? p.name} onClick={p.onPress}>
      <Sprig phrase={p.phrase} kind={p.kind} mark={p.mark} w={p.w} h={p.h} pot={p.pot} bars={p.bars} />
      {p.name && <span class="vg-plant-name">{p.name}</span>}
      {p.sub && <span class="vg-plant-sub">{p.sub}</span>}
      {p.badge && <span class="vg-plant-badge"><Icon name={p.badge} size={16} /></span>}
    </button>
  );
}
export function Toasts() { const s = useStore(), t = s.toast; return t ? <div class={`toast is-${t.kind}`} role="status" key={t.id}>{t.text}{t.act && <button type="button" class="vg-toast-act" onClick={() => { t.act!.run(); store.set({ toast: null }); }}>{t.act.label}</button>}</div> : null; }
