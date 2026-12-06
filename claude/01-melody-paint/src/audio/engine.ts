/**
 * Live audio engine: one AudioContext, a lookahead scheduler on the audio clock,
 * an independent preview voice pool, and a metronome that never reaches export.
 *
 * Edit-while-playing strategy: the scheduler reads the latest project snapshot
 * on every tick and only commits notes ~0.12 s ahead, so edits are heard
 * within that window. A sounding note that was deleted or changed fades in 15 ms.
 */
import { expandGroove, expandSettings, grooveById, hitsInRange, type GrooveSettings, type Hit, type MetronomeSound, DEFAULT_GROOVE } from '../domain/grooves';
import { ticksToSec, secToTicks } from '../domain/music';
import { newDrumState, playClick, playDrum, type DrumState } from './drums';
import { adaptHit, melodyBusyness } from '../domain/adaptive';
import { EXT, type Note, type Patch, type Project, type Track, type TrackExt } from '../domain/types';
import { scheduleNote } from './render';
import { isAudible } from './schedule';
import { buildVoice, createGraph, type Graph, type Voice } from './voice';

export type EngineStatus = 'off' | 'running' | 'suspended' | 'error';

interface Session {
  t0: number; // ctx time where elapsed = 0
  startTick: number;
  bpm: number;
  loop: { start: number; end: number } | null;
  lengthTicks: number;
  schedEnd: number; // elapsed ticks scheduled so far
  bus: GainNode;
  voices: Array<{ v: Voice; note: Note; key: string }>;
  metro: GainNode;
  drums: GainNode;
  /** Melody reverb sends: muted together with the melody in 「只聽鼓點」. */
  sends: GainNode;
  drumState: DrumState;
  /** Groove segments in elapsed ticks; a style change starts a new segment at a bar line. */
  grooves: Array<{ from: number; exp: { lengthTicks: number; hits: Hit[] } | null }>;
}

export type ListenMode = 'all' | 'groove' | 'melody';

const LOOKAHEAD = 0.12;
const HIDDEN_LOOKAHEAD = 1.4;
const MAX_VOICES = 48;

export interface TransportListener { (state: { playing: boolean }): void }

export class AudioEngine {
  ctx: AudioContext | null = null;
  graph: Graph | null = null;
  status: EngineStatus = 'off';
  portable = false;
  metronome = false;
  metronomeVolume = 0.5;
  metronomeSound: MetronomeSound = 'click';
  grooveOn = false;
  groove: GrooveSettings = { ...DEFAULT_GROOVE };
  grooveVolume = 0.55;
  listen: ListenMode = 'all';
  /** Clip tick where a pending groove change takes effect (for the UI), or null. */
  grooveSwitchAt: number | null = null;
  private masterValue = 0.7;
  private muted = false;
  private session: Session | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private getProject: () => Project = () => { throw new Error('no project'); };
  private previewBus: GainNode | null = null;
  private oneShots: Voice[] = [];
  onStatus: (s: EngineStatus) => void = () => {};
  onTransport: TransportListener = () => {};

  /** Must be called from a user gesture the first time. */
  async ensure(): Promise<boolean> {
    try {
      if (!this.ctx) {
        const Ctor: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new Ctor({ latencyHint: 'interactive' });
        this.graph = createGraph(this.ctx, this.muted ? 0 : this.masterValue);
        this.previewBus = this.ctx.createGain();
        this.previewBus.gain.value = 0.9;
        this.previewBus.connect(this.graph.input);
        this.ctx.onstatechange = () => this.syncStatus();
      }
      if (this.ctx.state !== 'running') await this.ctx.resume();
      this.syncStatus();
      return this.ctx.state === 'running';
    } catch (e) {
      console.warn('audio start failed', e);
      this.status = 'error';
      this.onStatus(this.status);
      return false;
    }
  }

  private syncStatus() {
    const st = this.ctx?.state;
    const next: EngineStatus = st === 'running' ? 'running' : st === 'closed' ? 'error' : this.ctx ? 'suspended' : 'off';
    if (next !== this.status) {
      this.status = next;
      if (next !== 'running' && this.session) this.pause();
      this.onStatus(next);
    }
  }

  get running(): boolean { return this.ctx?.state === 'running'; }

