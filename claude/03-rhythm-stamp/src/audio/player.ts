/**
 * The rhythm transport: ONE clock (the shared AudioContext) for pattern, accompaniment,
 * metronome and count-in, scheduled with a short lookahead (never by UI frames or timer moments).
 * Live pads play through the same per-voice mixer, so a pad and the pattern sound alike.
 *
 * Mixer:  voice gains ─┐
 *                      ├→ drums bus ─┐
 *         orig drums ──┘             ├→ core graph input (master, room, safety limiter)
 *         music voices → music bus ──┤
 *         metronome   → metro bus ───┘   (never exported)
 *
 * Elapsed time `e` (ticks since t0) includes the count-in (`pre` ticks); cycle position is
 * (e − pre) folded into the cycle. A drum-source switch takes effect at the next bar line.
 */
import { engine } from '@core/audio/engine';
import { newDrumState, playClick, playDrum, type DrumState } from '@core/audio/drums';
import type { Voice } from '@core/audio/voice';
import type { MetronomeSound } from '@core/domain/grooves';
import { secToTicks, ticksToSec } from '@core/domain/music';
import { BAR, BEAT, type PadVoice } from '../model/types';
import { audibleVoices } from '../model/kits';
import { scheduleCycle, withSend, type DrumSource, type PlanHit, type RhythmPlan } from './plan';

export type Listen = 'both' | 'drums' | 'music';

const LOOKAHEAD = 0.12;
const HIDDEN_LOOKAHEAD = 1.2;
const MAX_VOICES = 64;

interface Seg { from: number; src: DrumSource | null; orig: boolean }

interface Sess {
  t0: number;
  bpm: number;
  pre: number;
  startPos: number;
  plan: RhythmPlan;
  segs: Seg[];
  schedEnd: number;
  drumState: DrumState;
  voices: Voice[];
  clickTill: number;
  scheduledHits: Array<{ id: string; when: number; voiceId: string }>;
}

export interface Now { e: number; cycle: number; cycleIdx: number; inCountIn: boolean; pre: number }

class RhythmPlayer {
  private s: Sess | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private getPlan: () => RhythmPlan = () => { throw new Error('no plan'); };
  private voiceGains = new Map<string, GainNode>();
  /** Per-voice reverb sends: the room follows the voice's level, mute and solo. */
  private voiceSends = new Map<string, GainNode>();
  private drumsRoom: GainNode | null = null;
  private origRoom: GainNode | null = null;
  private musicRoom: GainNode | null = null;
  private drumsBus: GainNode | null = null;
  private origBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private metroBus: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private liveState: DrumState = newDrumState();
  private voicesCfg: PadVoice[] = [];
  metronome: MetronomeSound | 'off' = 'wood';
  /** While recording: the pattern length; a bell marks the start of every pass (also with the metronome off). */
  recCueEvery = 0;
  listen: Listen = 'both';
  musicGain = 0.8;
  origGain = 0.55;
  /** Set while the switch to another source is pending (cycle tick where it lands). */
  switchAt: number | null = null;
  onTransport: (playing: boolean) => void = () => {};
  /** Every scheduled hit (tests / visuals). */
  onHit: ((h: PlanHit, when: number) => void) | null = null;
  /** Called on each scheduler tick (recording passes, visuals). */
  onTick: (() => void) | null = null;

  async ensure(): Promise<boolean> {
    const ok = await engine.ensure();
    if (ok) this.buildMixer();
    return ok;
  }
  get ready(): boolean { return engine.running; }
  get playing(): boolean { return !!this.s; }
  get ctx(): AudioContext | null { return engine.ctx; }

