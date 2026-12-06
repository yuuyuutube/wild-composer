/**
 * Percussion MIDI (Standard MIDI File, format 0): everything on channel 10 (zero-based 9),
 * General MIDI drum keys by WRF role, one fixed tempo, PPQ 960 so every tick is exact.
 * Velocity 0 / muted hits make no note. Notes are short and bounded; the track ends exactly at
 * the pattern length so trailing silence (留白) survives.
 *
 * What MIDI cannot carry is listed by `midiLosses` (sounds, voice levels, choke, room).
 */
import type { DrumVoice } from '@core/domain/grooves';
import { GM_DRUM, type WrfRole } from '../contracts/wrf';
import type { PadVoice, Pattern } from './types';

export const MIDI_NOTE_TICKS = 120;

/** The fx role has no single GM key: these sounds map to their nearest GM key, others are left out. */
const FX_KEYS: Partial<Record<DrumVoice, number>> = { triangle: 81, guiro: 73, snap: 39, knock: 75 };

export function gmKey(v: PadVoice): number | null {
  if (v.role === 'fx') return FX_KEYS[v.sound] ?? null;
  return GM_DRUM[v.role as WrfRole];
}

const vlq = (n: number): number[] => {
  const out = [n & 0x7f];
  n >>= 7;
  while (n > 0) { out.unshift((n & 0x7f) | 0x80); n >>= 7; }
  return out;
};

export interface MidiEvent { tick: number; key: number; vel: number; on: boolean }

/** The note events (pure, for tests). */
export function midiEvents(p: Pattern, voices: PadVoice[], include: (v: PadVoice) => boolean = () => true): MidiEvent[] {
  const byId = new Map(voices.map((v) => [v.id, v]));
  const ev: MidiEvent[] = [];
  for (const h of p.hits) {
    const v = byId.get(h.voiceId);
    if (!v || !include(v) || h.muted || h.velocity <= 0) continue;
    const key = gmKey(v);
    if (key === null) continue;
    const vel = Math.max(1, Math.min(127, Math.round(h.velocity * 127)));
    const off = Math.min(h.tick + MIDI_NOTE_TICKS, p.lengthTicks);
    ev.push({ tick: h.tick, key, vel, on: true }, { tick: Math.max(off, h.tick + 1), key, vel: 0, on: false });
  }
  // offs before ons at the same tick, so a repeated key re-strikes cleanly
  return ev.sort((a, b) => a.tick - b.tick || (a.on === b.on ? a.key - b.key : a.on ? 1 : -1));
}

export function writeDrumMidi(p: Pattern, voices: PadVoice[], tempoBpm: number, title: string, include?: (v: PadVoice) => boolean): Uint8Array {
  const track: number[] = [];
  const meta = (type: number, data: number[]) => { track.push(0, 0xff, type, ...vlq(data.length), ...data); };
  const name = Array.from(new TextEncoder().encode(title.slice(0, 60)));
  meta(0x03, name);
  const us = Math.round(60_000_000 / tempoBpm);
  meta(0x51, [(us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff]);
  meta(0x58, [4, 2, 24, 8]);
  let last = 0;
  for (const e of midiEvents(p, voices, include)) {
    track.push(...vlq(e.tick - last), e.on ? 0x99 : 0x89, e.key, e.on ? e.vel : 0x40);
    last = e.tick;
  }
  track.push(...vlq(Math.max(0, p.lengthTicks - last)), 0xff, 0x2f, 0x00);
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (960 >> 8) & 0xff, 960 & 0xff];
  const len = track.length;
  return new Uint8Array([...head, 0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff, ...track]);
}

export function midiLosses(p: Pattern, voices: PadVoice[]): string[] {
  const out = ['MIDI 只記下時間、力度和鼓的種類：聲音會由播放的軟體決定（General MIDI 打擊樂），聲部音量、鈸的互相截斷和空間感不會寫進去。'];
  const used = new Set(p.hits.map((h) => h.voiceId));
  const fxOut = voices.filter((v) => used.has(v.id) && gmKey(v) === null);
  if (fxOut.length) out.push(`${fxOut.map((v) => v.name).join('、')} 沒有對應的 General MIDI 鼓聲，MIDI 裡不會有它。`);
  if (p.hits.some((h) => h.muted || h.velocity <= 0)) out.push('靜音的敲擊不會寫進 MIDI。');
  return out;
}

/** Read back a drum MIDI written above (tests). */
export function readDrumMidi(b: Uint8Array): { ppq: number; tempoUs: number; notes: Array<{ tick: number; key: number; vel: number; ch: number }>; endTick: number } {
  const ppq = (b[12] << 8) | b[13];
  let i = 22;
  let tick = 0;
  let tempoUs = 0;
  const notes: Array<{ tick: number; key: number; vel: number; ch: number }> = [];
  const readVlq = () => { let n = 0; for (;;) { const c = b[i++]; n = (n << 7) | (c & 0x7f); if (!(c & 0x80)) return n; } };
  let endTick = 0;
  while (i < b.length) {
    tick += readVlq();
    const st = b[i++];
    if (st === 0xff) {
      const type = b[i++];
      const len = readVlq();
      if (type === 0x51) tempoUs = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
      if (type === 0x2f) { endTick = tick; break; }
      i += len;
    } else if ((st & 0xf0) === 0x90) {
      const key = b[i++], vel = b[i++];
      if (vel > 0) notes.push({ tick, key, vel, ch: st & 0x0f });
    } else if ((st & 0xf0) === 0x80) { i += 2; }
    else i += 2;
  }
  return { ppq, tempoUs, notes, endTick };
}
