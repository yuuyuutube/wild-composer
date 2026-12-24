import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Ref } from 'preact';
import { sound } from '../app/sound';
import { BAR } from '../music/theory';
import { matOf } from '../music/lib';
import { STEPS, type Step } from '../music/types';
import { barsOf, songOf, type Piece } from '../state/piece';
import { Icon, Torn, mmss, useFrame, useSound } from './bits';
import { StepMark } from './art';

export function Done({ sheet, piece, names, onTitle, onStep, onExport }: { sheet: Ref<HTMLElement>; piece: Piece; names: Record<Step, string>; onTitle: (t: string) => void; onStep: (s: Step) => void; onExport: () => void }) {
  const snd = useSound(), music = piece.music!;
  const [edit, setEdit] = useState(false), [title, setTitle] = useState(piece.title);
  const track = useRef<HTMLDivElement>(null), fill = useRef<HTMLSpanElement>(null), now = useRef<HTMLSpanElement>(null);
  const [part, setPart] = useState(0);
  useEffect(() => setTitle(piece.title), [piece.id]);
  const secs = useMemo(() => { let at = 0; return music.map((s) => { const start = at; at += barsOf(s) * BAR; return { name: s.name, start, len: barsOf(s) * BAR, w: s.parts.reduce((m, p) => m + p.notes.length * (p.role === 'harmony' ? 0.35 : 1), 0) + s.drums.length * 0.6 }; }); }, [music]);
  const len = secs[secs.length - 1].start + secs[secs.length - 1].len, sec = (t: number) => (t / 960) * (60 / piece.bpm), max = Math.max(...secs.map((s) => s.w));
  const at = () => (snd.key === 'whole' || snd.key === null ? (snd.ended ? len : sound.position()) : 0);
  const partNow = useRef(0);
  useFrame(() => {
    const p = Math.min(len, at()); if (fill.current) fill.current.style.width = `${(p / len) * 100}%`;
    const t = mmss(sec(p)); if (now.current && now.current.textContent !== t) now.current.textContent = t;
    const i = Math.max(0, secs.findIndex((s) => p < s.start + s.len)); if (i !== partNow.current) { partNow.current = i; setPart(i); }
  });
  const play = (from: number) => { void sound.play('whole', () => songOf(piece, music), { from }); };
  const jump = (tick: number) => { const t = Math.max(0, Math.min(len - 1, tick)); if (snd.key === 'whole' && snd.status === 'playing') sound.seek(t); else play(t); };
  const scrub = (e: PointerEvent) => { const r = track.current!.getBoundingClientRect(); jump(((e.clientX - r.left) / r.width) * len); };
  const on = snd.key === 'whole' && snd.status !== 'idle';
  return (
    <section class="sheet done" ref={sheet} aria-label="作品完成">
      <h1 class="hush">作品完成</h1>
      <Torn />
      <div class="player">
        <button class="main play" aria-label={on ? '停止播放' : '播放整首'} onClick={() => (on ? sound.stop() : play(0))}><Icon name={on ? 'stop' : 'play'} size={26} /><span>{snd.key === 'whole' && snd.status === 'loading' ? '準備中' : on ? '停止播放' : '播放整首'}</span></button>
        <div class="line2">
          <span class="time" ref={now} data-now>00:00</span>
          <div class="track" ref={track} role="slider" tabIndex={0} aria-label="播放位置" aria-valuemin={0} aria-valuemax={Math.round(sec(len))} aria-valuenow={Math.round(sec(secs[part].start))} aria-valuetext={secs[part].name}
            onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); scrub(e as never); }} onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const p = Math.max(0, Math.min(7, partNow.current + d)); jump(secs[p].start); }}>
            <svg viewBox="0 0 800 40" preserveAspectRatio="none" aria-hidden="true">{secs.map((s, i) => { const h = 8 + (s.w / max) * 28, x = (s.start / len) * 800 + 2, w = (s.len / len) * 800 - 4, j = (i % 3) - 1; return <path key={i} class={i === part && (on || snd.ended) ? 'now' : ''} d={`M${x} ${39 - h + j}L${x + w} ${39 - h - j * 1.5}L${x + w - 1} 39L${x + 1} 39Z`} />; })}</svg>
            <span class="fill" ref={fill} />
          </div>
          <span class="time" data-total>{mmss(sec(len))}</span>
        </div>
        <div class="parts" role="group" aria-label="從段落開始聽">{secs.map((s, i) => <button key={i} class={i === part && (on || snd.ended) ? 'now' : ''} onClick={() => jump(s.start)}>{s.name}</button>)}</div>
      </div>
      <div class="own">
        <label class="title"><span class="vh">作品名稱</span><input value={title} maxLength={40} placeholder="作品名稱" onInput={(e) => setTitle((e.target as HTMLInputElement).value)} onBlur={() => { const t = title.trim() || piece.title; setTitle(t); if (t !== piece.title) onTitle(t); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /><Icon name="pencil" size={17} /></label>
        <button class="line" aria-expanded={edit} onClick={() => setEdit(!edit)}>修改作品</button>
        <button class="line" data-guide="export" onClick={onExport}>匯出到其他工具</button>
      </div>
      {edit && <div class="swap" role="group" aria-label="選擇要改的部分">{STEPS.map((s) => <button key={s} onClick={() => onStep(s)}><StepMark step={s} /><span><b>{names[s]}</b><small>{matOf(piece.scene, s, piece.picks[s]!).name}</small></span></button>)}</div>}
    </section>
  );
}
