/** Custom controls (no native select / radio / checkbox / range / confirm). Mouse, touch, pen and keyboard. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';

export function IconButton(props: {
  icon: string;
  label: string;
  onClick?: (e: MouseEvent) => void;
  active?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  class?: string;
  showLabel?: boolean;
  pressed?: boolean;
  id?: string;
}) {
  const { icon, label, onClick, active, disabled, size = 'md', showLabel, pressed } = props;
  return (
    <button
      type="button"
      id={props.id}
      class={`ibtn ibtn-${size}${active ? ' is-active' : ''}${showLabel ? ' has-label' : ''} ${props.class ?? ''}`}
      aria-label={label}
      title={label}
      aria-pressed={pressed === undefined ? undefined : pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={size === 'lg' ? 26 : size === 'sm' ? 18 : 22} />
      {showLabel && <span class="ibtn-label">{label}</span>}
    </button>
  );
}

export function Pill(props: { children: ComponentChildren; onClick?: () => void; active?: boolean; class?: string; label?: string; disabled?: boolean; pressed?: boolean }) {
  return (
    <button type="button" class={`pill${props.active ? ' is-active' : ''} ${props.class ?? ''}`} onClick={props.onClick} aria-label={props.label} title={props.label} disabled={props.disabled} aria-pressed={props.pressed}>
      {props.children}
    </button>
  );
}

export function Segmented<T extends string | number>(props: {
  value: T;
  options: Array<{ value: T; label: string; icon?: string; hint?: string; art?: JSX.Element }>;
  onChange: (v: T) => void;
  label: string;
  class?: string;
}) {
  const idx = props.options.findIndex((o) => o.value === props.value);
  const onKey = (e: KeyboardEvent) => {
    let n = idx;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (idx + 1) % props.options.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (idx - 1 + props.options.length) % props.options.length;
    else return;
    e.preventDefault();
    props.onChange(props.options[n].value);
    const el = (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=radio]')[n];
    el?.focus();
  };
  return (
    <div class={`seg ${props.class ?? ''}`} role="radiogroup" aria-label={props.label} onKeyDown={onKey}>
      {props.options.map((o, i) => (
        <button
          type="button"
          role="radio"
          aria-checked={o.value === props.value}
          tabIndex={i === idx ? 0 : -1}
          class={`seg-btn${o.value === props.value ? ' is-active' : ''}`}
          title={o.hint ?? o.label}
          onClick={() => props.onChange(o.value)}
        >
          {o.art}
          {o.icon && <Icon name={o.icon} size={18} />}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Switch(props: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={props.checked} class={`switch-row${props.checked ? ' is-on' : ''}`} onClick={() => props.onChange(!props.checked)}>
      <span class="switch-text">
        <span>{props.label}</span>
        {props.hint && <small>{props.hint}</small>}
      </span>
      <span class="switch" aria-hidden="true"><span class="switch-knob" /></span>
    </button>
  );
}

export function Slider(props: {
  value: number;
  min: number;
  max: number;
  step?: number;
  label: string;
  onInput: (v: number) => void;
  onCommit?: (v: number) => void;
  valueText?: string;
  left?: string;
  right?: string;
  showLabel?: boolean;
  class?: string;
}) {
  const { value, min, max, step } = props;
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const last = useRef(value);
  // keys can arrive faster than re-renders: step from the last value we sent, re-synced when the prop really changes
  const seen = useRef(value);
  if (value !== seen.current) { seen.current = value; last.current = value; }
  const quant = (v: number) => {
    let x = Math.max(min, Math.min(max, v));
    if (step) x = Math.round((x - min) / step) * step + min;
    return Math.round(x * 10000) / 10000;
  };
  const fromEvent = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    const t = (e.clientX - r.left) / r.width;
    return quant(min + t * (max - min));
  };
  const set = (v: number) => {
    if (v !== last.current) { last.current = v; props.onInput(v); }
  };
  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    dragging.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus();
    last.current = value;
    set(fromEvent(e));
  };
  const onMove = (e: PointerEvent) => { if (dragging.current) set(fromEvent(e)); };
  const onUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    props.onCommit?.(last.current);
  };
  const onKey = (e: KeyboardEvent) => {
    const s = step ?? (max - min) / 50;
    const cur = last.current;
    let v = cur;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v = cur + s;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v = cur - s;
    else if (e.key === 'PageUp') v = cur + s * 5;
    else if (e.key === 'PageDown') v = cur - s * 5;
    else if (e.key === 'Home') v = min;
    else if (e.key === 'End') v = max;
    else return;
    e.preventDefault();
    const q = quant(v);
    last.current = q;
    props.onInput(q);
    props.onCommit?.(q);
  };
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div class={`slider-row ${props.class ?? ''}`}>
      {props.showLabel !== false && <span class="slider-label">{props.label}</span>}
      {props.left && <span class="slider-end">{props.left}</span>}
      <div
        class="slider"
        role="slider"
        tabIndex={0}
        aria-label={props.label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={props.valueText}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <div class="slider-track" ref={track}>
          <div class="slider-fill" style={{ width: `${pct}%` }} />
          {step && (max - min) / step <= 8 && Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => (
            <span class="slider-tick" style={{ left: `${(i * step * 100) / (max - min)}%` }} />
          ))}
          <div class="slider-thumb" style={{ left: `${pct}%` }} />
        </div>
      </div>
      {props.right && <span class="slider-end">{props.right}</span>}
      {props.valueText && <span class="slider-value">{props.valueText}</span>}
    </div>
  );
}

/** Anchored panel (desktop) / bottom sheet (narrow screens). Closes on outside press or Esc. */
export function Panel(props: { open: boolean; onClose: () => void; title: string; children: ComponentChildren; class?: string; anchor?: 'dock' | 'rail' | 'top' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!props.open) return;
    const onDown = (e: PointerEvent) => {
      const el = ref.current;
      const t = e.target as HTMLElement;
      if (el && !el.contains(t) && !t.closest('[data-panel-toggle]')) props.onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); props.onClose(); } };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('button, [tabindex="0"]')?.focus());
    return () => { window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey, true); };
  }, [props.open]);
  if (!props.open) return null;
  return (
    <div class={`panel panel-${props.anchor ?? 'dock'} ${props.class ?? ''}`} ref={ref} role="dialog" aria-label={props.title}>
      <div class="panel-head">
        <h2>{props.title}</h2>
        <IconButton icon="close" label="關閉" size="sm" onClick={props.onClose} />
      </div>
      <div class="panel-body">{props.children}</div>
    </div>
  );
}