  setMaster(v: number) {
    this.masterValue = v;
    this.applyMaster();
  }
  setMuted(m: boolean) {
    this.muted = m;
    this.applyMaster();
  }
  private applyMaster() {
    if (!this.ctx || !this.graph) return;
    const t = this.ctx.currentTime;
    this.graph.master.gain.cancelScheduledValues(t);
    this.graph.master.gain.setTargetAtTime(this.muted ? 0 : this.masterValue, t, 0.02);
  }

  // ── transport ──────────────────────────────────────────────────────────

  get playing(): boolean { return !!this.session; }

  play(fromTick: number, getProject: () => Project, loop: { start: number; end: number } | null) {
    if (!this.ctx || !this.graph || this.ctx.state !== 'running') return;
    this.stopSession(true);
    this.getProject = getProject;
    const p = getProject();
    const bus = this.ctx.createGain();
    bus.connect(this.graph.input);
    const metro = this.ctx.createGain();
    metro.gain.value = this.metronomeVolume * 0.5;
    metro.connect(this.graph.master);
    const drums = this.ctx.createGain();
    drums.connect(this.graph.input);
    this.wetOn();
    bus.gain.value = this.listen === 'groove' ? 0 : 1;
    const sends = this.ctx.createGain();
    sends.gain.value = bus.gain.value;
    sends.connect(this.graph.reverbIn);
    drums.gain.value = this.listen === 'melody' ? 0 : this.grooveVolume;
    const start = loop && (fromTick < loop.start || fromTick >= loop.end) ? loop.start : Math.min(fromTick, p.lengthTicks - 1);
    this.session = {
      t0: this.ctx.currentTime + 0.05,
      startTick: start,
      bpm: p.tempoBpm,
      loop,
      lengthTicks: p.lengthTicks,
      schedEnd: 0,
      bus,
      voices: [],
      metro,
      drums,
      sends,
      drumState: newDrumState(),
      grooves: [{ from: 0, exp: this.grooveOn ? this.expandCurrent() : null }],
    };
    this.grooveSwitchAt = null;
    this.tick();
    this.timer = setInterval(() => this.tick(), 25);
    this.onTransport({ playing: true });
  }

  /** Change loop region or restart mapping without stopping sound already playing. */
  setLoop(loop: { start: number; end: number } | null) {
    const s = this.session;
    if (!s) return;
    const at = this.position();
    s.loop = loop;
    this.reanchor(loop && (at < loop.start || at >= loop.end) ? loop.start : at);
  }

  pause(): number {
    const pos = this.position();
    this.stopSession(false);
    return pos;
  }

  stop() {
    this.stopSession(false);
  }

  private stopSession(immediate: boolean) {
    const s = this.session;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (!s || !this.ctx) { this.session = null; return; }
    const t = this.ctx.currentTime;
    s.bus.gain.cancelScheduledValues(t);
    s.bus.gain.setValueAtTime(s.bus.gain.value, t);
    s.bus.gain.linearRampToValueAtTime(0, t + (immediate ? 0.01 : 0.025));
    s.metro.gain.setValueAtTime(0, t + 0.01);
    s.drums.gain.cancelScheduledValues(t);
    s.drums.gain.setValueAtTime(s.drums.gain.value, t);
    s.drums.gain.linearRampToValueAtTime(0, t + 0.02);
    for (const d of s.drumState.live) d.stop(t + 0.01);
    for (const { v } of s.voices) v.kill(t + 0.02);
    // Stop means quiet: duck the room tail too (restored on the next Play)
    if (!immediate) { this.graph!.wet.gain.cancelScheduledValues(t); this.graph!.wet.gain.setTargetAtTime(0, t, 0.03); }
    const bus = s.bus;
    const metro = s.metro;
    const drums = s.drums;
    const sends = s.sends;
    this.grooveSwitchAt = null;
    setTimeout(() => { try { bus.disconnect(); metro.disconnect(); drums.disconnect(); sends.disconnect(); } catch { /* */ } }, 200);
    this.session = null;
    this.onTransport({ playing: false });
  }

  /** Current clip tick from the audio clock. */
  position(): number {
    const s = this.session;
    if (!s || !this.ctx) return 0;
    const e = Math.max(0, secToTicks(this.ctx.currentTime - s.t0, s.bpm));
    return this.mapElapsed(s, e);
  }

