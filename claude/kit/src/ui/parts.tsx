/** Interface pieces 06–08 share, on top of 01's controls. Each tool sets --accent. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Dialog, IconButton, Segmented, Slider, TextField } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { TourInvite, type TourState } from '@core/ui/tour';
import type { Project } from '@core/domain/types';
import { siblingWorks, type Work } from '../idb';
import type { Band } from '../play';
import { NAMES, mod } from '../theory';
import { useBase, type Base, type Row } from './base';

export const typing = (t: EventTarget | null) => { const e = t as HTMLElement | null; return !!e?.closest?.('input, textarea, [contenteditable=true]'); };
/** Anything that already uses the arrow keys or space itself. */
export const busyKey = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.('button, [role=slider], [role=switch], [role=radio], [role=tab], [data-keys]');

export function Act(p: { icon?: string; children?: ComponentChildren; label?: string; onClick: () => void; ink?: boolean; on?: boolean; disabled?: boolean; id?: string; small?: boolean; class?: string }) {
  return <button type="button" id={p.id} class={`btn${p.ink ? ' btn-ink' : ''}${p.on ? ' is-on' : ''}${p.small ? ' btn-sm' : ''}${p.children ? '' : ' btn-round'} ${p.class ?? ''}`} aria-label={p.label} title={p.label} aria-pressed={p.on} disabled={p.disabled} onClick={p.onClick}>{p.icon && <Icon name={p.icon} size={18} />}{p.children && <span>{p.children}</span>}</button>;
}
export function Chips<T extends string | number>(p: { value: T | null; options: Array<{ id: T; name: string; hint?: string; icon?: string }>; onChange: (v: T) => void; label: string; again?: boolean; row?: boolean }) {
  return <div class={`k-chips${p.row ? ' is-row' : ''}`} role="group" aria-label={p.label}>{p.options.map((o) => <button type="button" key={o.id} data-id={o.id} class={`k-chip${o.id === p.value ? ' is-on' : ''}`} aria-pressed={o.id === p.value} title={o.hint} onClick={() => { if (p.again || o.id !== p.value) p.onChange(o.id); }}>{o.icon && <Icon name={o.icon} size={16} />}{o.name}</button>)}</div>;
}
export function Toasts({ s }: { s: Base }) { useBase(s); const t = s.toast; return t ? <div class={`toast is-${t.kind}`} role="status" key={t.id}><span>{t.text}</span>{t.act && <button type="button" class="k-toast-act" onClick={() => { const a = t.act!; s.hush(); a.run(); }}>{t.act.label}</button>}</div> : null; }

/** Calls `f` with the time on every frame while `on`. */
export function useFrame(on: boolean, f: () => void) { const r = useRef(f); r.current = f; useEffect(() => { if (!on) return; let id = 0; const go = () => { id = requestAnimationFrame(go); r.current(); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); }, [on]); }
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function useNarrow(px = 760) { const q = `(max-width: ${px}px)`, [n, set] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]); return n; }

// ── top bar ──
export function TopBar<M extends string>(p: {
  s: Base; brand: string; onBrand: () => void; title: string; titleLabel: string; onTitle: (v: string) => void;
  mode: M; modes: Array<{ value: M; label: string }>; onMode: (m: M) => void; tour: TourState; invite: string;
  undo?: () => void; redo?: () => void; onFile: (f: File) => void; onExport: () => void; onWorks: () => void; children?: ComponentChildren;
}) {
  const file = useRef<HTMLInputElement>(null); useBase(p.s);
  useEffect(() => { const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }, drop = (e: DragEvent) => { const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); p.onFile(f); } }; addEventListener('dragover', over); addEventListener('drop', drop); return () => { removeEventListener('dragover', over); removeEventListener('drop', drop); }; }, [p.onFile]);
  return (
    <header class="topbar">
      <button type="button" class="brand k-brand" aria-label="回到開頭" onClick={p.onBrand}>{p.brand}</button>
      <TextField class="title-field" label={p.titleLabel} value={p.title} maxLength={60} onCommit={p.onTitle} />
      <Segmented label="模式" class="k-modes" value={p.mode} options={p.modes} onChange={p.onMode} />
      {p.s.saved !== 'none' && <span class={`save-state is-${p.s.saved}`}><i class="dot" />{p.s.saved === 'error' ? '沒有存成功' : p.s.saved === 'saving' ? '儲存中' : '已儲存'}</span>}
      <TourInvite tour={p.tour} text={p.invite} />
      <div class="top-actions">
        {p.children}
        <IconButton icon="undo" label="復原" disabled={!p.undo} onClick={() => p.undo?.()} />
        <IconButton icon="redo" label="重做" disabled={!p.redo} onClick={() => p.redo?.()} />
        <span class="sep" />
        <IconButton icon="upload" label="匯入檔案" class="k-not-phone" onClick={() => file.current?.click()} />
        <IconButton icon="download" label="帶走" id="out" onClick={p.onExport} />
        <IconButton icon="folder" label="我的作品" id="works" onClick={p.onWorks} />
        <IconButton icon="compass" label="導覽" class={p.tour.seen ? '' : 'has-dot'} onClick={() => p.tour.start()} />
      </div>
      <input ref={file} id="file" type="file" hidden accept=".json,application/json" onChange={(e) => { const el = e.currentTarget as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) p.onFile(f); }} />
    </header>
  );
}

