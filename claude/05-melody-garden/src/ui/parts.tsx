/** Shared pieces: the plant (§13.1), the note view / small editor, play buttons, garden icons. */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { growPlant, pname, soundingPitch } from '../engine/plant';
import { noteEnd, sorted } from '../engine/mel';
import { BAR, type Mel, type Note } from '../engine/types';
import { garden, useGarden, type Target } from '../app/store';

// ── garden icons (own SVG set, same stroke language as the core icons) ──
const G: Record<string, preact.JSX.Element> = {
  leaf: <path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19l7-7" />,
  seed: <><path d="M12 20c-4 0-6-3-6-7 0-5 6-9 6-9s6 4 6 9c0 4-2 7-6 7z" /><path d="M12 20v-9" /></>,
  sprout: <><path d="M12 21v-9" /><path d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 10c0-3 2-5 6-5 0 3-2 5-6 5z" /></>,
  flask: <><path d="M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3" /><path d="M7.5 15h9" /></>,
  book: <><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z" /><path d="M5 17a3 3 0 013-3h11" /></>,
  compass2: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
  tree: <><circle cx="6" cy="6" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="12" cy="18" r="2" /><path d="M6 8v2a2 2 0 002 2h8a2 2 0 002-2V8M12 12v4" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></>,
  unlock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 017.5-2" /></>,
  cross: <><circle cx="7" cy="7" r="3" /><circle cx="17" cy="7" r="3" /><path d="M7 10c0 5 10 3 10 8M17 10c0 5-10 3-10 8" /></>,
  grow: <><path d="M4 18h6M14 18h6" /><path d="M10 18c0-6 4-10 10-12" /><path d="M16 6h4v4" /></>,
  world: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M3 3l18 18M10.6 6.1A10 10 0 0112 6c6 0 10 6 10 6a17 17 0 01-3.2 3.7M6.3 7.6C3.7 9.3 2 12 2 12s4 7 10 7a9.8 9.8 0 004.3-1" /></>,
  notes: <><path d="M4 6h6M8 12h8M6 18h5" /></>,
  journey: <><rect x="3" y="8" width="5" height="8" rx="1" /><rect x="10" y="8" width="4" height="8" rx="1" /><rect x="16" y="8" width="5" height="8" rx="1" /></>,
  send: <><path d="M4 12l16-8-6 16-3-6z" /><path d="M11 14l9-10" /></>,
  star: <path d="M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z" />,
  starfill: <path d="M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z" fill="currentColor" />,
  ab: <><path d="M4 18l3-10 3 10M5 15h4" /><path d="M14 8h3a2 2 0 010 4h-3zM14 12h4a2 2 0 010 4h-4z" /></>,
  shuffle: <><path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3" /></>,
};
export function Ico({ name, size = 20 }: { name: string; size?: number }) {
  if (G[name]) return <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{G[name]}</svg>;
  return <Icon name={name} size={size} />;
}

export function Btn(props: { children: ComponentChildren; onClick?: () => void; kind?: 'ink' | 'ghost' | 'leaf' | 'danger'; disabled?: boolean; icon?: string; title?: string; sm?: boolean; pressed?: boolean; class?: string }) {
  return (
    <button type="button" class={`btn ${props.kind ? `btn-${props.kind}` : ''} ${props.sm ? 'btn-sm' : ''} ${props.class ?? ''}`} onClick={props.onClick} disabled={props.disabled} title={props.title} aria-pressed={props.pressed}>
      {props.icon && <Ico name={props.icon} size={props.sm ? 16 : 18} />}
      <span>{props.children}</span>
    </button>
  );
}

/** Play / stop a target in the one shared transport. */
export function PlayBtn({ target, label, sm, text }: { target: Target; label: string; sm?: boolean; text?: string }) {
  const s = useGarden();
  const on = s.isPlaying(target);
  return (
    <button type="button" class={`g-play-btn ${sm ? 'is-sm' : ''} ${on ? 'is-on' : ''} ${text ? 'has-text' : ''}`} aria-label={on ? `停止 ${label}` : `播放 ${label}`} title={on ? '停止' : `播放：${label}`} aria-pressed={on} onClick={() => s.toggle(target)}>
      <Icon name={on ? 'stop' : 'play'} size={sm ? 16 : 20} />
      {text && <span>{text}</span>}
    </button>
  );
}