  private mapElapsed(s: Session, e: number): number {
    const lin = s.startTick + e;
    const end = s.loop ? s.loop.end : s.lengthTicks;
    if (lin < end) return lin;
    if (!s.loop) return s.lengthTicks;
    const len = s.loop.end - s.loop.start;
    return s.loop.start + ((lin - s.loop.end) % len);
  }

  /** Pieces of clip time covered by elapsed range [e0, e1). */
  private pieces(s: Session, e0: number, e1: number): Array<{ a: number; b: number; eOff: number; iter: number }> {
    const out: Array<{ a: number; b: number; eOff: number; iter: number }> = [];
    const end = s.loop ? s.loop.end : s.lengthTicks;
    const firstLen = end - s.startTick;
    // first pass
    if (e0 < firstLen) {
      out.push({ a: s.startTick + e0, b: s.startTick + Math.min(e1, firstLen), eOff: e0 - (s.startTick + e0), iter: 0 });
    }
    if (!s.loop || e1 <= firstLen) return out;
    const len = s.loop.end - s.loop.start;
    let k = Math.max(0, Math.floor((Math.max(e0, firstLen) - firstLen) / len));
    for (;;) {
      const iterStart = firstLen + k * len; // elapsed at loop.start of iteration k+1
      if (iterStart >= e1) break;
      const lo = Math.max(e0, iterStart);
      const hi = Math.min(e1, iterStart + len);
      if (hi > lo) out.push({ a: s.loop.start + (lo - iterStart), b: s.loop.start + (hi - iterStart), eOff: iterStart - s.loop.start, iter: k + 1 });
      k++;
      if (out.length > 64) break;
    }
    return out;
  }

  private reanchor(atTick: number) {
    const s = this.session;
    if (!s || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const x of s.voices) if (x.v.start > now + 0.005) x.v.kill(now);
    s.voices = s.voices.filter((x) => x.v.start <= now + 0.005);
    for (const d of s.drumState.live) if (d.start > now + 0.005) d.stop(now);
    s.drumState.live = s.drumState.live.filter((d) => d.start <= now + 0.005);
    // the newest groove segment carries on from the new anchor
    s.grooves = [{ from: 0, exp: s.grooves[s.grooves.length - 1].exp }];
    this.grooveSwitchAt = null;
    s.t0 = now + 0.02;
    s.startTick = atTick;
    s.schedEnd = 0;
  }

  private tick() {
    const s = this.session;
    const ctx = this.ctx;
    const g = this.graph;
    if (!s || !ctx || !g) return;
    if (ctx.state !== 'running') return;
    const p = this.getProject();
    if (p.tempoBpm !== s.bpm || p.lengthTicks !== s.lengthTicks) {
      const at = this.position();
      s.bpm = p.tempoBpm;
      s.lengthTicks = p.lengthTicks;
      if (s.loop && s.loop.end > p.lengthTicks) s.loop = { start: Math.min(s.loop.start, p.lengthTicks - 1), end: p.lengthTicks };
      this.reanchor(Math.min(at, p.lengthTicks - 1));
    }
    const now = ctx.currentTime;
    // drop voices that ended; kill sounding voices whose note was deleted or changed
    const live = new Map(p.notes.map((n) => [n.id, n]));
    s.voices = s.voices.filter((x) => {
      if (x.v.end < now) return false;
      if (live.get(x.note.id) !== x.note) { x.v.kill(now); return false; }
      return true;
    });
    const look = typeof document !== 'undefined' && document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD;
    const eNow = Math.max(0, secToTicks(now - s.t0, s.bpm));
    const eTo = eNow + secToTicks(look, s.bpm);
    if (!s.loop && s.startTick + eNow >= s.lengthTicks + secToTicks(0.05, s.bpm)) {
      // reached the end: stop after the tails had a moment
      if (s.voices.every((x) => x.v.end < now + 0.05)) { this.stopSession(false); return; }
    }
    if (eTo <= s.schedEnd) return;
    const tracks = new Map(p.tracks.map((t) => [t.id, t]));
    const patches = new Map(p.patches.map((x) => [x.id, x]));
    for (const piece of this.pieces(s, s.schedEnd, eTo)) {
      for (const n of p.notes) {
        if (n.startTick < piece.a || n.startTick >= piece.b || n.velocity <= 0) continue;
        const t = tracks.get(n.trackId);
        if (!t || !isAudible(p, t)) continue;
        const patch = patches.get(t.patchId);
        if (!patch) continue;
        const e = n.startTick + piece.eOff;
        const when = s.t0 + ticksToSec(e, s.bpm);
        if (when < now - 0.01) continue;
        const clipEnd = s.loop ? s.loop.end : p.lengthTicks;
        const holdTicks = Math.min(n.durationTicks, Math.max(1, clipEnd - n.startTick));
        this.capVoices(s, now);
        const v = scheduleNote(g, p, n, t, patch, when, ticksToSec(holdTicks, s.bpm), s.bus, this.portable, s.sends);
        s.voices.push({ v, note: n, key: `${piece.iter}:${n.id}` });
      }
      if (this.metronome) this.scheduleClicks(s, piece);
      this.scheduleDrums(s, piece);
    }
    s.schedEnd = eTo;
  }

