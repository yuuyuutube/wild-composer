/**
 * The collage player: one transport on the audio clock for every player, the drums,
 * fades and section gains. It reuses the core engine's AudioContext, room and limiter,
 * and the core voice / drum synthesis, so 01 and 02's sounds are heard as they are.
 *
 * Live and offline share `scheduleWindow`: the same plan, the same scheduling code.
 *
 * Per lane:  voices → in(static gain: volume · mute/solo) → auto(section gains, fades) → pan → bus
 *            sends  → sendIn(static)                        → sendAuto                  → room
 */
import { ticksToSec, secToTicks } from '@core/domain/music';
import { engine } from '@core/audio/engine';
import { buildVoice, createGraph, type Graph, type Voice } from '@core/audio/voice';
import { newDrumState, playDrum, type DrumState } from '@core/audio/drums';
import { releaseOf } from '@core/audio/render';
import { autoAt, type PlanLane, type RenderPlan } from '../model/materialize';

interface LaneChain {
  in: GainNode;
  auto: GainNode;
  pan: StereoPannerNode | null;
  sendIn: GainNode;
  sendAuto: GainNode;
  drumIn: Map<number, GainNode>;
}

interface Sess {
  t0: number;
  startTick: number;
  bpm: number;
  loop: { start: number; end: number } | null;
  length: number;
  schedEnd: number;
  bus: GainNode;
  chains: Map<string, LaneChain>;
  voices: Array<{ v: Voice; key: string }>;
  drumState: DrumState;
  plan: RenderPlan;
  /** Elapsed ticks where the last scheduled automation ramp ended per lane. */
  autoFrom: Map<string, number>;
  ending: boolean;
}

const LOOKAHEAD = 0.14;
const HIDDEN_LOOKAHEAD = 1.4;
const MAX_VOICES = 72;

export function makeChain(g: Graph, dest: AudioNode, l: PlanLane, live: boolean): LaneChain {
  const ctx = g.ctx;
  const inn = ctx.createGain();
  inn.gain.value = live ? (l.audible ? l.gain : 0) : l.gain;
  const auto = ctx.createGain();
  auto.gain.value = autoAt(l.auto, 0);
  let pan: StereoPannerNode | null = null;
  if (typeof ctx.createStereoPanner === 'function') {
    pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, l.pan));
    inn.connect(auto).connect(pan).connect(dest);
  } else inn.connect(auto).connect(dest);
  const sendIn = ctx.createGain();
  sendIn.gain.value = inn.gain.value;
  const sendAuto = ctx.createGain();
  sendAuto.gain.value = auto.gain.value;
  sendIn.connect(sendAuto).connect(g.reverbIn);
  return { in: inn, auto, pan, sendIn, sendAuto, drumIn: new Map() };
}

function drumNode(g: Graph, ch: LaneChain, gain: number): GainNode {
  const k = Math.round(gain * 1000) / 1000;
  let n = ch.drumIn.get(k);
  if (!n) {
    n = g.ctx.createGain();
    n.gain.value = k;
    n.connect(ch.in);
    ch.drumIn.set(k, n);
  }
  return n;
}

export interface WindowCtx {
  g: Graph;
  plan: RenderPlan;
  chains: Map<string, LaneChain>;
  /** Audio time of song tick 0 for this window (t0 + offset). */
  tickTime: (tick: number) => number;
  portable: boolean;
  drumState: DrumState;
  onVoice?: (v: Voice, key: string) => void;
  /** Skip events earlier than this audio time (live). */
  notBefore?: number;
  /** Clip end for notes (loop end or song end). */
  holdLimit: number;
}