// ── transport ──
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Play / stop, loop, place in the music, volume. `getSec` is read every frame from the audio clock. */
export function Dock(p: { s: Base; playing: boolean; onPlay: () => void; loop?: boolean; onLoop?: () => void; getSec: () => number; total: number; children?: ComponentChildren; end?: ComponentChildren }) {
  const t = useRef<HTMLSpanElement>(null), show = () => { if (t.current) t.current.textContent = `${clock(p.getSec())} / ${clock(p.total)}`; }; useFrame(p.playing, show); useEffect(show);
  return (
    <footer class="k-dock">
      <IconButton icon={p.playing ? 'stop' : 'play'} label={p.playing ? '停' : '播放'} id="play" size="lg" class="play-btn" onClick={p.onPlay} />
      {p.onLoop && <IconButton icon="loop" label="循環" id="loop" pressed={!!p.loop} active={p.loop} onClick={p.onLoop} />}
      <span class="k-clock" ref={t} />
      <div class="k-dock-mid">{p.children}</div>
      {p.end}
      <Volume s={p.s} />
    </footer>
  );
}
export function Volume({ s }: { s: Base }) { useBase(s); const { volume, muted } = s.settings; return <div class="k-vol"><IconButton icon={muted || volume === 0 ? 'mute' : 'volume'} label={muted ? '打開聲音' : '靜音'} pressed={muted} onClick={() => s.setting({ muted: !muted })} /><Slider label="音量" showLabel={false} min={0} max={1} step={0.02} value={muted ? 0 : volume} onInput={(v) => s.setting({ volume: v, muted: false })} /></div>; }