  private capVoices(s: Session, now: number) {
    while (s.voices.length >= MAX_VOICES) {
      const old = s.voices.shift();
      old?.v.kill(now);
    }
  }

  private scheduleClicks(s: Session, piece: { a: number; b: number; eOff: number }) {
    const ctx = this.ctx!;
    const beat = 960;
    for (let k = Math.ceil(piece.a / beat) * beat; k < piece.b; k += beat) {
      const when = s.t0 + ticksToSec(k + piece.eOff, s.bpm);
      if (when < ctx.currentTime) continue;
      playClick(this.graph!, this.metronomeSound, when, k % 3840 === 0, s.metro);
    }
  }

  private busyMemo: { p: Project; busy: Uint8Array } | null = null;
  private busyness(): Uint8Array {
    const p = this.getProject();
    if (this.busyMemo?.p !== p) this.busyMemo = { p, busy: melodyBusyness(p) };
    return this.busyMemo.busy;
  }

  private scheduleDrums(s: Session, piece: { a: number; b: number; eOff: number }) {
    const ctx = this.ctx!;
    const busy = this.groove.adaptive ? this.busyness() : null;
    // each groove segment covers elapsed [from, nextFrom)
    for (let i = 0; i < s.grooves.length; i++) {
      const seg = s.grooves[i];
      if (!seg.exp) continue;
      const segEnd = i + 1 < s.grooves.length ? s.grooves[i + 1].from : Infinity;
      for (const h of hitsInRange(seg.exp, piece.a, piece.b)) {
        const e = h.at + piece.eOff;
        if (e < seg.from || e >= segEnd) continue;
        const when = s.t0 + ticksToSec(e, s.bpm);
        if (when < ctx.currentTime - 0.005) continue;
        const vel = busy ? adaptHit(h, h.at, busy) : h.vel;
        if (vel === null) continue;
        playDrum(this.graph!, h.voice, when, vel, s.drums, s.drumState);
      }
    }
  }

  private expandCurrent() {
    return expandSettings(this.groove) ?? expandGroove(grooveById('velvet')!, this.groove);
  }

  /**
   * Turn the groove on/off or change its style. While playing, a change starts
   * at the next bar line (or the loop start, whichever comes first); turning it
   * off is immediate. Returns the clip tick where it takes effect.
   */
  setGroove(on: boolean, settings?: Partial<GrooveSettings>): number | null {
    // a rhythm of your own only stays when it is passed again (a preset change elsewhere never keeps a stale one)
    if (settings) this.groove = { ...this.groove, rhythm: null, ...settings };
    this.grooveOn = on;
    const s = this.session;
    if (!s || !this.ctx) return null;
    const exp = on ? this.expandCurrent() : null;
    if (!on) {
      const t = this.ctx.currentTime;
      for (const d of s.drumState.live) if (d.end > t) d.stop(t);
      s.drumState.live = [];
      s.grooves.push({ from: s.schedEnd, exp: null });
      this.grooveSwitchAt = null;
      return null;
    }
    // next bar line after what is already scheduled
    const clipAt = this.mapElapsed(s, s.schedEnd);
    const loopEnd = s.loop ? s.loop.end : s.lengthTicks;
    const nextBar = Math.ceil(clipAt / 3840 - 1e-9) * 3840;
    const delta = Math.min(nextBar, loopEnd) - clipAt;
    const from = s.schedEnd + Math.max(0, delta);
    s.grooves = s.grooves.filter((g) => g.from < from);
    s.grooves.push({ from, exp });
    this.grooveSwitchAt = Math.min(nextBar, loopEnd) >= loopEnd && s.loop ? s.loop.start : Math.min(nextBar, loopEnd);
    return this.grooveSwitchAt;
  }