/** Schedule every note / drum that starts in song ticks [a, b). */
export function scheduleWindow(w: WindowCtx, a: number, b: number) {
  const { plan } = w;
  // notes are sorted by start: binary search the first
  let lo = 0;
  let hi = plan.notes.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (plan.notes[m].start < a) lo = m + 1; else hi = m; }
  for (let i = lo; i < plan.notes.length; i++) {
    const n = plan.notes[i];
    if (n.start >= b) break;
    const ch = w.chains.get(n.laneId);
    if (!ch) continue;
    const when = w.tickTime(n.start);
    if (w.notBefore !== undefined && when < w.notBefore - 0.01) continue;
    const hold = Math.min(n.dur, Math.max(1, w.holdLimit - n.start));
    const v = buildVoice(w.g, n.patch, {
      pitch: n.pitch,
      curve: (n.curve ?? []).map((c) => [ticksToSec(c.tickOffset, plan.tempoBpm), c.semitones * 100] as [number, number]),
      on: when,
      hold: ticksToSec(hold, plan.tempoBpm),
      velocity: n.velocity,
      gain: n.gain,
      soft: n.soft,
    }, ch.in, w.portable, ch.sendIn);
    w.onVoice?.(v, n.key);
  }
  for (const d of plan.drums) {
    if (d.at < a) continue;
    if (d.at >= b) break;
    const ch = w.chains.get(d.laneId);
    if (!ch) continue;
    const when = w.tickTime(d.at);
    if (w.notBefore !== undefined && when < w.notBefore - 0.005) continue;
    playDrum(w.g, d.voice, when, d.vel, drumNode(w.g, ch, d.gain), w.drumState);
  }
}

/** Automation ramps for points in (a, b] (the value at a is already set). */
export function scheduleAuto(w: WindowCtx, a: number, b: number) {
  for (const l of w.plan.lanes) {
    const ch = w.chains.get(l.id);
    if (!ch) continue;
    for (const [x, v] of l.auto) {
      if (x <= a || x > b) continue;
      const t = w.tickTime(x);
      ch.auto.gain.linearRampToValueAtTime(v, t);
      ch.sendAuto.gain.linearRampToValueAtTime(v, t);
    }
  }
}

function setAutoAt(w: WindowCtx, tick: number, at: number) {
  for (const l of w.plan.lanes) {
    const ch = w.chains.get(l.id);
    if (!ch) continue;
    const v = autoAt(l.auto, tick);
    for (const p of [ch.auto.gain, ch.sendAuto.gain]) {
      p.cancelScheduledValues(at);
      p.setValueAtTime(v, at);
    }
  }
}

export interface TransportState { playing: boolean; mode: PlayMode }
export type PlayMode = 'song' | 'preview';

export class CollagePlayer {
  portable = false;
  private s: Sess | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private getPlan: () => RenderPlan = () => { throw new Error('no plan'); };
  mode: PlayMode = 'song';
  /** Where playback last stopped by itself (end of song), so Play starts over. */
  endedAt: number | null = null;
  onTransport: (s: TransportState) => void = () => {};

  async ensure(): Promise<boolean> { return engine.ensure(); }
  get ready(): boolean { return engine.running; }
  get playing(): boolean { return !!this.s; }
  get looping(): boolean { return !!this.s?.loop; }

  setMaster(v: number) { engine.setMaster(v); }

  play(getPlan: () => RenderPlan, from: number, loop: { start: number; end: number } | null, mode: PlayMode = 'song') {
    const ctx = engine.ctx;
    const g = engine.graph;
    if (!ctx || !g || ctx.state !== 'running') return;
    engine.stop();
    engine.stopPreviews();
    this.stopSession(true);
    this.getPlan = getPlan;
    this.mode = mode;
    this.endedAt = null;
    const plan = getPlan();
    if (plan.lengthTicks <= 0) return;
    // bring the room back (the core engine ducks it on Stop)
    g.wet.gain.cancelScheduledValues(ctx.currentTime);
    g.wet.gain.setTargetAtTime(0.85, ctx.currentTime, 0.01);
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(g.input);
    const start = loop && (from < loop.start || from >= loop.end) ? loop.start : Math.max(0, Math.min(from, plan.lengthTicks - 1));
    const chains = new Map<string, LaneChain>();
    for (const l of plan.lanes) chains.set(l.id, makeChain(g, bus, l, true));
    this.s = { t0: ctx.currentTime + 0.06, startTick: start, bpm: plan.tempoBpm, loop, length: plan.lengthTicks, schedEnd: 0, bus, chains, voices: [], drumState: newDrumState(), plan, autoFrom: new Map(), ending: false };
    setAutoAt(this.win(this.s, 0, start), start, this.s.t0);
    this.tick();
    this.timer = setInterval(() => this.tick(), 25);
    this.onTransport({ playing: true, mode });
  }

