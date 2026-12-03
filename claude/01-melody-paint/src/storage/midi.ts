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
  /**
   * P2: write glides and in-between pitches as Pitch Bend (with an RPN 0 bend
   * range). A bent note that overlaps another note of its voice moves to a spare
   * channel, so the bend never drags the other note along.
   */
  pitchBend?: boolean;
}

const bentNote = (n: Project['notes'][number]) => Math.abs(n.pitch - Math.round(n.pitch)) > 1e-6 || !!n.pitchCurve?.some((c) => Math.abs(c.semitones) > 1e-6);

/** Semitone bend range written to every bent channel (covers the widest glide, at most 24). */
export function bendRange(p: Project, trackIds?: string[]): number {
  const use = new Set(trackIds ?? p.tracks.map((t) => t.id));
  let max = 0;
  for (const n of p.notes) {
    if (!use.has(n.trackId) || !bentNote(n)) continue;
    const key = Math.round(n.pitch + curveAt(n.pitchCurve, 0));
    max = Math.max(max, Math.abs(n.pitch + curveAt(n.pitchCurve, 0) - key));
    for (const c of n.pitchCurve ?? []) max = Math.max(max, Math.abs(n.pitch + c.semitones - key));
  }
  return Math.max(2, Math.min(24, Math.ceil(max - 1e-9)));
}

export function midiLosses(p: Project, trackIds?: string[], opts: { pitchBend?: boolean } = {}): string[] {
  const use = new Set(trackIds ?? p.tracks.map((t) => t.id));
  const notes = p.notes.filter((n) => use.has(n.trackId));
  const out: string[] = [];
  const frac = notes.filter((n) => Math.abs(n.pitch - Math.round(n.pitch)) > 1e-6).length;
  const curved = notes.filter((n) => n.pitchCurve && n.pitchCurve.some((c) => Math.abs(c.semitones) > 1e-6)).length;
  const silent = notes.filter((n) => n.velocity <= 0).length;
  if (opts.pitchBend) {
    if (frac || curved) {
      const range = bendRange(p, trackIds);
      const over = notes.filter((n) => bentNote(n) && [n.pitch + curveAt(n.pitchCurve, 0), ...(n.pitchCurve ?? []).map((c) => n.pitch + c.semitones)].some((v) => Math.abs(v - Math.round(n.pitch + curveAt(n.pitchCurve, 0))) > 24)).length;
      out.push(`${frac + curved} 個滑音或微分音會寫成 Pitch Bend（彎音範圍 ±${range} 半音）。有些軟體需要手動把彎音範圍設成一樣才會準。`);
      if (over) out.push(`${over} 個滑音超過兩個八度，超出的部分會停在 ±24 半音。`);
    }
  } else {
    if (frac) out.push(`${frac} 個音符的音高介於兩個半音之間，會四捨五入到最近的半音。`);
    if (curved) out.push(`${curved} 個音符有滑音曲線，MIDI 只會保留起音的音高。`);
  }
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
  const bend = !!opts.pitchBend;
  const range = bend ? bendRange(p, use.map((t) => t.id)) : 2;
  // channels: one per voice (never 9, the GM drum channel); spares for overlapping bent notes
  const all = Array.from({ length: 16 }, (_, i) => i).filter((c) => c !== 9);
  const homeOf = new Map<string, number>();
  use.forEach((t, i) => homeOf.set(t.id, all[i % all.length]));
  const spare = all.filter((c) => ![...homeOf.values()].includes(c));
  const spareFree: number[] = spare.map(() => -1); // tick until which each spare is busy
  const toBend = (semis: number) => Math.max(0, Math.min(16383, Math.round(8192 + (semis / range) * 8192)));
  const pb = (ch: number, v: number) => [0xe0 | ch, v & 127, (v >> 7) & 127];
  const rpn = (ch: number) => [[0xb0 | ch, 101, 0], [0xb0 | ch, 100, 0], [0xb0 | ch, 6, range], [0xb0 | ch, 38, 0], [0xb0 | ch, 101, 127], [0xb0 | ch, 100, 127]];
  use.forEach((t) => {
    const home = homeOf.get(t.id)!;
    const evs: Ev[] = [{ tick: 0, order: 0, bytes: meta(0x03, text(t.name)) }];
    const prog = opts.programOf?.(t.patchId);
    const setup = new Set<number>();
    const setupCh = (ch: number) => {
      if (setup.has(ch)) return;
      setup.add(ch);
      if (prog !== undefined) evs.push({ tick: 0, order: 1, bytes: [0xc0 | ch, prog & 127] });
      if (bend) rpn(ch).forEach((b, k) => evs.push({ tick: 0, order: 1.1 + k * 0.01, bytes: b }));
    };
    setupCh(home);
    const mine = p.notes.filter((n) => n.trackId === t.id && n.velocity > 0).sort((a, b) => a.startTick - b.startTick);
    for (const n of mine) {
      const vel = Math.max(1, Math.min(127, Math.round(n.velocity * 127)));
      const startPitch = n.pitch + curveAt(n.pitchCurve, 0);
      const key = Math.max(0, Math.min(127, Math.round(startPitch)));
      let ch = home;
      if (bend && bentNote(n)) {
        const overlaps = mine.some((o) => o !== n && o.startTick < noteEnd(n) && noteEnd(o) > n.startTick);
        if (overlaps) {
          const k = spareFree.findIndex((busy) => busy <= n.startTick);
          if (k >= 0) { ch = spare[k]; spareFree[k] = noteEnd(n) + 1; setupCh(ch); }
        }
        // bend before the note-on, follow the curve every ≤ 20 ticks, back to centre after the release
        const pts: Array<[number, number]> = [[0, startPitch - key]];
        const dur = n.durationTicks;
        const c = n.pitchCurve ?? [];
        for (let i = 0; i < c.length; i++) {
          const a = c[i];
          const b = c[i + 1];
          pts.push([a.tickOffset, n.pitch + a.semitones - key]);
          if (b) for (let x = a.tickOffset + 20; x < b.tickOffset; x += 20) pts.push([x, n.pitch + curveAt(c, x) - key]);
        }
        let lastV = -1;
        for (const [off, semis] of pts.filter(([o]) => o <= dur).sort((x, y) => x[0] - y[0])) {
          const v = toBend(semis);
          if (v === lastV) continue;
          lastV = v;
          evs.push({ tick: n.startTick + Math.round(off), order: off === 0 ? 2.5 : 2.6, bytes: pb(ch, v) });
        }
        evs.push({ tick: noteEnd(n), order: 2.1, bytes: pb(ch, 8192) });
      }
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
    /** Pitch bend events (14-bit value, 8192 = centre). */
    bends: Array<{ tick: number; ch: number; value: number }>;
    /** RPN 0 bend range per channel, when written. */
    bendRange: Record<number, number>;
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
    const tr: ParsedMidi['tracks'][number] = { endTick: 0, notes: [], bends: [], bendRange: {} };
    const rpnSel: Record<number, number> = {};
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
      } else if (kind === 0xe0) {
        const lsb = bytes[pos++];
        const msb = bytes[pos++];
        tr.bends.push({ tick, ch, value: (msb << 7) | lsb });
      } else if (kind === 0xb0) {
        const cc = bytes[pos++];
        const v = bytes[pos++];
        if (cc === 101) rpnSel[ch] = (v << 7) | (rpnSel[ch] ?? 0) & 127;
        if (cc === 100) rpnSel[ch] = ((rpnSel[ch] ?? 0) & ~127) | v;
        if (cc === 6 && rpnSel[ch] === 0) tr.bendRange[ch] = v;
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