// ── keys to play ──
const LOW = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
const BLACK = new Set([1, 3, 6, 8, 10]);
/** A piano you can press, slide across, and play from the computer keyboard (A W S E D F…, Z / X for octaves). */
export function Keys(p: { from: number; onFrom: (n: number) => void; range: [number, number]; octaves?: number; press: (n: number, v: number) => void; release: (n: number) => void; lit?: Set<number>; tones?: number[]; computer?: boolean; names?: boolean }) {
  const oct = p.octaves ?? 2, el = useRef<HTMLDivElement>(null), ptr = useRef(new Map<number, number>()), kb = useRef(new Map<string, number>()), [down, setDown] = useState<Set<number>>(new Set()), P = useRef(p); P.current = p;
  const on = (n: number, v: number) => { if (n < P.current.range[0] || n > P.current.range[1]) return; P.current.press(n, v); setDown((s) => new Set(s).add(n)); }, off = (n: number) => { if ([...ptr.current.values(), ...kb.current.values()].includes(n)) return; P.current.release(n); setDown((s) => { const x = new Set(s); x.delete(n); return x; }); };
  const at = (x: number, y: number) => { const b = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-key]'); if (!b || !el.current?.contains(b)) return null; const r = b.getBoundingClientRect(); return { n: Number(b.dataset.key), v: 0.45 + 0.5 * Math.min(1, Math.max(0, (y - r.top) / r.height)) }; };
  useEffect(() => {
    if (p.computer === false) return;
    const dn = (e: KeyboardEvent) => { if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.tour-dialog, .scrim')) return; if (e.code === 'KeyZ' || e.code === 'KeyX') { if (!e.repeat) P.current.onFrom(P.current.from + (e.code === 'KeyZ' ? -12 : 12)); return; } const i = LOW.indexOf(e.code); if (i < 0) return; e.preventDefault(); if (e.repeat || kb.current.has(e.code)) return; const n = P.current.from + i; kb.current.set(e.code, n); on(n, 0.75); };
    const up = (e: KeyboardEvent) => { const n = kb.current.get(e.code); if (n !== undefined) { kb.current.delete(e.code); off(n); } }, all = () => { const x = [...kb.current.values(), ...ptr.current.values()]; kb.current.clear(); ptr.current.clear(); x.forEach(off); };
    addEventListener('keydown', dn); addEventListener('keyup', up); addEventListener('blur', all); return () => { removeEventListener('keydown', dn); removeEventListener('keyup', up); removeEventListener('blur', all); all(); };
  }, [p.computer]);
  const whites: number[] = [], all: number[] = []; for (let n = p.from; n <= p.from + oct * 12; n++) { all.push(n); if (!BLACK.has(mod(n))) whites.push(n); }
  const w = 100 / whites.length;
  const key = (n: number) => { const black = BLACK.has(mod(n)), i = whites.filter((x) => x < n).length, out = n < p.range[0] || n > p.range[1]; return <button type="button" key={n} data-key={n} disabled={out} tabIndex={n === p.from ? 0 : -1} class={`k-key${black ? ' is-black' : ''}${down.has(n) || p.lit?.has(n) ? ' is-down' : ''}${p.tones?.includes(mod(n)) ? ' is-tone' : ''}`} style={{ left: `${black ? i * w - w * 0.31 : i * w}%`, width: `${black ? w * 0.62 : w}%` }} aria-label={`${NAMES[mod(n)]}${Math.floor(n / 12) - 1}`}
    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { kb.current.set('own', n); on(n, 0.75); } } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); el.current?.querySelector<HTMLElement>(`[data-key="${n + (e.key === 'ArrowRight' ? 1 : -1)}"]`)?.focus(); } }} onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kb.current.delete('own'); off(n); } }} onBlur={() => { if (kb.current.get('own') === n) { kb.current.delete('own'); off(n); } }}>{(p.names || mod(n) === 0) && !black && <span>{NAMES[mod(n)]}{mod(n) === 0 ? Math.floor(n / 12) - 1 : ''}</span>}</button>; };
  return (
    <div class="k-keys-row" data-keys>
      <IconButton icon="left" label="低八度（Z）" size="sm" disabled={p.from - 12 < 12} onClick={() => p.onFrom(p.from - 12)} />
      <div class="k-keys" ref={el} role="group" aria-label="鍵盤"
        onPointerDown={(e) => { if (e.button > 0) return; const k = at(e.clientX, e.clientY); if (!k) return; e.preventDefault(); el.current!.setPointerCapture(e.pointerId); ptr.current.set(e.pointerId, k.n); on(k.n, k.v); }}
        onPointerMove={(e) => { const was = ptr.current.get(e.pointerId); if (was === undefined) return; const k = at(e.clientX, e.clientY); if (!k || k.n === was) return; ptr.current.set(e.pointerId, k.n); on(k.n, k.v); off(was); }}
        onPointerUp={(e) => { const was = ptr.current.get(e.pointerId); if (was !== undefined) { ptr.current.delete(e.pointerId); off(was); } }} onPointerCancel={(e) => { const was = ptr.current.get(e.pointerId); if (was !== undefined) { ptr.current.delete(e.pointerId); off(was); } }}>
        {all.filter((n) => !BLACK.has(mod(n))).map(key)}{all.filter((n) => BLACK.has(mod(n))).map(key)}
      </div>
      <IconButton icon="right" label="高八度（X）" size="sm" disabled={p.from + 12 > 96} onClick={() => p.onFrom(p.from + 12)} />
    </div>
  );
}

// ── candidates: hear, compare with what you have, take or pass ──
export interface Offer { id: string; name: string; why: string }
/** `current` null = listening to what you already have. Nothing changes until onTake. */
export function Offers<T extends Offer>(p: { items: T[]; current: string | null; sounding: boolean; onHear: (id: string | null) => void; onTake: (x: T) => void; onPass?: (x: T) => void; onClose: () => void; onMore?: () => void; art?: (x: T, on: boolean) => ComponentChildren; mine?: ComponentChildren; takeLabel?: string; blind?: boolean; extra?: (x: T) => ComponentChildren }) {
  const cur = p.items.find((x) => x.id === p.current) ?? null;
  return (
    <div class="k-offers" role="group" aria-label="幾種想法">
      <div class="k-offer-row">
        <button type="button" class={`k-offer is-mine${p.current === null ? ' is-on' : ''}`} aria-pressed={p.current === null} onClick={() => p.onHear(null)}>{p.mine}<span>原本</span></button>
        {p.items.map((x, i) => <button type="button" key={x.id} data-offer={x.id} class={`k-offer${x.id === p.current ? ' is-on' : ''}${x.id === p.current && p.sounding ? ' is-sounding' : ''}`} aria-pressed={x.id === p.current} onClick={() => p.onHear(x.id)}>{!p.blind && p.art?.(x, x.id === p.current)}<span>{p.blind ? `第 ${i + 1} 個` : x.name}</span></button>)}
      </div>
      <div class="k-verdict">
        <p>{cur ? (p.blind ? '先用聽的，選了再揭曉。' : cur.why) : '這是你原本的樣子。'}</p>
        {cur && p.extra?.(cur)}
        {p.onMore && <Act icon="dice" small onClick={p.onMore}>換一批</Act>}
        {cur && p.onPass && <Act small onClick={() => p.onPass!(cur)}>不要這個</Act>}
        <Act small onClick={p.onClose}>收起</Act>
        <Act ink small id="take" disabled={!cur} onClick={() => cur && p.onTake(cur)}>{p.takeLabel ?? '用這個'}</Act>
      </div>
    </div>
  );
}

