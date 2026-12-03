/**
 * 鍵盤即興 (1.0 P2 接續硬體 / 1.1 P2 實體控制器或鍵盤即興).
 * Play the active voice from the computer keyboard, the on-screen pads, or a
 * Web MIDI keyboard. 錄音 plays the clip and catches what you play; the take is
 * a preview (listen before / after, 套用 or 取消) layered into the active voice.
 *
 * Nothing leaves the browser; MIDI access is asked for only when you press 連接.
 */
import { engine } from '../audio/engine';
import type { Voice } from '../audio/voice';
import { newId } from '../domain/ids';
import { clamp } from '../domain/music';
import type { Note } from '../domain/types';
import { studio } from './studio';

export type MidiState = 'off' | 'asking' | 'on' | 'unsupported' | 'denied';

/** Computer keys by physical position (e.code), so other keyboard layouts work the same. */
const LOWER = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'];
const UPPER = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'];
/** Piano layout for chromatic / zero-gravity work: white keys on A-row, black keys on Q-row. */
const PIANO: Array<[string, number]> = [
  ['KeyA', 0], ['KeyW', 1], ['KeyS', 2], ['KeyE', 3], ['KeyD', 4], ['KeyF', 5], ['KeyT', 6], ['KeyG', 7], ['KeyY', 8], ['KeyH', 9], ['KeyU', 10], ['KeyJ', 11],
  ['KeyK', 12], ['KeyO', 13], ['KeyL', 14], ['KeyP', 15], ['Semicolon', 16], ['Quote', 17],
];

export const keyLabel = (code: string) => (code.startsWith('Key') ? code.slice(3) : code === 'Semicolon' ? ';' : code === 'Quote' ? "'" : code === 'BracketLeft' ? '[' : code === 'BracketRight' ? ']' : code);

export interface Pad { code: string; pitch: number; black?: boolean; label: string }

interface Held { pitch: number; vel: number; voice: Voice | null; start: number | null }

class LiveKeys {
  open = false;
  /** Octave shift chosen with Z / X (or the ‹ › buttons). */
  shift = 0;
  recording = false;
  take: Note[] = [];
  midi: MidiState = 'off';
  midiInputs = 0;
  held = new Map<string, Held>();
  private access: MIDIAccess | null = null;

  private emit() { studio.emit(); }

  /** The scale's root nearest below the middle of the visible range, plus the octave shift. */
  get base(): number {
    const a = studio.project.assistance;
    const mid = Math.round((studio.view.pitchLow + studio.view.pitchHigh) / 2) - 5;
    const pc = ((a.rootPitchClass % 12) + 12) % 12;
    let b = mid - ((((mid - pc) % 12) + 12) % 12);
    b += this.shift * 12;
    return clamp(b, 12, 96);
  }

  get scaleMode(): boolean { return studio.project.assistance.pitchSnap === 'scale'; }

  /** What each key / pad plays right now. */
  pads(): Pad[] {
    const base = this.base;
    if (!this.scaleMode) {
      return PIANO.map(([code, semi]) => ({ code, pitch: base + semi, black: [1, 3, 6, 8, 10, 13, 15].includes(semi), label: keyLabel(code) }));
    }
    const sc = [...new Set(studio.project.assistance.scaleIntervals.map((x) => ((x % 12) + 12) % 12))].sort((x, y) => x - y);
    const deg = (d: number) => base + sc[d % sc.length] + 12 * Math.floor(d / sc.length);
    return [
      ...LOWER.map((code, i) => ({ code, pitch: deg(i), label: keyLabel(code) })),
      ...UPPER.map((code, i) => ({ code, pitch: deg(i + sc.length), label: keyLabel(code) })),
    ];
  }

  pitchOf(code: string): number | null {
    return this.pads().find((p) => p.code === code)?.pitch ?? null;
  }

  toggle(open = !this.open) {
    if (!open) { this.releaseAll(); if (this.recording) this.stopRecording(); }
    this.open = open;
    this.emit();
  }

  setShift(d: number) {
    this.releaseAll();
    this.shift = clamp(this.shift + d, -3, 3);
    this.emit();
  }

  async noteOn(id: string, pitch: number, vel = 0.72) {
    if (this.held.has(id)) return;
    const h: Held = { pitch, vel, voice: null, start: null };
    this.held.set(id, h);
    if (this.recording && studio.playing) h.start = engine.position();
    const ok = engine.running || (await studio.ensureAudio());
    if (!ok || this.held.get(id) !== h) { this.emit(); return; }
    const track = studio.activeTrack;
    const patch = studio.project.patches.find((x) => x.id === track.patchId);
    if (patch) h.voice = engine.startPreview(patch, track, pitch, vel);
    this.emit();
  }

