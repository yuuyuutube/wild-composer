/**
 * 「剛剛那段我要」 (spec §4.2, P1) — while the transport plays (not recording) and 即興模式 is on,
 * the last bars of pad presses are kept IN MEMORY (only this tool's pad events; never the
 * microphone). Saving takes the last N whole bars ending with the bar playing now.
 *
 * Phase rule: a press is stored with its linear transport position (bars played since Play, the
 * same audio clock as recording). Saved into the pattern it lands at (position mod pattern length)
 * — exactly where it was heard against the loop. Presses from different passes of a short pattern
 * fold onto it (same voice within 16 ticks = one hit, the louder). The buffer forgets presses older
 * than 8 bars, and is cleared when a new Play starts.
 */
import { newId } from '@core/domain/ids';
import { BAR, type RawHit } from './types';

/** `lin` = ticks of transport since Play (the window); `tick` = where the pattern was at that moment (its phase). */
export interface JamPress { voiceId: string; lin: number; velocity: number; tick?: number }
export const LOOKBACK_MAX_BARS = 8;

export class Lookback {
  private presses: JamPress[] = [];
  push(p: JamPress) {
    this.presses.push(p);
    const keepFrom = Math.floor(p.lin / BAR) * BAR - LOOKBACK_MAX_BARS * BAR;
    if (this.presses[0].lin < keepFrom) this.presses = this.presses.filter((x) => x.lin >= keepFrom);
  }
  clear() { this.presses = []; }
  get all(): readonly JamPress[] { return this.presses; }
  /** The window [from, to) in linear ticks: N whole bars ending with the bar that contains `nowLin`. */
  static window(nowLin: number, bars: number): [number, number] {
    const to = (Math.floor(Math.max(0, nowLin) / BAR) + 1) * BAR;
    return [Math.max(0, to - bars * BAR), to];
  }
  inWindow(nowLin: number, bars: number): JamPress[] {
    const [a, b] = Lookback.window(nowLin, bars);
    return this.presses.filter((p) => p.lin >= a && p.lin < b);
  }
  /** The window as pattern hits (phase kept, latency compensation wraps inside the pattern). */
  capture(nowLin: number, bars: number, patLen: number, latencyTicks = 0): RawHit[] {
    const out: RawHit[] = [];
    for (const p of this.inWindow(nowLin, bars)) {
      const tick = ((((Math.round(p.tick ?? p.lin) - latencyTicks) % patLen) + patLen) % patLen);
      const same = out.find((h) => h.voiceId === p.voiceId && Math.abs(h.tick - tick) < 16);
      if (same) { same.velocity = Math.max(same.velocity, p.velocity); continue; }
      out.push({ id: newId('h'), voiceId: p.voiceId, tick, velocity: Math.max(0.05, Math.min(1, p.velocity)) });
    }
    return out.sort((a, b) => a.tick - b.tick);
  }
}
