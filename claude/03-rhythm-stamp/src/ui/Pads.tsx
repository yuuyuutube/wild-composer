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
import { Icon, Mark } from './glyphs';
import { player } from '../audio/player';
import { BAR, BEAT } from '../model/types';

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
    <>
    {s.recording && <RecStrip />}
    <div class="pads" role="group" aria-label="鼓墊">
      {Array.from({ length: 16 }, (_, i) => {
        const v = padVoice(s.work, i);
        return <Pad key={i} v={v} i={i} lit={!!v && (lit.get(v.id) ?? 0) > now} />;
      })}
    </div>
    </>
  );
}


/**
 * Where the recording is, right above the pads (on a phone the pads are all you see):
 * count-in 4 3 2 1 → recording, pass N, bar b of B with a moving bar; a bell sounds at every pass start.
 */
function RecStrip() {
  const s = useRhythm();
  const [, frame] = useState(0);
  useEffect(() => {
    let raf = 0;
    const loop = () => { frame((n) => n + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const pos = player.now();
  const patLen = s.pattern.lengthTicks;
  const bars = Math.max(1, Math.round(patLen / BAR));
  const loop = s.work.settings.loopRecord;
  const stop = <button type="button" class="recs-stop" onClick={() => void s.toggleRecord()} aria-label="停止錄音" data-act="recs-stop"><Icon name="stop" size={18} /><span>停止</span></button>;
  if (!pos || pos.inCountIn) {
    const beat = pos ? Math.min(3, Math.max(0, Math.floor((pos.cycle + BAR) / BEAT))) : 0;
    return (
      <div class="recs is-count" role="status" aria-live="polite" data-recs="count">
        <span class="recs-big">{4 - beat}</span>
        <span class="recs-text"><b>預備</b><small>數到 1 之後開始錄，一圈 {bars} 小節</small></span>
        <span class="recs-dots" aria-hidden="true">{[0, 1, 2, 3].map((k) => <i class={k <= beat ? 'is-on' : ''} />)}</span>
        {stop}
      </div>
    );
  }
  const reps = Math.max(1, Math.ceil(player.cycle / patLen));
  const rep = Math.floor(pos.cycle / patLen);
  const pass = pos.cycleIdx * reps + rep + 1;
  const inPass = pos.cycle - rep * patLen;
  const bar = Math.min(bars, Math.floor(inPass / BAR) + 1);
  return (
    <div class="recs is-rec" role="status" aria-live="polite" data-recs="rec" data-pass={pass}>
      <span class="recs-dot" key={pass} aria-hidden="true" />
      <span class="recs-text"><b>錄音中 · 第 {pass} 圈</b><small>第 {bar}／{bars} 小節 · {!loop ? '只錄這一圈，到尾巴自己停' : pass > 1 ? '上一圈會跟著播，可以再疊一層' : '響「叮」就是第 2 圈'}</small></span>
      <span class="recs-track" aria-hidden="true">
        {Array.from({ length: bars }, (_, b) => <i class={b + 1 < bar ? 'is-done' : b + 1 === bar ? 'is-now' : ''} />)}
        <em style={{ left: `${(inPass / patLen) * 100}%` }} />
      </span>
      {stop}
    </div>
  );
}
