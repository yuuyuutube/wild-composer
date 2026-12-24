import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { sound, type SoundState } from '../app/sound';
export { Icon };

export function useSound(): SoundState { const [s, set] = useState(sound.state); useEffect(() => sound.on(set), []); return s; }
/** Runs every frame while mounted; for play heads and clocks that write straight to the page. */
export function useFrame(f: () => void, on = true) { const r = useRef(f); r.current = f; useEffect(() => { if (!on) return; let id = 0; const loop = () => { r.current(); id = requestAnimationFrame(loop); }; loop(); return () => cancelAnimationFrame(id); }, [on]); }
export const mmss = (sec: number) => { const s = Math.max(0, Math.floor(sec + 0.05)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

/** A paper edge that was torn, not cut. */
export function Torn({ class: c = '' }: { class?: string }) {
  return <svg class={`torn ${c}`} viewBox="0 0 1200 14" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14V6.200C38 3 71 7.600 118 5.100 160 2.800 190 6 236 4.200 291 2.100 330 7.400 377 5.700 420 4 452 1.800 507 3.900 556 5.800 590 7.800 640 5.200 688 2.800 720 5.900 771 4.800 830 3.500 861 1.700 910 3.800 962 6 1002 7.900 1051 5.300 1100 2.900 1150 5.800 1200 4.100V14Z" /></svg>;
}

/** Dialog on the same paper: Escape closes, focus stays inside and goes back afterwards. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ComponentChildren; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    const all = () => [...(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input,[tabindex="0"]') ?? [])];
    (box.current?.querySelector<HTMLElement>('[data-first]') ?? all()[0])?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose(); }
      if (e.key === 'Tab') { const l = all(); if (!l.length) return; const i = l.indexOf(document.activeElement as HTMLElement); if (e.shiftKey && i <= 0) { e.preventDefault(); l[l.length - 1].focus(); } else if (!e.shiftKey && i === l.length - 1) { e.preventDefault(); l[0].focus(); } }
    };
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('keydown', key, true); was?.focus?.(); };
  }, []);
  return (
    <div class="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class={`dialog${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <header><h2>{title}</h2><button class="round" aria-label="關閉" onClick={onClose}><Icon name="close" /></button></header>
        <div class="body">{children}</div>
      </div>
    </div>
  );
}
export type { RefObject };
