/** One sound at a time. Every start takes a ticket; only the newest ticket may make noise. */
import { player } from '@song/audio/player';
import { materialize, type RenderPlan } from '@song/model/materialize';
import type { Song } from '@song/model/types';

export type SoundStatus = 'idle' | 'loading' | 'playing';
export interface SoundState { status: SoundStatus; key: string | null; /** the last sound reached its end by itself */ ended: boolean; failed: boolean }

export class Sound {
  state: SoundState = { status: 'idle', key: null, ended: false, failed: false };
  plan: RenderPlan | null = null;
  private ticket = 0;
  private starting = false;
  private subs = new Set<(s: SoundState) => void>();
  private rest = 0;

  constructor() {
    player.onTransport = ({ playing }) => {
      if (playing || this.starting) return;
      // the player reports the stop first and "reached the end" right after
      if (player.endedAt !== null) { if (!this.state.ended && this.state.key) this.set({ status: 'idle', ended: true }); } else if (this.state.status === 'playing') this.set({ status: 'idle' });
      this.rest = 0;
    };
  }
  on(f: (s: SoundState) => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private set(x: Partial<SoundState>) { this.state = { ...this.state, ...x }; for (const f of this.subs) f(this.state); }

  async play(key: string, make: () => Song, o: { from?: number; loop?: boolean } = {}): Promise<void> {
    const t = ++this.ticket;
    this.starting = true; player.stop(); this.starting = false;
    this.set({ status: 'loading', key, ended: false, failed: false });
    const ok = await player.ensure().catch(() => false);
    // let "preparing" paint before the notes are worked out
    await new Promise((r) => setTimeout(r, 0));
    if (t !== this.ticket) return;
    if (!ok) { this.set({ status: 'idle', key: null, failed: true }); return; }
    try {
      const plan = materialize(make());
      if (t !== this.ticket) return;
      this.plan = plan;
      player.setMaster(plan.master);
      this.starting = true;
      player.play(() => plan, o.from ?? 0, o.loop ? { start: 0, end: plan.lengthTicks } : null, o.loop ? 'preview' : 'song');
      this.starting = false;
      if (!player.playing) { this.set({ status: 'idle', key: null, failed: true }); return; }
      this.set({ status: 'playing', key });
    } catch (e) { this.starting = false; console.error(e); this.set({ status: 'idle', key: null, failed: true }); }
  }
  /** Stop and go back to the beginning. */
  stop(): void { this.ticket++; this.starting = true; player.stop(); this.starting = false; this.rest = 0; if (this.state.status !== 'idle' || this.state.key) this.set({ status: 'idle', key: null, ended: false }); }
  seek(tick: number): void { if (this.state.status !== 'playing') { this.rest = tick; return; } this.starting = true; player.seek(tick); this.starting = false; }
  get playing() { return this.state.status === 'playing'; }
  /** Ticks from the start of the sound (audio clock). */
  position(): number { return this.playing ? player.position() : this.rest; }
}
export const sound = new Sound();
