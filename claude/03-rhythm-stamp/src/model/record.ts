/**
 * Loop recording, pure (no audio): presses arrive with their transport position, passes come out.
 *
 * Boundary rules (stated, tested):
 *   · The transport cycle may be longer than the pattern (music longer than the drums). Inside a
 *     cycle the pattern repeats every pattern length; a PASS is one such repetition:
 *     key = (cycle index, repetition), pattern tick = cycle position − repetition · pattern length.
 *   · A press belongs to the pass in which it was played, at the tick it was played (raw, never
 *     snapped). A press a little before a loop start is an early downbeat only to the ear: it is
 *     kept where it was played (the end of the pass); 輕微整理 with wrap moves it onto beat 1.
 *   · Count-in: presses in the LAST beat of the count-in are pickups of the first pass and land at
 *     the end of the pattern (pattern length − how early). Earlier count-in presses are ignored.
 *   · Latency compensation (when on) moves new presses earlier by the measured amount, wrapping
 *     inside the pattern; the hit's `raw` is that compensated time, and the take keeps the press as
 *     played plus the amount (`take.latencyTicks`), so either version can come back.
 *   · A pass becomes a take when the next pass starts (or recording stops): one take = one Undo.
 *     Empty passes make no take.
 */
import { newId } from '@core/domain/ids';
import { BEAT, type Hit, type Pattern, type RawHit, type Take } from './types';
import { mergeHits, sortHits } from './pattern';

export interface RecPos { cycle: number; cycleIdx: number; inCountIn: boolean }
export interface Pass { key: string; hits: RawHit[]; voiceIds: string[]; index: number }

export function passOf(pos: RecPos, patLen: number): { key: string; tick: number } | null {
  if (pos.inCountIn) {
    // last beat of the count-in → pickup into the first pass
    if (pos.cycle >= -BEAT && pos.cycle < 0) return { key: '0:0', tick: patLen + pos.cycle };
    return null;
  }
  const rep = Math.floor(pos.cycle / patLen);
  return { key: `${pos.cycleIdx}:${rep}`, tick: pos.cycle - rep * patLen };
}

export class Recorder {
  readonly patLen: number;
  readonly latencyTicks: number;
  private key: string | null = null;
  private hits: RawHit[] = [];
  private count = 0;
  /** How many presses were ignored (count-in too early). */
  ignored = 0;

  constructor(patLen: number, latencyTicks = 0) {
    this.patLen = patLen;
    this.latencyTicks = Math.max(0, Math.round(latencyTicks));
  }

  get passes(): number { return this.count; }
  get pending(): RawHit[] { return this.hits; }
  get currentKey(): string | null { return this.key; }

  /** Move to the pass at `pos`; returns the pass that just finished (if it had hits). */
  advance(pos: RecPos): Pass | null {
    const at = passOf(pos, this.patLen);
    if (!at) return null;
    if (this.key === null) { this.key = at.key; return null; }
    if (at.key === this.key) return null;
    const done = this.take();
    this.key = at.key;
    return done;
  }

  /** A pad press. Returns a finished pass if this press opened a new one. */
  press(voiceId: string, pos: RecPos, velocity: number): Pass | null {
    const at = passOf(pos, this.patLen);
    if (!at) { this.ignored++; return null; }
    let done: Pass | null = null;
    if (this.key !== null && at.key !== this.key) done = this.take();
    this.key = at.key;
    let tick = Math.round(at.tick) - this.latencyTicks;
    tick = ((tick % this.patLen) + this.patLen) % this.patLen;
    this.hits.push({ id: newId('h'), voiceId, tick, velocity: Math.max(0.05, Math.min(1, velocity)) });
    return done;
  }

  /** Stop: the last pass (if any hits). */
  finish(): Pass | null {
    const done = this.take();
    this.key = null;
    return done;
  }

  private take(): Pass | null {
    if (!this.hits.length) return null;
    const hits = this.hits;
    this.hits = [];
    this.count++;
    return { key: this.key ?? '', hits, voiceIds: [...new Set(hits.map((h) => h.voiceId))], index: this.count };
  }
}

/**
 * Put a pass into the pattern as a take. `replaceVoices`: those voices' earlier hits are removed
 * first (「重錄這個聲部」); everything else is overdubbed (same voice at the same moment = one hit).
 */
export function commitPass(p: Pattern, pass: Pass, label: string, replaceVoices: Set<string> | null = null, latencyTicks = 0): { p: Pattern; take: Take } {
  const take: Take = {
    id: newId('take'),
    label,
    createdAt: Date.now(),
    voiceIds: pass.voiceIds,
    raw: pass.hits.map((h) => ({ ...h, tick: latencyTicks ? (h.tick + latencyTicks) % p.lengthTicks : h.tick })),
    ...(latencyTicks ? { latencyTicks } : {}),
  };
  const base = replaceVoices ? p.hits.filter((h) => !replaceVoices.has(h.voiceId)) : p.hits;
  const incoming: Hit[] = pass.hits.map((h) => ({ id: h.id, voiceId: h.voiceId, tick: h.tick, velocity: h.velocity, raw: h.tick, takeId: take.id })); // raw = the compensated time (the editing base); the take keeps the time as played
  return { p: { ...p, hits: sortHits(mergeHits(base, incoming)), takes: [...p.takes, take] }, take };
}

/** Remove one take's hits that are still where it put them (edited hits stay yours). */
export function dropTake(p: Pattern, takeId: string): Pattern {
  return { ...p, hits: p.hits.filter((h) => h.takeId !== takeId), takes: p.takes.filter((t) => t.id !== takeId) };
}
