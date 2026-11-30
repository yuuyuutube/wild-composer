/**
 * Improvisation pads (Phase 1.2 P1, used by the wizard): while the backing
 * loops, play a few pads; each pad is a tone of the chord that is sounding NOW
 * (re-read from the guide at the audio clock's tick). Pressing records a note at
 * the transport's real tick; holding makes it longer. A take is one pass of the
 * loop (or until 停止) and becomes a card you can listen to, keep or throw away.
 * Takes never overwrite existing notes; a kept take is one undo step.
 */
import { engine } from '../audio/engine';
import type { Voice } from '../audio/voice';
import { newId } from '../domain/ids';
import { scalePitches } from '../domain/scales';
import type { Note } from '../domain/types';
import type { Studio } from './studio';

export interface Take { id: string; notes: Note[] }

const PADS = 6;
const Q = 240;

class Improv {
  takes: Take[] = [];
  recording = false;
  quantize = true;
  private current: Note[] = [];
  private open = new Map<number, { start: number; pitch: number; voice: Voice | null }>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastPos = 0;
  private s: Studio | null = null;

  /** The tones under the fingers right now: chord tones around the middle, or the palette without a backing. */
  padPitches(s: Studio, tick = engine.playing ? engine.position() : s.cursorTick): number[] {
    const r = s.guide?.at(tick);
    const out: number[] = [];
    if (r && r.core.length) {
      for (let p = 60; p <= 84 && out.length < PADS; p++) if (r.core.includes(p % 12)) out.push(p);
    } else {
      const a = s.project.assistance;
      out.push(...scalePitches(a.rootPitchClass, a.pitchSnap === 'scale' ? a.scaleIntervals : [0, 2, 4, 5, 7, 9, 11], 60, 84).slice(0, PADS));
    }
    return out;
  }

  private track(s: Studio) {
    return s.project.tracks.find((t) => !s.lockedTracks.has(t.id)) ?? s.project.tracks[0];
  }

  async start(s: Studio) {
    this.s = s;
    if (!(await s.ensureAudio())) return;
    s.cancelPending();
    s.cancelCandidate();
    if (!s.playing) await s.playFromTop();
    this.current = [];
    this.recording = true;
    this.lastPos = engine.position();
    if (this.timer) clearInterval(this.timer);
    // one take = one pass of the loop: stop when the transport wraps
    this.timer = setInterval(() => {
      const pos = engine.position();
      if (!engine.playing || pos < this.lastPos - 480) this.stop(s);
      else this.lastPos = pos;
    }, 40);
    s.emit();
  }

  press(s: Studio, pad: number) {
    if (this.open.has(pad)) return;
    const pitch = this.padPitches(s)[pad];
    if (pitch === undefined) return;
    const t = this.track(s);
    const patch = s.project.patches.find((x) => x.id === t.patchId)!;
    const voice = engine.running ? engine.startPreview(patch, t, pitch, 0.75) : null;
    this.open.set(pad, { start: engine.playing ? engine.position() : -1, pitch, voice });
  }

  release(s: Studio, pad: number) {
    const o = this.open.get(pad);
    if (!o) return;
    this.open.delete(pad);
    const now = engine.now();
    o.voice?.release(Math.max(now, o.voice.start + 0.08));
    if (!this.recording || o.start < 0) return;
    let end = engine.position();
    if (end < o.start) end = s.project.lengthTicks; // wrapped: the note ends at the loop end
    let start = o.start;
    if (this.quantize) {
      // never quantize a note into the next chord: it was played against the chord sounding at the press
      const g = s.guide;
      let q = Math.round(start / Q) * Q;
      if (g && g.at(q) !== g.at(start)) q = Math.floor(start / Q) * Q;
      start = q;
      end = Math.max(start + Q / 2, Math.round(end / Q) * Q);
    }
    start = Math.min(start, s.project.lengthTicks - 60);
    end = Math.min(end, s.project.lengthTicks);
    if (end - start < 30) return;
    this.current.push({ id: newId('imp'), trackId: this.track(s).id, startTick: Math.round(start), durationTicks: Math.round(end - start), pitch: o.pitch, velocity: 0.74 });
  }

  /** Finish the take (open notes end now). */
  stop(s: Studio) {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    for (const pad of [...this.open.keys()]) this.release(s, pad);
    if (this.recording && this.current.length) this.takes.push({ id: newId('take'), notes: [...this.current].sort((a, b) => a.startTick - b.startTick) });
    this.recording = false;
    this.current = [];
    s.emit();
  }

  /** Throw the take away (Esc, leaving, losing focus): voices are released, nothing is kept. */
  cancel(s?: Studio) {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const now = engine.now();
    for (const o of this.open.values()) o.voice?.release(now);
    this.open.clear();
    this.recording = false;
    this.current = [];
    (s ?? this.s)?.emit();
  }

  reset() { this.cancel(); this.takes = []; }
  get pending(): number { return this.current.length; }
}

export const improv = new Improv();
if (typeof window !== 'undefined') {
  (window as unknown as { __improv: Improv }).__improv = improv;
  window.addEventListener('blur', () => { if (improv.recording) improv.cancel(); });
}
