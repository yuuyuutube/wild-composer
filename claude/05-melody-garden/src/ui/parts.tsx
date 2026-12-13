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
// A botanical print in a few overprinted inks (multiply): every shape still comes from the notes.

const INK = { stem: '#365744', leaf: '#8fb39a', leafDark: '#4f7d63', rest: '#b9c6b4', root: '#b8a58f' };
/** Ending against home → ink: home = vermilion, fifth = sunflower, third = rose, anything else = an asking blue. */
const BLOOM = (hue: number) => (hue === 42 ? '#e5482f' : hue === 120 ? '#f0a22e' : hue === 80 ? '#ec8a9c' : '#3e6fb3');
const TINT: Record<string, string> = { '#e5482f': '#f5d6cb', '#f0a22e': '#f7e3bf', '#ec8a9c': '#f5dbe0', '#3e6fb3': '#d9e2ee' };
const BERRY = ['#e5482f', '#3e6fb3', '#f0a22e', '#8a5fa8', '#2f8f83', '#ec8a9c'];
let plantUid = 0;

function ribbon(pts: Array<[number, number]>, wAt: (y: number) => number): string {
  if (pts.length < 2) return '';
  const L: string[] = [], R: string[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [px, py] = pts[Math.max(0, i - 1)], [nx, ny] = pts[Math.min(pts.length - 1, i + 1)];
    let tx = nx - px, ty = ny - py;
    const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
    const h = wAt(y) / 2;
    L.push(`${(x - ty * h).toFixed(1)},${(y + tx * h).toFixed(1)}`);
    R.push(`${(x + ty * h).toFixed(1)},${(y - tx * h).toFixed(1)}`);
  }
  return `M${L.join(' L')} L${R.reverse().join(' L')}Z`;
}

const leafPath = (len: number, w: number) => {
  const h = w / 2;
  return `M0,0 C${(h * 1.15).toFixed(1)},${(-len * 0.12).toFixed(1)} ${(h * 1.05).toFixed(1)},${(-len * 0.72).toFixed(1)} 0,${(-len).toFixed(1)} C${(-h * 1.05).toFixed(1)},${(-len * 0.72).toFixed(1)} ${(-h * 1.15).toFixed(1)},${(-len * 0.12).toFixed(1)} 0,0Z`;
};
const halfLeaf = (len: number, w: number) => {
  const h = w / 2;
  return `M0,0 C${(h * 1.15).toFixed(1)},${(-len * 0.12).toFixed(1)} ${(h * 1.05).toFixed(1)},${(-len * 0.72).toFixed(1)} 0,${(-len).toFixed(1)}Z`;
};
const petalPath = (r: number, wide: number) =>
  `M0,0 C${(r * wide).toFixed(1)},${(-r * 0.25).toFixed(1)} ${(r * wide * 1.05).toFixed(1)},${(-r * 0.95).toFixed(1)} 0,${(-r * 1.08).toFixed(1)} C${(-r * wide * 1.05).toFixed(1)},${(-r * 0.95).toFixed(1)} ${(-r * wide).toFixed(1)},${(-r * 0.25).toFixed(1)} 0,0Z`;

