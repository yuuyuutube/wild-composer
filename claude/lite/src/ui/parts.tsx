/** Shared UI pieces: scene canvas, custom radio / checkbox / select, time bar, dialog, toast. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { drawScene, type SceneId } from '../art/scenes';
import { player } from '../audio/player';
import { dialog, reducedMotion, toast, usePlayer } from './state';

/**
 * A scene picture. While `owner` is what the player is playing, it moves with the audio (beats
 * from the audio clock, `tempo`); otherwise it drifts slowly. Reduced motion: a still picture.
 */
export function SceneCanvas(props: { scene: SceneId; owner?: string | ((o: string | null) => boolean); tempo?: number; energy?: number; class?: string; label: string; variant?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext('2d')!;
    let raf = 0, w = 0, h = 0;
    const still = reducedMotion();
    const size = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, Math.round(r.width)); h = Math.max(1, Math.round(r.height));
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const t0 = performance.now();
    const frame = () => {
      const p = propsRef.current;
      const snap = player.snap;
      const mine = typeof p.owner === 'function' ? p.owner(snap.owner) : !!p.owner && snap.owner === p.owner;
      let beats: number;
      const shift = (p.variant ?? 0) * 21.3; // three cards side by side: different moments of the same scene
      if (still) beats = shift;
      else if (mine && snap.state === 'playing') beats = shift + player.position() * (p.tempo ?? 100) / 60;
      else beats = shift + ((performance.now() - t0) / 1000) * 0.35;
      // the middle card is the same scene seen in a mirror
      if (p.variant === 1) { g.save(); g.translate(w, 0); g.scale(-1, 1); }
      drawScene(g, p.scene, w, h, beats, { energy: mine && snap.state === 'playing' ? (p.energy ?? 1) : 0.45 });
      if (p.variant === 1) g.restore();
      if (!still) raf = requestAnimationFrame(frame);
    };
    const ro = new ResizeObserver(() => { size(); if (still) frame(); });
    ro.observe(cv);
    size();
    frame();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [props.scene]);
  return <canvas ref={ref} class={`scene ${props.class ?? ''}`} role={props.label ? 'img' : undefined} aria-label={props.label || undefined} aria-hidden={props.label ? undefined : true} />;
}

export function Radio(props: { checked: boolean; onChange: () => void; label: string; children?: ComponentChildren; name: string }) {
  return (
    <label class={`radio ${props.checked ? 'on' : ''}`}>
      <input type="radio" name={props.name} checked={props.checked} onChange={props.onChange} aria-label={props.label} />
      <span class="dot" aria-hidden="true" />
      <span>{props.children ?? props.label}</span>
    </label>
  );
}

export function Check(props: { checked: boolean; onChange: () => void; label: string; disabled?: boolean }) {
  return (
    <label class={`check ${props.checked ? 'on' : ''} ${props.disabled ? 'off' : ''}`}>
      <input type="checkbox" checked={props.checked} disabled={props.disabled} onChange={props.onChange} />
      <span class="box" aria-hidden="true" />
      <span>{props.label}</span>
    </label>
  );
}

/** Custom select: a button + listbox (keyboard: arrows, Enter, Escape). */
export function Select<T extends string>(props: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const cur = props.options.find((o) => o.value === props.value);
  useEffect(() => {
    if (!open) return;
    setHi(Math.max(0, props.options.findIndex((o) => o.value === props.value)));
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.select')) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setOpen(true); else setHi((h) => Math.min(props.options.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (open) { props.onChange(props.options[hi].value); setOpen(false); } else setOpen(true); }
    else if (e.key === 'Escape') setOpen(false);
  };
  return (
    <div class="select">
      <button ref={btn} type="button" class="select-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`${props.label}：${cur?.label ?? ''}`} onClick={() => setOpen(!open)} onKeyDown={key}>
        <span>{cur?.label}</span><span class="caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul class="select-list" role="listbox" aria-label={props.label}>
          {props.options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === props.value} class={`${i === hi ? 'hi' : ''} ${o.value === props.value ? 'on' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); props.onChange(o.value); setOpen(false); btn.current?.focus(); }}>{o.label}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const mmss = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec + 1e-6));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** 00:17 ━━━━○──── 01:20 — the left time is the position, the right the whole length. */
export function TimeBar(props: { owner: string; length: number; onSeek?: (sec: number) => void; marks?: Array<{ at: number; label: string }> }) {
  const s = usePlayer();
  const mine = s.owner === props.owner && s.state !== 'idle';
  const pos = mine ? Math.min(s.pos, props.length) : 0;
  const frac = props.length > 0 ? pos / props.length : 0;
  const click = (e: MouseEvent) => {
    if (!props.onSeek) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    props.onSeek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * props.length);
  };
  return (
    <div class="timebar">
      <span class="t" data-testid="time-pos">{mmss(pos)}</span>
      <div class="track" onClick={click} role="progressbar" aria-label="播放進度" aria-valuemin={0} aria-valuemax={Math.round(props.length)} aria-valuenow={Math.round(pos)} aria-valuetext={`${mmss(pos)}／${mmss(props.length)}`}>
        <div class="fill" style={{ width: `${(frac * 100).toFixed(2)}%` }} />
        {props.marks?.map((m) => <span key={m.at} class="mark" style={{ left: `${(m.at / props.length) * 100}%` }} aria-hidden="true" />)}
        <div class="knob" style={{ left: `${(frac * 100).toFixed(2)}%` }} />
      </div>
      <span class="t" data-testid="time-len">{mmss(props.length)}</span>
    </div>
  );
}

export function Dialogs() {
  const d = dialog.use();
  const t = toast.use();
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (d) okRef.current?.focus(); }, [d]);
  return (
    <>
      {d && (
        <div class="modal" role="presentation" onKeyDown={(e) => { if (e.key === 'Escape') d.resolve(false); }}>
          <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
            <h2 id="dlg-t">{d.title}</h2>
            <p>{d.body}</p>
            <div class="row end">
              {d.cancel && <button class="btn ghost" onClick={() => d.resolve(false)}>{d.cancel}</button>}
              <button ref={okRef} class={`btn ${d.danger ? 'danger' : 'primary'}`} onClick={() => d.resolve(true)}>{d.ok}</button>
            </div>
          </div>
        </div>
      )}
      <div class="toast" role="status" aria-live="polite">{t ? t.text : ''}</div>
    </>
  );
}
