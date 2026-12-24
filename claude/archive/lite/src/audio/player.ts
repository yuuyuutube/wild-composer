/**
 * One player for the whole app. Only the LAST request plays: asking for something new stops the
 * current sound at once (short fade), and a render that finishes after a newer request is thrown
 * away. Buffers are cached by key, so switching back to a card is instant.
 *
 * Loops are sample-accurate (AudioBufferSourceNode.loop with loopStart/loopEnd), so they never
 * drift. Position is measured on the audio clock.
 */
import { stats } from './render';

export type PlayState = 'idle' | 'loading' | 'playing';
export type EndReason = 'stopped' | 'ended' | 'replaced' | 'error';

export interface PlayRequest {
  /** Identifies the sound (cache key) and the thing that shows as playing. */
  key: string;
  /** Who asked (card id, 'song', …) — what the UI highlights. */
  owner: string;
  make: () => Promise<AudioBuffer>;
  /** Seconds; loop between these (end = musical length, tail not looped). */
  loop?: { start: number; end: number };
  /** Bring quiet / loud previews closer together (limited, ±6 dB). Full song and downloads never. */
  match?: boolean;
  /** Start position, seconds. */
  offset?: number;
  /** Musical length shown in the time display (without the reverb tail). */
  length?: number;
}

export interface PlayerSnapshot {
  state: PlayState;
  owner: string | null;
  key: string | null;
  /** Position in seconds (inside the loop for loops). */
  pos: number;
  length: number;
  lastEnd: EndReason | null;
  lastEndOwner: string | null;
  error: string | null;
}

const TARGET_RMS = 0.11;
const MAX_CACHE = 28;

class Player {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private srcGain: GainNode | null = null;
  private token = 0;
  private startedAt = 0;
  private startOffset = 0;
  private req: PlayRequest | null = null;
  private cache = new Map<string, Promise<AudioBuffer>>();
  private gains = new Map<string, number>();
  private listeners = new Set<(s: PlayerSnapshot) => void>();
  private raf = 0;
  snap: PlayerSnapshot = { state: 'idle', owner: null, key: null, pos: 0, length: 0, lastEnd: null, lastEndOwner: null, error: null };

  subscribe(fn: (s: PlayerSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snap);
    return () => this.listeners.delete(fn);
  }

  private emit(patch: Partial<PlayerSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const l of this.listeners) l(this.snap);
  }

  /** Must be called from a user gesture the first time (browser audio unlock). */
  unlock(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.out = this.ctx.createGain();
      this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  get audioTime(): number { return this.ctx?.currentTime ?? 0; }

  buffer(key: string, make: () => Promise<AudioBuffer>): Promise<AudioBuffer> {
    let p = this.cache.get(key);
    if (!p) {
      p = make();
      this.cache.set(key, p);
      p.catch(() => this.cache.delete(key));
      if (this.cache.size > MAX_CACHE) this.cache.delete(this.cache.keys().next().value!);
    } else {
      // refresh LRU position
      this.cache.delete(key);
      this.cache.set(key, p);
    }
    return p;
  }

  async play(r: PlayRequest): Promise<void> {
    const ctx = this.unlock();
    const my = ++this.token;
    this.halt(this.req ? 'replaced' : null);
    this.req = r;
    this.emit({ state: 'loading', owner: r.owner, key: r.key, pos: r.offset ?? 0, length: r.length ?? 0, error: null });
    let buf: AudioBuffer;
    try {
      buf = await this.buffer(r.key, r.make);
    } catch (e) {
      if (my !== this.token) return;
      this.req = null;
      this.emit({ state: 'idle', owner: null, key: null, lastEnd: 'error', lastEndOwner: r.owner, error: String((e as Error)?.message ?? e) });
      return;
    }
    if (my !== this.token) return; // a newer request won
    if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
    if (my !== this.token) return;
    let k = 1;
    if (r.match) {
      let g = this.gains.get(r.key);
      if (g === undefined) {
        const s = stats(buf);
        g = s.rms > 1e-4 ? Math.max(0.5, Math.min(2, TARGET_RMS / s.rms)) : 1;
        // never push a peak over 0.95
        g = Math.min(g, s.peak > 0 ? 0.95 / s.peak : 1);
        this.gains.set(r.key, g);
      }
      k = g;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const sg = ctx.createGain();
    const t0 = ctx.currentTime + 0.03;
    sg.gain.setValueAtTime(0, t0);
    sg.gain.linearRampToValueAtTime(k, t0 + 0.01);
    src.connect(sg).connect(this.out!);
    if (r.loop) {
      src.loop = true;
      src.loopStart = r.loop.start;
      src.loopEnd = Math.min(r.loop.end, buf.duration);
    }
    const offset = Math.max(0, Math.min(r.offset ?? 0, buf.duration - 0.05));
    src.onended = () => {
      if (this.src !== src) return;
      this.src = null; this.srcGain = null;
      const owner = this.req?.owner ?? null;
      this.req = null;
      cancelAnimationFrame(this.raf);
      this.emit({ state: 'idle', owner: null, key: null, pos: 0, lastEnd: 'ended', lastEndOwner: owner });
    };
    src.start(t0, offset);
    this.src = src; this.srcGain = sg;
    this.startedAt = t0; this.startOffset = offset;
    this.emit({ state: 'playing', length: r.length ?? buf.duration, pos: offset });
    this.tick();
  }

  /** Current position (seconds) on the audio clock; inside the loop for loops. */
  position(): number {
    if (!this.ctx || !this.src || !this.req) return this.snap.pos;
    let p = this.startOffset + Math.max(0, this.ctx.currentTime - this.startedAt);
    const l = this.req.loop;
    if (l && p >= l.end) p = l.start + ((p - l.start) % (l.end - l.start));
    return p;
  }

  private tick = () => {
    cancelAnimationFrame(this.raf);
    const loop = () => {
      if (this.snap.state !== 'playing') return;
      this.emit({ pos: Math.min(this.position(), this.snap.length || Infinity) });
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  };

  /** Jump (full song): restarts the same buffer at a new offset. */
  seek(sec: number) {
    const r = this.req;
    if (!r) return;
    void this.play({ ...r, offset: sec });
  }

  stop() {
    this.token++;
    this.halt('stopped');
  }

  private halt(reason: EndReason | null) {
    cancelAnimationFrame(this.raf);
    const src = this.src, sg = this.srcGain;
    const owner = this.req?.owner ?? null;
    this.src = null; this.srcGain = null; this.req = null;
    if (src && sg && this.ctx) {
      const t = this.ctx.currentTime;
      sg.gain.cancelScheduledValues(t);
      sg.gain.setValueAtTime(sg.gain.value, t);
      sg.gain.linearRampToValueAtTime(0, t + 0.025);
      try { src.stop(t + 0.03); } catch { /* already stopped */ }
    }
    if (reason) this.emit({ state: 'idle', owner: null, key: null, pos: 0, lastEnd: reason, lastEndOwner: owner });
  }

  /** For tests: how many sources are sounding (must never exceed 1). */
  get sounding(): number { return this.src ? 1 : 0; }
}

export const player = new Player();
if (typeof window !== 'undefined') (window as unknown as { __litePlayer: Player }).__litePlayer = player;