  noteOff(id: string) {
    const h = this.held.get(id);
    if (!h) return;
    this.held.delete(id);
    if (h.voice) h.voice.release(engine.now());
    if (h.start !== null && this.recording) this.keep(h, engine.position());
    this.emit();
  }

  releaseAll() {
    for (const id of [...this.held.keys()]) this.noteOff(id);
  }

  // ── recording ──
  async startRecording() {
    if (this.recording) return;
    const ok = engine.running || (await studio.ensureAudio());
    if (!ok) return;
    if (studio.pending) studio.cancelPending();
    this.take = [];
    const lp = studio.loop;
    if (studio.playing) studio.stop();
    studio.seek(lp ? lp.start : 0);
    await studio.togglePlay();
    if (!studio.playing) return;
    this.recording = true;
    // keys already held when the take starts count from here
    for (const h of this.held.values()) h.start = engine.position();
    this.emit();
  }

  /** Called when the transport stops by itself (end of clip) or by the user. */
  stopRecording() {
    if (!this.recording) return;
    const at = studio.playing ? engine.position() : studio.project.lengthTicks;
    for (const h of this.held.values()) if (h.start !== null) { this.keep(h, at); h.start = null; }
    this.recording = false;
    if (studio.playing) studio.stop();
    const take = this.take;
    this.take = [];
    if (take.length) {
      studio.preview('livekeys', `即興錄音（${take.length} 個音）`, (b) => ({ ...b, notes: [...b.notes, ...take.filter((n) => b.tracks.some((t) => t.id === n.trackId))] }));
    } else {
      studio.say('這次沒有錄到音。按下錄音後，在播放的時候彈。');
    }
    this.emit();
  }

  private keep(h: Held, endTick: number) {
    const p = studio.project;
    const T = p.assistance.timeSnapTicks;
    let start = h.start!;
    let end = endTick < start ? (studio.loop?.end ?? p.lengthTicks) : endTick; // wrapped around a loop
    if (T > 0) {
      start = Math.round(start / T) * T;
      end = Math.max(start + T, Math.round(end / T) * T);
    } else {
      start = Math.round(start);
      end = Math.max(start + 30, Math.round(end));
    }
    start = clamp(start, 0, p.lengthTicks - 1);
    end = clamp(end, start + 1, p.lengthTicks);
    this.take.push({ id: newId('k'), trackId: studio.activeTrackId, startTick: start, durationTicks: end - start, pitch: h.pitch, velocity: Math.round(h.vel * 1000) / 1000 });
  }

  // ── Web MIDI ──
  async connectMidi() {
    const nav = navigator as Navigator & { requestMIDIAccess?: (o?: { sysex?: boolean }) => Promise<MIDIAccess> };
    if (!nav.requestMIDIAccess) { this.midi = 'unsupported'; this.emit(); return; }
    this.midi = 'asking';
    this.emit();
    try {
      this.access = await nav.requestMIDIAccess({ sysex: false });
      this.midi = 'on';
      this.bindInputs();
      this.access.onstatechange = () => this.bindInputs();
    } catch {
      this.midi = 'denied';
    }
    this.emit();
  }

  private bindInputs() {
    if (!this.access) return;
    let n = 0;
    this.access.inputs.forEach((input) => {
      n++;
      input.onmidimessage = (e: MIDIMessageEvent) => this.onMidi(e.data);
    });
    this.midiInputs = n;
    this.emit();
  }

  /** Raw MIDI bytes → notes (channel ignored; running status is resolved by the browser). */
  onMidi(data: Uint8Array | null | undefined) {
    if (!data || data.length < 3) return;
    const kind = data[0] & 0xf0;
    const key = data[1];
    const vel = data[2];
    if (kind === 0x90 && vel > 0) {
      if (!this.open) this.toggle(true);
      void this.noteOn(`m${key}`, key, Math.max(0.08, vel / 127));
    } else if (kind === 0x80 || (kind === 0x90 && vel === 0)) {
      this.noteOff(`m${key}`);
    }
  }
}

export const liveKeys = new LiveKeys();
studio.onStopped.add(() => { if (liveKeys.recording) liveKeys.stopRecording(); });
if (typeof window !== 'undefined') (window as unknown as { __livekeys: LiveKeys }).__livekeys = liveKeys;