  private win(s: Sess, eOff: number, _a: number): WindowCtx {
    return {
      g: engine.graph!, plan: s.plan, chains: s.chains, portable: this.portable, drumState: s.drumState,
      tickTime: (tick) => s.t0 + ticksToSec(tick + eOff, s.bpm),
      notBefore: engine.ctx!.currentTime,
      holdLimit: s.loop ? s.loop.end : s.length,
      onVoice: (v, key) => {
        while (s.voices.length >= MAX_VOICES) s.voices.shift()?.v.kill(engine.ctx!.currentTime);
        s.voices.push({ v, key });
      },
    };
  }

  stop() { this.stopSession(false); }

  private stopSession(immediate: boolean) {
    const s = this.s;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.s = null;
    const ctx = engine.ctx;
    if (!s || !ctx) return;
    const t = ctx.currentTime;
    s.bus.gain.cancelScheduledValues(t);
    s.bus.gain.setValueAtTime(s.bus.gain.value, t);
    s.bus.gain.linearRampToValueAtTime(0, t + (immediate ? 0.012 : 0.03));
    for (const d of s.drumState.live) d.stop(t + 0.02);
    for (const { v } of s.voices) v.kill(t + 0.03);
    for (const ch of s.chains.values()) { ch.sendAuto.gain.cancelScheduledValues(t); ch.sendAuto.gain.setTargetAtTime(0, t, 0.02); }
    if (!immediate) { engine.graph!.wet.gain.cancelScheduledValues(t); engine.graph!.wet.gain.setTargetAtTime(0, t, 0.04); }
    const bus = s.bus;
    setTimeout(() => { try { bus.disconnect(); for (const ch of s.chains.values()) { ch.sendAuto.disconnect(); } } catch { /* gone */ } }, 300);
    this.onTransport({ playing: false, mode: this.mode });
  }

  position(): number {
    const s = this.s;
    const ctx = engine.ctx;
    if (!s || !ctx) return this.endedAt ?? 0;
    return this.mapElapsed(s, Math.max(0, secToTicks(ctx.currentTime - s.t0, s.bpm)));
  }

  private mapElapsed(s: Sess, e: number): number {
    const lin = s.startTick + e;
    const end = s.loop ? s.loop.end : s.length;
    if (lin < end) return lin;
    if (!s.loop) return s.length;
    const len = s.loop.end - s.loop.start;
    return s.loop.start + ((lin - s.loop.end) % len);
  }

  /** Clip-time pieces covered by elapsed [e0, e1). */
  private pieces(s: Sess, e0: number, e1: number): Array<{ a: number; b: number; eOff: number; first: boolean }> {
    const out: Array<{ a: number; b: number; eOff: number; first: boolean }> = [];
    const end = s.loop ? s.loop.end : s.length;
    const firstLen = end - s.startTick;
    if (e0 < firstLen) out.push({ a: s.startTick + e0, b: s.startTick + Math.min(e1, firstLen), eOff: -s.startTick, first: e0 === 0 });
    if (!s.loop || e1 <= firstLen) return out;
    const len = s.loop.end - s.loop.start;
    let k = Math.max(0, Math.floor((Math.max(e0, firstLen) - firstLen) / len));
    for (;;) {
      const iterStart = firstLen + k * len;
      if (iterStart >= e1) break;
      const lo = Math.max(e0, iterStart);
      const hi = Math.min(e1, iterStart + len);
      if (hi > lo) out.push({ a: s.loop.start + (lo - iterStart), b: s.loop.start + (hi - iterStart), eOff: iterStart - s.loop.start, first: lo === iterStart });
      k++;
      if (out.length > 64) break;
    }
    return out;
  }

