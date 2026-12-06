/**
 * The 4×4 pads: 16 sounds (not steps). Several fingers at once (pointer events, one per finger),
 * keys 1234 / QWER / ASDF / ZXCV (see App), a pen's pressure as velocity. A pad held with 「連打」
 * on repeats on the grid until it is let go. Everything is released when the window loses focus.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { ROLE_INK, ROLE_SHAPE } from '../model/kits';
import { padVoice } from '../model/pattern';
import { VELOCITY_OF, type PadVoice } from '../model/types';
import { rhythm, useLight, useRhythm } from '../app/store';
import { Mark } from './glyphs';

const rolls = new Map<number, ReturnType<typeof setInterval>>();
export function stopRolls() { for (const t of rolls.values()) clearInterval(t); rolls.clear(); }

function startRoll(pointer: number, pad: number, vel: number) {
  const s = rhythm;
  const g = s.gridTicks || 240;
  const ms = (g / 960) * (60000 / s.work.tempoBpm);
  rolls.set(pointer, setInterval(() => s.pad(pad, vel * 0.85), Math.max(40, ms)));
}
function endRoll(pointer: number) { const t = rolls.get(pointer); if (t) { clearInterval(t); rolls.delete(pointer); } }

function Pad({ v, i, lit }: { v: PadVoice | undefined; i: number; lit: boolean }) {
  const s = rhythm;
  const chosen = s.work.wizard?.chosen ?? [];
  const dim = !!s.work.wizard && chosen.length > 0 && v && !chosen.includes(v.id);
  const down = (e: PointerEvent) => {
    if (!v) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const pen = e.pointerType === 'pen' && e.pressure > 0 && e.pressure < 1;
    const vel = pen ? Math.max(0.15, Math.min(1, e.pressure * 1.15)) : e.shiftKey ? 0.97 : e.altKey ? 0.4 : VELOCITY_OF[s.work.settings.velocity];
    s.pad(i, vel);
    if (s.work.settings.roll) startRoll(e.pointerId, i, vel);
  };
  const up = (e: PointerEvent) => endRoll(e.pointerId);
  return (
    <button type="button" class={`pad${lit ? ' is-lit' : ''}${v?.mute ? ' is-muted' : ''}${dim ? ' is-dim' : ''}`} style={{ '--ink': v ? ROLE_INK[v.role] : '#999' }}
      onPointerDown={down} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}
      aria-label={v ? `${v.name}（${s.keyLabel(i)}）` : `鼓墊 ${i + 1}`} data-pad={i} data-role={v?.role}>
      <svg class="pad-mark" viewBox="0 0 40 40" aria-hidden="true">{v && <Mark shape={ROLE_SHAPE[v.role]} x={20} y={20} r={12} fill="currentColor" />}</svg>
      <span class="pad-name">{v?.name ?? ''}</span>
      <kbd class={`pad-key${s.remapAt === i ? ' is-waiting' : ''}`}>{s.remapAt === i ? '?' : s.keyLabel(i)}</kbd>
    </button>
  );
}

export function Pads() {
  const s = useRhythm();
  const lit = useLight();
  const [, tick] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const now = performance.now();
  // re-render once the lights fade
  useEffect(() => {
    const next = Math.min(...[...lit.values()].filter((t) => t > now), Infinity);
    if (next < Infinity) { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => tick((n) => n + 1), next - now + 5); }
  });
  useEffect(() => {
    const release = () => { stopRolls(); rhythm.releaseAll(); };
    const vis = () => { if (document.hidden) release(); };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('blur', release); document.removeEventListener('visibilitychange', vis); release(); };
  }, []);
  return (
    <div class="pads" role="group" aria-label="鼓墊">
      {Array.from({ length: 16 }, (_, i) => {
        const v = padVoice(s.work, i);
        return <Pad key={i} v={v} i={i} lit={!!v && (lit.get(v.id) ?? 0) > now} />;
      })}
    </div>
  );
}
