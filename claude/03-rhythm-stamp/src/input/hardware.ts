/**
 * Hardware pads (spec §3, P1): Web MIDI and Gamepad, ONLY when the browser and a device support
 * them, and only after you press 「連接」 (nothing is requested on load). Everything goes through
 * the same pad trigger as mouse / touch / keys, so recording, lookback and the mixer treat it
 * the same way.
 *
 *   MIDI   note-on → a pad. Default: General MIDI drum notes (kick 36, snare 38, closed hat 42 …,
 *          plus the common alternatives 35 / 40 / 44 …); any note can be learned onto a pad.
 *          Velocity is the device's real velocity (1–127).
 *   Gamepad  buttons 0–15 → pads 1–16 (pressed edge = one hit; an analog trigger's value is used
 *          as velocity only when the pad reports a value between 0 and 1).
 *
 * A future Pico / 4×4 controller can speak MIDI (or call the same trigger) — no firmware here.
 */
import { GM_DRUM, type WrfRole } from '../contracts/wrf';

/** Extra GM notes that usually mean the same role. */
const GM_ALT: Partial<Record<WrfRole, number[]>> = {
  kick: [35], snare: [40], 'closed-hat': [44], clap: [], 'low-tom': [41, 43], 'high-tom': [47, 48], crash: [57, 52, 55], ride: [59, 53],
  shaker: [70, 69], cowbell: [], woodblock: [77], 'hand-drum': [60, 61, 62, 63], rim: [], 'open-hat': [], tambourine: [], fx: [81, 80],
};

export type HwState = 'unsupported' | 'off' | 'asking' | 'on' | 'denied';
export interface HwStatus { midi: HwState; midiDevices: string[]; gamepads: string[]; learnPad: number | null; lastNote: number | null; hits: number }

/** Which pad a note plays: a learned note first, then the GM role of each pad. */
export function padForNote(note: number, padRoles: WrfRole[], learned: Record<string, number>): number | null {
  if (learned[String(note)] !== undefined) return learned[String(note)];
  const i = padRoles.findIndex((r) => GM_DRUM[r] === note);
  if (i >= 0) return i;
  const j = padRoles.findIndex((r) => (GM_ALT[r] ?? []).includes(note));
  return j >= 0 ? j : null;
}

/** A raw MIDI message → a note-on (note, velocity 0–1) or null (note-off, CC, clock …). */
export function noteOnOf(data: ArrayLike<number>): { note: number; velocity: number } | null {
  if (data.length < 3) return null;
  const cmd = data[0] & 0xf0;
  if (cmd !== 0x90 || data[2] === 0) return null;
  return { note: data[1], velocity: Math.max(1, data[2]) / 127 };
}

interface MidiInputLike { name?: string | null; onmidimessage: ((e: { data: Uint8Array }) => void) | null }
interface MidiAccessLike { inputs: { forEach: (cb: (i: MidiInputLike) => void) => void }; onstatechange: (() => void) | null }

export class HardwareInput {
  status: HwStatus = { midi: 'off', midiDevices: [], gamepads: [], learnPad: null, lastNote: null, hits: 0 };
  private access: MidiAccessLike | null = null;
  private raf = 0;
  private prevButtons = new Map<number, boolean[]>();
  constructor(
    private trigger: (pad: number, velocity?: number) => void,
    private padRoles: () => WrfRole[],
    private learned: () => Record<string, number>,
    private learn: (note: number, pad: number) => void,
    private changed: () => void,
  ) {
    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) this.status.midi = 'unsupported';
    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', () => this.scanPads());
      window.addEventListener('gamepaddisconnected', () => this.scanPads());
    }
  }

  async connectMidi(): Promise<HwState> {
    if (this.status.midi === 'unsupported') return 'unsupported';
    this.status.midi = 'asking';
    this.changed();
    try {
      const nav = navigator as unknown as { requestMIDIAccess: (o: { sysex: boolean }) => Promise<MidiAccessLike> };
      this.access = await nav.requestMIDIAccess({ sysex: false });
      this.attach();
      this.access.onstatechange = () => this.attach();
      this.status.midi = 'on';
    } catch {
      this.status.midi = 'denied';
    }
    this.changed();
    return this.status.midi;
  }

  private attach() {
    const names: string[] = [];
    this.access?.inputs.forEach((input) => {
      names.push(input.name || 'MIDI 裝置');
      input.onmidimessage = (e) => this.onMidi(e.data);
    });
    this.status.midiDevices = names;
    this.changed();
  }

  /** Exposed for tests (a real device calls it through onmidimessage). */
  onMidi(data: ArrayLike<number>) {
    const on = noteOnOf(data);
    if (!on) return;
    this.status.lastNote = on.note;
    if (this.status.learnPad !== null) {
      this.learn(on.note, this.status.learnPad);
      this.status.learnPad = null;
      this.changed();
      return;
    }
    const pad = padForNote(on.note, this.padRoles(), this.learned());
    if (pad === null) { this.changed(); return; }
    this.status.hits++;
    this.trigger(pad, on.velocity);
  }

  startLearn(pad: number | null) { this.status.learnPad = pad; this.changed(); }

  private scanPads() {
    const pads = (navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g);
    this.status.gamepads = pads.map((g) => g.id);
    this.changed();
    if (pads.length && !this.raf) this.raf = requestAnimationFrame(this.poll);
  }

  private poll = () => {
    this.raf = 0;
    const pads = (navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g);
    for (const g of pads) {
      const prev = this.prevButtons.get(g.index) ?? [];
      const now = g.buttons.map((b) => b.pressed);
      now.forEach((down, i) => {
        if (i < 16 && down && !prev[i]) {
          const v = g.buttons[i].value;
          this.status.hits++;
          this.trigger(i, v > 0 && v < 1 ? Math.max(0.2, v) : undefined);
        }
      });
      this.prevButtons.set(g.index, now);
    }
    if (pads.length) this.raf = requestAnimationFrame(this.poll);
  };
}
