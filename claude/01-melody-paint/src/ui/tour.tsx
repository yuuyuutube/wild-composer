/**
 * 導覽 (shared by 01, 02, 04): a short, optional walk that lights up the real interface and
 * explains the *idea* behind each part — what you can make here, the core ability, what it
 * trains, where it leads next — rather than what every button does.
 *
 * - Never forced: first visit shows a small invitation in the header (on a phone, a dot on the
 *   guide button); it can be dismissed and reopened any time.
 * - The highlighted element is the real one. Steps marked `live` let it be clicked through the
 *   spotlight; 「試一下」 only runs previews, never changes a work.
 * - Follows the target while the layout moves; a missing target falls back to a centred dialog.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';

export type TourLens = 'make' | 'core' | 'grow' | 'next' | 'start';
export const LENS_NAMES: Record<TourLens, string> = { make: '這裡能做出什麼', core: '核心能力', grow: '會練到什麼', next: '下一站', start: '從這裡開始' };

export interface TourStep {
  id: string;
  lens: TourLens;
  /** CSS selector of the real element to light up (or a function choosing one now); null → a centred dialog. */
  target: string | null | (() => string | null);
  title: string;
  body: ComponentChildren;
  /** A small hands-on preview (never changes the work). */
  tryIt?: { label: string; icon?: string; run: () => unknown };
  /** Run before showing the step (e.g. switch the phone tab so the target is visible). */
  prepare?: () => void;
  /** Let the lit element be clicked through the spotlight. */
  live?: boolean;
}

// ── seen / dismissed, shared by the three tools on the same site ──
const KEY = 'wild-composer-claude:tours';
type Seen = Record<string, { at: number; done?: boolean }>;
function readSeen(): Seen { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Seen; } catch { return {}; } }
export function tourSeen(unit: string): boolean { return !!readSeen()[unit]; }
export function markTourSeen(unit: string, done = false) {
  try { const s = readSeen(); s[unit] = { at: Date.now(), done: done || s[unit]?.done }; localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* convenience only */ }
}

/** State for one tool's tour (open, seen). */
export function useTour(unit: string) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => tourSeen(unit));
  return {
    unit, open, seen,
    start: () => { markTourSeen(unit); setSeen(true); setOpen(true); },
    dismiss: () => { markTourSeen(unit); setSeen(true); },
    close: (done = false) => { if (done) markTourSeen(unit, true); setOpen(false); },
  };
}
export type TourState = ReturnType<typeof useTour>;

/** First-visit invitation, inline in the header (hidden on a phone, where the guide button shows a dot). */
export function TourInvite({ tour, text, hidden }: { tour: TourState; text: string; hidden?: boolean }) {
  if (tour.seen || tour.open || hidden) return null;
  return (
    <span class="tour-invite" data-tour-invite>
      <button type="button" class="tour-invite-go" onClick={() => tour.start()}><Icon name="compass" size={16} /><span>{text}</span></button>
      <button type="button" class="tour-invite-x" aria-label="不用了" title="不用了（之後可以從導覽按鈕打開）" onClick={() => tour.dismiss()}><Icon name="close" size={14} /></button>
    </span>
  );
}

interface Box { x: number; y: number; w: number; h: number }
const PAD = 8;
const sel = (t: TourStep['target']) => (typeof t === 'function' ? t() : t);
const GAP = 14;
const M = 12;

function measure(q: string | null): Box | null {
  if (!q) return null;
  const el = document.querySelector<HTMLElement>(q);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // clip to the viewport so a tall panel still gets a visible frame
  const x = Math.max(M / 2, r.left - PAD);
  const y = Math.max(M / 2, r.top - PAD);
  const x2 = Math.min(vw - M / 2, r.right + PAD);
  const y2 = Math.min(vh - M / 2, r.bottom + PAD);
  if (x2 - x < 8 || y2 - y < 8) return null;
  return { x, y, w: x2 - x, h: y2 - y };
}
const px = (n: number) => `${Math.round(n * 10) / 10}px`;
const same = (a: Box | null, b: Box | null) => (!a && !b) || (!!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5);

/** Where the dialog goes: beside the lit element, never over it when there is room. */
function place(box: Box | null, w: number, h: number, phone: boolean): { left: number; top: number; dock?: 'top' | 'bottom' } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (phone) {
    const low = box ? box.y + box.h / 2 > vh * 0.55 : false;
    return low ? { left: M, top: M, dock: 'top' } : { left: M, top: vh - h - M, dock: 'bottom' };
  }
  const clampX = (x: number) => Math.min(Math.max(M, x), vw - w - M);
  const clampY = (y: number) => Math.min(Math.max(M, y), vh - h - M);
  if (!box) return { left: (vw - w) / 2, top: Math.max(M, (vh - h) / 2) };
  if (box.y + box.h + GAP + h <= vh - M) return { left: clampX(box.x + box.w / 2 - w / 2), top: box.y + box.h + GAP };
  if (box.y - GAP - h >= M) return { left: clampX(box.x + box.w / 2 - w / 2), top: box.y - GAP - h };
  if (box.x + box.w + GAP + w <= vw - M) return { left: box.x + box.w + GAP, top: clampY(box.y + box.h / 2 - h / 2) };
  if (box.x - GAP - w >= M) return { left: box.x - GAP - w, top: clampY(box.y + box.h / 2 - h / 2) };
  return { left: vw - w - M, top: vh - h - M };
}

