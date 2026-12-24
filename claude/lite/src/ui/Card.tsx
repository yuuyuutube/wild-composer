import { useMemo, useRef } from 'preact/hooks';
import type { Mat, Step, FormDef } from '../music/types';
import type { Preview } from '../state/piece';
import { sound, type SoundStatus } from '../app/sound';
import { BAR } from '../music/theory';
import { Notes, Plan } from './art';
import { Icon, useFrame } from './bits';

/** Paper slips are cut by hand: four slightly different outlines. */
const CUTS = ['M3 4.500 98 2.500 97 96.500 2 97.500Z', 'M2 3 97.500 4.500 98.500 97.500 3 95.500Z', 'M2.500 5 98.500 3 97.500 95.500 1.500 97Z', 'M1.500 3.500 97 2.500 98.500 96 3 97.500Z'];
export const Slip = ({ n }: { n: number }) => <svg class="slip" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={CUTS[n % 4]} /></svg>;

/** The play head: on arrangement cards it jumps to the section being heard. */
function Head({ pv, form }: { pv: Preview | null; form: boolean }) {
  const el = useRef<HTMLSpanElement>(null);
  const cuts = useMemo(() => { if (!pv) return []; let at = 0; return pv.music.map((s) => (at += Math.max(1, Math.round(s.chords.reduce((m, c) => Math.max(m, c.start + c.dur), 0) / BAR)) * BAR)); }, [pv]);
  useFrame(() => {
    const pos = sound.position(), len = cuts[cuts.length - 1]; if (!el.current || !len) return;
    let x = Math.min(1, pos / len);
    if (form && pv?.from) { const i = Math.min(cuts.length - 1, cuts.findIndex((c) => pos < c)), k = i < 0 ? cuts.length - 1 : i, a = k ? cuts[k - 1] : 0; x = (pv.from[k] + (pos - a) / (cuts[k] - a)) / 8; }
    el.current.style.left = `${x * 100}%`;
  });
  return <span class="head" ref={el} />;
}

export function Card(o: { n: number; step: Step; mat: Mat; pv: Preview | null; plan: () => Preview; checked: boolean; adopted: boolean; kept: boolean; state: SoundStatus; focusable: boolean; onPlay: () => void; onKeep: () => void; onMove: (d: number) => void }) {
  const on = o.state !== 'idle';
  return (
    <div class={`card${o.checked ? ' on' : ''}`} style={{ '--n': o.n }}>
      <Slip n={o.n} />
      <button class="pick" role="radio" aria-checked={o.checked} tabIndex={o.focusable ? 0 : -1} aria-label={`${o.mat.name}。${o.mat.desc}${o.adopted ? '（目前採用）' : ''}`} data-id={o.mat.id} onClick={o.onPlay}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); o.onMove(1); } if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); o.onMove(-1); } }}>
        <span class="pic">{o.step === 'form' ? <Plan form={o.mat as FormDef} /> : o.pv && <Notes step={o.step} pv={o.pv} />}{o.state === 'playing' && <Head pv={o.pv ?? o.plan()} form={o.step === 'form'} />}</span>
        <span class="txt"><b>{o.mat.name}{o.adopted && <i><Icon name="check" size={15} /></i>}</b><small>{o.state === 'loading' ? '準備中' : o.mat.desc}</small></span>
        <span class="go" aria-hidden="true"><Icon name={on ? 'stop' : 'play'} size={20} /></span>
      </button>
      <button class={`keep${o.kept ? ' on' : ''}`} aria-pressed={o.kept} aria-label={`${o.kept ? '取消保留' : '保留'}：${o.mat.name}`} onClick={o.onKeep}>{o.kept ? '已保留' : '保留'}</button>
    </div>
  );
}

export function KeptSlip(o: { step: Step; mat: Mat; pv: Preview | null; on: boolean; state: SoundStatus; onPlay: () => void; onDrop: () => void }) {
  return (
    <span class={`kept${o.on ? ' on' : ''}`}>
      <button onClick={o.onPlay} aria-pressed={o.on} aria-label={`試聽保留的「${o.mat.name}」`}><Icon name={o.state === 'idle' ? 'play' : 'stop'} size={16} /><span>{o.mat.name}</span></button>
      <button class="x" onClick={o.onDrop} aria-label={`取消保留：${o.mat.name}`}><Icon name="close" size={14} /></button>
    </span>
  );
}