// ── where the music comes from ──
export interface SongItem { id: string; title: string; about: string }
/** A song from here, a work you made in another tool on this site, or a file. */
export function SourceDialog(p: { open: boolean; title: string; songs: SongItem[]; self: string; hearing: string | null; onHear: (id: string) => void; onSong: (id: string) => void; onWork: (w: Work) => void; onFile: (f: File) => void; onClose: () => void; children?: ComponentChildren }) {
  const [works, setWorks] = useState<Work[] | null>(null), file = useRef<HTMLInputElement>(null); useEffect(() => { if (p.open) { setWorks(null); void siblingWorks(p.self).then(setWorks); } }, [p.open]);
  return (
    <Dialog open={p.open} title={p.title} onClose={p.onClose} wide>
      {p.children}
      <ul class="k-list">{p.songs.map((x) => <li key={x.id}><IconButton icon={p.hearing === x.id ? 'stop' : 'play'} label={p.hearing === x.id ? '停' : `聽 ${x.title}`} onClick={() => p.onHear(x.id)} /><button type="button" class="k-list-main" data-song={x.id} onClick={() => p.onSong(x.id)}><b>{x.title}</b><span>{x.about}</span></button></li>)}</ul>
      <h3 class="k-sub">你的作品</h3>
      {works?.length ? <ul class="k-list">{works.slice(0, 40).map((w) => <li key={w.tool + w.key}><button type="button" class="k-list-main" onClick={() => p.onWork(w)}><b>{w.title}</b><span>{TOOL_NAMES[w.tool]}</span></button></li>)}</ul> : <p class="k-empty">{works ? '同一個網站上還沒有其他工具做的作品。' : '正在找…'}</p>}
      <Act icon="upload" onClick={() => file.current?.click()}>打開檔案</Act>
      <input ref={file} type="file" hidden accept=".json,application/json" onChange={(e) => { const el = e.currentTarget as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) p.onFile(f); }} />
    </Dialog>
  );
}
export const TOOL_NAMES: Record<string, string> = { '01': '旋律塗鴉', '02': '和弦調色盤', '03': '節奏印章', '04': '音樂拼貼', '05': '旋律花園', '06': '聲音雕塑', '07': '低音編織', '08': '旋律對話' };

