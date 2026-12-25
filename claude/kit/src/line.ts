/**
 * Writing music by hand, checked while it is read.
 *   "D4:1 F4:.5 -:.5 A4:2 | …"   pitch:beats, "-" = silence, "|" = barline (a bar that does not add up throws)
 *   @70 loudness (percent, stays until changed)   !slide an articulation   ~ tie to the next same pitch   * locked
 *   "." after the pitch shortens it to half its written length; default length kept is 92 %.
 */
import { note } from './ground';
import { BAR, BEAT, noteName, pitchOfName, swing, type Feel } from './theory';
import type { Art, Note } from './types';
const ARTS = new Set(['legato', 'staccato', 'accent', 'ghost', 'mute', 'slap', 'slide', 'fall']);
export function line(text: string, o: { feel?: Feel; start?: number; vel?: number; keep?: number; shift?: number; id?: string } = {}): Note[] {
  const out: Note[] = [], feel = o.feel ?? 'straight', base = o.start ?? 0; let t = 0, v = o.vel ?? 0.75, k = 0, bar = 0, tie: Note | null = null;
  text.trim().split('|').forEach((b) => {
    const from = t; if (!b.trim()) return; bar++;
    for (const w of b.trim().split(/\s+/)) {
      const m = /^([A-G][#b♯♭]?-?\d|-)(\.)?:(\d*\.?\d+(?:\/\d+)?)(?:@(\d+))?(?:!(\w+))?(~)?(\*)?$/.exec(w); if (!m) throw new Error(`bar ${bar}: "${w}" is not a note`);
      const [a, z] = m[3].split('/').map(Number), d = Math.round((z ? a / z : a) * BEAT); if (m[4]) v = Number(m[4]) / 100; if (m[5] && !ARTS.has(m[5])) throw new Error(`bar ${bar}: unknown articulation ${m[5]}`);
      if (m[1] !== '-') {
        const s = swing(t, feel), e = swing(t + d, feel), p = pitchOfName(m[1]) + (o.shift ?? 0), len = (e - s) * (m[6] || m[5] === 'legato' ? 1 : m[2] ? 0.5 : o.keep ?? 0.92);
        if (tie && tie.p === p && tie.t + tie.d >= base + s - 2) { tie.d = base + s + Math.round(len) - tie.t; if (!m[6]) tie = null; }
        else { const n = note(base + s, len, p, v, { id: `${o.id ?? 'n'}${++k}`, ...(m[5] ? { art: m[5] as Art } : {}), ...(m[7] ? { lock: true } : {}) }); out.push(n); tie = m[6] ? n : null; }
      } else tie = null;
      t += d;
    }
    if (text.includes('|') && Math.abs(t - from - BAR) > 3) throw new Error(`bar ${bar} has ${(t - from) / BEAT} beats: ${b.trim()}`); t = from + (text.includes('|') ? BAR : t - from);
  });
  return out;
}
/** For reading a line back with the chord under it: "1.1 F4(♭3) 1.0". */
export const spell = (ns: Note[], chordOf?: (t: number) => { sym: string; deg: (p: number) => string } | null) => ns.map((n) => { const c = chordOf?.(n.t); return `${Math.floor(n.t / BAR) + 1}.${((n.t % BAR) / BEAT + 1).toFixed(2).replace(/\.?0+$/, '')} ${noteName(Math.round(n.p))}${c ? `(${c.sym}:${c.deg(n.p)})` : ''} ${(n.d / BEAT).toFixed(2).replace(/\.?0+$/, '')}`; }).join('\n');
