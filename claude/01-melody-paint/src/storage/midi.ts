/**
 * Standard MIDI File (format 1, PPQ 960) writer + a small reader used to verify output.
 * Plain MIDI notes cannot hold fractional pitch or curves; those are rounded to the
 * nearest semitone at the note onset and reported via `midiLosses` BEFORE export.
 */
import { curveAt, noteEnd } from '../domain/music';
import { PPQ, type Project } from '../domain/types';

export interface MidiOptions {
  /** Track ids to include (default: all). */
  trackIds?: string[];
  /** GM program per patch id. */
  programOf?: (patchId: string) => number | undefined;
}

export function midiLosses(p: Project, trackIds?: string[]): string[] {
  const use = new Set(trackIds ?? p.tracks.map((t) => t.id));
  const notes = p.notes.filter((n) => use.has(n.trackId));
  const out: string[] = [];
  const frac = notes.filter((n) => Math.abs(n.pitch - Math.round(n.pitch)) > 1e-6).length;
  const curved = notes.filter((n) => n.pitchCurve && n.pitchCurve.some((c) => Math.abs(c.semitones) > 1e-6)).length;
  const silent = notes.filter((n) => n.velocity <= 0).length;
  if (frac) out.push(`${frac} 個音符的音高介於兩個半音之間，會四捨五入到最近的半音。`);
  if (curved) out.push(`${curved} 個音符有滑音曲線，MIDI 只會保留起音的音高。`);
  if (silent) out.push(`${silent} 個力度為 0 的音符不會寫入。`);
  out.push('音色不會帶進 MIDI，其他軟體會用自己的樂器播放。');
  return out;
}

const vlq = (v: number): number[] => {
  const bytes = [v & 0x7f];
  v >>>= 7;
  while (v > 0) { bytes.unshift((v & 0x7f) | 0x80); v >>>= 7; }
  return bytes;
};
const u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const u16 = (v: number) => [(v >>> 8) & 255, v & 255];
const text = (s: string) => Array.from(new TextEncoder().encode(s));

function chunk(type: string, body: number[]): number[] {
  return [...text(type), ...u32(body.length), ...body];
}

interface Ev { tick: number; order: number; bytes: number[] }

function trackChunk(events: Ev[], endTick: number): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const body: number[] = [];
  let last = 0;
  for (const e of events) {
    body.push(...vlq(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  body.push(...vlq(Math.max(0, endTick - last)), 0xff, 0x2f, 0x00);
  return chunk('MTrk', body);
}

const meta = (type: number, data: number[]) => [0xff, type, ...vlq(data.length), ...data];

export function exportMidi(p: Project, opts: MidiOptions = {}): Uint8Array {
  const use = opts.trackIds ? p.tracks.filter((t) => opts.trackIds!.includes(t.id)) : p.tracks;
  const mpq = Math.round(60_000_000 / p.tempoBpm);
  const endTick = p.lengthTicks;
  const conductor: Ev[] = [
    { tick: 0, order: 0, bytes: meta(0x03, text(p.title)) },
    { tick: 0, order: 1, bytes: meta(0x51, [(mpq >> 16) & 255, (mpq >> 8) & 255, mpq & 255]) },
    { tick: 0, order: 2, bytes: meta(0x58, [4, 2, 24, 8]) },
  ];
  const chunks: number[][] = [trackChunk(conductor, endTick)];
  use.forEach((t, i) => {
    let ch = i % 15;
    if (ch >= 9) ch += 1; // skip the GM drum channel
    const evs: Ev[] = [{ tick: 0, order: 0, bytes: meta(0x03, text(t.name)) }];
    const prog = opts.programOf?.(t.patchId);
    if (prog !== undefined) evs.push({ tick: 0, order: 1, bytes: [0xc0 | ch, prog & 127] });
    for (const n of p.notes) {
      if (n.trackId !== t.id || n.velocity <= 0) continue;
      const key = Math.max(0, Math.min(127, Math.round(n.pitch + curveAt(n.pitchCurve, 0))));
      const vel = Math.max(1, Math.min(127, Math.round(n.velocity * 127)));
      // note-offs sort before note-ons at the same tick so repeated pitches re-strike cleanly
      evs.push({ tick: n.startTick, order: 3, bytes: [0x90 | ch, key, vel] });
      evs.push({ tick: noteEnd(n), order: 2, bytes: [0x80 | ch, key, 0] });
    }
    chunks.push(trackChunk(evs, endTick));
  });
  const header = chunk('MThd', [...u16(1), ...u16(chunks.length), ...u16(PPQ)]);
  return new Uint8Array([...header, ...chunks.flat()]);
}

// ── reader (verification) ───────────────────────────────────────────────

export interface ParsedMidi {
  format: number;
  division: number;
  tracks: Array<{
    name?: string;
    endTick: number;
    tempo?: number;
    notes: Array<{ key: number; vel: number; start: number; end: number; ch: number }>;
    program?: number;
  }>;
}

export function parseMidi(bytes: Uint8Array): ParsedMidi {
  let pos = 0;
  const str = (n: number) => { const s = String.fromCharCode(...bytes.slice(pos, pos + n)); pos += n; return s; };
  const r32 = () => { const v = (bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]; pos += 4; return v >>> 0; };
  const r16 = () => { const v = (bytes[pos] << 8) | bytes[pos + 1]; pos += 2; return v; };
  const rv = () => { let v = 0; let b; do { b = bytes[pos++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
  if (str(4) !== 'MThd') throw new Error('not a MIDI file');
  if (r32() !== 6) throw new Error('bad header');
  const format = r16();
  const ntracks = r16();
  const division = r16();
  const tracks: ParsedMidi['tracks'] = [];
  for (let t = 0; t < ntracks; t++) {
    if (str(4) !== 'MTrk') throw new Error('bad track');
    const len = r32();
    const end = pos + len;
    let tick = 0;
    let running = 0;
    const tr: ParsedMidi['tracks'][number] = { endTick: 0, notes: [] };
    const open = new Map<string, { start: number; vel: number }[]>();
    let ended = false;
    while (pos < end) {
      tick += rv();
      let status = bytes[pos];
      if (status & 0x80) pos++; else status = running;
      if (status === 0xff) {
        const type = bytes[pos++];
        const l = rv();
        const data = bytes.slice(pos, pos + l);
        pos += l;
        if (type === 0x03) tr.name = new TextDecoder().decode(data);
        if (type === 0x51) tr.tempo = (data[0] << 16) | (data[1] << 8) | data[2];
        if (type === 0x2f) { tr.endTick = tick; ended = true; }
        continue;
      }
      running = status;
      const kind = status & 0xf0;
      const ch = status & 0x0f;
      if (kind === 0x90 || kind === 0x80) {
        const key = bytes[pos++];
        const vel = bytes[pos++];
        const k = `${ch}:${key}`;
        if (kind === 0x90 && vel > 0) {
          if (!open.has(k)) open.set(k, []);
          open.get(k)!.push({ start: tick, vel });
        } else {
          const o = open.get(k)?.shift();
          if (o) tr.notes.push({ key, vel: o.vel, start: o.start, end: tick, ch });
        }
      } else if (kind === 0xc0 || kind === 0xd0) {
        const v = bytes[pos++];
        if (kind === 0xc0) tr.program = v;
      } else {
        pos += 2;
      }
    }
    if (!ended) throw new Error('track without end');
    pos = end;
    tracks.push(tr);
  }
  return { format, division, tracks };
}