  private buildMixer() {
    const ctx = engine.ctx, g = engine.graph;
    if (!ctx || !g || this.drumsBus) return;
    this.drumsBus = ctx.createGain();
    this.origBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.metroBus = ctx.createGain();
    this.metroBus.gain.value = 0.55;
    this.drumsBus.connect(g.input);
    this.origBus.connect(g.input);
    this.musicBus.connect(g.input);
    this.metroBus.connect(g.input);
    this.drumsRoom = ctx.createGain();
    this.origRoom = ctx.createGain();
    this.musicRoom = ctx.createGain();
    this.drumsRoom.connect(g.reverbIn);
    this.origRoom.connect(g.reverbIn);
    this.musicRoom.connect(g.reverbIn);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    g.master.connect(this.analyser);
    this.applyListen();
    this.setVoices(this.voicesCfg);
  }

  /** Per-voice level, mute and solo (immediate, no re-scheduling). */
  setVoices(voices: PadVoice[]) {
    this.voicesCfg = voices;
    const ctx = engine.ctx;
    if (!ctx || !this.drumsBus) return;
    const aud = audibleVoices(voices);
    for (const v of voices) {
      let n = this.voiceGains.get(v.id);
      if (!n) { n = ctx.createGain(); n.connect(this.drumsBus); this.voiceGains.set(v.id, n); n.gain.value = 0; }
      n.gain.setTargetAtTime(aud.has(v.id) ? v.gain : 0, ctx.currentTime, 0.01);
      const r = this.voiceSend(v.id);
      r.gain.setTargetAtTime(aud.has(v.id) ? v.gain : 0, ctx.currentTime, 0.01);
    }
  }

  private voiceSend = (id: string): GainNode => {
    let n = this.voiceSends.get(id);
    if (!n) {
      n = engine.ctx!.createGain();
      n.gain.value = this.voicesCfg.length && !this.voicesCfg.some((v) => v.id === id) ? 0 : 0.8;
      n.connect(this.drumsRoom!);
      this.voiceSends.set(id, n);
    }
    return n;
  };

  private voiceDest = (id: string): AudioNode => {
    let n = this.voiceGains.get(id);
    if (!n && engine.ctx && this.drumsBus) {
      n = engine.ctx.createGain();
      n.gain.value = 0.8;
      n.connect(this.drumsBus);
      this.voiceGains.set(id, n);
    }
    return n ?? this.drumsBus!;
  };

  setListen(l: Listen) { this.listen = l; this.applyListen(); }
  setMusicGain(v: number) { this.musicGain = v; this.applyListen(); }
  setOrigGain(v: number) { this.origGain = v; this.applyListen(); }
  setMaster(v: number) { engine.setMaster(v); }

  private applyListen() {
    const ctx = engine.ctx;
    if (!ctx || !this.drumsBus) return;
    const t = ctx.currentTime;
    this.drumsBus.gain.setTargetAtTime(this.listen === 'music' ? 0 : 1, t, 0.012);
    this.origBus!.gain.setTargetAtTime(this.listen === 'music' ? 0 : this.origGain, t, 0.012);
    this.musicBus!.gain.setTargetAtTime(this.listen === 'drums' ? 0 : this.musicGain, t, 0.012);
    this.drumsRoom!.gain.setTargetAtTime(this.listen === 'music' ? 0 : 1, t, 0.012);
    this.origRoom!.gain.setTargetAtTime(this.listen === 'music' ? 0 : this.origGain, t, 0.012);
    this.musicRoom!.gain.setTargetAtTime(this.listen === 'drums' ? 0 : this.musicGain, t, 0.012);
  }

  /** Peak of the master signal since the last call (1 = full scale; above means the limiter works). */
  peak(): number {
    const a = this.analyser;
    if (!a) return 0;
    const buf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(buf);
    let m = 0;
    for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
    return m;
  }

