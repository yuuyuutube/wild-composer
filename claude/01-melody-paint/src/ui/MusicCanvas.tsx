/**
 * The painting surface. Horizontal = time, vertical = pitch (high at top).
 * Base canvas: grid, raw strokes, real notes. Overlay canvas: playhead, the
 * stroke in progress with its live-compiled result, marquee, keyboard cursor.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { compileStroke } from '../domain/compile';
import { brushById } from '../domain/brushes';
import { newId } from '../domain/ids';
import { clamp, curveAt, noteEnd, notePitchAt, roundPitch } from '../domain/music';
import * as ops from '../domain/ops';
import { addTrack, trackExt } from '../domain/project';
import { randomSeed } from '../domain/rng';
import { isInScale, NOTE_NAMES, snapPitch, stepPitch } from '../domain/scales';
import { EXT, TICKS_PER_BAR, type Note, type Project, type Stroke } from '../domain/types';
import type { Voice } from '../audio/voice';
import { studio, useStudio } from './studio';
import { pigment } from './theme';
import { sectionTicks, sketchById } from '../domain/sketch';
import { harmonyOf } from '../harmony/model';
import { backingOf } from '../harmony/backings';

interface Pt { tick: number; pitch: number; pressure: number }

type Gesture =
  | { kind: 'draw'; id: number; pts: Pt[]; voice: Voice | null; lastSnap: number; ghost: Note[]; t0: number; seed: number; ghostDirty: boolean }
  | { kind: 'erase'; id: number; path: Pt[]; base: Project; temp: Project }
  | { kind: 'move'; id: number; anchor: Note; tick0: number; pitch0: number; base: Project; ids: Set<string>; moved: boolean; x0: number; y0: number; lastPitch: number }
  | { kind: 'resize'; id: number; note: Note; base: Project; moved: boolean }
  | { kind: 'marquee'; id: number; x0: number; y0: number; x1: number; y1: number; add: boolean }
  | { kind: 'pan'; startScroll: number; startX: number };

const PAPER = '#F8F5EF';

export function MusicCanvas() {
  const s = useStudio();
  const wrapRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const overRef = useRef<HTMLCanvasElement>(null);
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 800, h: 420, vw: 800 });
  const gesture = useRef<Gesture | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const temp = useRef<Project | null>(null);
  const kb = useRef({ tick: 0, pitch: 64, visible: false });
  const [live, setLive] = useState('');
  const hover = useRef<{ x: number; y: number } | null>(null);

  const p = temp.current ?? s.shown;
  const top = s.view.pitchHigh + 0.5;
  const bottom = s.view.pitchLow - 0.5;
  const W = size.w;
  const H = size.h;
  const len = p.lengthTicks;
  const tickToX = (t: number) => (t / len) * W;
  const xToTick = (x: number) => (x / W) * len;
  const pitchToY = (pp: number) => ((top - pp) / (top - bottom)) * H;
  const yToPitch = (y: number) => top - (y / H) * (top - bottom);
  const rowH = H / (top - bottom);
  const noteH = clamp(rowH * 0.66, 5, 20);

  // ── sizing ──
  useLayoutEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const vw = Math.max(200, Math.floor(r.width));
      setSize({ vw, w: vw * s.view.zoom, h: Math.max(180, Math.floor(r.height) - 28) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [s.view.zoom]);

  // ── base drawing ──
  const drawBase = () => {
    const c = baseRef.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const proj = temp.current ?? studio.shown;
    g.fillStyle = PAPER;
    g.fillRect(0, 0, W, H);
    const a = proj.assistance;
    // Phase 1.2 harmony guide: where the backing's tones sit (strong tint = chord tones, faint = colour tones).
    const guide = studio.guideCfg.show ? studio.guide : null;
    if (guide) {
      for (const r of guide.regions) {
        const x0 = tickToX(r.startTick);
        const x1 = tickToX(r.endTick);
        if (x1 < 0 || x0 > W) continue;
        const paint = r.paint ?? '#7F9BB5';
        const est = r.confidence !== 'known';
        for (let pp = s.view.pitchLow; pp <= s.view.pitchHigh; pp++) {
          const pc = ((pp % 12) + 12) % 12;
          const core = r.core.includes(pc);
          if (!core && !r.color.includes(pc)) continue;
          g.globalAlpha = core ? (est ? 0.16 : 0.24) : 0.08;
          g.fillStyle = paint;
          const y = pitchToY(pp);
          g.fillRect(x0 + 1, y - rowH * 0.42, x1 - x0 - 2, rowH * 0.84);
        }
        g.globalAlpha = 1;
        if (est) {
          // estimated: a dashed edge says "this is a guess"
          g.strokeStyle = 'rgba(30,28,26,0.18)'; g.setLineDash([2, 4]); g.lineWidth = 1;
          g.beginPath(); g.moveTo(Math.round(x0) + 0.5, 0); g.lineTo(Math.round(x0) + 0.5, H); g.stroke(); g.setLineDash([]);
        }
      }
      // spots with no harmony are left plain and say so
      const hh = harmonyOf(proj);
      const bk = backingOf(proj);
      if (bk) {
        g.font = '12px -apple-system, "Helvetica Neue", "PingFang TC", sans-serif';
        g.fillStyle = 'rgba(30,28,26,0.32)';
        for (const r of hh?.regions ?? []) if (!r.upper.length && r.bass === null) g.fillText('此處留白', tickToX(r.start) + 8, H - 10);
        for (const r of guide.regions) if (r.confidence === 'unknown') g.fillText('自由音群', tickToX(r.startTick) + 8, H - 10);
      }
    }
    // pitch rows
    for (let pp = s.view.pitchLow; pp <= s.view.pitchHigh; pp++) {
      const y = Math.round(pitchToY(pp)) + 0.5;
      const pc = ((pp % 12) + 12) % 12;
      const inScale = isInScale(pp, a.rootPitchClass, a.scaleIntervals);
      const isRoot = pc === a.rootPitchClass;
      let alpha = 0;
      if (a.pitchSnap === 'scale') alpha = isRoot ? 0.2 : inScale ? 0.1 : 0;
      else if (a.pitchSnap === 'chromatic') alpha = isRoot ? 0.16 : inScale ? 0.085 : 0.035;
      else alpha = pc === 0 ? 0.08 : 0;
      if (!alpha) continue;
      g.strokeStyle = `rgba(30,28,26,${alpha})`;
      g.lineWidth = isRoot ? 1 : 0.8;
      g.setLineDash(a.pitchSnap === 'scale' && !isRoot ? [1.5, 4] : []);
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    g.setLineDash([]);
    // time grid
    const T = a.timeSnapTicks;
    if (T > 0 && tickToX(T) > 12) {
      g.strokeStyle = 'rgba(30,28,26,0.035)';
      g.lineWidth = 1;
      g.beginPath();
      for (let t = 0; t < len; t += T) { const x = Math.round(tickToX(t)) + 0.5; g.moveTo(x, 0); g.lineTo(x, H); }
      g.stroke();
    }
    for (let t = 0; t <= len; t += 960) {
      const bar = t % TICKS_PER_BAR === 0;
      const x = Math.round(tickToX(t)) + 0.5;
      g.strokeStyle = bar ? 'rgba(30,28,26,0.2)' : 'rgba(30,28,26,0.075)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    }
    // music sketch: quiet bands with a short label; "rest" sections are hatched
    const sk = sketchById(studio.sketchId);
    if (sk) {
      g.font = '12px -apple-system, "Helvetica Neue", "PingFang TC", sans-serif';
      for (const sec of sk.sections) {
        const [a0, b0] = sectionTicks(sec, len);
        const x0 = tickToX(a0);
        const x1 = tickToX(b0);
        if (sec.kind === 'rest') {
          g.save();
          g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip();
          g.strokeStyle = 'rgba(30,28,26,0.05)';
          g.lineWidth = 6;
          for (let x = x0 - H; x < x1; x += 22) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
          g.restore();
        }
        g.strokeStyle = 'rgba(229,72,47,0.35)';
        g.setLineDash([2, 5]);
        g.beginPath(); g.moveTo(Math.round(x0) + 0.5, 0); g.lineTo(Math.round(x0) + 0.5, H); g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(229,72,47,0.75)';
        g.fillText(sec.label, x0 + 6, 16);
      }
    }
    if (s.settings.proScale) {
      g.fillStyle = 'rgba(30,28,26,0.45)';
      g.font = '10px -apple-system, "Helvetica Neue", "PingFang TC", sans-serif';
      for (let pp = s.view.pitchLow; pp <= s.view.pitchHigh; pp++) {
        if (((pp - a.rootPitchClass) % 12 + 12) % 12 === 0 || pp % 12 === 0) g.fillText(`${NOTE_NAMES[pp % 12]}${Math.floor(pp / 12) - 1}`, 4, pitchToY(pp) - 2);
      }
    }
    // raw strokes
    if (s.settings.showStrokes !== false) {
      g.strokeStyle = 'rgba(30,28,26,0.16)';
      g.lineWidth = 1.2;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      // only strokes that still own notes: a fully replaced/erased stroke would contradict what is heard
      const owners = new Set(proj.notes.map((n) => n.sourceStrokeId));
      for (const st of proj.strokes ?? []) {
        if (st.points.length < 2 || !owners.has(st.id)) continue;
        g.beginPath();
        st.points.forEach((pt, i) => {
          const x = tickToX(st.startTick + pt.x * (st.endTick - st.startTick));
          const y = pitchToY(st.pitchHigh - pt.y * (st.pitchHigh - st.pitchLow));
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        });
        g.stroke();
      }
    }
    // notes: inactive tracks first
    const tracks = proj.tracks;
    const order = [...tracks].sort((x, y) => (x.id === s.activeTrackId ? 1 : 0) - (y.id === s.activeTrackId ? 1 : 0));
    const pend = studio.pending;
    if (pend) {
      // ghost of the original selection
      g.setLineDash([3, 3]);
      g.strokeStyle = 'rgba(30,28,26,0.4)';
      g.lineWidth = 1;
      for (const n of studio.project.notes) if (studio.sel.has(n.id)) outlineNote(g, n);
      g.setLineDash([]);
    }
    const cand = studio.candidate ? new Set(studio.candidate.built.notes.map((n) => n.id)) : null;
    // a locked backing is drawn as a faint ghost first: the melody stays the main subject
    const locked = studio.lockedTracks;
    const backFirst = [...order].sort((x, y) => (locked.has(y.id) ? 1 : 0) - (locked.has(x.id) ? 1 : 0));
    for (const t of backFirst) {
      const idx = tracks.indexOf(t);
      const color = pigment(trackExt(t).color ?? idx);
      const active = t.id === s.activeTrackId;
      const audible = isAudibleTrack(proj, t.id);
      const ghost = locked.has(t.id);
      for (const n of proj.notes) {
        if (n.trackId !== t.id || cand?.has(n.id)) continue;
        if (ghost) { g.globalAlpha = audible ? 0.2 : 0.08; drawGhost(g, n, '#5E5850'); g.globalAlpha = 1; continue; }
        drawNote(g, n, color, active ? 1 : 0.42, studio.sel.has(n.id), !audible);
      }
    }
    if (cand && studio.candidate) {
      // candidate: translucent pigment with a dashed ink outline — clearly "not yet yours"
      const b = studio.candidate.built;
      const ti = tracks.findIndex((t) => t.id === b.targetTrackId);
      const color = pigment(ti >= 0 ? trackExt(tracks[ti]).color ?? ti : tracks.length);
      g.fillStyle = 'rgba(30,28,26,0.045)';
      g.fillRect(tickToX(b.start), 0, tickToX(b.end) - tickToX(b.start), H);
      for (const n of b.notes) {
        g.globalAlpha = 0.5;
        drawGhost(g, n, color);
        g.globalAlpha = 1;
        g.setLineDash([3, 3]);
        g.strokeStyle = 'rgba(30,28,26,0.75)';
        g.lineWidth = 1.2;
        outlineNote(g, n);
        g.setLineDash([]);
      }
    }
  };

  const outlineNote = (g: CanvasRenderingContext2D, n: Note) => {
    const x0 = tickToX(n.startTick);
    const x1 = Math.max(x0 + noteH * 0.6, tickToX(noteEnd(n)));
    if (!n.pitchCurve) {
      const y = pitchToY(n.pitch);
      g.beginPath(); g.roundRect(x0, y - noteH / 2, x1 - x0, noteH, noteH / 2); g.stroke();
    } else {
      g.beginPath();
      curvePath(g, n, x0, x1);
      g.stroke();
    }
  };

  const curvePath = (g: CanvasRenderingContext2D, n: Note, x0: number, x1: number) => {
    const steps = Math.max(2, Math.ceil((x1 - x0) / 3));
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const tick = xToTick(x);
      const y = pitchToY(n.pitch + curveAt(n.pitchCurve, Math.min(n.durationTicks, tick - n.startTick)));
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
  };

  const drawNote = (g: CanvasRenderingContext2D, n: Note, color: string, alphaMul: number, selected: boolean, muted: boolean) => {
    const x0 = tickToX(n.startTick);
    const x1 = Math.max(x0 + noteH * 0.6, tickToX(noteEnd(n)));
    const alpha = (0.34 + 0.66 * n.velocity) * alphaMul;
    g.globalAlpha = 1;
    if (!n.pitchCurve) {
      const y = pitchToY(n.pitch);
      if (selected) {
        g.fillStyle = '#1E1C1A';
        g.beginPath(); g.roundRect(x0 - 2.5, y - noteH / 2 - 2.5, x1 - x0 + 5, noteH + 5, noteH / 2 + 2.5); g.fill();
      }
      g.globalAlpha = muted ? 0.9 : alpha;
      g.fillStyle = muted ? PAPER : color;
      g.beginPath(); g.roundRect(x0, y - noteH / 2, x1 - x0, noteH, noteH / 2); g.fill();
      if (muted) { g.strokeStyle = color; g.lineWidth = 1.2; g.stroke(); }
      g.globalAlpha = Math.min(1, alpha + 0.25);
      g.fillStyle = muted ? color : shade(color);
      g.beginPath(); g.arc(x0 + noteH / 2, y, noteH * 0.22, 0, Math.PI * 2); g.fill();
    } else {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      if (selected) {
        g.strokeStyle = '#1E1C1A';
        g.lineWidth = noteH * 0.8 + 5;
        g.beginPath(); curvePath(g, n, x0, x1); g.stroke();
      }
      g.globalAlpha = muted ? 0.9 : alpha;
      g.strokeStyle = muted ? PAPER : color;
      g.lineWidth = noteH * 0.8;
      g.beginPath(); curvePath(g, n, x0, x1); g.stroke();
      if (muted) { g.strokeStyle = color; g.lineWidth = 1.2; g.beginPath(); curvePath(g, n, x0, x1); g.stroke(); }
      g.globalAlpha = Math.min(1, alpha + 0.25);
      g.fillStyle = muted ? color : shade(color);
      g.beginPath(); g.arc(x0 + noteH * 0.2, pitchToY(n.pitch + curveAt(n.pitchCurve, 0)), noteH * 0.24, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    if (selected && studio.tool === 'select' && x1 - x0 > 14) {
      const y = pitchToY(notePitchAt(n, noteEnd(n) - 1));
      g.fillStyle = '#1E1C1A';
      g.beginPath(); g.roundRect(x1 - 3, y - noteH / 2 - 4, 6, noteH + 8, 3); g.fill();
    }
  };

  useEffect(() => { drawBase(); }, [s.v, size, s.settings.showStrokes, s.settings.proScale]);

  // ── overlay ──
  const drawOverlay = () => {
    const c = overRef.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const ge = gesture.current;
    if (ge?.kind === 'draw') {
      const trackIdx = studio.project.tracks.findIndex((t) => t.id === studio.activeTrackId);
      const color = pigment(trackExt(studio.activeTrack).color ?? trackIdx);
      // compiled preview (what will actually play)
      for (const n of ge.ghost) {
        g.globalAlpha = 0.55;
        drawGhost(g, n, color);
      }
      g.globalAlpha = 1;
      drawInk(g, ge.pts, studio.brush);
    }
    if (ge?.kind === 'marquee') {
      g.fillStyle = 'rgba(30,28,26,0.06)';
      g.strokeStyle = 'rgba(30,28,26,0.6)';
      g.setLineDash([4, 3]);
      const x = Math.min(ge.x0, ge.x1);
      const y = Math.min(ge.y0, ge.y1);
      g.fillRect(x, y, Math.abs(ge.x1 - ge.x0), Math.abs(ge.y1 - ge.y0));
      g.strokeRect(x + 0.5, y + 0.5, Math.abs(ge.x1 - ge.x0), Math.abs(ge.y1 - ge.y0));
      g.setLineDash([]);
    }
    if (studio.tool === 'erase' && hover.current) {
      g.strokeStyle = 'rgba(30,28,26,0.55)';
      g.lineWidth = 1;
      g.beginPath(); g.arc(hover.current.x, hover.current.y, eraseRadiusPx(), 0, Math.PI * 2); g.stroke();
    }
    if (kb.current.visible) {
      const x = tickToX(kb.current.tick);
      const y = pitchToY(kb.current.pitch);
      const w = Math.max(8, tickToX(gridStep()) );
      g.strokeStyle = '#1E1C1A';
      g.lineWidth = 1.5;
      g.strokeRect(x + 0.5, y - noteH / 2 - 2, w, noteH + 4);
    }
    // playhead
    const ph = studio.playheadTick();
    if (studio.playing) drawSounding(g, ph);
    const x = Math.round(tickToX(ph)) + 0.5;
    g.strokeStyle = studio.playing ? 'rgba(30,28,26,0.85)' : 'rgba(30,28,26,0.35)';
    g.lineWidth = studio.playing ? 1.5 : 1;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    drawRuler(ph);
    // follow playhead when zoomed
    if (studio.playing && s.view.zoom > 1 && wrapRef.current && !gesture.current) {
      const el = wrapRef.current;
      if (x < el.scrollLeft + 20 || x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = Math.max(0, x - 40);
    }
  };

  /**
   * P2 per-voice motion: every sounding note lights up at the playhead in its voice's
   * colour, and each voice has its own pulse shape (ring, diamond, square, …) whose
   * size follows how hard the note was played. Reduced motion: the light only.
   */
  const drawSounding = (g: CanvasRenderingContext2D, ph: number) => {
    const proj = studio.shown;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const x = tickToX(ph);
    proj.tracks.forEach((t, ti) => {
      if (!isAudibleTrack(proj, t.id)) return;
      const color = pigment(trackExt(t).color ?? ti);
      const shape = ti % 4;
      for (const n of proj.notes) {
        if (n.trackId !== t.id || n.startTick > ph || noteEnd(n) <= ph || n.velocity <= 0) continue;
        const y = pitchToY(notePitchAt(n, ph));
        const v = n.velocity;
        g.fillStyle = color;
        g.globalAlpha = 0.95;
        g.beginPath(); g.arc(x, y, noteH * (0.35 + 0.3 * v), 0, Math.PI * 2); g.fill();
        if (reduce) continue;
        const age = (ph - n.startTick) / 960; // beats since the attack
        const a = Math.max(0, 0.55 * (1 - age)) * (0.4 + 0.6 * v);
        if (a < 0.02) continue;
        const r = noteH * (0.7 + age * (1.6 + 1.6 * v));
        g.globalAlpha = a;
        g.strokeStyle = color;
        g.lineWidth = 1.5;
        g.beginPath();
        if (shape === 0) g.arc(x, y, r, 0, Math.PI * 2);
        else if (shape === 1) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
        else if (shape === 2) g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
        else { g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r); }
        g.stroke();
      }
    });
    g.globalAlpha = 1;
  };

  const drawGhost = (g: CanvasRenderingContext2D, n: Note, color: string) => {
    const x0 = tickToX(n.startTick);
    const x1 = Math.max(x0 + 4, tickToX(noteEnd(n)));
    g.fillStyle = color;
    g.strokeStyle = color;
    if (!n.pitchCurve) {
      const y = pitchToY(n.pitch);
      g.beginPath(); g.roundRect(x0, y - noteH / 2, x1 - x0, noteH, noteH / 2); g.fill();
    } else {
      g.lineWidth = noteH * 0.8;
      g.lineCap = 'round';
      g.beginPath(); curvePath(g, n, x0, x1); g.stroke();
    }
  };

  const drawInk = (g: CanvasRenderingContext2D, pts: Pt[], brush: string) => {
    if (!pts.length) return;
    g.strokeStyle = '#1E1C1A';
    g.fillStyle = '#1E1C1A';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (brush === 'spray' || brush === 'stardust') {
      for (let i = 0; i < pts.length; i += 2) {
        const pt = pts[i];
        g.globalAlpha = 0.5;
        g.beginPath(); g.arc(tickToX(pt.tick), pitchToY(pt.pitch), 1.6, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      return;
    }
    const wBase = brush === 'ink' ? 3.2 : brush === 'wash' ? 6 : 1.6;
    g.globalAlpha = brush === 'wash' ? 0.25 : 0.85;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      g.lineWidth = brush === 'ink' ? wBase * (0.5 + b.pressure) : wBase;
      g.beginPath(); g.moveTo(tickToX(a.tick), pitchToY(a.pitch)); g.lineTo(tickToX(b.tick), pitchToY(b.pitch)); g.stroke();
    }
    if (pts.length === 1) { g.beginPath(); g.arc(tickToX(pts[0].tick), pitchToY(pts[0].pitch), 2.5, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  };

  const drawRuler = (ph: number) => {
    const c = rulerRef.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const RH = 28;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(RH * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(RH * dpr); }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, RH);
    // visual beat (metronome "只看" or any metronome while playing)
    const beat = studio.settings.metronome ? engine.beat() : null;
    if (beat) {
      const a = Math.max(0, 1 - beat.phase * 4) * (beat.index === 0 ? 0.42 : 0.2);
      if (a > 0.01) { g.fillStyle = `rgba(229,72,47,${a})`; g.fillRect(0, 0, W, RH); }
    }
    const lp = studio.loop;
    if (lp && (studio.loopRegion || studio.loopOn)) {
      g.fillStyle = studio.loopRegion ? 'rgba(30,28,26,0.14)' : 'rgba(30,28,26,0.05)';
      g.fillRect(tickToX(lp.start), 6, tickToX(lp.end) - tickToX(lp.start), RH - 12);
    }
    for (let t = 0; t <= len; t += 960) {
      const bar = t % TICKS_PER_BAR === 0;
      const x = Math.round(tickToX(t)) + 0.5;
      g.strokeStyle = bar ? 'rgba(30,28,26,0.55)' : 'rgba(30,28,26,0.2)';
      g.beginPath(); g.moveTo(x, bar ? 8 : 16); g.lineTo(x, RH - 4); g.stroke();
      if (bar && s.settings.proScale && t < len) {
        g.fillStyle = 'rgba(30,28,26,0.55)';
        g.font = '10px -apple-system, "Helvetica Neue", sans-serif';
        g.fillText(String(t / TICKS_PER_BAR + 1), x + 4, 15);
      }
    }
    // Phase 1.2: the colour band, the region under the playhead lit up
    const gd = studio.guideCfg.show ? studio.guide : null;
    if (gd) {
      for (const r of gd.regions) {
        const now = ph >= r.startTick && ph < r.endTick && studio.playing;
        g.globalAlpha = r.confidence === 'unknown' ? 0.15 : now ? 1 : 0.55;
        g.fillStyle = r.paint ?? '#7F9BB5';
        const bh = now ? 8 : 5;
        g.beginPath(); g.roundRect(tickToX(r.startTick) + 1, RH - bh - 1, tickToX(r.endTick) - tickToX(r.startTick) - 2, bh, 2); g.fill();
        if (s.settings.proScale && r.label && tickToX(r.endTick) - tickToX(r.startTick) > 30) {
          g.globalAlpha = 0.8; g.fillStyle = '#1E1C1A';
          g.font = '10px -apple-system, "Helvetica Neue", sans-serif';
          g.fillText(r.label, tickToX(r.startTick) + 4, RH - 12);
        }
      }
      g.globalAlpha = 1;
    }
    const x = tickToX(ph);
    g.fillStyle = '#1E1C1A';
    g.beginPath(); g.moveTo(x - 5, 4); g.lineTo(x + 5, 4); g.lineTo(x, 11); g.closePath(); g.fill();
  };

  // continuous overlay loop while needed
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      drawOverlay();
      if (studio.playing || gesture.current) raf = requestAnimationFrame(loop);
      else raf = 0;
    };
    loop();
    const unsub = studio.subscribe(() => { if (!raf) loop(); });
    return () => { cancelAnimationFrame(raf); unsub(); };
  });

  // ── helpers ──
  const local = (e: PointerEvent | MouseEvent) => {
    const r = overRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const gridStep = () => (studio.project.assistance.timeSnapTicks || 120);
  const snapTickFloor = (t: number) => { const T = studio.project.assistance.timeSnapTicks; return T > 0 ? Math.floor(t / T) * T : Math.round(t); };
  const snapTickRound = (t: number) => { const T = studio.project.assistance.timeSnapTicks; return T > 0 ? Math.round(t / T) * T : Math.round(t); };
  const eraseRadiusPx = () => Math.max(9, rowH * 0.9);
  const eraseRadiusTicks = () => xToTick(eraseRadiusPx());
  const pressureOf = (e: PointerEvent) => (e.pointerType === 'pen' && e.pressure > 0 ? clamp(e.pressure, 0.05, 1) : 0.5);
  const toPt = (e: PointerEvent): Pt => {
    const { x, y } = local(e);
    return { tick: clamp(xToTick(x), 0, len), pitch: clamp(yToPitch(y), bottom, top), pressure: pressureOf(e) };
  };
  const auditionPitch = (raw: number, tick = 0) => {
    const a = studio.project.assistance;
    if (a.pitchSnap === 'off') return raw;
    return studio.guidePicker()?.(raw, tick, 240) ?? snapPitch(raw, a);
  };
  const activePatch = () => studio.project.patches.find((x) => x.id === studio.activeTrack.patchId)!;

  const hitNote = (x: number, y: number, trackFilter?: string): Note | null => {
    const proj = studio.shown;
    const slopX = 6;
    const slopY = noteH / 2 + (gesture.current ? 4 : 7);
    let best: Note | null = null;
    let bestD = Infinity;
    const locked = studio.lockedTracks;
    for (const n of proj.notes) {
      if (trackFilter && n.trackId !== trackFilter) continue;
      if (locked.has(n.trackId)) continue;
      const x0 = tickToX(n.startTick) - slopX;
      const x1 = Math.max(tickToX(n.startTick) + noteH * 0.6, tickToX(noteEnd(n))) + slopX;
      if (x < x0 || x > x1) continue;
      const t = clamp(xToTick(x), n.startTick, noteEnd(n) - 1);
      const dy = Math.abs(pitchToY(notePitchAt(n, t)) - y);
      if (dy > slopY) continue;
      const d = dy + (n.durationTicks / len) * 10;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  };

  // ── draw gesture ──
  const ghostFor = (ge: Extract<Gesture, { kind: 'draw' }>) => {
    if (!ge.pts.length) return [];
    const st = buildStroke(ge.pts, 'ghost');
    return compileStroke(st, compileSettings(ge.seed)).notes;
  };

  const compileSettings = (seed: number) => ({
    assistance: studio.project.assistance,
    lengthTicks: studio.project.lengthTicks,
    params: studio.brushParams[studio.brush],
    seed,
    secondTrackId: secondTrackId(),
    // Phase 1.2: the harmony at the tick where each note lands (undefined without a backing)
    guide: studio.guidePicker(),
    // P2 vine brush grows from the active voice's notes
    context: studio.brush === 'vine' ? studio.project.notes.filter((n) => n.trackId === studio.activeTrackId) : undefined,
  });

  const secondTrackId = () => studio.project.tracks.find((t) => t.id !== studio.activeTrackId && !studio.lockedTracks.has(t.id))?.id ?? '__twin__';

  const buildStroke = (pts: Pt[], id: string): Stroke => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const pt of pts) { lo = Math.min(lo, pt.tick); hi = Math.max(hi, pt.tick); }
    const st = clamp(Math.floor(lo), 0, len);
    const en = clamp(Math.ceil(hi), st, len);
    const span = en - st;
    let use = pts;
    if (use.length > 20000) { const k = Math.ceil(use.length / 20000); use = use.filter((_, i) => i % k === 0 || i === pts.length - 1); }
    const r5 = (v: number) => Math.round(v * 100000) / 100000;
    return {
      id,
      trackId: studio.activeTrackId,
      brushId: studio.brush,
      startTick: st,
      endTick: en,
      pitchLow: bottom,
      pitchHigh: top,
      points: use.map((pt) => {
        const o: { x: number; y: number; pressure?: number } = { x: span ? r5(clamp((pt.tick - st) / span, 0, 1)) : 0, y: r5(clamp((top - pt.pitch) / (top - bottom), 0, 1)) };
        o.pressure = r5(pt.pressure);
        return o;
      }),
    };
  };

  const finishDraw = (ge: Extract<Gesture, { kind: 'draw' }>) => {
    if (ge.voice) {
      const now = engine.now();
      ge.voice.release(Math.max(now, ge.voice.start + 0.12));
    }
    if (!ge.pts.length) return;
    let proj = studio.project;
    const brush = brushById(studio.brush);
    if (brush.advanced) { previewAdvanced(ge, brush); return; }
    let second = secondTrackId();
    if (brush.id === 'twin' && second === '__twin__') {
      const r = addTrack(proj, 'glass');
      proj = r.project;
      second = r.trackId;
    }
    const strokeId = newId('s');
    const stroke = buildStroke(ge.pts, strokeId);
    stroke.extensions = { [EXT]: { brushVersion: 1, params: { ...studio.brushParams[studio.brush] }, ...(brush.random ? { seed: ge.seed } : {}) } };
    const res = compileStroke(stroke, { ...compileSettings(ge.seed), lengthTicks: proj.lengthTicks, secondTrackId: second, idPrefix: strokeId });
    if (!res.notes.length) return;
    const next = ops.addStroke(proj, stroke, res.notes, res.regions, studio.layer);
    studio.commit(next, `畫一筆（${brush.name}）`);
    if (studio.settings.auditionAfterDraw) {
      const a = Math.min(...res.notes.map((n) => n.startTick));
      const b = Math.max(...res.notes.map(noteEnd));
      studio.playSpan(a, b);
    }
  };

  /** P2 advanced brushes: the stroke becomes a preview — listen before / after, reroll, then 套用. */
  const previewAdvanced = (ge: Extract<Gesture, { kind: 'draw' }>, brush: ReturnType<typeof brushById>) => {
    const strokeId = newId('s');
    const params = { ...studio.brushParams[brush.id] };
    const make = (base: typeof studio.project, seed: number) => {
      let proj = base;
      let second = secondTrackId();
      if (brush.id === 'vine' && second === '__twin__') {
        const r = addTrack(proj, 'glass');
        proj = r.project;
        second = r.trackId;
      }
      const stroke = buildStroke(ge.pts, strokeId);
      const res = compileStroke(stroke, {
        ...compileSettings(seed),
        params,
        lengthTicks: proj.lengthTicks,
        secondTrackId: second,
        idPrefix: strokeId,
        context: brush.id === 'vine' ? base.notes.filter((n) => n.trackId === stroke.trackId) : undefined,
      });
      if (!res.notes.length) return base;
      stroke.extensions = { [EXT]: { brushVersion: 1, params, ...(brush.random ? { seed } : {}), ...(res.anchors ? { anchors: res.anchors } : {}) } };
      return ops.addStroke(proj, stroke, res.notes, res.regions, studio.layer);
    };
    const first = make(studio.project, ge.seed);
    if (first === studio.project) return;
    studio.preview('brush', `畫一筆（${brush.name}）`, make, brush.random, ge.seed);
    // listen right away (only when sound is already on: never starts audio by itself)
    if (engine.running) {
      const added = studio.shown.notes.filter((n) => n.sourceStrokeId === strokeId);
      if (added.length) studio.playSpan(Math.min(...added.map((n) => n.startTick)), Math.max(...added.map(noteEnd)));
    }
  };

  // ── pointer events ──
  const onPointerDown = async (e: PointerEvent) => {
    if (e.button > 0 && e.pointerType === 'mouse') return;
    const el = overRef.current!;
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size >= 2) {
        // second finger: abandon the stroke, pan instead
        cancelGesture();
        const xs = [...touches.current.values()].map((v) => v.x);
        gesture.current = { kind: 'pan', startScroll: wrapRef.current!.scrollLeft, startX: xs.reduce((a, b) => a + b, 0) / xs.length };
        return;
      }
    }
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic or already released pointer */ }
    wrapRef.current?.focus({ preventScroll: true });
    kb.current.visible = false;
    const { x, y } = local(e);
    const tool = studio.tool;
    if (studio.pending?.kind === 'brush' && tool === 'draw') {
      // keep going: the previewed stroke stays (one undo step), rather than silently vanishing
      studio.applyPending();
      studio.say('上一筆已留下（可以復原）。');
    } else if (studio.pending) studio.cancelPending();

    if (studio.candidate) {
      gesture.current = { kind: 'marquee', id: e.pointerId, x0: x, y0: y, x1: x, y1: y, add: false };
      (gesture.current as { candTap?: boolean }).candTap = true;
      return;
    }

    if (tool === 'draw') {
      const pt = toPt(e);
      const seed = randomSeed();
      const ge: Gesture = { kind: 'draw', id: e.pointerId, pts: [pt], voice: null, lastSnap: auditionPitch(pt.pitch, pt.tick), ghost: [], t0: performance.now(), seed, ghostDirty: true };
      gesture.current = ge;
      ge.ghost = ghostFor(ge);
      drawOverlay();
      const ok = engine.running || (await studio.ensureAudio());
      if (ok && gesture.current === ge && studio.settings.livePreview !== false) {
        const force = studio.brushParams[studio.brush].force ?? 0.7;
        ge.voice = engine.startPreview(activePatch(), studio.activeTrack, ge.lastSnap, force);
      }
      return;
    }
    if (!engine.running) studio.ensureAudio();
    if (tool === 'erase') {
      const pt = toPt(e);
      const base = studio.project;
      const radius = eraseRadiusPx() / rowH;
      const tempP = ops.eraseAlong(base, new Set([studio.activeTrackId]), [{ tick: pt.tick, pitch: pt.pitch }], radius, eraseRadiusTicks());
      gesture.current = { kind: 'erase', id: e.pointerId, path: [pt], base, temp: tempP };
      temp.current = tempP;
      drawBase();
      return;
    }
    // select tool
    const hitActive = hitNote(x, y, studio.activeTrackId);
    const hit = hitActive ?? hitNote(x, y);
    if (hit) {
      if (hit.trackId !== studio.activeTrackId) studio.setActiveTrack(hit.trackId);
      if (e.shiftKey || e.metaKey) studio.toggleSel(hit.id);
      else if (!studio.sel.has(hit.id)) studio.select([hit.id]);
      const x1 = Math.max(tickToX(hit.startTick) + noteH * 0.6, tickToX(noteEnd(hit)));
      const edge = Math.min(16, Math.max(8, (x1 - tickToX(hit.startTick)) * 0.3));
      if (x > x1 - edge && x1 - tickToX(hit.startTick) > 14 && studio.sel.size === 1) {
        gesture.current = { kind: 'resize', id: e.pointerId, note: hit, base: studio.project, moved: false };
      } else {
        gesture.current = { kind: 'move', id: e.pointerId, anchor: hit, tick0: xToTick(x), pitch0: yToPitch(y), base: studio.project, ids: new Set(studio.sel), moved: false, x0: x, y0: y, lastPitch: hit.pitch };
      }
      return;
    }
    gesture.current = { kind: 'marquee', id: e.pointerId, x0: x, y0: y, x1: x, y1: y, add: e.shiftKey || e.metaKey };
  };

  const onPointerMove = (e: PointerEvent) => {
    const { x, y } = local(e);
    hover.current = { x, y };
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ge = gesture.current;
    if (!ge) { if (studio.tool === 'erase') drawOverlay(); return; }
    if (ge.kind === 'pan') {
      const xs = [...touches.current.values()].map((v) => v.x);
      const cx = xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
      wrapRef.current!.scrollLeft = ge.startScroll - (cx - ge.startX);
      return;
    }
    if ('id' in ge && ge.id !== e.pointerId) return;
    if (ge.kind === 'draw') {
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      for (const ce of evs.length ? evs : [e]) ge.pts.push(toPt(ce));
      const last = ge.pts[ge.pts.length - 1];
      const sp = auditionPitch(last.pitch, last.tick);
      if (ge.voice && Math.abs(sp - ge.lastSnap) > 1e-6) {
        const now = engine.now();
        const glide = studio.brush === 'ink' ? 0.035 : studio.project.assistance.pitchSnap === 'off' ? 0.01 : 0.004;
        ge.voice.setPitch(sp, now, glide);
        if (studio.brush !== 'ink' && studio.project.assistance.pitchSnap !== 'off') ge.voice.retrigger(now);
      }
      ge.lastSnap = sp;
      ge.ghost = ghostFor(ge);
      return;
    }
    if (ge.kind === 'erase') {
      const pt = toPt(e);
      const prev = ge.path[ge.path.length - 1];
      ge.path.push(pt);
      ge.temp = ops.eraseAlong(ge.temp, new Set([studio.activeTrackId]), [prev, pt], eraseRadiusPx() / rowH, eraseRadiusTicks());
      temp.current = ge.temp;
      drawBase();
      drawOverlay();
      return;
    }
    if (ge.kind === 'marquee') {
      ge.x1 = x; ge.y1 = y;
      drawOverlay();
      return;
    }
    if (ge.kind === 'move') {
      if (!ge.moved && Math.hypot(x - ge.x0, y - ge.y0) < 4) return;
      ge.moved = true;
      const a = studio.project.assistance;
      const dRawTick = xToTick(x) - ge.tick0;
      const newStart = e.altKey ? ge.anchor.startTick + dRawTick : snapTickRound(ge.anchor.startTick + dRawTick);
      const dTick = Math.round(newStart - ge.anchor.startTick);
      const rawPitch = ge.anchor.pitch + (yToPitch(y) - ge.pitch0);
      const target = a.pitchSnap === 'off' || e.altKey ? roundPitch(rawPitch) : snapPitch(rawPitch, a);
      const dPitch = roundPitch(target - ge.anchor.pitch);
      temp.current = ops.moveNotes(ge.base, ge.ids, dTick, dPitch);
      if (Math.abs(target - ge.lastPitch) > 1e-6) {
        ge.lastPitch = target;
        engine.playNote(activePatch(), { pitch: target, durationTicks: 300, velocity: ge.anchor.velocity, pitchCurve: ge.anchor.pitchCurve }, studio.activeTrack.gain, studio.project.tempoBpm);
      }
      drawBase();
      return;
    }
    if (ge.kind === 'resize') {
      ge.moved = true;
      const end = e.altKey ? xToTick(x) : snapTickRound(xToTick(x));
      const dur = Math.max(30, Math.round(end - ge.note.startTick));
      temp.current = ops.setNoteBounds(ge.base, ge.note.id, ge.note.startTick, dur);
      drawBase();
    }
  };

  const cancelGesture = () => {
    const ge = gesture.current;
    if (ge?.kind === 'draw' && ge.voice) ge.voice.kill(engine.now());
    gesture.current = null;
    if (temp.current) { temp.current = null; drawBase(); }
    drawOverlay();
  };

  const onPointerUp = (e: PointerEvent) => {
    touches.current.delete(e.pointerId);
    const ge = gesture.current;
    if (!ge) return;
    if (ge.kind === 'pan') { if (touches.current.size === 0) gesture.current = null; return; }
    if (ge.id !== e.pointerId) return;
    gesture.current = null;
    if (ge.kind === 'draw') {
      finishDraw(ge);
    } else if (ge.kind === 'erase') {
      temp.current = null;
      if (ge.temp !== ge.base) studio.commit(ge.temp, '擦掉');
      else drawBase();
    } else if (ge.kind === 'move') {
      const t = temp.current;
      temp.current = null;
      if (ge.moved && t) studio.commit(t, '移動音符');
      else {
        // a tap on a note auditions it
        const n = ge.anchor;
        engine.playNote(activePatch(), n, studio.activeTrack.gain, studio.project.tempoBpm);
        if (!(e.shiftKey || e.metaKey) && studio.sel.size > 1) studio.select([n.id]);
        drawBase();
      }
    } else if (ge.kind === 'resize') {
      const t = temp.current;
      temp.current = null;
      if (ge.moved && t) studio.commit(t, '改變長短'); else drawBase();
    } else if (ge.kind === 'marquee' && (ge as { candTap?: boolean }).candTap) {
      // tap = move the candidate here (start + height); a drag moves it by the drag distance
      if (Math.hypot(ge.x1 - ge.x0, ge.y1 - ge.y0) < 6) studio.moveCandidateTo(xToTick(ge.x0), yToPitch(ge.y0));
      else {
        const c = studio.candidate!;
        const dt = xToTick(ge.x1) - xToTick(ge.x0);
        const steps = Math.round((yToPitch(ge.y1) - yToPitch(ge.y0)) / 2);
        studio.moveCandidateTo(c.built.start + dt);
        if (steps) studio.nudgeCandidate(0, steps);
      }
    } else if (ge.kind === 'marquee') {
      const x0 = Math.min(ge.x0, ge.x1);
      const x1 = Math.max(ge.x0, ge.x1);
      const y0 = Math.min(ge.y0, ge.y1);
      const y1 = Math.max(ge.y0, ge.y1);
      if (x1 - x0 < 4 && y1 - y0 < 4) {
        if (!ge.add) studio.clearSel();
        studio.seek(snapTickFloor(xToTick(ge.x0)));
      } else {
        const t0 = xToTick(x0);
        const t1 = xToTick(x1);
        const pHi = yToPitch(y0);
        const pLo = yToPitch(y1);
        const ids = studio.project.notes
          .filter((n) => n.trackId === studio.activeTrackId && noteEnd(n) > t0 && n.startTick < t1 && n.pitch <= pHi + 0.5 && n.pitch >= pLo - 0.5)
          .map((n) => n.id);
        studio.select(ids, ge.add);
      }
    }
    drawOverlay();
  };

  const onPointerCancel = (e: PointerEvent) => {
    touches.current.delete(e.pointerId);
    const ge = gesture.current;
    if (!ge) return;
    if (ge.kind === 'pan') { if (!touches.current.size) gesture.current = null; return; }
    if (ge.id === e.pointerId) cancelGesture();
  };

  // ── keyboard ──
  const announce = (tick: number, pitch: number) => {
    const bar = Math.floor(tick / TICKS_PER_BAR) + 1;
    const beat = Math.floor((tick % TICKS_PER_BAR) / 960) + 1;
    const pc = ((Math.round(pitch) % 12) + 12) % 12;
    const at = studio.project.notes.find((n) => n.trackId === studio.activeTrackId && tick >= n.startTick && tick < noteEnd(n) && Math.abs(notePitchAt(n, tick) - pitch) < 0.5);
    setLive(`第 ${bar} 小節第 ${beat} 拍，${NOTE_NAMES[pc]}${Math.floor(Math.round(pitch) / 12) - 1}${at ? '，這裡有音符' : ''}`);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (studio.candidate) return; // candidate keys are handled globally
    const a = studio.project.assistance;
    const step = gridStep();
    const sel = studio.sel;
    const k = kb.current;
    const key = e.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) {
      e.preventDefault();
      if (sel.size && studio.tool !== 'draw' || (sel.size && !k.visible)) {
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
          const d = key === 'ArrowLeft' ? -step : step;
          if (e.shiftKey) {
            let next = studio.project;
            for (const n of studio.selNotes) next = ops.setNoteBounds(next, n.id, n.startTick, Math.max(30, n.durationTicks + d));
            studio.commit(next, '改變長短');
          } else studio.commit(ops.moveNotes(studio.project, new Set(sel), d, 0), '移動音符');
        } else {
          studio.commit(ops.transposeSel(studio.project, new Set(sel), key === 'ArrowUp' ? 1 : -1, a), '移動音高');
          const n = studio.selNotes[0];
          if (n) engine.playNote(activePatch(), n, studio.activeTrack.gain, studio.project.tempoBpm);
        }
        const n = studio.selNotes[0];
        if (n) announce(n.startTick, n.pitch);
        return;
      }
      if (!k.visible) { k.visible = true; k.tick = snapTickFloor(studio.cursorTick); k.pitch = Math.round((s.view.pitchLow + s.view.pitchHigh) / 2); }
      else if (key === 'ArrowLeft') k.tick = Math.max(0, k.tick - step);
      else if (key === 'ArrowRight') k.tick = Math.min(len - step, k.tick + step);
      else k.pitch = clamp(stepPitch(k.pitch, key === 'ArrowUp' ? 1 : -1, a.pitchSnap === 'off' ? { ...a, pitchSnap: 'chromatic' } : a), 0, 127);
      if (k.pitch > s.view.pitchHigh) studio.shiftRegister(k.pitch - s.view.pitchHigh);
      if (k.pitch < s.view.pitchLow) studio.shiftRegister(k.pitch - s.view.pitchLow);
      announce(k.tick, k.pitch);
      drawOverlay();
      return;
    }
    if (key === 'Enter' && k.visible) {
      e.preventDefault();
      const dur = a.timeSnapTicks || 240;
      const pitch = a.pitchSnap === 'scale' ? snapPitch(k.pitch, a) : Math.round(k.pitch);
      const note: Note = { id: newId('n'), trackId: studio.activeTrackId, startTick: k.tick, durationTicks: Math.min(dur, len - k.tick), pitch, velocity: 0.72 };
      const base = studio.layer ? studio.project.notes : ops.cutNotes(studio.project.notes, new Set([studio.activeTrackId]), note.startTick, note.startTick + note.durationTicks);
      studio.commit({ ...studio.project, notes: [...base, note] }, '插入音符');
      engine.ensure().then(() => engine.playNote(activePatch(), note, studio.activeTrack.gain, studio.project.tempoBpm));
      k.tick = Math.min(len - step, k.tick + dur);
      announce(k.tick, k.pitch);
      drawOverlay();
      return;
    }
    if ((key === 'Delete' || key === 'Backspace') && !sel.size && k.visible) {
      const at = studio.project.notes.find((n) => n.trackId === studio.activeTrackId && k.tick >= n.startTick && k.tick < noteEnd(n) && Math.abs(notePitchAt(n, k.tick) - k.pitch) < 0.75);
      if (at) { e.preventDefault(); studio.commit(ops.deleteNotes(studio.project, new Set([at.id])), '刪除音符'); announce(k.tick, k.pitch); }
      return;
    }
    if (key === 'Tab') {
      const notes = studio.project.notes.filter((n) => n.trackId === studio.activeTrackId).sort((x, y) => x.startTick - y.startTick || x.pitch - y.pitch);
      if (!notes.length) return;
      e.preventDefault();
      const cur = notes.findIndex((n) => sel.has(n.id));
      const next = notes[(cur + (e.shiftKey ? -1 : 1) + notes.length) % notes.length];
      studio.select([next.id]);
      k.tick = next.startTick; k.pitch = Math.round(next.pitch);
      announce(next.startTick, next.pitch);
      engine.ensure().then(() => engine.playNote(activePatch(), next, studio.activeTrack.gain, studio.project.tempoBpm));
      return;
    }
    if (key === 'Escape') {
      if (gesture.current) { cancelGesture(); e.stopPropagation(); return; }
      if (k.visible) { k.visible = false; drawOverlay(); }
    }
  };

  // ── ruler: tap = seek, drag = loop region ──
  const rulerDrag = useRef<{ x0: number; id: number; moved: boolean } | null>(null);
  const rulerX = (e: PointerEvent) => e.clientX - rulerRef.current!.getBoundingClientRect().left;
  const onRulerDown = (e: PointerEvent) => {
    e.preventDefault();
    rulerRef.current!.setPointerCapture(e.pointerId);
    rulerDrag.current = { x0: rulerX(e), id: e.pointerId, moved: false };
  };
  const onRulerMove = (e: PointerEvent) => {
    const r = rulerDrag.current;
    if (!r || r.id !== e.pointerId) return;
    const x = rulerX(e);
    if (!r.moved && Math.abs(x - r.x0) < 6) return;
    r.moved = true;
    const a = Math.round(xToTick(Math.min(r.x0, x)) / 240) * 240;
    const b = Math.round(xToTick(Math.max(r.x0, x)) / 240) * 240;
    studio.setLoopRegion({ start: clamp(a, 0, len), end: clamp(b, 0, len) });
  };
  const onRulerUp = (e: PointerEvent) => {
    const r = rulerDrag.current;
    rulerDrag.current = null;
    if (!r || r.moved) return;
    const t = xToTick(rulerX(e));
    if (studio.loopRegion && (t < studio.loopRegion.start || t > studio.loopRegion.end)) studio.setLoopRegion(null);
    studio.seek(Math.round(t / 240) * 240);
  };

  const cursorClass = s.tool === 'select' ? 'is-select' : s.tool === 'erase' ? 'is-erase' : 'is-draw';

  return (
    <div class="canvas-area">
      <div
        class="canvas-scroll"
        ref={wrapRef}
        tabIndex={0}
        role="application"
        aria-label="旋律畫布。方向鍵移動游標或已選取的音，Enter 插入音，Delete 刪除，Tab 依序選取音符，空白鍵播放。"
        onKeyDown={onKeyDown}
        onBlur={() => { kb.current.visible = false; drawOverlay(); }}
      >
        <div class="canvas-inner" style={{ width: `${W}px` }}>
          <canvas
            ref={rulerRef}
            class="ruler"
            style={{ width: `${W}px`, height: '28px' }}
            onPointerDown={onRulerDown}
            onPointerMove={onRulerMove}
            onPointerUp={onRulerUp}
            onPointerCancel={() => { rulerDrag.current = null; }}
            aria-hidden="true"
          />
          <div class="canvas-stack" style={{ width: `${W}px`, height: `${H}px` }}>
            <canvas ref={baseRef} class="layer" style={{ width: `${W}px`, height: `${H}px` }} aria-hidden="true" />
            <canvas
              ref={overRef}
              class={`layer overlay ${cursorClass}`}
              style={{ width: `${W}px`, height: `${H}px` }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onLostPointerCapture={(e) => { const ge = gesture.current; if (ge && 'id' in ge && ge.id === e.pointerId) onPointerUp(e); }}
              onPointerLeave={() => { hover.current = null; if (studio.tool === 'erase') drawOverlay(); }}
              onContextMenu={(e) => e.preventDefault()}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
      <div class="sr-only" aria-live="polite">{live}</div>
    </div>
  );
}

function isAudibleTrack(p: Project, trackId: string) {
  const anySolo = p.tracks.some((t) => trackExt(t).solo);
  const t = p.tracks.find((x) => x.id === trackId)!;
  return anySolo ? !!trackExt(t).solo : !trackExt(t).mute;
}

function shade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.62);
  const g = Math.round(((n >> 8) & 255) * 0.62);
  const b = Math.round((n & 255) * 0.62);
  return `rgb(${r},${g},${b})`;
}
