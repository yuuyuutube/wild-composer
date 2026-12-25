/** Playing: notes → voices, one transport for many players, live and offline from the same code. */
import { ticksToSec, secToTicks } from '@core/domain/music';
import { EXT } from '@core/domain/types';
import { buildVoice, createGraph, type Graph, type Voice, type VoiceSpec } from '@core/audio/voice';
import { newDrumState, playDrum, type DrumState } from '@core/audio/drums';
import { db, type InstLayer, type Instrument } from './instrument';
import { fxTail, makeRack, panLoss, wide, type Rack } from './rack';
import type { Hit, Lane, Note } from './types';

export interface Plan { bpm: number; len: number; lanes: Lane[]; drums: Hit[]; drumGain: number; mute: string[]; solo: string[]; /** Lane id → play it without its effects. */ dry?: string[] }
/** 'drums' is the kit's lane id in mute / solo. */
export const DRUMS = 'drums';
export const audible = (p: Plan, id: string) => (p.solo.length ? p.solo.includes(id) : !p.mute.includes(id));
export const plan = (x: Partial<Plan> & { bpm: number; len: number }): Plan => ({ lanes: [], drums: [], drumGain: 0.55, mute: [], solo: [], ...x });

// ── one note ──

const hash = (a: number, b: number) => { let h = Math.imul(a ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
/** What the engine is told for one note: length, loudness, pitch curve and tone after articulation, touch and the small human differences. */
export interface Spoken { hold: number; vel: number; curve: Array<[number, number]>; tone?: VoiceSpec['tone']; late: number }
export function speak(i: Instrument, n: Pick<Note, 'd' | 'v' | 'p' | 'c' | 'art'>, bpm: number, nth: number, from?: number): Spoken {
  let hold = ticksToSec(n.d, bpm), v = Math.min(1, Math.max(0.02, n.v)), bright = 0, att = 0, rel = 0;
  const curve: Array<[number, number]> = (n.c ?? []).map(([t, s]) => [ticksToSec(t, bpm), s * 100]);
  switch (n.art) {
    case 'staccato': hold = Math.min(hold * 0.45, 0.22); rel = -0.6; break;
    case 'legato': att = 0.35; hold += 0.02; break;
    case 'accent': v = Math.min(1, v * 1.3 + 0.08); bright = 0.4; break;
    case 'ghost': v *= 0.34; hold = Math.min(hold, 0.07); bright = -0.75; rel = -1; break;
    case 'mute': hold = Math.min(hold, 0.13); bright = -0.85; rel = -0.8; break;
    case 'slap': v = Math.min(1, v * 1.12 + 0.05); bright = 0.95; att = -0.8; hold = Math.min(hold, 0.34); break;
    case 'slide': if (!curve.length) curve.push([0, -200], [Math.min(0.11, hold * 0.45), 0]); break;
    case 'fall': { const s = Math.min(hold * 0.45, 0.35); curve.push([Math.max(0.02, hold - s), curve.at(-1)?.[1] ?? 0], [hold, (curve.at(-1)?.[1] ?? 0) - 500]); break; }
  }
  if (from !== undefined && i.play.glide > 0.004 && !curve.length && from !== n.p) curve.push([0, (from - n.p) * 100], [Math.min(i.play.glide, hold * 0.8), 0]);
  const h = i.play.human, r = (k: number) => hash(i.play.seed + nth * 7, k) * 2 - 1;
  let late = 0;
  if (h > 0) { v = Math.min(1, Math.max(0.02, v * (1 + r(1) * 0.12 * h))); bright += r(2) * 0.18 * h; late = (r(3) + 1) * 0.004 * h; if (!curve.length) { const c = r(4) * 5 * h; curve.push([0, c]); } }
  // touch: how much a soft note differs from a loud one
  v = 1 - i.play.touch + i.play.touch * v; if (i.play.touch < 1) v *= 0.82 + 0.18 * i.play.touch;
  return { hold, vel: v, curve, late, ...(bright || att || rel ? { tone: { bright, attack: att, release: rel } } : {}) };
}
/** For a note that changes its sound while it is held: no second attack. */
const gentle = (i: Instrument): Instrument => ({ ...i, layers: i.layers.map((l) => ({ ...l, delay: 0, recipe: { ...l.recipe, env: { ...l.recipe.env, a: 0.03, d: Math.max(0.05, l.recipe.env.d) } } })) });
const inZone = (l: InstLayer, p: number, v: number) => l.on && p >= (l.lo ?? 0) && p <= (l.hi ?? 127) && v >= (l.velLo ?? 0) && v <= (l.velHi ?? 1);
/** Start one note of an instrument. `hold` null = until release(). */
export function sound(g: Graph, i: Instrument, p: number, s: Omit<Spoken, 'hold'> & { hold: number | null }, on: number, dest: AudioNode, gain = 1, sustainFloor?: number): Voice | null {
  const ls = i.layers.filter((l) => inZone(l, p, s.vel)), made: AudioNode[] = [];
  const vs = ls.map((l) => {
    let d = dest;
    if (l.pan && 'createStereoPanner' in g.ctx) { const pn = wide(g.ctx.createStereoPanner()), at = wide(g.ctx.createGain()); pn.pan.value = l.pan; at.gain.value = panLoss(l.pan); at.connect(pn).connect(dest); made.push(at, pn); d = at; }
    const patch = { id: l.id, name: l.name, portable: { partials: [{ ratio: 1, amplitude: 1 }], attackSec: 0.01, decaySec: 0.3, sustain: 0.5, releaseSec: 0.2, gain: 0.3 }, extensions: { [EXT]: { recipe: l.recipe } } };
    return { off: l.semis + l.cents / 100, v: buildVoice(g, patch, { pitch: p + l.semis + l.cents / 100, curve: s.curve, on: on + s.late + l.delay, hold: s.hold, velocity: s.vel, gain: gain * l.gain * db(i.trim), tone: s.tone, ...(sustainFloor !== undefined ? { sustainFloor } : {}) }, d, false) };
  });
  if (!vs.length) return null;
  const end = () => Math.max(...vs.map((x) => x.v.end));
  if (made.length && s.hold !== null) setTimeoutSafe(g.ctx, () => made.forEach((n) => n.disconnect()), end() - g.ctx.currentTime + 0.3);
  return { start: on, get end() { return end(); }, release: (t) => vs.forEach((x) => x.v.release(t)), kill: (t) => vs.forEach((x) => x.v.kill(t)), setPitch: (q, t, gl) => vs.forEach((x) => x.v.setPitch(q + x.off, t, gl)), retrigger: (t) => vs.forEach((x) => x.v.retrigger(t)) };
}
const setTimeoutSafe = (ctx: BaseAudioContext, f: () => void, sec: number) => { if (typeof AudioContext !== 'undefined' && ctx instanceof AudioContext) setTimeout(f, Math.max(50, sec * 1000)); };

/** The notes a player really plays: sorted; one-voice instruments never overlap themselves and know the note they come from. */
export interface Ready { n: Note; from?: number; d: number; k: number }
export function ready(l: Lane): Ready[] {
  const ns = [...l.notes].sort((a, b) => a.t - b.t || a.p - b.p), mono = l.inst.play.voices === 'mono';
  if (!mono) return ns.map((n, k) => ({ n, d: n.d, k }));
  const out: Ready[] = [];
  for (const [k, n] of ns.entries()) { const last = out.at(-1); if (last && last.n.t === n.t) { out.pop(); } const prev = out.at(-1), joined = prev && n.t - (prev.n.t + prev.d) < 60; if (prev && prev.n.t + prev.d > n.t) prev.d = Math.max(30, n.t - prev.n.t); out.push({ n, d: n.d, k, ...(joined ? { from: prev.n.p } : {}) }); }
  return out;
}

// ── a mixer strip per player ──

interface Strip { inst: Instrument; bus: GainNode; side: GainNode; rack: Rack; pan: StereoPannerNode; dry: boolean; meter: AnalyserNode | null }
function strip(g: Graph, l: Pick<Lane, 'inst' | 'gain' | 'pan'>, bpm: number, on: boolean, dry: boolean, dest: AudioNode, meter: boolean): Strip {
  const ctx = g.ctx, bus = wide(ctx.createGain()), pan = wide(ctx.createStereoPanner()), trimPan = ctx.createGain(), rack = makeRack(ctx, l.inst, bpm, dry); bus.gain.value = on ? l.gain : 0; pan.pan.value = l.pan;
  trimPan.gain.value = panLoss(l.pan); rack.output.connect(bus).connect(trimPan).connect(pan).connect(dest); const m = meter ? ctx.createAnalyser() : null; if (m) { m.fftSize = 1024; pan.connect(m); }
  return { inst: l.inst, bus, side: trimPan, rack, pan, dry, meter: m };
}
const kill = (s: Strip) => { s.rack.stop(); s.bus.disconnect(); s.side.disconnect(); s.pan.disconnect(); };

// ── live ──

const LOOK = 0.13, HIDDEN = 1.4, MAX = 80;
interface Sounding { lane: string; id: string; p: number; v: number; on: number; off: number | null; voice: Voice; note?: Note; inst: Instrument }
interface Run { t0: number; start: number; bpm: number; len: number; loop: [number, number] | null; done: number; plan: Plan; bus: GainNode; strips: Map<string, Strip>; drumBus: GainNode; drums: DrumState; live: Sounding[]; notes: Map<Lane, Ready[]> }
export type BandEvent = 'play' | 'stop' | 'end' | 'audio';

/**
 * One transport + a free hand (keys, previews). Edits while playing are heard within ~0.15 s: give a new Plan object
 * (or new Lane objects) from `get`, then call refresh().
 */
export class Band {
  ctx: AudioContext | null = null; g: Graph | null = null;
  level = 0.8; muted = false;
  /** What reaches the speakers: read it for a waveform or a spectrum. */
  scope: AnalyserNode | null = null;
  private run: Run | null = null; private timer: ReturnType<typeof setInterval> | undefined; private get: () => Plan = () => plan({ bpm: 96, len: 3840 });
  private hand: { strip: Strip; held: Map<number, Sounding>; loose: Sounding[]; bpm: number } | null = null; private nth = 0;
  private ears = new Set<(e: BandEvent) => void>();
  on(f: (e: BandEvent) => void) { this.ears.add(f); return () => { this.ears.delete(f); }; }
  private tell(e: BandEvent) { this.ears.forEach((f) => f(e)); }

  /** Call from a tap, click or key. False = the browser would not start sound. */
  async wake(): Promise<boolean> {
    try {
      if (!this.ctx) {
        const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new C({ latencyHint: 'interactive' }); this.g = createGraph(this.ctx, this.muted ? 0 : this.level);
        this.scope = this.ctx.createAnalyser(); this.scope.fftSize = 2048; this.scope.smoothingTimeConstant = 0.6; this.g.out.connect(this.scope);
        this.ctx.onstatechange = () => { if (this.ctx!.state !== 'running') this.stop(); this.tell('audio'); };
      }
      if (this.ctx.state !== 'running') await this.ctx.resume();
      return this.ctx.state === 'running';
    } catch { return false; }
  }
  get awake() { return this.ctx?.state === 'running'; }
  get now() { return this.ctx?.currentTime ?? 0; }
  get playing() { return !!this.run; }
  get looping() { return !!this.run?.loop; }
  setLevel(v: number, muted = this.muted) { this.level = v; this.muted = muted; if (this.g) this.g.master.gain.setTargetAtTime(muted ? 0 : v, this.now, 0.02); }

  async play(get: () => Plan, from = 0, loop: [number, number] | null = null) {
    if (!(await this.wake())) return false;
    this.stop(true); this.get = get; const p = get(), g = this.g!, ctx = this.ctx!; if (p.len <= 0) return false;
    const start = loop && (from < loop[0] || from >= loop[1]) ? loop[0] : Math.max(0, Math.min(from, p.len - 1)), bus = ctx.createGain(); bus.connect(g.input);
    const drumBus = ctx.createGain(); drumBus.gain.value = audible(p, DRUMS) ? p.drumGain : 0; drumBus.connect(bus);
    this.run = { t0: ctx.currentTime + 0.06, start, bpm: p.bpm, len: p.len, loop, done: 0, plan: p, bus, drumBus, drums: newDrumState(), live: [], strips: new Map(), notes: new Map() };
    this.syncStrips(this.run, p); this.tick(); this.timer = setInterval(() => this.tick(), 25); this.tell('play'); return true;
  }
  stop(quiet = false) {
    clearInterval(this.timer); const r = this.run; this.run = null; if (!r) return;
    const t = this.now; r.bus.gain.cancelScheduledValues(t); r.bus.gain.setValueAtTime(r.bus.gain.value, t); r.bus.gain.linearRampToValueAtTime(0, t + 0.03); r.live.forEach((x) => x.voice.kill(t + 0.03)); r.drums.live.forEach((d) => d.stop(t + 0.03));
    setTimeout(() => { r.strips.forEach(kill); r.bus.disconnect(); }, 200); if (!quiet) this.tell('stop');
  }
  /** Everything silent, now: transport, keys, previews and tails. */
  panic() { this.stop(); this.handOff(true); if (this.g) { const w = this.g.wet.gain, t = this.now; w.cancelScheduledValues(t); w.setValueAtTime(0, t); w.setTargetAtTime(0.85, t + 2.5, 0.05); } }
  /** Song position in ticks (follows the audio clock; inside the loop when looping). */
  position(): number { const r = this.run; return r ? this.map(r, Math.max(0, secToTicks(this.now - r.t0, r.bpm))) : 0; }
  private map(r: Run, e: number) { const x = r.start + e, end = r.loop ? r.loop[1] : r.len; if (x < end) return x; if (!r.loop) return r.len; return r.loop[0] + ((x - end) % (r.loop[1] - r.loop[0])); }

  /** Notes sounding right now (transport and hand): for drawing. `phase` 0…1 of a held note, or null while held by hand. */
  sounding(): Array<{ lane: string; id: string; p: number; v: number; on: number; off: number | null; inst: Instrument }> {
    const t = this.now, live = [...(this.run?.live ?? []), ...(this.hand ? [...this.hand.held.values(), ...this.hand.loose] : [])];
    return live.filter((x) => x.on <= t && x.voice.end > t);
  }
  /** Loudness of one player now, 0…1 (RMS), for drawing. */
  meter(lane: string): number { const m = (lane === 'hand' ? this.hand?.strip : this.run?.strips.get(lane))?.meter; if (!m) return 0; const b = new Float32Array(m.fftSize); m.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.min(1, Math.sqrt(s / b.length) * 3); }

  /** The plan from `get` changed: keep what still exists, reschedule the rest. */
  refresh() {
    const r = this.run; if (!r) return; const p = this.get(), t = this.now;
    if (p.bpm !== r.bpm || p.len !== r.len) { const at = Math.min(this.position(), p.len - 1), loop = r.loop && r.loop[1] <= p.len ? r.loop : null; void this.play(this.get, at, loop); return; }
    const want = new Map(p.lanes.map((l) => [l.id, new Map(l.notes.map((n) => [n.id, n]))]));
    const over: Array<[Sounding, Lane, number]> = [];
    r.live = r.live.filter((x) => {
      const n = want.get(x.lane)?.get(x.id), lane = p.lanes.find((l) => l.id === x.lane), same = x.on <= t + 0.004 && n && x.note && n.p === x.note.p && n.t === x.note.t; if (same && lane?.inst.layers === x.inst.layers) return true;
      // same note, other sound: the new sound takes over what is left of it, instead of silence until the next note
      const left = (x.off ?? 0) - t; if (same && lane && left > 0.18) over.push([x, lane, left]); x.voice.kill(t); return false;
    });
    r.drums.live = r.drums.live.filter((d) => { if (d.start > t + 0.004) { d.stop(t); return false; } return true; });
    r.plan = p; r.notes.clear(); this.syncStrips(r, p);
    for (const [x, l, left] of over) { const d = r.strips.get(l.id); if (!d || !l.inst.layers.some((y) => y.on && (y.recipe.env.s > 0.02 || y.recipe.env.d > 0.4))) continue; const v = sound(this.g!, gentle(l.inst), x.p, { ...speak(l.inst, { d: secToTicks(left, r.bpm), v: x.v, p: x.p }, r.bpm, 0), hold: left, late: 0, curve: [] }, t, d.rack.input); if (v) r.live.push({ ...x, voice: v, inst: l.inst }); }
    r.done = Math.max(0, secToTicks(t - r.t0, r.bpm)); this.tick();
  }
  setLoop(loop: [number, number] | null) { if (this.run) void this.play(this.get, this.position(), loop); }
  seek(t: number) { if (this.run) void this.play(this.get, t, this.run.loop); }
  private syncStrips(r: Run, p: Plan) {
    const t = this.now;
    for (const [id, s] of r.strips) if (!p.lanes.some((l) => l.id === id)) { s.bus.gain.setTargetAtTime(0, t, 0.01); r.strips.delete(id); setTimeout(() => kill(s), 150); }
    for (const l of p.lanes) { const dry = !!p.dry?.includes(l.id), s = r.strips.get(l.id); if (!s || s.dry !== dry) { if (s) { s.bus.gain.setTargetAtTime(0, t, 0.01); setTimeout(() => kill(s), 150); } r.strips.set(l.id, strip(this.g!, l, p.bpm, audible(p, l.id), dry, r.bus, true)); continue; } if (s.inst !== l.inst) { s.rack.set(l.inst, p.bpm); s.inst = l.inst; } s.bus.gain.cancelScheduledValues(t); s.bus.gain.setTargetAtTime(audible(p, l.id) ? l.gain : 0, t, 0.012); s.pan.pan.setTargetAtTime(l.pan, t, 0.02); s.side.gain.setTargetAtTime(panLoss(l.pan), t, 0.02); }
    r.drumBus.gain.cancelScheduledValues(t); r.drumBus.gain.setTargetAtTime(audible(p, DRUMS) ? p.drumGain : 0, t, 0.012);
  }
  private tick() {
    const r = this.run, ctx = this.ctx; if (!r || !ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime, e = Math.max(0, secToTicks(t - r.t0, r.bpm)); r.live = r.live.filter((x) => x.voice.end >= t);
    if (!r.loop && r.start + e >= r.len) { const over = t - (r.t0 + ticksToSec(r.len - r.start, r.bpm)), tail = Math.min(5, Math.max(0.3, ...r.plan.lanes.map((l) => fxTail(l.inst, r.bpm)))); if ((r.live.every((x) => x.voice.end < t + 0.05) && over > tail * 0.7) || over > 6) { this.stop(true); this.tell('end'); } return; }
    const to = e + secToTicks(typeof document !== 'undefined' && document.hidden ? HIDDEN : LOOK, r.bpm); if (to <= r.done) return;
    for (const [a, b, off, end] of pieces(r, r.done, to)) schedule(this.g!, r.plan, r.notes, a, b, (x) => r.t0 + ticksToSec(x + off, r.bpm), end, (id) => r.strips.get(id)?.rack.input, r.drumBus, r.drums, t - 0.01, (l, x, voice, on, hold) => { while (r.live.length >= MAX) r.live.shift()!.voice.kill(t); const cap = l.inst.play.voices === 'mono' ? 1 : l.inst.play.polyphony, mine = r.live.filter((y) => y.lane === l.id && (y.off ?? Infinity) > on); if (mine.length >= cap) mine[0].voice.release(on); r.live.push({ lane: l.id, id: x.n.id, p: x.n.p, v: x.n.v, on, off: on + hold, voice, note: x.n, inst: l.inst }); });
    r.done = to;
  }

  // ── the hand: keys and previews, on their own strip ──
  private handStrip(i: Instrument, bpm: number) {
    if (!this.hand) this.hand = { strip: strip(this.g!, { inst: i, gain: 0.8, pan: 0 }, bpm, true, false, this.g!.input, true), held: new Map(), loose: [], bpm };
    else if (this.hand.strip.inst !== i) { this.hand.strip.rack.set(i, bpm); this.hand.strip.inst = i; this.hand.bpm = bpm; }
    this.hand.loose = this.hand.loose.filter((x) => x.voice.end > this.now); return this.hand;
  }
  /** Press a key. One-voice instruments slide from the key already down. */
  press(i: Instrument, p: number, v = 0.75, bpm = 96) {
    if (!this.awake) { void this.wake().then((ok) => { if (ok) this.press(i, p, v, bpm); }); return; }
    const h = this.handStrip(i, bpm), t = this.now, old = h.held.get(p); if (old) { old.voice.kill(t); h.held.delete(p); }
    if (i.play.voices === 'mono' && h.held.size) { const [q, x] = [...h.held].at(-1)!; h.held.delete(q); if (i.play.glide > 0.004) { x.voice.setPitch(p, t, i.play.glide / 3); h.held.set(p, { ...x, p }); return; } x.voice.kill(t); }
    while (h.held.size >= i.play.polyphony) { const [q, x] = [...h.held][0]; x.voice.release(t); h.held.delete(q); }
    const voice = sound(this.g!, i, p, { ...speak(i, { d: 960, v, p }, bpm, this.nth++), hold: null }, t + 0.004, h.strip.rack.input); if (voice) h.held.set(p, { lane: 'hand', id: `k${p}`, p, v, on: t, off: null, voice, inst: i });
  }
  release(p: number) { const h = this.hand, x = h?.held.get(p); if (!h || !x) return; h.held.delete(p); x.voice.release(this.now); h.loose.push({ ...x, off: this.now }); }
  /** The sound was edited while keys are down: the held notes become the new sound without a new attack. */
  reshape(i: Instrument, bpm = 96) {
    const h = this.hand; if (!h || !this.awake) return; const t = this.now; this.handStrip(i, bpm);
    for (const [p, x] of h.held) { x.voice.kill(t + 0.02); const v = sound(this.g!, gentle(i), p, { ...speak(i, { d: 960, v: x.v, p }, bpm, 0), hold: null }, t, h.strip.rack.input); if (v) h.held.set(p, { ...x, voice: v, inst: i }); }
  }
  /** One short note, e.g. while dragging or tapping a specimen. */
  async tap(i: Instrument, p: number, sec = 0.4, v = 0.75, bpm = 96) { if (!(await this.wake())) return; const h = this.handStrip(i, bpm), t = this.now; h.loose.filter((x) => x.off && x.off > t).forEach((x) => x.voice.kill(t)); const s = speak(i, { d: secToTicks(sec, bpm), v, p }, bpm, this.nth++), voice = sound(this.g!, i, p, s, t + 0.005, h.strip.rack.input); if (voice) h.loose.push({ lane: 'hand', id: `t${p}`, p, v, on: t, off: t + s.hold, voice, inst: i }); }
  handOff(now = false) { const h = this.hand; if (!h) return; const t = this.now; [...h.held.values(), ...h.loose].forEach((x) => (now ? x.voice.kill(t) : x.voice.release(t))); h.held.clear(); if (now) { h.loose = []; const s = h.strip; this.hand = null; s.bus.gain.setTargetAtTime(0, t, 0.008); setTimeout(() => kill(s), 120); } }
}

/** Song-time pieces [a,b) covered by elapsed [e0,e1): [a, b, offset to elapsed, where held notes must end]. */
function pieces(r: Pick<Run, 'start' | 'len' | 'loop'>, e0: number, e1: number): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [], end = r.loop ? r.loop[1] : r.len, first = end - r.start;
  if (e0 < first) out.push([r.start + e0, r.start + Math.min(e1, first), -r.start, end]);
  if (!r.loop || e1 <= first) return out;
  const n = r.loop[1] - r.loop[0]; for (let k = Math.max(0, Math.floor((Math.max(e0, first) - first) / n)); out.length < 64; k++) { const s = first + k * n; if (s >= e1) break; const lo = Math.max(e0, s), hi = Math.min(e1, s + n); if (hi > lo) out.push([r.loop[0] + lo - s, r.loop[0] + hi - s, s - r.loop[0], end]); }
  return out;
}
function schedule(g: Graph, p: Plan, memo: Map<Lane, Ready[]>, a: number, b: number, at: (tick: number) => number, end: number, dest: (lane: string) => AudioNode | undefined, drumBus: AudioNode, drums: DrumState, notBefore: number, made?: (l: Lane, x: Ready, v: Voice, on: number, hold: number) => void) {
  for (const l of p.lanes) {
    const d = dest(l.id); if (!d) continue; let rs = memo.get(l); if (!rs) memo.set(l, (rs = ready(l)));
    for (const x of rs) { if (x.n.t < a) continue; if (x.n.t >= b) break; if (x.n.v <= 0) continue; const on = at(x.n.t); if (on < notBefore) continue; const s = speak(l.inst, { ...x.n, d: Math.min(x.d, Math.max(1, end - x.n.t)) }, p.bpm, x.k, x.from), v = sound(g, l.inst, x.n.p, s, on, d); if (v) made?.(l, x, v, on, s.hold); }
  }
  for (const h of p.drums) if (h.t >= a && h.t < b) { const on = at(h.t); if (on >= notBefore) playDrum(g, h.s, on, h.v, drumBus, drums); }
}

// ── offline ──

export const RATE = 44100;
export function planSeconds(p: Plan, tail = true): number {
  const len = ticksToSec(p.len, p.bpm); if (!tail) return len; let last = p.drums.length ? len + 0.8 : len;
  for (const l of p.lanes) { if (!audible(p, l.id)) continue; const rel = Math.max(...l.inst.layers.map((x) => x.recipe.env.r)), ft = p.dry?.includes(l.id) ? 0 : fxTail(l.inst, p.bpm); for (const n of l.notes) last = Math.max(last, ticksToSec(Math.min(p.len, n.t + n.d), p.bpm) + rel * 1.05 + ft); }
  return Math.min(last + 0.05, len + 10);
}
/** The same music as live, as samples. Deterministic. */
export async function render(p: Plan, o: { seconds?: number; rate?: number; tail?: boolean; master?: number } = {}): Promise<AudioBuffer> {
  const sr = o.rate ?? RATE, sec = o.seconds ?? planSeconds(p, o.tail !== false), ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(sec * sr)), sr), g = createGraph(ctx, o.master ?? 0.8), drumBus = ctx.createGain(), strips = new Map<string, Strip>(), memo = new Map<Lane, Ready[]>(), ds: DrumState = { ...newDrumState(), seq: new Map() };
  drumBus.gain.value = audible(p, DRUMS) ? p.drumGain : 0; drumBus.connect(g.input); for (const l of p.lanes) if (audible(p, l.id)) strips.set(l.id, strip(g, l, p.bpm, true, !!p.dry?.includes(l.id), g.input, false));
  const at = (t: number) => ticksToSec(t, p.bpm), go = (a: number, b: number) => schedule(g, p, memo, a, b, at, p.len, (id) => strips.get(id)?.rack.input, drumBus, ds, -1);
  // a few seconds ahead at a time, so finished voices are freed and long pieces stay fast
  const S = 3; let upTo = Math.min(p.len, Math.ceil(secToTicks(S * 2, p.bpm))); go(0, upTo);
  for (let i = 1; i * S < sec - 0.05; i++) void ctx.suspend(i * S).then(() => { const n = Math.min(p.len, Math.ceil(secToTicks((i + 2) * S, p.bpm))); if (n > upTo) { go(upTo, n); upTo = n; } void ctx.resume(); });
  return ctx.startRendering();
}