  /** Start: from cycle position `from`, with an optional one-bar count-in. */
  play(getPlan: () => RhythmPlan, from = 0, countIn = false, drums: DrumSource | null = null, orig = false) {
    const ctx = engine.ctx, g = engine.graph;
    if (!ctx || !g || ctx.state !== 'running') return;
    this.buildMixer();
    engine.stop();
    engine.stopPreviews();
    this.kill(true, false); // a restart is not a stop: recording and listeners carry on
    this.getPlan = getPlan;
    const plan = getPlan();
    g.wet.gain.cancelScheduledValues(ctx.currentTime);
    g.wet.gain.setTargetAtTime(0.85, ctx.currentTime, 0.01);
    const startPos = Math.max(0, Math.min(Math.round(from), plan.cycle - 1));
    const pre = countIn ? BAR : 0;
    this.s = { t0: ctx.currentTime + 0.06, bpm: plan.bpm, pre, startPos, plan, segs: [{ from: 0, src: drums ?? plan.drums, orig }], schedEnd: 0, drumState: newDrumState(), voices: [], clickTill: 0, scheduledHits: [] };
    this.switchAt = null;
    this.tick();
    this.timer = setInterval(() => this.tick(), 25);
    this.onTransport(true);
  }

  stop() { this.kill(false); }

  private kill(quiet: boolean, notify = true) {
    const s = this.s;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.s = null;
    this.switchAt = null;
    const ctx = engine.ctx;
    if (!s || !ctx) return;
    const t = ctx.currentTime;
    // cancel everything scheduled ahead and fade what rings: stopping leaves no sound behind
    for (const d of s.drumState.live) d.stop(t);
    for (const v of s.voices) v.kill(t + 0.02);
    if (!quiet && engine.graph) { engine.graph.wet.gain.cancelScheduledValues(t); engine.graph.wet.gain.setTargetAtTime(0, t, 0.05); }
    if (notify) this.onTransport(false);
  }

  /** Stop everything, pads too (global 停止). */
  panic() {
    this.stop();
    const ctx = engine.ctx;
    if (ctx) for (const d of this.liveState.live) d.stop(ctx.currentTime);
    this.liveState = newDrumState();
  }

  /** The plan changed (an edit, a new voice): re-read it from what is not yet scheduled. */
  refresh(drums?: DrumSource | null) {
    const s = this.s;
    if (!s) return;
    const plan = this.getPlan();
    if (plan.bpm !== s.bpm || plan.cycle !== s.plan.cycle) {
      const now = this.now();
      const seg = s.segs[s.segs.length - 1];
      this.play(this.getPlan, now ? Math.max(0, now.cycle) : 0, false, drums !== undefined ? drums : seg.src, seg.orig);
      return;
    }
    s.plan = plan;
    if (drums !== undefined) {
      const last = s.segs[s.segs.length - 1];
      s.segs = [...s.segs.filter((x) => x.from < s.schedEnd), { from: s.schedEnd, src: drums, orig: last.orig }];
    }
  }

  /**
   * Hear another drum source (A/B, a candidate, the accompaniment's own drums). Stopped: nothing
   * to do (the next play uses it). Playing: it lands at the next bar line; returns that cycle tick.
   */
  switchTo(src: DrumSource | null, orig = false, immediate = false): number | null {
    const s = this.s;
    if (!s) return null;
    const e0 = s.schedEnd;
    let from = e0;
    if (!immediate) {
      const pos = this.cycleOf(s, e0);
      const nextBar = Math.ceil((pos + 1e-6) / BAR) * BAR;
      from = e0 + (Math.min(nextBar, s.plan.cycle) - pos);
    }
    s.segs = [...s.segs.filter((x) => x.from < from), { from, src, orig }];
    this.switchAt = immediate ? null : this.cycleOf(s, from) % s.plan.cycle;
    return this.switchAt;
  }

  private cycleOf(s: Sess, e: number): number {
    const lin = s.startPos + e - s.pre;
    return lin < 0 ? lin : lin % s.plan.cycle;
  }