export function Tour({ tour, steps, finish = '開始玩' }: { tour: TourState; steps: TourStep[]; finish?: string }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState({ w: 360, h: 240 });
  const [vp, setVp] = useState({ w: typeof window !== 'undefined' ? window.innerWidth : 1024, h: typeof window !== 'undefined' ? window.innerHeight : 768 });
  const dlg = useRef<HTMLDivElement>(null);
  const boxRef = useRef<Box | null>(null);
  const prevFocus = useRef<HTMLElement | null>(null);
  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;

  // open / close: remember focus, start at the first step
  useEffect(() => {
    if (!tour.open) return;
    prevFocus.current = document.activeElement as HTMLElement | null;
    setI(0);
    return () => { prevFocus.current?.focus?.(); };
  }, [tour.open]);

  // each step: prepare, bring the target into view, focus the dialog
  useEffect(() => {
    if (!tour.open || !step) return;
    try { step.prepare?.(); } catch { /* a missing tab is not fatal */ }
    const t = setTimeout(() => {
      const q = sel(step.target);
      const el = q ? document.querySelector<HTMLElement>(q) : null;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      dlg.current?.querySelector<HTMLElement>('[data-tour-next]')?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [tour.open, i]);

  // follow the target (layout, scrolling, phone tabs, panels opening…)
  useEffect(() => {
    if (!tour.open) return;
    let raf = 0;
    const tick = () => {
      const b = measure(step ? sel(step.target) : null);
      if (!same(b, boxRef.current)) { boxRef.current = b; setBox(b); }
      if (window.innerWidth !== vp.w || window.innerHeight !== vp.h) setVp({ w: window.innerWidth, h: window.innerHeight });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [tour.open, i, vp.w, vp.h]);

  useLayoutEffect(() => {
    const el = dlg.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (Math.abs(r.width - size.w) > 1 || Math.abs(r.height - size.h) > 1) setSize({ w: r.width, h: r.height });
  });

  // keys: Esc leaves, ←/→ move; Tab stays inside the dialog
  useEffect(() => {
    if (!tour.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tour.close(); return; }
      const inField = (e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable]');
      if (inField) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); if (last) tour.close(true); else setI((x) => x + 1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); setI((x) => Math.max(0, x - 1)); return; }
      if (e.key === 'Tab' && dlg.current) {
        const f = Array.from(dlg.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
        if (!f.length) return;
        const a = document.activeElement;
        if (e.shiftKey && (a === f[0] || !dlg.current.contains(a))) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && (a === f[f.length - 1] || !dlg.current.contains(a))) { e.preventDefault(); f[0].focus(); }
      }
      // everything else (space, shortcuts) stays with the tour while it is open
      if (e.key === ' ' && !(e.target as HTMLElement)?.closest?.('.tour-dialog')) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tour.open, last]);

  if (!tour.open || !step) return null;
  const phone = vp.w <= 760;
  const pos = place(box, size.w, size.h, phone);
  const b = box;
  const vw = vp.w;
  const vh = vp.h;
  const id = `tour-${tour.unit}`;
  return (
    <div class="tour" data-tour-open={tour.unit} data-tour-step={step.id}>
      {/* four blockers around the light: the rest of the page cannot be clicked during the tour */}
      {b ? (
        <>
          <div class="tour-block" style={{ left: px(0), top: px(0), width: px(vw), height: px(b.y) }} />
          <div class="tour-block" style={{ left: px(0), top: px(b.y + b.h), width: px(vw), height: px(Math.max(0, vh - b.y - b.h)) }} />
          <div class="tour-block" style={{ left: px(0), top: px(b.y), width: px(b.x), height: px(b.h) }} />
          <div class="tour-block" style={{ left: px(b.x + b.w), top: px(b.y), width: px(Math.max(0, vw - b.x - b.w)), height: px(b.h) }} />
          {!step.live && <div class="tour-block" style={{ left: px(b.x), top: px(b.y), width: px(b.w), height: px(b.h) }} />}
          <div class={`tour-light${step.live ? ' is-live' : ''}`} style={{ left: px(b.x), top: px(b.y), width: px(b.w), height: px(b.h) }} aria-hidden="true" />
        </>
      ) : <div class="tour-block tour-dim" style={{ inset: '0' }} />}
      <div ref={dlg} class={`tour-dialog${phone ? ` is-sheet is-${pos.dock}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-b`}
        style={phone ? (pos.dock === 'top' ? { top: px(M) } : { bottom: px(M) }) : { left: px(pos.left), top: px(pos.top) }}>
        <div class="tour-head">
          <span class="tour-lens">{LENS_NAMES[step.lens]}</span>
          <span class="tour-count" aria-label={`第 ${i + 1} 步，共 ${steps.length} 步`}>{i + 1} / {steps.length}</span>
          <button type="button" class="tour-x" aria-label="結束導覽" title="結束導覽（Esc）" onClick={() => tour.close()} data-tour-close><Icon name="close" size={16} /></button>
        </div>
        <h2 class="tour-title" id={`${id}-t`}>{step.title}</h2>
        <div class="tour-body" id={`${id}-b`}>{step.body}</div>
        {step.tryIt && (
          <button type="button" class="tour-try" onClick={() => { try { void step.tryIt!.run(); } catch { /* preview only */ } }} data-tour-try>
            <Icon name={step.tryIt.icon ?? 'play'} size={16} /><span>{step.tryIt.label}</span>
          </button>
        )}
        <div class="tour-foot">
          <div class="tour-dots" aria-hidden="true">{steps.map((_, k) => <span class={k === i ? 'is-on' : k < i ? 'is-past' : ''} />)}</div>
          {i > 0 && <button type="button" class="tour-btn" onClick={() => setI(i - 1)} data-tour-prev>上一步</button>}
          <button type="button" class="tour-btn tour-btn-ink" onClick={() => (last ? tour.close(true) : setI(i + 1))} data-tour-next>{last ? finish : '下一步'}</button>
        </div>
      </div>
    </div>
  );
}
