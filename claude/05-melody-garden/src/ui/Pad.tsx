/**
 * A scratch pad: an editable line that is NOT (yet) a revision — for the gym games and the
 * Wizard's «自己畫下一句». Same six hand tools as the specimen, plus an optional pitch set
 * (三個音的宇宙) and a locked region the person cannot draw into (the given part of a line).
 */
import { useState } from 'preact/hooks';
import { garden, useGarden } from '../app/store';
import { mkNote, noteEnd, sorted } from '../engine/mel';
import type { Mel, Note } from '../engine/types';
import { Btn, NoteView, PlayBtn } from './parts';
import { pname } from '../engine/plant';

export interface PadProps {
  mel: Mel;
  onChange: (m: Mel) => void;
  /** Only these pitches (any octave unless `exact`). */
  pitches?: number[] | null;
  exact?: boolean;
  /** Notes starting before `from` (or inside [lockA, lockB)) are the given part: not editable. */
  editFrom?: number;
  editTo?: number;
  ghost?: Mel | null;
  label: string;
  playKey: string;
  shade?: Array<{ a: number; b: number; kind: 'gap' | 'new' | 'protect' }>;
  height?: number;
  /** Only one change per round (手工突變): the UI stays the same, the game decides. */
  hint?: string;
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;

export function Pad(p: PadProps) {
  useGarden();
  const [sel, setSel] = useState<string | null>(null);
  const from = p.editFrom ?? 0, to = p.editTo ?? p.mel.lengthTicks;
  const editable = (n: Note) => n.startTick >= from && n.startTick < to;
  const s = garden;
  const ladder = (pitch: number, k: number, tick: number) => {
    if (p.pitches?.length) {
      const opts = p.exact ? [...p.pitches] : [-2, -1, 0, 1, 2].flatMap((o) => p.pitches!.map((x) => x + 12 * o));
      const sortedP = [...new Set(opts)].sort((a, b) => a - b);
      const i = sortedP.findIndex((x) => x >= pitch - 0.01);
      const j = Math.max(0, Math.min(sortedP.length - 1, (i < 0 ? sortedP.length - 1 : i) + k));
      return sortedP[j];
    }
    return r4(sp().step(pitch, k, tick));
  };
  const sp = () => s.space(p.mel);
  const op = (fn: (n: Note) => Note | null | string) => {
    const n = p.mel.notes.find((x) => x.id === sel);
    if (!n) { s.say('先點一個音', 'warn'); return; }
    if (!editable(n)) { s.say('這一段是題目給的，不能改', 'warn'); return; }
    const x = fn(n);
    if (typeof x === 'string') { s.say(x, 'warn'); return; }
    p.onChange({ ...p.mel, notes: x ? p.mel.notes.map((y) => (y.id === n.id ? x : y)) : p.mel.notes.filter((y) => y.id !== n.id) });
    if (!x) setSel(null);
    else void s.tapNote(x);
  };
  const add = (tick: number, pitch: number) => {
    if (tick < from || tick >= to) { s.say(from > 0 ? '從亮起來的地方開始畫' : '這裡不能畫', 'warn'); return; }
    const snapped = p.pitches?.length ? ladder(pitch, 0, tick) : r4(sp().snap(pitch, tick));
    const d = Math.min(480, to - tick, p.mel.lengthTicks - tick);
    if (d < 60) return;
    if (p.mel.notes.length >= 64) { s.say('音太多了', 'warn'); return; }
    const n = mkNote(tick, d, snapped, 0.72);
    p.onChange({ ...p.mel, notes: [...p.mel.notes, n] });
    setSel(n.id);
    void s.tapNote(n);
  };
  const cur = p.mel.notes.find((x) => x.id === sel);
  const has = !!cur && editable(cur);
  return (
    <div class="pad">
      <div class="pad-top">
        <PlayBtn target={{ kind: 'mel', key: p.playKey, mel: p.mel, label: p.label }} label={p.label} text="聽" sm />
        <span class="muted">{p.hint ?? (cur ? pname(cur.pitch) : '')}</span>
      </div>
      <NoteView mel={p.mel} editable sel={sel} onSelect={setSel} onAdd={add}
        canDrag={editable} snapPitch={(q, t) => (p.pitches?.length ? ladder(q, 0, t) : r4(sp().snap(q, t)))}
        onMove={(id, m) => {
          if (m.startTick < from || m.startTick >= to || m.startTick + m.durationTicks > Math.min(to, p.mel.lengthTicks)) { s.say('只能在亮起來的地方改', 'warn'); return; }
          p.onChange({ ...p.mel, notes: p.mel.notes.map((y) => (y.id === id ? (() => { const x = { ...y, ...m }; if (x.pitchCurve) { x.pitchCurve = x.pitchCurve.filter((c) => c.tickOffset <= x.durationTicks); if (!x.pitchCurve.length) delete x.pitchCurve; } return x; })() : y)) });
          setSel(id);
        }} ghost={p.ghost} height={p.height ?? 150} target={{ kind: 'mel', key: p.playKey, mel: p.mel, label: p.label }}
        shade={p.shade ?? (from > 0 || to < p.mel.lengthTicks ? [{ a: from, b: to, kind: 'new' }] : [])} label={p.label} />
      <div class="hand-btns">
        <Btn sm icon="up" disabled={!has} onClick={() => op((n) => ({ ...n, pitch: ladder(n.pitch, 1, n.startTick), pitchCurve: undefined }))}>高一點</Btn>
        <Btn sm icon="down" disabled={!has} onClick={() => op((n) => ({ ...n, pitch: ladder(n.pitch, -1, n.startTick), pitchCurve: undefined }))}>低一點</Btn>
        <Btn sm icon="copy" disabled={!has} onClick={() => op((n) => { const prev = sorted(p.mel).filter((x) => x.startTick < n.startTick).pop(); return prev ? { ...n, pitch: prev.pitch, pitchCurve: undefined } : '前面沒有音'; })}>同音</Btn>
        <Btn sm icon="stretch" disabled={!has} onClick={() => op((n) => (n.startTick + n.durationTicks + 240 > Math.min(to, p.mel.lengthTicks) ? '後面沒有空間了' : { ...n, durationTicks: n.durationTicks + 240 }))}>拉長</Btn>
        <Btn sm icon="squeeze" disabled={!has} onClick={() => op((n) => (n.durationTicks <= 120 ? '已經很短了' : { ...n, durationTicks: Math.max(120, n.durationTicks - 240), pitchCurve: undefined }))}>縮短</Btn>
        <Btn sm icon="quieter" disabled={!has} onClick={() => op((n) => ({ ...n, velocity: Math.max(0.1, r4(n.velocity - 0.15)) }))}>安靜一下</Btn>
        <Btn sm icon="louder" disabled={!has} onClick={() => op((n) => ({ ...n, velocity: Math.min(1, r4(n.velocity + 0.15)) }))}>大聲一點</Btn>
        <Btn sm icon="right" disabled={!has} onClick={() => op((n) => (noteEnd(n) + 120 > Math.min(to, p.mel.lengthTicks) ? '後面沒有空間了' : { ...n, startTick: n.startTick + 120 }))}>延後</Btn>
        <Btn sm icon="erase" disabled={!has} onClick={() => op(() => null)}>擦掉</Btn>
      </div>
    </div>
  );
}