export function Plant(props: { mel: Mel; seedKey: string; width?: number; height?: number; changed?: string[]; blind?: boolean; home?: number; label?: string; small?: boolean; card?: boolean; sel?: string | null; onLeaf?: (id: string) => void; target?: Target }) {
  const W = props.width ?? 160, H = props.height ?? 240;
  const tick = usePlayTick(props.target);
  const sounding = useMemo(() => new Set(tick === null ? [] : props.mel.notes.filter((n) => tick >= n.startTick && tick < noteEnd(n)).map((n) => n.id)), [tick, props.mel]);
  const pl = useMemo(() => growPlant(props.mel, { width: W, height: H, seedKey: props.seedKey, home: props.home }), [props.mel, W, H, props.seedKey, props.home]);
  const uid = useMemo(() => `pl${++plantUid}`, []);
  if (props.blind) {
    return (
      <svg class="plant is-blind" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="盲聽：植物藏起來了">
        <rect x="6" y="6" width={W - 12} height={H - 12} rx="4" class="blind-veil" />
      </svg>
    );
  }
  const changed = new Set(props.changed ?? []);
  const sc = Math.min(1.25, Math.max(0.45, Math.min(W / 160, H / 240)));
  const top = H * 0.15;
  const span = Math.max(1, pl.ground - top);
  const wAt = (y: number, rest: boolean) => (rest ? 0.5 : 1) * sc * (0.8 + 2.4 * Math.max(0, Math.min(1, (y - top) / span)));
  const f = pl.flower;
  const bloom = f ? BLOOM(f.hue) : '';
  return (
    <svg class={`plant ${props.small ? 'is-small' : ''} ${props.card ? 'is-card' : ''}`} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={props.label ? `${props.label}：${pl.alt}` : pl.alt}>
      {props.card && (
        <>
          <defs>
            <filter id={`${uid}-grain`} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
              <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0.09 0" />
            </filter>
          </defs>
          <rect width={W} height={H} class="pl-paper" />
          <rect width={W} height={H} filter={`url(#${uid}-grain)`} />
        </>
      )}
      <ellipse cx={pl.stem[0]?.pts[0]?.[0] ?? W / 2} cy={pl.ground + 1.5} rx={W * 0.2} ry={2.2 * sc} class="pl-ground" />
      {pl.roots.map((d) => <path d={d} class="pl-root" style={{ stroke: INK.root, strokeWidth: 0.55 * sc }} />)}
      {props.card && f && (() => { const r = Math.min(f.r * sc * 2.8, W * 0.3); return <circle cx={Math.max(r + 6, Math.min(W - r - 6, f.x))} cy={Math.max(r + 6, f.y)} r={r} style={{ fill: TINT[bloom] }} />; })()}
      <g class="pl-ink">
        {pl.stem.map((p) => <path d={ribbon(p.pts, (y) => wAt(y, p.rest))} style={{ fill: INK.stem, opacity: p.rest ? 0.55 : 1 }} />)}
        {pl.spurs.map((t) => {
          const z = t.size * sc * 1.2, d = t.dir;
          return <path d={`M${t.x},${t.y} c${d * z * 0.7},${-z * 0.1} ${d * z * 1.1},${-z * 0.8} ${d * z * 0.6},${-z * 1.15} c${-d * z * 0.35},${-z * 0.2} ${-d * z * 0.55},${z * 0.25} ${-d * z * 0.2},${z * 0.3}`} class="pl-tendril" style={{ stroke: INK.stem, strokeWidth: 0.8 * sc }} />;
        })}
        {pl.leaves.map((l) => {
          const ch = changed.has(l.noteId), sel = props.sel === l.noteId, on = sounding.has(l.noteId);
          const tone = on ? '#e5482f' : ch ? '#f0a22e' : sel ? '#e5482f' : INK.leaf;
          return (
            <g class={`leaf ${ch ? 'is-changed' : ''} ${sel ? 'is-sel' : ''} ${on ? 'is-on' : ''}`} transform={`translate(${l.x},${l.y}) rotate(${l.angle})`} onClick={props.onLeaf ? () => props.onLeaf!(l.noteId) : undefined}>
              <title>{pname(l.pitch)}</title>
              <path d={leafPath(l.len, l.width)} style={{ fill: tone, opacity: 0.55 + l.opacity * 0.45 }} />
              <path d={halfLeaf(l.len, l.width)} transform={l.side < 0 ? 'scale(-1,1)' : undefined} style={{ fill: ch || sel ? tone : INK.leafDark, opacity: 0.35 + l.opacity * 0.35 }} />
              {l.len * 1 > 9 && <path d={`M0,0 L0,${(-l.len * 0.82).toFixed(1)}`} class="pl-vein" />}
            </g>
          );
        })}
        {pl.buds.map((b, i) => {
          const d = i % 2 ? 1 : -1, z = 5 * sc;
          return (
            <g>
              <path d={`M${b.x},${b.y} q${d * z * 0.5},${-z * 0.2} ${d * z},${-z * 0.7}`} class="pl-tendril" style={{ stroke: INK.stem, strokeWidth: 0.6 * sc }} />
              <circle cx={b.x + d * z} cy={b.y - z * 0.7} r={1.9 * sc} style={{ fill: BERRY[b.glyph % BERRY.length] }} />
            </g>
          );
        })}
        {f && (
          <g class={`flower ${changed.has(f.noteId) ? 'is-changed' : ''} ${sounding.has(f.noteId) ? 'is-on' : ''}`} transform={`translate(${f.x},${f.y})`}>
            <path d={leafPath(f.r * sc * 0.75, f.r * sc * 0.4)} transform={`translate(0,${(f.r * sc * 0.35).toFixed(1)}) rotate(130)`} style={{ fill: INK.leafDark }} />
            <path d={leafPath(f.r * sc * 0.75, f.r * sc * 0.4)} transform={`translate(0,${(f.r * sc * 0.35).toFixed(1)}) rotate(-130)`} style={{ fill: INK.leafDark }} />
            {Array.from({ length: f.petals }, (_, i) => (
              <path d={petalPath(f.r * sc * 1.25, 0.42 + f.open * 0.12)} transform={`rotate(${(i / f.petals) * 360})`} style={{ fill: bloom, opacity: 0.78 }} />
            ))}
            {f.petals >= 5 && Array.from({ length: f.petals }, (_, i) => (
              <path d={petalPath(f.r * sc * 0.7, 0.4)} transform={`rotate(${((i + 0.5) / f.petals) * 360})`} style={{ fill: bloom, opacity: 0.5 }} />
            ))}
            {Array.from({ length: 6 }, (_, i) => {
              const a = (i / 6) * Math.PI * 2, rr = f.r * sc * 0.2;
              return <circle cx={(Math.cos(a) * rr).toFixed(1)} cy={(Math.sin(a) * rr).toFixed(1)} r={0.75 * sc + 0.3} class="pl-stamen" />;
            })}
          </g>
        )}
      </g>
      {!props.mel.notes.length && <circle cx={W / 2} cy={pl.ground - 3} r={2.5 * sc} style={{ fill: INK.stem }} />}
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
  /** Drag a note (move in time / pitch, or stretch its end). One call per finished drag. */
  onMove?: (id: string, patch: { startTick: number; pitch: number; durationTicks: number }) => void;
  /** Which notes may be dragged (default: all when editable). */
  canDrag?: (n: Note) => boolean;
  /** Where a dragged pitch lands (default: the garden's pitch space). */
  snapPitch?: (p: number, tick: number) => number;
  onProtect?: (id: string) => void;
  /** Show the transport cursor while `target` plays. */
  target?: Target;
  /** Shaded spans [a, b) (gap, protected region, new phrase). */
  shade?: Array<{ a: number; b: number; kind: 'gap' | 'new' | 'protect' }>;
  label?: string;
}

const PC = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** The transport position while `target` plays (null otherwise), refreshed every frame. */
export function usePlayTick(target: Target | undefined): number | null {
  const s = useGarden();
  const on = !!target && s.isPlaying(target);
  const [cur, setCur] = useState<number | null>(null);
  useEffect(() => {
    if (!on) { setCur(null); return; }
    let raf = 0;
    const loop = () => { setCur(garden.position()); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return cur;
}

interface Drag { id: string; mode: 'move' | 'end'; x0: number; y0: number; n0: Note; moved: boolean; last: number }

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
  const rowH = (H - 16) / (hi - lo);
  const ref = useRef<SVGSVGElement>(null);
  const cur = usePlayTick(p.target);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ghostN, setGhostN] = useState<Note | null>(null);
  const suppress = useRef(false);
  const changed = new Set(p.changed ?? []);
  const prot = new Set(p.protectIds ?? []);
  const big = !!p.editable && H >= 120;
  const space = useMemo(() => (big ? s.space(p.mel, L) : null), [big, p.mel, L, s.garden.envId, s.garden.freedom]);
  const snapP = p.snapPitch ?? ((q: number, t: number) => (space ? Math.round(space.snap(q, t) * 10000) / 10000 : Math.round(q)));
  const toLocal = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { t: ((e.clientX - r.left) / r.width) * L, pitch: lo + ((H - 8 - ((e.clientY - r.top) / r.height) * H) / (H - 16)) * (hi - lo), r };
  };
  const onBg = (e: MouseEvent) => {
    if (suppress.current) { suppress.current = false; return; }
    if (!p.editable || !p.onAdd || !ref.current) { p.onSelect?.(null); return; }
    const q = toLocal(e);
    p.onAdd(Math.max(0, Math.floor(q.t / 240) * 240), Math.round(q.pitch));
  };
  const ns = sorted(p.mel).map((n) => (ghostN && n.id === ghostN.id ? ghostN : n));
  const onKey = (e: KeyboardEvent) => {
    if (!ns.length || !p.onSelect) return;
    const i = ns.findIndex((n) => n.id === p.sel);
    if (e.key === 'ArrowRight') { e.preventDefault(); p.onSelect(ns[Math.min(ns.length - 1, i + 1)].id); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); p.onSelect(ns[Math.max(0, i - 1)].id); }
  };
  const draggable = (n: Note) => !!p.editable && !!p.onMove && !p.protectMode && (p.canDrag ? p.canDrag(n) : true);
  const down = (e: PointerEvent, n: Note) => {
    if (!draggable(n) || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const endPx = r.left + ((n.startTick + n.durationTicks) / L) * r.width;
    const wPx = (n.durationTicks / L) * r.width;
    const mode: Drag['mode'] = wPx > 22 && e.clientX > endPx - 10 ? 'end' : 'move';
    ref.current.setPointerCapture?.(e.pointerId);
    setDrag({ id: n.id, mode, x0: e.clientX, y0: e.clientY, n0: n, moved: false, last: n.pitch });
  };
  const move = (e: PointerEvent) => {
    if (!drag || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const dx = ((e.clientX - drag.x0) / r.width) * L;
    const dy = -((e.clientY - drag.y0) / r.height) * H / (H - 16) * (hi - lo);
    if (!drag.moved && Math.abs(e.clientX - drag.x0) < 4 && Math.abs(e.clientY - drag.y0) < 4) return;
    const n0 = drag.n0;
    let nx: Note;
    if (drag.mode === 'end') {
      const d = Math.max(60, Math.min(p.mel.lengthTicks - n0.startTick, Math.round((n0.durationTicks + dx) / 120) * 120));
      nx = { ...n0, durationTicks: d };
      if (nx.pitchCurve) { nx.pitchCurve = nx.pitchCurve.filter((c) => c.tickOffset <= d); if (!nx.pitchCurve.length) delete nx.pitchCurve; }
    } else {
      const t = Math.max(0, Math.min(p.mel.lengthTicks - n0.durationTicks, Math.round((n0.startTick + dx) / 120) * 120));
      const want = n0.pitch + dy;
      const pitch = n0.pitchCurve ? Math.max(0, Math.min(127, n0.pitch + Math.round(dy))) : Math.max(0, Math.min(127, snapP(want, t)));
      nx = { ...n0, startTick: t, pitch };
    }
    if (nx.pitch !== drag.last) void garden.tapNote({ ...nx, durationTicks: 360 });
    setDrag({ ...drag, moved: true, last: nx.pitch });
    setGhostN(nx);
  };
  const up = () => {
    if (!drag) return;
    if (drag.moved && ghostN) {
      suppress.current = true;
      const g = ghostN;
      if (g.startTick !== drag.n0.startTick || g.pitch !== drag.n0.pitch || g.durationTicks !== drag.n0.durationTicks) p.onMove?.(drag.id, { startTick: g.startTick, pitch: g.pitch, durationTicks: g.durationTicks });
      setTimeout(() => { suppress.current = false; }, 0);
    }
    setDrag(null); setGhostN(null);
  };
  const bars = Math.ceil(L / BAR);
  const curvePath = (n: Note) => {
    const pts: string[] = [];
    for (let k = 0; k <= 12; k++) { const t = n.startTick + (n.durationTicks * k) / 12; pts.push(`${x(t).toFixed(1)},${y(soundingPitch(n, Math.min(t, noteEnd(n) - 1))).toFixed(1)}`); }
    return 'M' + pts.join(' L');
  };
  // the harmony under the line: in each beat, the rows that are chord tones (soft bands) — a map, not a rule
  const bands: preact.JSX.Element[] = [];
  const labels: Array<{ q: number; chord: boolean }> = [];
  if (space) {
    for (let t = 0; t < L; t += 960) {
      const core = space.coreAt(t);
      if (!core) continue;
      for (let q = lo + 1; q < hi; q++) if (core.includes(((q % 12) + 12) % 12)) bands.push(<rect x={x(t)} width={x(960)} y={y(q) - rowH / 2} height={rowH} class="nv-chord" />);
    }
    const pcs = space.pcsAt(0);
    for (let q = lo + 1; q < hi; q++) if (rowH >= 9 ? (!pcs || pcs.includes(((q % 12) + 12) % 12)) : q % 12 === 0) labels.push({ q, chord: !!space.coreAt(0)?.includes(((q % 12) + 12) % 12) });
  }
  return (
    <div class={`noteview ${big ? 'is-big' : ''} ${drag?.moved ? 'is-dragging' : ''}`} tabIndex={0} onKeyDown={onKey} aria-label={p.label ?? `音符：${ns.length} 個音、${bars} 小節（左右鍵選音）`}>
      {big && (
        <div class="nv-keys" aria-hidden="true" style={{ height: `${H}px` }}>
          {labels.map((l) => <span class={l.q % 12 === 0 ? 'is-c' : ''} style={{ top: `${y(l.q)}px` }}>{PC[((l.q % 12) + 12) % 12]}{l.q % 12 === 0 ? Math.floor(l.q / 12) - 1 : ''}</span>)}
        </div>
      )}
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" class="nv-svg" style={big ? { height: `${H}px` } : undefined} onClick={onBg}
        onPointerMove={move as unknown as (e: Event) => void} onPointerUp={up} onPointerCancel={up}>
        {bands}
        {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((q) => q % 12 === 0).map((q) => <line x1="0" x2={W} y1={y(q)} y2={y(q)} class="nv-c" />)}
        {Array.from({ length: Math.ceil(L / 960) + 1 }, (_, i) => i * 960).map((t) => <line x1={x(t)} x2={x(t)} y1="0" y2={H} class={t % BAR === 0 ? 'nv-bar' : 'nv-beat'} />)}
        {(p.shade ?? []).map((sh) => <rect x={x(sh.a)} width={Math.max(0, x(sh.b) - x(sh.a))} y="0" height={H} class={`nv-shade is-${sh.kind}`} />)}
        <rect x={x(p.mel.lengthTicks)} width={Math.max(0, W - x(p.mel.lengthTicks))} y="0" height={H} class="nv-beyond" />
        {p.ghost?.notes.map((n) => <rect x={x(n.startTick)} y={y(n.pitch) - 4} width={Math.max(3, x(n.durationTicks))} height="8" rx="3" class="nv-ghost" />)}
        {ns.map((n) => {
          const on = cur !== null && cur >= n.startTick && cur < noteEnd(n);
          return (
            <g class={`nv-note ${p.sel === n.id ? 'is-sel' : ''} ${changed.has(n.id) ? 'is-changed' : ''} ${prot.has(n.id) ? 'is-protected' : ''} ${on ? 'is-on' : ''} ${draggable(n) ? 'is-drag' : ''}`}
              onPointerDown={(e) => down(e as unknown as PointerEvent, n)}
              onClick={(e) => { e.stopPropagation(); if (suppress.current) { suppress.current = false; return; } if (p.protectMode && p.onProtect) p.onProtect(n.id); else { p.onSelect?.(n.id); void garden.tapNote(n); } }}>
              {n.pitchCurve ? <path d={curvePath(n)} class="nv-curve" style={{ strokeWidth: 4 + n.velocity * 6 }} /> : <rect x={x(n.startTick)} y={y(n.pitch) - (3 + n.velocity * 3)} width={Math.max(4, x(n.durationTicks) - 2)} height={6 + n.velocity * 6} rx="4" />}
              <rect x={x(n.startTick)} y={y(n.pitch) - 10} width={Math.max(14, x(n.durationTicks))} height="20" class="nv-hit" />
              {draggable(n) && p.sel === n.id && x(n.durationTicks) > 14 && <rect x={x(noteEnd(n)) - 6} y={y(n.pitch) - 7} width="5" height="14" rx="2" class="nv-grip" />}
            </g>
          );
        })}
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
      <span class="hand-what">{sel ? pname(sel.pitch) : ''}</span>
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