  now(): Now | null {
    const s = this.s, ctx = engine.ctx;
    if (!s || !ctx) return null;
    const e = secToTicks(ctx.currentTime - s.t0, s.bpm);
    const lin = s.startPos + e - s.pre;
    return { e, cycle: lin < 0 ? lin : lin % s.plan.cycle, cycleIdx: lin < 0 ? -1 : Math.floor(lin / s.plan.cycle), inCountIn: lin < 0, pre: s.pre };
  }

  /** Cycle position now (−count-in during the count-in). */
  position(): number { return this.now()?.cycle ?? 0; }
  get cycle(): number { return this.s?.plan.cycle ?? 0; }
  get bpm(): number { return this.s?.bpm ?? 0; }

  /** Audio time of an elapsed tick (tests: phase checks). */
  timeOf(e: number): number { return this.s ? this.s.t0 + ticksToSec(e, this.s.bpm) : 0; }

  private tick() {
    const s = this.s, ctx = engine.ctx, g = engine.graph;
    if (!s || !ctx || !g || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    s.voices = s.voices.filter((v) => v.end >= now);
    const eNow = Math.max(0, secToTicks(now - s.t0, s.bpm));
    const look = typeof document !== 'undefined' && document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD;
    const eTo = eNow + secToTicks(look, s.bpm);
    if (eTo > s.schedEnd) {
      this.scheduleElapsed(s, s.schedEnd, eTo);
      s.schedEnd = eTo;
      if (s.segs.length > 1) {
        // segments fully in the past collapse into the current one
        const cur = s.segs.filter((x) => x.from <= eNow).pop();
        if (cur) s.segs = s.segs.filter((x) => x.from >= cur.from);
        if (this.switchAt !== null && s.segs.length === 1) this.switchAt = null;
      }
    }
    this.onTick?.();
  }

  /** Elapsed [e0, e1) → count-in clicks, then cycle pieces per drum segment. */
  private scheduleElapsed(s: Sess, e0: number, e1: number) {
    const g = engine.graph!;
    const when = (e: number) => s.t0 + ticksToSec(e, s.bpm);
    // metronome (and count-in), on every beat of elapsed time aligned to the cycle's beats
    if (this.metronome !== 'off' || s.pre > 0) {
      const first = Math.ceil((s.startPos + e0 - s.pre) / BEAT - 1e-9);
      for (let k = first; ; k++) {
        const e = k * BEAT - s.startPos + s.pre;
        if (e >= e1) break;
        if (e < e0) continue;
        const inPre = e < s.pre;
        if (!inPre && this.metronome === 'off') continue;
        const pos = k * BEAT;
        const accent = ((pos % s.plan.cycle) + s.plan.cycle) % BAR === 0;
        playClick(g, this.metronome === 'off' ? 'wood' : this.metronome, when(e), accent, this.metroBus!);
      }
    }
    if (this.recCueEvery > 0) {
      // pass starts in linear transport ticks: each cycle holds whole pattern repetitions from its start
      const P = this.recCueEvery, C = s.plan.cycle;
      const l0 = s.startPos + e0 - s.pre, l1 = s.startPos + e1 - s.pre;
      for (let c = Math.max(0, Math.floor(l0 / C)); c * C < l1; c++) {
        for (let r = 0; r * P < C; r++) {
          const l = c * C + r * P;
          if (l >= l0 && l < l1) passBell(g, when(l - s.startPos + s.pre), this.metroBus!);
        }
      }
    }
    for (let i = 0; i < s.segs.length; i++) {
      const seg = s.segs[i];
      const a = Math.max(e0, seg.from);
      const b = Math.min(e1, i + 1 < s.segs.length ? s.segs[i + 1].from : Infinity);
      if (b <= a) continue;
      this.schedulePiece(s, a, b, seg);
    }
  }

  private schedulePiece(s: Sess, e0: number, e1: number, seg: Seg) {
    const g = engine.graph!, ctx = engine.ctx!;
    const plan = s.plan;
    const C = plan.cycle;
    // elapsed → linear position (startPos + e − pre); only positions ≥ 0 make music
    let lo = s.startPos + e0 - s.pre;
    const hi = s.startPos + e1 - s.pre;
    if (hi <= 0) return;
    lo = Math.max(0, lo);
    for (let k = Math.floor(lo / C); k * C < hi; k++) {
      const a = Math.max(lo, k * C) - k * C;
      const b = Math.min(hi, (k + 1) * C) - k * C;
      if (b <= a) continue;
      const base = k * C;
      const when = (pos: number) => s.t0 + ticksToSec(base + pos - s.startPos + s.pre, s.bpm);
      scheduleCycle(plan, {
        g, voiceDest: this.voiceDest, voiceSend: this.voiceSend, origDest: this.origBus!, origSend: this.origRoom!, musicDest: this.musicBus!, musicSend: this.musicRoom!,
        drumState: s.drumState, portable: false,
        onVoice: (v) => { while (s.voices.length >= MAX_VOICES) s.voices.shift()?.kill(ctx.currentTime); s.voices.push(v); },
        onHit: (h, t) => { s.scheduledHits.push({ id: h.id, when: t, voiceId: h.voiceId }); if (s.scheduledHits.length > 256) s.scheduledHits.splice(0, 128); this.onHit?.(h, t); },
      }, a, b, when, ctx.currentTime, seg.src, seg.orig, C);
    }
  }

  /** Recently scheduled hits (visual: which pads/marks light up now). */
  recentHits(windowSec = 0.12): Array<{ id: string; voiceId: string; age: number }> {
    const s = this.s, ctx = engine.ctx;
    if (!s || !ctx) return [];
    const now = ctx.currentTime;
    return s.scheduledHits.filter((h) => h.when <= now && now - h.when < windowSec).map((h) => ({ id: h.id, voiceId: h.voiceId, age: now - h.when }));
  }

  /** A pad, now (live), through the same voice mixer. */
  /** Live pad hits that reached the engine (checks: one press = one hit). */
  padHits = 0;
  hitPad(v: PadVoice, vel: number) {
    const ctx = engine.ctx, g = engine.graph;
    if (!ctx || !g) return;
    this.padHits++;
    this.buildMixer();
    if (v.role === 'closed-hat' && this.liveState.openHat && this.liveState.openHat.until > ctx.currentTime) {
      this.liveState.openHat.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
      this.liveState.openHat = null;
    }
    // bring the room back if a Stop ducked it
    if (!this.s) { g.wet.gain.cancelScheduledValues(ctx.currentTime); g.wet.gain.setTargetAtTime(0.85, ctx.currentTime, 0.01); }
    playDrum(withSend(g, this.voiceSend(v.id)), v.sound, ctx.currentTime + 0.002, vel, this.voiceDest(v.id), this.liveState);
  }

  /** A one-off audition of a sound (picker), at the voice's level. */
  audition(v: PadVoice, sound = v.sound, vel = 0.8) { this.hitPad({ ...v, sound }, vel); }
}

export const player = new RhythmPlayer();
if (typeof window !== 'undefined') (window as unknown as { __rplayer: RhythmPlayer }).__rplayer = player;
export type { RhythmPlayer };

/** A short two-note bell: "a new pass starts here" while recording (distinct from every metronome sound). */
function passBell(g: { ctx: BaseAudioContext }, when: number, dest: AudioNode) {
  const ctx = g.ctx, t = Math.max(when, ctx.currentTime);
  for (const [f, peak, d] of [[1568, 0.32, 0.32], [2349, 0.16, 0.22], [3136, 0.06, 0.12]] as const) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(peak, t + 0.003);
    e.gain.exponentialRampToValueAtTime(1e-4, t + d); e.gain.linearRampToValueAtTime(0, t + d + 0.01);
    o.connect(e).connect(dest); o.start(t); o.stop(t + d + 0.03);
    o.onended = () => { try { e.disconnect(); } catch { /* */ } };
  }
}