// ── the plant ──

const GLYPH_COLORS = ['#b4583a', '#3d6f8e', '#8e6a2b', '#6c4f8e', '#3f7d5c', '#a8455f'];

export function Plant(props: { mel: Mel; seedKey: string; width?: number; height?: number; changed?: string[]; blind?: boolean; home?: number; label?: string; small?: boolean; sel?: string | null; onLeaf?: (id: string) => void }) {
  const W = props.width ?? 160, H = props.height ?? 240;
  const pl = useMemo(() => growPlant(props.mel, { width: W, height: H, seedKey: props.seedKey, home: props.home }), [props.mel, W, H, props.seedKey, props.home]);
  if (props.blind) {
    return (
      <svg class="plant is-blind" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="盲聽：植物藏起來了">
        <rect x="8" y="8" width={W - 16} height={H - 16} rx="10" class="blind-veil" />
        <text x={W / 2} y={H / 2} text-anchor="middle" class="blind-text">盲聽</text>
      </svg>
    );
  }
  const changed = new Set(props.changed ?? []);
  return (
    <svg class={`plant ${props.small ? 'is-small' : ''}`} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={props.label ? `${props.label}：${pl.alt}` : pl.alt}>
      <line x1="6" x2={W - 6} y1={pl.ground} y2={pl.ground} class="soil" />
      {pl.roots.map((d) => <path d={d} class="root" />)}
      {pl.stem.map((s) => <path d={s.d} class={`stem ${s.rest ? 'is-rest' : ''}`} stroke-width={s.width} />)}
      {pl.spurs.map((s) => <path d={`M${s.x},${s.y} l${s.dir * s.size},${-s.size * 0.8}`} class="spur" />)}
      {pl.leaves.map((l) => {
        const rad = (l.angle * Math.PI) / 180;
        const tipX = l.x + Math.sin(rad) * l.len, tipY = l.y - Math.cos(rad) * l.len;
        const nx = Math.cos(rad) * l.width * 0.5, ny = Math.sin(rad) * l.width * 0.5;
        const mx = (l.x + tipX) / 2, my = (l.y + tipY) / 2;
        const d = `M${l.x},${l.y} Q${(mx + nx).toFixed(1)},${(my + ny).toFixed(1)} ${tipX.toFixed(1)},${tipY.toFixed(1)} Q${(mx - nx).toFixed(1)},${(my - ny).toFixed(1)} ${l.x},${l.y}Z`;
        return (
          <path d={d} class={`leaf ${changed.has(l.noteId) ? 'is-changed' : ''} ${props.sel === l.noteId ? 'is-sel' : ''}`} style={{ opacity: l.opacity }}
            onClick={props.onLeaf ? () => props.onLeaf!(l.noteId) : undefined}>
            <title>{pname(l.pitch)}</title>
          </path>
        );
      })}
      {pl.buds.map((b) => <circle cx={b.x} cy={b.y} r="2.6" class="bud" style={{ fill: GLYPH_COLORS[b.glyph % GLYPH_COLORS.length] }} />)}
      {pl.flower && (
        <g class={`flower ${changed.has(pl.flower.noteId) ? 'is-changed' : ''}`} transform={`translate(${pl.flower.x},${pl.flower.y})`}>
          {Array.from({ length: pl.flower.petals }, (_, i) => {
            const a = (i / pl.flower!.petals) * 360;
            const r = pl.flower!.r;
            return <ellipse cx="0" cy={-r * 0.55} rx={r * 0.32} ry={r * (0.45 + pl.flower!.open * 0.2)} transform={`rotate(${a})`} style={{ fill: `hsl(${pl.flower!.hue} 52% ${64 - pl.flower!.open * 12}%)` }} class="petal" />;
          })}
          <circle r={pl.flower.r * 0.22} class="flower-heart" />
        </g>
      )}
      {!props.mel.notes.length && <text x={W / 2} y={pl.ground - 14} text-anchor="middle" class="seedling-text">還沒有葉子</text>}
    </svg>
  );
}