  private tick() {
    const s = this.s;
    const ctx = engine.ctx;
    if (!s || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    s.voices = s.voices.filter((x) => x.v.end >= now);
    const eNow = Math.max(0, secToTicks(now - s.t0, s.bpm));
    if (!s.loop && s.startTick + eNow >= s.length) {
      // the last bar is over: 'exact' fades out now; 'natural' lets the last sounds ring (≤ 6 s)
      const endTime = s.t0 + ticksToSec(s.length - s.startTick, s.bpm);
      if (s.plan.tail === 'exact' && !s.ending) { s.ending = true; s.bus.gain.setTargetAtTime(0, now, 0.012); }
      const ringing = s.voices.some((x) => x.v.end > now + 0.03) || s.drumState.live.some((d) => d.end > now + 0.03);
      const done = s.plan.tail === 'exact' ? now > endTime + 0.12 : !ringing || now > endTime + NATURAL_TAIL_CAP;
      if (done) {
        this.stopSession(false);
        this.endedAt = s.length;
        this.onTransport({ playing: false, mode: this.mode });
      }
      return;
    }
    const look = typeof document !== 'undefined' && document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD;
    const eTo = eNow + secToTicks(look, s.bpm);
    if (eTo <= s.schedEnd) return;
    for (const piece of this.pieces(s, s.schedEnd, eTo)) {
      const w = this.win(s, piece.eOff, piece.a);
      if (piece.first && piece.eOff !== -s.startTick) setAutoAt(w, piece.a, w.tickTime(piece.a));
      scheduleAuto(w, piece.a, piece.b);
      scheduleWindow(w, piece.a, piece.b);
    }
    s.schedEnd = eTo;
  }

  /**
   * The plan changed while playing (an edit, mute/solo, a candidate swap): keep what is
   * sounding if it still exists, re-schedule everything ahead of now. Tempo or length
   * changes restart at the current position.
   */
  refresh() {
    const s = this.s;
    const ctx = engine.ctx;
    const g = engine.graph;
    if (!s || !ctx || !g) return;
    const plan = this.getPlan();
    if (plan.tempoBpm !== s.bpm || plan.lengthTicks !== s.length) {
      const at = this.position();
      const loop = s.loop && s.loop.end <= plan.lengthTicks ? s.loop : null;
      this.play(this.getPlan, Math.min(at, plan.lengthTicks - 1), loop, this.mode);
      return;
    }
    const now = ctx.currentTime;
    const keys = new Set(plan.notes.map((n) => n.key));
    s.voices = s.voices.filter((x) => {
      if (x.v.start > now + 0.005 || !keys.has(x.key)) { x.v.kill(now); return false; }
      return true;
    });
    for (const d of s.drumState.live) if (d.start > now + 0.005) d.stop(now);
    s.drumState.live = s.drumState.live.filter((d) => d.start <= now + 0.005);
    for (const l of plan.lanes) {
      let ch = s.chains.get(l.id);
      if (!ch) { ch = makeChain(g, s.bus, l, true); s.chains.set(l.id, ch); }
      const target = l.audible ? l.gain : 0;
      for (const p of [ch.in.gain, ch.sendIn.gain]) { p.cancelScheduledValues(now); p.setTargetAtTime(target, now, 0.015); }
      if (ch.pan) ch.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, l.pan)), now, 0.02);
    }
    s.plan = plan;
    const eNow = Math.max(0, secToTicks(now - s.t0, s.bpm));
    const pos = this.mapElapsed(s, eNow);
    setAutoAt(this.win(s, 0, pos), pos, now);
    s.schedEnd = eNow;
    this.tick();
  }

  /** Mute / solo / volume only: no re-scheduling needed. */
  updateLanes(plan: RenderPlan) {
    const s = this.s;
    const ctx = engine.ctx;
    if (!s || !ctx) return;
    const now = ctx.currentTime;
    for (const l of plan.lanes) {
      const ch = s.chains.get(l.id);
      if (!ch) continue;
      const target = l.audible ? l.gain : 0;
      for (const p of [ch.in.gain, ch.sendIn.gain]) { p.cancelScheduledValues(now); p.setTargetAtTime(target, now, 0.015); }
      if (ch.pan) ch.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, l.pan)), now, 0.02);
    }
    s.plan = { ...s.plan, lanes: plan.lanes };
  }

  /** Jump while playing (seek). */
  seek(tick: number) {
    if (!this.s) return;
    const s = this.s;
    this.play(this.getPlan, tick, s.loop, this.mode);
  }

  setLoop(loop: { start: number; end: number } | null) {
    if (!this.s) return;
    this.play(this.getPlan, this.position(), loop, this.mode);
  }
}