export function WorksDialog(p: { open: boolean; list: () => Promise<Row[]>; now: string; onOpen: (key: string) => void; onRemove: (r: Row) => Promise<void>; onNew: () => void; onClose: () => void }) {
  const [rows, set] = useState<Row[]>([]), [ask, setAsk] = useState<Row | null>(null), load = () => void p.list().then(set, () => set([])); useEffect(() => { if (p.open) load(); }, [p.open]);
  return (
    <Dialog open={p.open} title="我的作品" onClose={p.onClose} wide>
      <Act icon="plus" ink onClick={p.onNew}>開新的</Act>
      {rows.length ? <ul class="k-list">{rows.map((r) => <li key={r.key} class={r.key === p.now ? 'is-now' : ''}><button type="button" class="k-list-main" onClick={() => p.onOpen(r.key)}><b>{r.title}</b><span>{new Date(r.updatedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></button><IconButton icon="trash" label={`刪除 ${r.title}`} onClick={() => setAsk(r)} /></li>)}</ul> : <p class="k-empty">還沒有存過作品。做了改變就會自動存在這台裝置的瀏覽器裡。</p>}
      {ask && <div class="k-ask" role="alertdialog" aria-label="確認刪除"><p>刪掉「{ask.title}」？這不能復原。</p><Act small onClick={() => setAsk(null)}>留著</Act><button type="button" class="btn btn-sm btn-danger" onClick={() => void p.onRemove(ask).then(() => { setAsk(null); load(); })}>刪掉</button></div>}
    </Dialog>
  );
}

export interface OutItem { id: string; icon: string; name: string; what: string; run: () => unknown | Promise<unknown>; disabled?: string }
/** Files to take away and tools to go on in. `lost` lists honestly what a format cannot carry. */
export function OutDialog(p: { open: boolean; onClose: () => void; files: OutItem[]; tools?: OutItem[]; lost?: string[]; children?: ComponentChildren }) {
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState('');
  const go = async (x: OutItem) => { setBusy(x.id); setErr(''); try { await x.run(); } catch (e) { setErr(`沒有成功：${(e as Error).message}`); } finally { setBusy(null); } };
  const item = (x: OutItem) => <button type="button" key={x.id} class="k-out" data-out={x.id} disabled={!!busy || !!x.disabled} onClick={() => void go(x)}><Icon name={x.icon} size={22} /><b>{busy === x.id ? '製作中…' : x.name}</b><span>{x.disabled ?? x.what}</span></button>;
  return <Dialog open={p.open} title="帶走" onClose={p.onClose} wide>{p.children}<div class="k-outs">{p.files.map(item)}</div>{!!p.tools?.length && <><h3 class="k-sub">接著做</h3><div class="k-outs">{p.tools.map(item)}</div></>}{!!p.lost?.length && <details class="k-lost"><summary>到別的工具會少掉什麼</summary><ul>{p.lost.map((x) => <li key={x}>{x}</li>)}</ul></details>}{err && <p class="k-err" role="alert">{err}</p>}</Dialog>;
}

/** Real sound on a canvas: the wave or the spectrum of what is leaving the speakers. */
export function Scope(p: { band: Band; on: boolean; kind: 'wave' | 'spectrum'; class?: string; color?: string; label: string }): JSX.Element {
  const c = useRef<HTMLCanvasElement>(null), buf = useRef<Float32Array<ArrayBuffer>>(new Float32Array(2048));
  const draw = () => { const el = c.current, a = p.band.scope; if (!el) return; const w = el.clientWidth, h = el.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (el.width !== Math.round(w * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); } const x = el.getContext('2d')!; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.strokeStyle = p.color ?? getComputedStyle(el).color; x.lineWidth = 1.5; x.lineJoin = 'round'; x.beginPath(); if (!a) { x.moveTo(0, p.kind === 'wave' ? h / 2 : h - 1); x.lineTo(w, p.kind === 'wave' ? h / 2 : h - 1); x.stroke(); return; } const b = buf.current; if (p.kind === 'wave') { a.getFloatTimeDomainData(b); let s = 0; for (let i = 1; i < 1024; i++) if (b[i - 1] < 0 && b[i] >= 0) { s = i; break; } for (let i = 0; i < w; i++) { const v = b[s + Math.floor((i / w) * 900)]; x[i ? 'lineTo' : 'moveTo'](i, h / 2 - v * h * 0.9); } } else { if (a.fftSize < 8192) a.fftSize = 8192; if (buf.current.length < a.frequencyBinCount) buf.current = new Float32Array(a.frequencyBinCount); const f = buf.current.subarray(0, a.frequencyBinCount); /* on a logarithmic axis one low bin covers many pixels: read between the bins */ a.getFloatFrequencyData(f); const ny = a.context.sampleRate / 2; const bin = (i: number) => ((30 * (16000 / 30) ** (i / w)) / ny) * f.length, lift = (k: number) => Math.max(0, Math.min(1, (f[Math.max(0, Math.min(f.length - 1, k))] + 100) / 80)); for (let i = 0; i <= w; i += 2) { const a0 = bin(i - 1), b0 = bin(i + 1), k = bin(i); let v = 0; if (b0 - a0 > 1) for (let q = Math.ceil(a0); q <= b0; q++) v = Math.max(v, lift(q)); else { const n = Math.floor(k), t = k - n, u = (1 - Math.cos(Math.PI * t)) / 2; v = lift(n) * (1 - u) + lift(n + 1) * u; } x[i ? 'lineTo' : 'moveTo'](i, h - 1 - v * (h - 2)); } } x.stroke(); };
  useFrame(p.on, draw); useEffect(draw); return <canvas ref={c} class={`k-scope ${p.class ?? ''}`} role="img" aria-label={p.label} />;
}
export type { Project };