// ── note view / small editor ──

export interface NoteViewProps {
  mel: Mel;
  height?: number;
  editable?: boolean;
  sel?: string | null;
  changed?: string[];
  ghost?: Mel | null;
  protectIds?: string[];
  protectMode?: boolean;
  onSelect?: (id: string | null) => void;
  onAdd?: (tick: number, pitch: number) => void;
  onProtect?: (id: string) => void;
  /** Show the transport cursor while `target` plays. */
  target?: Target;
  /** Shaded spans [a, b) (gap, protected region, new phrase). */
  shade?: Array<{ a: number; b: number; kind: 'gap' | 'new' | 'protect' }>;
  label?: string;
}

export function NoteView(p: NoteViewProps) {
  const s = useGarden();
  const H = p.height ?? 170;
  const L = Math.max(BAR, p.mel.lengthTicks, p.ghost?.lengthTicks ?? 0);
  const all = [...p.mel.notes, ...(p.ghost?.notes ?? [])];
  let lo = Math.min(60, ...all.map((n) => n.pitch + Math.min(0, ...(n.pitchCurve ?? []).map((c) => c.semitones))));
  let hi = Math.max(72, ...all.map((n) => n.pitch + Math.max(0, ...(n.pitchCurve ?? []).map((c) => c.semitones))));
  lo = Math.floor(lo) - 2; hi = Math.ceil(hi) + 2;
  const W = 1000;
  const x = (t: number) => (t / L) * W;
  const y = (pitch: number) => H - 8 - ((pitch - lo) / (hi - lo)) * (H - 16);
  const ref = useRef<SVGSVGElement>(null);
  const [cur, setCur] = useState<number | null>(null);
  useEffect(() => {
    if (!p.target || !s.isPlaying(p.target)) { setCur(null); return; }
    let raf = 0;
    const loop = () => { setCur(garden.position()); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [p.target && s.isPlaying(p.target)]);
  const changed = new Set(p.changed ?? []);
  const prot = new Set(p.protectIds ?? []);
  const onBg = (e: MouseEvent) => {
    if (!p.editable || !p.onAdd || !ref.current) { p.onSelect?.(null); return; }
    const r = ref.current.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * L;
    const pitch = lo + ((H - 8 - ((e.clientY - r.top) / r.height) * H) / (H - 16)) * (hi - lo);
    p.onAdd(Math.max(0, Math.floor(t / 240) * 240), Math.round(pitch));
  };
  const ns = sorted(p.mel);
  const onKey = (e: KeyboardEvent) => {
    if (!ns.length || !p.onSelect) return;
    const i = ns.findIndex((n) => n.id === p.sel);
    if (e.key === 'ArrowRight') { e.preventDefault(); p.onSelect(ns[Math.min(ns.length - 1, i + 1)].id); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); p.onSelect(ns[Math.max(0, i - 1)].id); }
  };
  const bars = Math.ceil(L / BAR);
  const curvePath = (n: Note) => {
    const pts: string[] = [];
    for (let k = 0; k <= 12; k++) { const t = n.startTick + (n.durationTicks * k) / 12; pts.push(`${x(t).toFixed(1)},${y(soundingPitch(n, Math.min(t, noteEnd(n) - 1))).toFixed(1)}`); }
    return 'M' + pts.join(' L');
  };
  return (
    <div class="noteview" tabIndex={0} onKeyDown={onKey} aria-label={p.label ?? `音符：${ns.length} 個音、${bars} 小節（左右鍵選音）`}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" class="nv-svg" onClick={onBg}>
        {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((q) => q % 12 === 0).map((q) => <line x1="0" x2={W} y1={y(q)} y2={y(q)} class="nv-c" />)}
        {Array.from({ length: Math.ceil(L / 960) + 1 }, (_, i) => i * 960).map((t) => <line x1={x(t)} x2={x(t)} y1="0" y2={H} class={t % BAR === 0 ? 'nv-bar' : 'nv-beat'} />)}
        {(p.shade ?? []).map((sh) => <rect x={x(sh.a)} width={Math.max(0, x(sh.b) - x(sh.a))} y="0" height={H} class={`nv-shade is-${sh.kind}`} />)}
        <rect x={x(p.mel.lengthTicks)} width={Math.max(0, W - x(p.mel.lengthTicks))} y="0" height={H} class="nv-beyond" />
        {p.ghost?.notes.map((n) => <rect x={x(n.startTick)} y={y(n.pitch) - 4} width={Math.max(3, x(n.durationTicks))} height="8" rx="3" class="nv-ghost" />)}
        {ns.map((n) => (
          <g class={`nv-note ${p.sel === n.id ? 'is-sel' : ''} ${changed.has(n.id) ? 'is-changed' : ''} ${prot.has(n.id) ? 'is-protected' : ''}`}
            onClick={(e) => { e.stopPropagation(); if (p.protectMode && p.onProtect) p.onProtect(n.id); else { p.onSelect?.(n.id); void garden.tapNote(n); } }}>
            {n.pitchCurve ? <path d={curvePath(n)} class="nv-curve" style={{ strokeWidth: 4 + n.velocity * 6 }} /> : <rect x={x(n.startTick)} y={y(n.pitch) - (3 + n.velocity * 3)} width={Math.max(4, x(n.durationTicks) - 2)} height={6 + n.velocity * 6} rx="4" />}
            <rect x={x(n.startTick)} y={y(n.pitch) - 10} width={Math.max(14, x(n.durationTicks))} height="20" class="nv-hit" />
          </g>
        ))}
        {cur !== null && <line x1={x(cur)} x2={x(cur)} y1="0" y2={H} class="nv-cursor" />}
      </svg>
      <div class="nv-bars" aria-hidden="true">{Array.from({ length: bars }, (_, i) => <span>{i + 1}</span>)}</div>
    </div>
  );
}

/** The small hand tools for the selected note (§5.2) — always the same six, plus more on demand. */
export function HandTools({ compact }: { compact?: boolean }) {
  const s = useGarden();
  const has = !!s.noteSel;
  const sel = s.current?.mel.notes.find((n) => n.id === s.noteSel);
  return (
    <div class="hand" role="group" aria-label="親手改選取的音">
      <span class="hand-what">{sel ? `選到 ${pname(sel.pitch)}，長 ${(sel.durationTicks / 960).toFixed(2).replace(/\.?0+$/, '')} 拍` : '點一個音（或在空白處點一下加一個音）'}</span>
      <div class="hand-btns">
        <Btn sm icon="up" disabled={!has} onClick={() => s.higher()}>高一點</Btn>
        <Btn sm icon="down" disabled={!has} onClick={() => s.lower()}>低一點</Btn>
        <Btn sm icon="copy" disabled={!has} onClick={() => s.sameAsPrev()}>同音</Btn>
        <Btn sm icon="stretch" disabled={!has} onClick={() => s.longer()}>拉長</Btn>
        <Btn sm icon="squeeze" disabled={!has} onClick={() => s.shorter()}>縮短</Btn>
        <Btn sm icon="quieter" disabled={!has} onClick={() => s.softer()}>安靜一下</Btn>
        {!compact && <>
          <Btn sm icon="louder" disabled={!has} onClick={() => s.louder()}>大聲一點</Btn>
          <Btn sm icon="left" disabled={!has} onClick={() => s.earlier()}>提早</Btn>
          <Btn sm icon="right" disabled={!has} onClick={() => s.later()}>延後</Btn>
          <Btn sm icon="plus" disabled={!has} onClick={() => s.nudgePitch(1)}>升半音</Btn>
          <Btn sm icon="minus" disabled={!has} onClick={() => s.nudgePitch(-1)}>降半音</Btn>
          <Btn sm icon="erase" disabled={!has} onClick={() => s.restNote()}>變成休止</Btn>
        </>}
      </div>
    </div>
  );
}

export const barsText = (ticks: number) => `${(ticks / BAR).toFixed(2).replace(/\.?0+$/, '')} 小節`;

/** Open the file picker (no hidden inputs to keep in sync). */
export function pickFile(accept = '.json,.wild.json,.wild-rhythm.json,application/json', onFile: (f: File) => void = (f) => void garden.importFile(f)) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = accept;
  i.onchange = () => { const f = i.files?.[0]; if (f) onFile(f); };
  i.click();
}