export const player = new CollagePlayer();
if (typeof window !== 'undefined') (window as unknown as { __player: CollagePlayer }).__player = player;

// ── offline ─────────────────────────────────────────────────────────────

export const EXPORT_RATE = 44100;
export const NATURAL_TAIL_CAP = 6;

export function planSeconds(plan: RenderPlan, portable = false): number {
  const len = ticksToSec(plan.lengthTicks, plan.tempoBpm);
  if (plan.tail === 'exact') return len;
  let last = len;
  for (const n of plan.notes) last = Math.max(last, ticksToSec(n.start + n.dur, plan.tempoBpm) + releaseOf(n.patch, portable));
  if (plan.drums.length) last = Math.max(last, len + 1.2);
  return Math.min(last + 0.05, len + NATURAL_TAIL_CAP);
}

export interface OfflineOpts {
  sampleRate?: number;
  portable?: boolean;
  onProgress?: (f: number) => void;
  /** Max seconds allowed (resource limit). */
  maxSeconds?: number;
  /** Render exactly this long (stems share the full mix's length). */
  seconds?: number;
}

export const MAX_RENDER_SECONDS = 12 * 60;

/** Render a plan to audio with the same scheduling code as live playback. */
export async function renderPlan(plan: RenderPlan, opts: OfflineOpts = {}): Promise<AudioBuffer> {
  const sr = opts.sampleRate ?? EXPORT_RATE;
  const sec = opts.seconds ?? planSeconds(plan, !!opts.portable);
  const limit = opts.maxSeconds ?? MAX_RENDER_SECONDS;
  if (sec > limit) throw new Error(`作品太長（${Math.round(sec)} 秒），一次最多輸出 ${limit >= 60 ? `${Math.round(limit / 60)} 分鐘` : `${limit} 秒`}`);
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(sec * sr)), sr);
  const g = createGraph(ctx, plan.master);
  const out = ctx.createGain();
  out.connect(g.input);
  if (plan.tail === 'exact') {
    // a 40 ms fade so the exact ending does not click
    const end = ticksToSec(plan.lengthTicks, plan.tempoBpm);
    out.gain.setValueAtTime(1, Math.max(0, end - 0.04));
    out.gain.linearRampToValueAtTime(0, end);
  }
  const chains = new Map<string, LaneChain>();
  for (const l of plan.lanes) chains.set(l.id, makeChain(g, out, l, false));
  const w: WindowCtx = { g, plan, chains, portable: !!opts.portable, drumState: newDrumState(), tickTime: (t) => ticksToSec(t, plan.tempoBpm), holdLimit: plan.lengthTicks };
  for (const l of plan.lanes) {
    const ch = chains.get(l.id)!;
    ch.auto.gain.setValueAtTime(autoAt(l.auto, 0), 0);
    ch.sendAuto.gain.setValueAtTime(autoAt(l.auto, 0), 0);
  }
  scheduleAuto(w, 0, plan.lengthTicks);
  // schedule progressively, a few seconds ahead at each suspension: the graph then only ever holds the
  // voices that are sounding or about to (finished ones disconnect themselves), so a long piece renders
  // in time proportional to its length instead of growing with every note scheduled up front
  const STEP = 4;
  let upTo = Math.min(plan.lengthTicks, Math.ceil(secToTicks(STEP * 2, plan.tempoBpm)));
  scheduleWindow(w, 0, upTo);
  const steps = Math.floor((sec - 0.05) / STEP);
  for (let i = 1; i <= steps; i++) {
    const t = i * STEP;
    ctx.suspend(t).then(() => {
      const nb = Math.min(plan.lengthTicks, Math.ceil(secToTicks(t + STEP * 2, plan.tempoBpm)));
      if (nb > upTo) { scheduleWindow(w, upTo, nb); upTo = nb; }
      opts.onProgress?.(Math.min(0.99, t / sec));
      void ctx.resume();
    }).catch(() => undefined);
  }
  const buf = await ctx.startRendering();
  opts.onProgress?.(1);
  return buf;
}