/** Modal dialog (custom, replaces confirm/alert). */
export function Dialog(props: { open: boolean; title: string; children: ComponentChildren; onClose: () => void; actions?: JSX.Element; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!props.open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); props.onClose(); }
      if (e.key === 'Tab' && ref.current) {
        const f = Array.from(ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, [tabindex="0"]'));
        if (!f.length) return;
        const first = f[0];
        const lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => {
      const el = ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current?.querySelector<HTMLElement>('.dialog-actions button:last-child');
      el?.focus();
    });
    return () => { window.removeEventListener('keydown', onKey, true); prev?.focus?.(); };
  }, [props.open]);
  if (!props.open) return null;
  return (
    <div class="scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div class={`dialog${props.wide ? ' dialog-wide' : ''}`} role="dialog" aria-modal="true" aria-label={props.title} ref={ref}>
        <h2 class="dialog-title">{props.title}</h2>
        <div class="dialog-body">{props.children}</div>
        {props.actions && <div class="dialog-actions">{props.actions}</div>}
      </div>
    </div>
  );
}

export function TextField(props: { value: string; onCommit: (v: string) => void; label: string; maxLength?: number; autoFocus?: boolean; class?: string }) {
  const [v, setV] = useState(props.value);
  // the latest typed text: a paste / autofill / IME commit followed at once by Enter or blur can
  // arrive before the state update has re-rendered, and must not be thrown away
  const latest = useRef(props.value);
  // follow outside changes only: the first run of this effect comes after paint, and must not wipe
  // what was typed in the meantime
  const shown = useRef(props.value);
  useEffect(() => {
    if (shown.current === props.value) return;
    shown.current = props.value;
    latest.current = props.value;
    setV(props.value);
  }, [props.value]);
  const commit = () => {
    const t = latest.current.trim();
    if (t && t !== props.value) props.onCommit(t.slice(0, props.maxLength ?? 200));
    else { latest.current = props.value; setV(props.value); }
  };
  return (
    <input
      class={`textfield ${props.class ?? ''}`}
      value={v}
      aria-label={props.label}
      maxLength={props.maxLength ?? 200}
      data-autofocus={props.autoFocus ? '' : undefined}
      onInput={(e) => { latest.current = (e.currentTarget as HTMLInputElement).value; setV(latest.current); }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { (e.currentTarget as HTMLInputElement).blur(); }
        if (e.key === 'Escape') { latest.current = props.value; setV(props.value); (e.currentTarget as HTMLInputElement).blur(); }
      }}
    />
  );
}
