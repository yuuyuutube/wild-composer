/** 16-bit PCM RIFF/WAVE encoder and a minimal reader for verification. */

export function encodeWav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const nch = channels.length;
  const len = channels[0].length;
  const dataBytes = len * nch * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, nch, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * nch * 2, true);
  v.setUint16(32, nch * 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, dataBytes, true);
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < nch; c++) {
      let s = channels[c][i];
      if (!Number.isFinite(s)) s = 0;
      s = Math.max(-1, Math.min(1, s));
      v.setInt16(o, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      o += 2;
    }
  }
  return new Uint8Array(buf);
}

export interface WavInfo { sampleRate: number; channels: number; bits: number; frames: number; seconds: number; peak: number; data: Float32Array[] }

export function decodeWav(bytes: Uint8Array): WavInfo {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const s = (o: number, n: number) => String.fromCharCode(...bytes.slice(o, o + n));
  if (s(0, 4) !== 'RIFF' || s(8, 4) !== 'WAVE') throw new Error('not a WAV');
  let o = 12;
  let fmt: { ch: number; sr: number; bits: number } | null = null;
  while (o + 8 <= bytes.length) {
    const id = s(o, 4);
    const size = v.getUint32(o + 4, true);
    if (id === 'fmt ') fmt = { ch: v.getUint16(o + 10, true), sr: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
    if (id === 'data' && fmt) {
      const frames = size / (fmt.ch * 2);
      const data = Array.from({ length: fmt.ch }, () => new Float32Array(frames));
      let peak = 0;
      for (let i = 0; i < frames; i++) {
        for (let c = 0; c < fmt.ch; c++) {
          const x = v.getInt16(o + 8 + (i * fmt.ch + c) * 2, true) / 32768;
          data[c][i] = x;
          peak = Math.max(peak, Math.abs(x));
        }
      }
      return { sampleRate: fmt.sr, channels: fmt.ch, bits: fmt.bits, frames, seconds: frames / fmt.sr, peak, data };
    }
    o += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}

export interface AudioStats { peak: number; rms: number; nonFinite: number; seconds: number }

export function audioStats(channels: Float32Array[], sampleRate: number): AudioStats {
  let peak = 0;
  let sum = 0;
  let nonFinite = 0;
  let count = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const x = ch[i];
      if (!Number.isFinite(x)) { nonFinite++; continue; }
      const a = Math.abs(x);
      if (a > peak) peak = a;
      sum += x * x;
      count++;
    }
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, count)), nonFinite, seconds: channels[0].length / sampleRate };
}