  setGrooveVolume(v: number) {
    this.grooveVolume = v;
    this.applyListen();
  }

  setListen(mode: ListenMode) {
    this.listen = mode;
    this.applyListen();
  }

  private applyListen() {
    const s = this.session;
    if (!s || !this.ctx) return;
    const t = this.ctx.currentTime;
    s.bus.gain.setTargetAtTime(this.listen === 'groove' ? 0 : 1, t, 0.015);
    s.sends.gain.setTargetAtTime(this.listen === 'groove' ? 0 : 1, t, 0.015);
    s.drums.gain.setTargetAtTime(this.listen === 'melody' ? 0 : this.grooveVolume, t, 0.015);
  }

  /** Visual metronome / beat display: beat index inside the bar and phase 0..1. */
  beat(): { index: number; phase: number } | null {
    if (!this.session) return null;
    const p = this.position();
    return { index: Math.floor((p % 3840) / 960), phase: (p % 960) / 960 };
  }

  setMetronome(on: boolean, volume = this.metronomeVolume, sound: MetronomeSound = this.metronomeSound) {
    this.metronome = on;
    this.metronomeVolume = volume;
    this.metronomeSound = sound;
    if (this.session && this.ctx) this.session.metro.gain.setTargetAtTime(volume * 0.5, this.ctx.currentTime, 0.02);
  }

  // ── preview / audition ─────────────────────────────────────────────────

  private previewLevel() { return this.session ? 0.45 : 0.9; }

  /** Bring the room back (it is ducked by Stop). */
  private wetOn() {
    if (!this.ctx || !this.graph) return;
    const g = this.graph.wet.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(0.85, this.ctx.currentTime, 0.01);
  }

  /** Continuous drag preview: one voice per gesture, re-pitched on the audio clock. */
  startPreview(patch: Patch, track: Track, pitch: number, velocity: number): Voice | null {
    if (!this.ctx || !this.graph || !this.previewBus || !this.running) return null;
    this.previewBus.gain.setTargetAtTime(this.previewLevel(), this.ctx.currentTime, 0.02);
    this.wetOn();
    const tone = (track.extensions?.[EXT] as TrackExt | undefined)?.tone;
    return buildVoice(this.graph, patch, { pitch, curve: [], on: this.ctx.currentTime + 0.005, hold: null, velocity, gain: track.gain, sustainFloor: 0.55, tone }, this.previewBus, this.portable);
  }

  /** Play a single note now (tap, timbre try). */
  playNote(patch: Patch, note: Pick<Note, 'pitch' | 'durationTicks' | 'velocity' | 'pitchCurve'>, gain: number, bpm: number, delaySec = 0, tone?: TrackExt['tone']): Voice | null {
    if (!this.ctx || !this.graph || !this.previewBus || !this.running) return null;
    this.previewBus.gain.setTargetAtTime(this.previewLevel(), this.ctx.currentTime, 0.02);
    this.wetOn();
    this.oneShots = this.oneShots.filter((v) => v.end > this.ctx!.currentTime);
    while (this.oneShots.length > 24) this.oneShots.shift()?.kill(this.ctx.currentTime);
    const v = buildVoice(this.graph, patch, {
      pitch: note.pitch,
      curve: (note.pitchCurve ?? []).map((c) => [ticksToSec(c.tickOffset, bpm), c.semitones * 100]),
      on: this.ctx.currentTime + 0.01 + delaySec,
      hold: ticksToSec(note.durationTicks, bpm),
      velocity: note.velocity,
      gain,
      tone,
    }, this.previewBus, this.portable);
    this.oneShots.push(v);
    return v;
  }

  stopPreviews() {
    if (!this.ctx) return;
    for (const v of this.oneShots) v.kill(this.ctx.currentTime);
    this.oneShots = [];
  }

  now(): number { return this.ctx?.currentTime ?? 0; }
}

export const engine = new AudioEngine();
if (typeof window !== 'undefined') (window as unknown as { __engine: AudioEngine }).__engine = engine;
